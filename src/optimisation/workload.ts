import { z } from "zod";
import { getModelByKey } from "../catalogue/models";
import { getQualityAssessment, meetsQualityRequirement } from "../catalogue/quality";
import { snapshot } from "../catalogue/snapshot";
import { calculateBaselineCost, type Workload } from "../cost-engine";
import { alternatives, candidates, migrationWarnings, type Context } from "./models";
import { contract, evaluations, routingWarning, totals } from "./report";
import { search } from "./search";
import { allocate } from "./segments";
import {
  assumptionsSchema, DEFAULT_COMMITMENT_DISCOUNT, idSchema, ILLUSTRATIVE_EASY_PERCENT,
  optimisationWorkloadSchema, preferencesSchema, type InvalidInput, type OptimisationAssumptions,
  type OptimisationPreferences, type OptimisationWorkload, type OptimisedWorkload, type WorkloadOptimisationResult,
} from "./types";

export function invalid(error: z.ZodError): InvalidInput {
  return {
    kind: "invalid_input",
    issues: error.issues.map(({ code, path, message }) => ({ code, path: path.map(String), message })),
  };
}

const argsSchema = z.strictObject({
  workload: optimisationWorkloadSchema, preferences: preferencesSchema, assumptions: assumptionsSchema,
});

export function optimiseWorkload(
  workload: OptimisationWorkload, preferences?: OptimisationPreferences, assumptions?: OptimisationAssumptions,
): WorkloadOptimisationResult;
export function optimiseWorkload(raw: unknown, prefs: unknown = {}, supplied: unknown = {}): WorkloadOptimisationResult {
  const pricingSnapshotDate = snapshot.pricing.asOf;
  const parsed = argsSchema.safeParse({ workload: raw, preferences: prefs, assumptions: supplied });
  if (!parsed.success) {
    const id = z.object({ id: idSchema }).safeParse(raw).data?.id ?? null;
    return { ...invalid(parsed.error), id, pricingSnapshotDate };
  }
  const { workload, preferences, assumptions } = parsed.data;
  const { id, repeatedPrefixPercent, batchEligiblePercent, ...rest } = workload;
  const input: Workload = { ...rest, processingMode: rest.processingMode ?? "standard" };
  const { includePreview, missingSchedulePolicy } = preferences;
  const options = { includePreview, missingSchedulePolicy };
  const baseline = calculateBaselineCost(input, options);
  if (baseline.kind === "invalid_input") return { ...baseline, id, pricingSnapshotDate };
  if (baseline.kind !== "success") {
    const model = getModelByKey(input.modelKey);
    return {
      kind: "unresolved", id, workload, baseline, pricingSnapshotDate,
      reason: "Cannot price the current workload. " + (baseline.kind === "ineligible_model" ? baseline.reason : baseline.message),
      sourceUrls: model ? [model.pricingSourceUrl, model.modelDocumentationUrl, ...model.additionalSourceUrls] : [],
    };
  }

  const ctx: Context = {
    input, preferences, assumptions, baseline, options,
    prefix: allocate(input.inputTokensPerRequest, repeatedPrefixPercent),
    batchPercent: input.processingMode === "batch" ? 0 : batchEligiblePercent,
    easyPercent: assumptions.easyRequestPercent ?? ILLUSTRATIVE_EASY_PERCENT,
  };
  const { accepted, exclusions } = candidates(ctx);
  const comparisons = alternatives(accepted, baseline);
  const result = search(ctx, accepted);
  const { best, conditionalRouting } = result;
  const commitment = contract(ctx, best);
  const baselineQualityCompliant = meetsQualityRequirement(input.modelKey, input.taskType, input.qualityRequirement);
  const qualityEvidence: OptimisedWorkload["qualityEvidence"] = {
    [input.modelKey]: getQualityAssessment(input.modelKey, input.taskType),
  };
  for (const c of accepted) qualityEvidence[c.model.key] = c.quality;

  const warnings = new Set(baseline.warnings);
  if (!baselineQualityCompliant) warnings.add("The current model fails the selected task quality requirement. The baseline is an accounting reference only.");
  if (exclusions.some(e => e.modelKey === input.modelKey)) warnings.add("Current model excluded from eligible primary plans. See exclusions.");
  if (best.routing || conditionalRouting) warnings.add(routingWarning(ctx));
  const sourceUrls = new Set(baseline.sourceUrls);
  for (const { cost } of [...best.segments, ...(conditionalRouting?.segments ?? [])]) {
    for (const url of cost.sourceUrls) sourceUrls.add(url);
    for (const warning of [...cost.warnings, ...migrationWarnings(cost, baseline)]) warnings.add(warning);
  }
  const defaults: OptimisedWorkload["defaults"] = {};
  if (workload.processingMode === undefined) defaults.processingMode = "standard";
  if (!workload.cache) defaults.cache = "uncached";
  if (preferences.allowCrossProvider === undefined) defaults.allowCrossProvider = false;
  if (preferences.allowModelSwitch === undefined) defaults.allowModelSwitch = true;
  if (includePreview === undefined) defaults.includePreview = false;
  if (!missingSchedulePolicy) defaults.missingSchedulePolicy = "unresolved";
  if (assumptions.easyRequestPercent === undefined) defaults.illustrativeEasyPercent = ILLUSTRATIVE_EASY_PERCENT;
  if (assumptions.commitmentDiscount === undefined) defaults.commitmentDiscount = DEFAULT_COMMITMENT_DISCOUNT;
  return {
    kind: "success", id, workload, preferences, suppliedAssumptions: assumptions, defaults, baseline,
    pricingSnapshotDate, baselineQualityCompliant, selectedPlan: best, conditionalRouting, commitment,
    ...totals(baseline.monthlyTotal, best.monthlyCost, best.attribution),
    alternatives: comparisons, exclusions, qualityEvidence, sourceUrls: [...sourceUrls], warnings: [...warnings],
    alternativesReason: comparisons.length ? "Standard uncached prices at the supplied volume. These comparisons exclude plan optimisations."
      : "No other model passed the required quality, provider, capability, limit and pricing checks.",
    evaluations: evaluations(ctx, result, commitment),
  };
}
