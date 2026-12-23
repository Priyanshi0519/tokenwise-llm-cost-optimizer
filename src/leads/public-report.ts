import { snapshot } from "@/catalogue/snapshot";
import { getModelByKey } from "@/catalogue/models";
import type { PortfolioOptimisationResult } from "@/optimisation/types";
import { publicReportSchema, reportSchemaVersion, type reportTotalFields, type PublicReport } from "./public-report-schema";

export { publicReportSchema, reportSchemaVersion, type PublicReport } from "./public-report-schema";

function projectTotals(value: Pick<PublicReport["totals"], keyof typeof reportTotalFields>) {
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
