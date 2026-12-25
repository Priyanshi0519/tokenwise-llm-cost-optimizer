import { z } from "zod";
import { modelKeySchema, taskTypeSchema } from "@/catalogue/schemas";
import { meetsQualityRequirement, qualityRequirementSchema } from "@/catalogue/quality";
import { MAX_WORKLOADS } from "@/calculator/draft";
import { getModelByKey } from "@/catalogue/models";
import { snapshot } from "@/catalogue/snapshot";

export const reportSchemaVersion = 2;
export const supportedReportVersions = [1, reportSchemaVersion] as const;
const amount = z.number();
const spend = amount.nonnegative();
const archivedModelKey = modelKeySchema.refine(key => /^[a-z]+:[A-Za-z0-9][A-Za-z0-9._/-]{0,159}$/.test(key));
// Keep historical pricing domains available independently of the live snapshot.
const pricingHosts = new Set([
  "openai.com", "www.openai.com", "platform.openai.com", "developers.openai.com", "anthropic.com", "www.anthropic.com",
  "docs.anthropic.com", "platform.claude.com", "ai.google.dev", "aistudio.google.com",
  "mistral.ai", "docs.mistral.ai", "api-docs.deepseek.com", "console.groq.com",
  "together.ai", "www.together.ai", "docs.together.ai",
]);
const pricingSource = z.url({ protocol: /^https$/ }).max(2048).refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password && !url.port && pricingHosts.has(url.hostname);
}, "Expected a provider pricing reference.");

export const reportTotalFields = {
  currentMonthlyCost: spend, currentAnnualCost: spend,
  operationalMonthlyCost: spend, operationalAnnualCost: spend,
  monthlySavings: amount, annualSavings: amount, savingsPercentage: amount.nullable(),
  attribution: z.strictObject({ modelSwitch: amount, routing: amount, caching: amount, batching: amount }),
};
const segment = z.strictObject({
  modelKey: archivedModelKey, role: z.enum(["single", "complex", "easy"]),
  mode: z.enum(["standard", "batch"]), cacheBasis: z.enum(["none", "existing", "projected"]),
});
const plan = z.strictObject({
  monthlyCost: spend,
  strategies: z.array(z.enum(["modelSwitch", "routing", "caching", "batching"])).max(4),
  segments: z.array(segment).min(1).max(4),
});
const routing = z.strictObject({
  easyModelKey: archivedModelKey, complexModelKey: archivedModelKey,
  easyRequests: z.int().positive(), complexRequests: z.int().positive(),
  easyQualityRequirement: qualityRequirementSchema, monthlyOverhead: spend,
});
const detailedPlan = plan.extend({
  routing: routing.nullable(),
  segments: z.array(segment.extend({ monthlyRequests: z.int().nonnegative(), monthlyCost: spend, routingOverhead: spend })).min(1).max(4),
});
const workload = z.strictObject({
  label: z.string().regex(/^Workload (?:[1-9]|1[0-9]|20)$/),
  modelKey: archivedModelKey, taskType: taskTypeSchema, qualityRequirement: qualityRequirementSchema,
  totals: z.strictObject(reportTotalFields),
  selectedPlan: plan,
  conditionalRouting: plan.nullable(),
  commitment: z.strictObject({
    status: z.enum(["conditional", "ineligible"]),
    discount: z.number().min(0).max(1), monthlySavings: spend, finalMonthlyCost: spend,
  }),
  alternatives: z.array(z.strictObject({
    modelKey: archivedModelKey, standardMonthlyCost: spend, monthlySavings: amount,
  })).max(3),
  pricingSources: z.array(pricingSource).max(30),
});

const detailedWorkload = workload.extend({
  monthlyRequests: z.int().nonnegative(),
  baselineQualityCompliant: z.boolean(),
  accountingOnlyBaseline: z.boolean(),
  selectedPlan: detailedPlan,
  conditionalRouting: detailedPlan.nullable(),
});
const shared = {
  catalogueAsOf: z.iso.date(),
  catalogueVerifiedAt: z.iso.date(),
  currency: z.literal("USD"),
  totals: z.strictObject({ ...reportTotalFields, conditionalCommitmentSavings: spend, conditionalFinalMonthlyCost: spend }),
};
const v1 = z.strictObject({ ...shared, schemaVersion: z.literal(1), workloads: z.array(workload).min(1).max(MAX_WORKLOADS) });
const v2 = z.strictObject({ ...shared, schemaVersion: z.literal(reportSchemaVersion), workloads: z.array(detailedWorkload).min(1).max(MAX_WORKLOADS) });
type Totals = z.infer<typeof workload>["totals"];
type Plan = z.infer<typeof plan>;
type DetailedPlan = z.infer<typeof detailedPlan>;
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

// Use a relative error budget tied to the scale of the arithmetic operands.
// Subtraction can lose precision even when the resulting savings are small.
function reconciles(actual: number, expected: number, ...operands: number[]) {
  return Number.isFinite(expected) && Math.abs(actual - expected) <=
    (64 * Number.EPSILON) * Math.max(Math.abs(actual), Math.abs(expected), ...operands.map(Math.abs));
}

function validTotals(value: Totals) {
  const { currentMonthlyCost: current, operationalMonthlyCost: operational, monthlySavings: savings } = value;
  const percentage = current === 0 ? null : savings / current * 100;
  return reconciles(value.currentAnnualCost, current * 12) &&
    reconciles(value.operationalAnnualCost, operational * 12) &&
    reconciles(savings, current - operational, current, operational) &&
    reconciles(value.annualSavings, savings * 12) &&
    (percentage === null ? value.savingsPercentage === null :
      value.savingsPercentage !== null && reconciles(value.savingsPercentage, percentage)) &&
    reconciles(sum(Object.values(value.attribution)), savings, current, operational, ...Object.values(value.attribution));
}

function validPlan(value: Plan, baselineModel: string, conditional = false) {
  const { strategies, segments } = value;
  const routed = strategies.includes("routing");
  const primary = segments.find(s => s.role === (routed ? "complex" : "single"));
  if (!primary || new Set(strategies).size !== strategies.length || (conditional && !routed)) return false;
  if (strategies.includes("modelSwitch") !== (primary.modelKey !== baselineModel)) return false;
  if (strategies.includes("batching") && !segments.some(s => s.mode === "batch")) return false;
  const easy = segments.find(s => s.role === "easy");
  if (routed && (!easy || easy.modelKey === primary.modelKey)) return false;
  return new Set(segments.map(s => s.role + ":" + s.mode)).size === segments.length &&
    segments.every(s => routed
      ? s.role === "complex" && s.modelKey === primary.modelKey || s.role === "easy" && s.modelKey === easy?.modelKey
      : s.role === "single" && s.modelKey === primary.modelKey);
}

function validDetailedPlan(value: DetailedPlan, requests: number) {
  const { routing, segments } = value;
  if (!Number.isSafeInteger(requests) || requests < 0 ||
      Boolean(routing) !== value.strategies.includes("routing") ||
      !reconciles(value.monthlyCost, sum(segments.map(s => s.monthlyCost))) ||
      segments.some(s => !Number.isSafeInteger(s.monthlyRequests) || s.monthlyRequests < 0) ||
      (routing !== null && (!Number.isSafeInteger(routing.easyRequests) || !Number.isSafeInteger(routing.complexRequests))) ||
      segments.some(s => s.routingOverhead > s.monthlyCost || (s.role !== "easy" && s.routingOverhead !== 0)) ||
      (segments.some(s => s.monthlyRequests === 0) && (requests !== 0 || segments.length !== 1))) return false;
  const count = (role?: DetailedPlan["segments"][number]["role"]) => segments
    .filter(s => !role || s.role === role).reduce((total, s) => total + BigInt(s.monthlyRequests), BigInt(0));
  if (count() !== BigInt(requests)) return false;
  return routing === null || (count("easy") === BigInt(routing.easyRequests) &&
    count("complex") === BigInt(routing.complexRequests) &&
    segments.every(s => s.modelKey === (s.role === "easy" ? routing.easyModelKey : routing.complexModelKey)) &&
    reconciles(routing.monthlyOverhead, sum(segments.map(s => s.routingOverhead))));
}

export const publicReportSchema = z.discriminatedUnion("schemaVersion", [v1, v2]).superRefine((report, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const { totals, workloads } = report;
  if (!validTotals(totals)) issue(["totals"], "Portfolio financial totals do not reconcile.");
  for (const key of ["currentMonthlyCost", "currentAnnualCost", "operationalMonthlyCost", "operationalAnnualCost",
    "monthlySavings", "annualSavings"] as const) {
    const scale = key === "annualSavings" ? [totals.currentAnnualCost, totals.operationalAnnualCost]
      : key === "monthlySavings" ? [totals.currentMonthlyCost, totals.operationalMonthlyCost] : [];
    if (!reconciles(totals[key], sum(workloads.map(w => w.totals[key])), ...scale)) {
      issue(["totals", key], "Workload amounts do not reconcile with the portfolio.");
    }
  }
  for (const key of Object.keys(reportTotalFields.attribution.shape) as (keyof Totals["attribution"])[]) {
    if (!reconciles(totals.attribution[key], sum(workloads.map(w => w.totals.attribution[key])),
      totals.currentMonthlyCost, ...workloads.map(w => w.totals.attribution[key]))) {
      issue(["totals", "attribution", key], "Workload attribution does not reconcile with the portfolio.");
    }
  }
  if (!reconciles(totals.conditionalCommitmentSavings, sum(workloads.map(w => w.commitment.monthlySavings))) ||
      !reconciles(totals.conditionalFinalMonthlyCost, totals.operationalMonthlyCost - totals.conditionalCommitmentSavings,
        totals.operationalMonthlyCost)) issue(["totals"], "Conditional commitment totals do not reconcile.");

  workloads.forEach((line, index) => {
    const path = ["workloads", index];
    const { selectedPlan, conditionalRouting, commitment, modelKey } = line;
    if (!validTotals(line.totals) || !reconciles(selectedPlan.monthlyCost, line.totals.operationalMonthlyCost)) {
      issue([...path, "totals"], "Workload financial totals do not reconcile.");
    }
    if (line.label !== "Workload " + (index + 1) || !validPlan(selectedPlan, modelKey) ||
        (conditionalRouting && (selectedPlan.strategies.includes("routing") || !validPlan(conditionalRouting, modelKey, true))) ||
        (!selectedPlan.strategies.length && (selectedPlan.segments.length !== 1 ||
          !reconciles(selectedPlan.monthlyCost, line.totals.currentMonthlyCost)))) issue(path, "Inconsistent report plan.");
    if (line.alternatives.some(a => a.modelKey === modelKey ||
      !reconciles(a.monthlySavings, line.totals.currentMonthlyCost - a.standardMonthlyCost,
        line.totals.currentMonthlyCost, a.standardMonthlyCost)) ||
      new Set(line.alternatives.map(a => a.modelKey)).size !== line.alternatives.length) {
      issue([...path, "alternatives"], "Alternative costs or model references do not reconcile.");
    }
    if (!reconciles(commitment.finalMonthlyCost, selectedPlan.monthlyCost - commitment.monthlySavings, selectedPlan.monthlyCost) ||
        (commitment.status === "ineligible" && commitment.monthlySavings !== 0) ||
        (commitment.monthlySavings > selectedPlan.monthlyCost * commitment.discount &&
          !reconciles(commitment.monthlySavings, selectedPlan.monthlyCost * commitment.discount))) {
      issue([...path, "commitment"], "Commitment scenario does not reconcile.");
    }
    if (report.schemaVersion !== 2) return;
    const detailed = report.workloads[index];
    if (!validDetailedPlan(detailed.selectedPlan, detailed.monthlyRequests) ||
        (detailed.conditionalRouting && !validDetailedPlan(detailed.conditionalRouting, detailed.monthlyRequests)) ||
        detailed.accountingOnlyBaseline !== (!detailed.baselineQualityCompliant && selectedPlan.strategies.length === 0)) {
      issue(path, "Request allocation or baseline status does not reconcile.");
    }
    if (report.catalogueAsOf === snapshot.pricing.asOf) {
      const keys = [modelKey, ...selectedPlan.segments.map(s => s.modelKey),
        ...(conditionalRouting?.segments.map(s => s.modelKey) ?? []), ...line.alternatives.map(a => a.modelKey)];
      const models = keys.map(getModelByKey);
      const sources = new Set(models.map(m => m?.pricingSourceUrl));
      if (models.some(m => !m) || new Set(line.pricingSources).size !== sources.size ||
          line.pricingSources.some(url => !sources.has(url))) {
        issue(path, "Model or pricing reference is outside the recorded catalogue.");
      }
      if (detailed.baselineQualityCompliant !== meetsQualityRequirement(modelKey, line.taskType, line.qualityRequirement)) {
        issue([...path, "baselineQualityCompliant"], "Baseline quality does not match the recorded catalogue.");
      }
      for (const candidate of [detailed.selectedPlan, detailed.conditionalRouting]) {
        if (candidate?.strategies.length && candidate.segments.some(s => !meetsQualityRequirement(
          s.modelKey, line.taskType, s.role === "easy" && candidate.routing
            ? candidate.routing.easyQualityRequirement : line.qualityRequirement,
        ))) issue(path, "A recommended model fails its route quality requirement.");
        if (candidate?.segments.some(s => {
          const model = getModelByKey(s.modelKey);
          return model && s.mode === "batch" && (model.features.batch.status !== "supported" ||
            (s.cacheBasis !== "none" && (model.features.cacheAndBatch.status !== "supported" ||
              model.contextAndTimeConditions.nonStackingCacheBatch)));
        })) issue(path, "A planned batch and cache combination is unsupported.");
      }
    }
  });
});

export type PublicReport = z.infer<typeof publicReportSchema>;
export type CurrentPublicReport = Extract<PublicReport, { schemaVersion: typeof reportSchemaVersion }>;
