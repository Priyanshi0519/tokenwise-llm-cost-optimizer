import type { BaselineCostResult } from "./baseline";

export type CostComparison =
  | {
    kind: "success";
    monthlySavings: number;
    annualSavings: number;
    savingsPercentage: number | null;
    /** Alternative minus baseline, in monthly currency units. */
    monthlyCostDifference: number;
  }
  | { kind: "incompatible"; reason: "unsuccessful_estimate" | "different_workload_basis" | "numeric_range" };

/** Compare prices for the same volume and task. This does not establish quality equivalence. */
export function compareCosts(baseline: BaselineCostResult, alternative: BaselineCostResult): CostComparison {
  if (baseline.kind !== "success" || alternative.kind !== "success") {
    return { kind: "incompatible", reason: "unsuccessful_estimate" };
  }
  const basis = [
    "currency", "pricingSnapshotDate", "monthlyRequests", "inputTokensPerRequest",
    "outputTokensPerRequest", "taskType", "qualityRequirement",
  ] as const;
  if (basis.some(field => baseline[field] !== alternative[field])) {
    return { kind: "incompatible", reason: "different_workload_basis" };
  }
  const monthlySavings = baseline.monthlyTotal - alternative.monthlyTotal;
  const annualSavings = baseline.annualTotal - alternative.annualTotal;
  const savingsPercentage = baseline.monthlyTotal === 0 ? null : (monthlySavings / baseline.monthlyTotal) * 100;
  if (savingsPercentage !== null && !Number.isFinite(savingsPercentage)) {
    return { kind: "incompatible", reason: "numeric_range" };
  }
  return { kind: "success", monthlySavings, annualSavings, savingsPercentage, monthlyCostDifference: alternative.monthlyTotal - baseline.monthlyTotal };
}
