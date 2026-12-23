import { z } from "zod";
import { snapshot } from "@/catalogue/snapshot";
import { getModelByKey } from "@/catalogue/models";
import { modelKeySchema, taskTypeSchema } from "@/catalogue/schemas";
import { qualityRequirementSchema } from "@/catalogue/quality";
import { MAX_WORKLOADS } from "@/calculator/draft";
import type { PortfolioOptimisationResult } from "@/optimisation/types";

export const reportSchemaVersion = 1;
const amount = z.number();
const totals = {
  currentMonthlyCost: amount, currentAnnualCost: amount,
  operationalMonthlyCost: amount, operationalAnnualCost: amount,
  monthlySavings: amount, annualSavings: amount, savingsPercentage: amount.nullable(),
  attribution: z.strictObject({ modelSwitch: amount, routing: amount, caching: amount, batching: amount }),
};
const plan = z.strictObject({
  monthlyCost: amount,
  strategies: z.array(z.enum(["modelSwitch", "routing", "caching", "batching"])).max(4),
  segments: z.array(z.strictObject({
    modelKey: modelKeySchema, role: z.enum(["single", "complex", "easy"]),
    mode: z.enum(["standard", "batch"]), cacheBasis: z.enum(["none", "existing", "projected"]),
  })).min(1).max(4),
});
const workload = z.strictObject({
  label: z.string().regex(/^Workload (?:[1-9]|1[0-9]|20)$/),
  modelKey: modelKeySchema, taskType: taskTypeSchema, qualityRequirement: qualityRequirementSchema,
  totals: z.strictObject(totals),
  selectedPlan: plan,
  conditionalRouting: plan.nullable(),
  commitment: z.strictObject({
    status: z.enum(["conditional", "ineligible"]),
    discount: z.number().min(0).max(1), monthlySavings: amount, finalMonthlyCost: amount,
  }),
  alternatives: z.array(z.strictObject({
    modelKey: modelKeySchema, standardMonthlyCost: amount, monthlySavings: amount,
  })).max(3),
  pricingSources: z.array(z.url({ protocol: /^https$/ })).max(30),
});

export const publicReportSchema = z.strictObject({
  schemaVersion: z.literal(reportSchemaVersion),
  catalogueAsOf: z.iso.date(),
  catalogueVerifiedAt: z.iso.date(),
  currency: z.literal("USD"),
  totals: z.strictObject({ ...totals, conditionalCommitmentSavings: amount, conditionalFinalMonthlyCost: amount }),
  workloads: z.array(workload).min(1).max(MAX_WORKLOADS),
});

export type PublicReport = z.infer<typeof publicReportSchema>;

function projectTotals(value: Pick<PublicReport["totals"], keyof typeof totals>) {
  const { currentMonthlyCost, currentAnnualCost, operationalMonthlyCost, operationalAnnualCost,
    monthlySavings, annualSavings, savingsPercentage, attribution } = value;
  const { modelSwitch, routing, caching, batching } = attribution;
  return { currentMonthlyCost, currentAnnualCost, operationalMonthlyCost, operationalAnnualCost,
    monthlySavings, annualSavings, savingsPercentage, attribution: { modelSwitch, routing, caching, batching } };
}

export function projectPublicReport(result: Extract<PortfolioOptimisationResult, { kind: "success" }>): PublicReport {
  return publicReportSchema.parse({
    schemaVersion: reportSchemaVersion, catalogueAsOf: result.pricingSnapshotDate,
    catalogueVerifiedAt: snapshot.pricing.verifiedAt, currency: "USD",
    totals: {
      ...projectTotals(result.totals),
      conditionalCommitmentSavings: result.totals.conditionalCommitmentSavings,
      conditionalFinalMonthlyCost: result.totals.conditionalFinalMonthlyCost,
    },
    workloads: result.workloads.map((line, index) => {
      if (line.kind !== "success") throw new Error("Incomplete workload");
      const { modelKey, taskType, qualityRequirement } = line.workload;
      const { status, discount, monthlySavings, finalMonthlyCost } = line.commitment;
      const selectedPlan = line.selectedPlan;
      const sourceModels = [modelKey, ...selectedPlan.segments.map(segment => segment.cost.modelKey),
        ...(line.conditionalRouting?.segments ?? []).map(segment => segment.cost.modelKey),
        ...line.alternatives.map(alternative => alternative.modelKey)];
      const pricingSources = new Set<string>();
      for (const key of sourceModels) {
        const model = getModelByKey(key);
        if (model) pricingSources.add(model.pricingSourceUrl);
      }
      const project = ({ monthlyCost, strategies, segments }: typeof line.selectedPlan) => ({
        monthlyCost, strategies,
        segments: segments.map(({ cost, role, cacheBasis }) => ({
          modelKey: cost.modelKey, mode: cost.processingMode, role, cacheBasis,
        })),
      });
      return {
        label: `Workload ${index + 1}`, modelKey, taskType, qualityRequirement,
        totals: projectTotals(line), selectedPlan: project(selectedPlan),
        conditionalRouting: line.conditionalRouting && project(line.conditionalRouting),
        commitment: { status, discount, monthlySavings, finalMonthlyCost },
        alternatives: line.alternatives.map(({ modelKey, standardMonthlyCost, monthlySavings }) => ({
          modelKey, standardMonthlyCost, monthlySavings,
        })),
        pricingSources: [...pricingSources],
      };
    }),
  });
}
