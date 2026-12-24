import { z } from "zod";
import { snapshot } from "../catalogue/snapshot";
import { totals } from "./report";
import { zeroAttribution } from "./search";
import {
  assumptionsSchema, idSchema, preferencesSchema, type OperationalStrategy,
  type OptimisationAssumptions, type OptimisationPreferences, type OptimisationWorkload,
  type PortfolioOptimisationResult, type WorkloadOptimisationResult,
} from "./types";
import { invalid, optimiseWorkload } from "./workload";

export type PortfolioWorkload = OptimisationWorkload & { assumptions?: OptimisationAssumptions };

const portfolioSchema = z.strictObject({
  workloads: z.array(z.looseObject({ id: idSchema })).min(1),
  preferences: preferencesSchema, assumptions: assumptionsSchema,
}).superRefine(({ workloads }, ctx) => {
  const seen = new Set<string>();
  workloads.forEach(({ id }, index) => {
    if (seen.has(id)) ctx.addIssue({ code: "custom", path: ["workloads", index, "id"], message: "Duplicate workload ID." });
    seen.add(id);
  });
});

export function optimisePortfolio(
  workloads: readonly PortfolioWorkload[], preferences: OptimisationPreferences = {}, assumptions: OptimisationAssumptions = {},
): PortfolioOptimisationResult {
  const parsed = portfolioSchema.safeParse({ workloads, preferences, assumptions });
  if (!parsed.success) return invalid(parsed.error);
  const pricingSnapshotDate = snapshot.pricing.asOf;
  const results = workloads.map(({ assumptions: local, ...workload }) => {
    const override = assumptionsSchema.optional().safeParse(local);
    if (!override.success) return { ...invalid(override.error), id: workload.id.trim(), pricingSnapshotDate };
    return optimiseWorkload(workload, preferences, { ...assumptions, ...override.data });
  });
  const attribution = zeroAttribution();
  const unresolvedIds: string[] = [];
  let current = 0;
  let operational = 0;
  let conditionalCommitmentSavings = 0;
  for (const [index, result] of results.entries()) {
    if (result.kind !== "success") {
      unresolvedIds.push(parsed.data.workloads[index].id);
      continue;
    }
    current += result.currentMonthlyCost;
    operational += result.operationalMonthlyCost;
    conditionalCommitmentSavings += result.commitment.monthlySavings;
    for (const key of Object.keys(attribution) as OperationalStrategy[]) attribution[key] += result.attribution[key];
  }
  const summary = {
    ...totals(current, operational, attribution), conditionalCommitmentSavings,
    conditionalFinalMonthlyCost: operational - conditionalCommitmentSavings,
  };
  if (!Object.values(summary).every(v => typeof v !== "number" || Number.isFinite(v))) {
    return { kind: "invalid_input", issues: [{ path: ["workloads"], code: "numeric_range", message: "Portfolio exceeds numeric range." }] };
  }
  const common = { workloads: results, pricingSnapshotDate };
  if (!unresolvedIds.length) return { ...common, kind: "success", totals: summary };
  const allFailed = unresolvedIds.length === results.length;
  return { ...common, kind: allFailed ? "unresolved" : "partial", unresolvedIds, knownTotals: allFailed ? null : summary };
}

type DashboardInput = Pick<Extract<WorkloadOptimisationResult, { kind: "success" }>, "kind" | "monthlySavings">
  | WorkloadOptimisationResult | PortfolioOptimisationResult;

export function classifySavings(result: DashboardInput) {
  if (result.kind !== "success") return "incomplete";
  const savings = "totals" in result ? result.totals.monthlySavings : result.monthlySavings;
  if (!Number.isFinite(savings)) return "incomplete";
  // Match the USD display's nearest-cent, half-up rounding for positive
  // savings. Compare the half-cent boundaries directly to avoid scaling
  // large costs to unsafe integer cents.
  if (savings >= 1000.005) return "meterline_consultation";
  if (savings < 49.995) return "low_savings_price_alert";
  return "standard_report";
}
