import { blocked, usesCache } from "./segments";
import type { Context } from "./models";
import type { SearchResult } from "./search";
import {
  DEFAULT_COMMITMENT_DISCOUNT, type CommitmentScenario, type OperationalStrategy,
  type OperationalTotals, type OptimisationRecommendation, type StrategyEvaluation, type SavingsAttribution,
} from "./types";

export function totals(current: number, operational: number, attribution: SavingsAttribution): OperationalTotals {
  const monthlySavings = current - operational;
  return {
    currentMonthlyCost: current, currentAnnualCost: current * 12,
    operationalMonthlyCost: operational, operationalAnnualCost: operational * 12,
    monthlySavings, annualSavings: monthlySavings * 12,
    savingsPercentage: current === 0 ? null : monthlySavings / current * 100, attribution,
  };
}

export function contract(ctx: Context, plan: OptimisationRecommendation): CommitmentScenario {
  const { assumptions: a, baseline } = ctx;
  const discount = a.commitmentDiscount ?? DEFAULT_COMMITMENT_DISCOUNT;
  const excluded = new Set<string>();
  let eligibleMonthlySpend = 0;
  for (const { cost } of plan.segments) {
    if (a.commitmentEligible === false) continue;
    if (cost.processingMode === "batch" && !a.stacksWithBatch) {
      excluded.add("Batch requires explicit stacking permission.");
      continue;
    }
    if (usesCache(cost) && !a.stacksWithCache) {
      excluded.add("Cached traffic requires explicit stacking permission.");
      continue;
    }
    eligibleMonthlySpend += cost.monthlyTotal - cost.cacheStorageCost;
  }
  const monthlySavings = eligibleMonthlySpend * discount;
  const finalMonthlyCost = plan.monthlyCost - monthlySavings;
  return {
    status: a.commitmentEligible === false ? "ineligible" : "conditional",
    discount, eligibleMonthlySpend, excludedMonthlySpend: plan.monthlyCost - eligibleMonthlySpend,
    monthlySavings, finalMonthlyCost, totalMonthlySavings: baseline.monthlyTotal - finalMonthlyCost,
    reason: [
      a.commitmentEligible === false ? "Commitment eligibility denied."
        : a.commitmentEligible ? "Eligibility supplied. Confirm terms for each selected provider."
        : "Eligibility unknown. This scenario assumes each provider accepts the proposed terms.",
      ...excluded,
      "Hypothetical negotiated discount on residual token charges only. Review minimum spend, contract duration, underutilisation and vendor lock-in.",
    ].join(" "),
  };
}

export function routingWarning(ctx: Context) {
  return "Validate routing accuracy, latency and per-route token counts on representative requests. " +
    (ctx.assumptions.monthlyRoutingOverhead === undefined ? "Router overhead is excluded."
      : `Monthly router overhead includes USD ${ctx.assumptions.monthlyRoutingOverhead}.`);
}

export function evaluations(ctx: Context, result: SearchResult, commitment: CommitmentScenario): StrategyEvaluation[] {
  const { best, standalone, conditionalRouting } = result;
  const { baseline, preferences, prefix, assumptions } = ctx;
  const route = best.routing ?? conditionalRouting?.routing;
  const projected = (best.strategies.includes("caching") ? best : standalone.caching)?.segments
    .filter(s => s.cacheBasis === "projected");
  const cacheDetails = projected?.map(({ cost: c, cache }) => {
    const rates = c.pricingBand[c.processingMode];
    const write = rates.cacheWrite.find(w => w.ttlMinutes === cache?.writeTtlMinutes);
    const writeRate = write ? ` at USD ${write.rate.value} per million with a ${write.ttlMinutes}-minute TTL` : "";
    return `${c.modelDisplayName} (${c.processingMode}) projects ${c.monthlyCacheReadTokens} reads at USD ${rates.cachedInput.value} per million tokens, ${c.monthlyCacheWriteTokens} write tokens${writeRate} and USD ${c.cacheStorageCost} storage monthly.`;
  }).join(" ");
  const batch = best.segments.filter(s => s.cost.processingMode === "batch");
  const selectedReasons = {
    modelSwitch: `Use ${best.segments[0].cost.modelDisplayName} as the primary model. Its task evidence meets the required tier.`,
    routing: route ? `Route ${route.easyRequests} easy requests to ${route.easyModelKey} and ${route.complexRequests} complex requests to ${route.complexModelKey}.` : "",
    caching: cacheDetails || "Release the prior cache allocation on traffic moving to uncached batch rates.",
    batching: `Process ${batch.reduce((n, s) => n + s.cost.monthlyRequests, 0)} requests asynchronously at the selected batch rates. Check each provider's completion window.`,
  };
  const rejected = {
    modelSwitch: blocked(preferences.allowModelSwitch === false ? "Primary model changes disabled." : "No eligible alternative primary model."),
    routing: blocked(result.routingReason), caching: result.cacheReason, batching: result.batchReason,
  };
  const strategies: OperationalStrategy[] = ["modelSwitch", "routing", "caching", "batching"];
  const rows = strategies.map((strategy): StrategyEvaluation => {
    const selected = best.strategies.includes(strategy);
    const separate = standalone[strategy];
    const available = selected || !!separate || (strategy === "routing" && result.hasRoute);
    const conditional = strategy === "routing" && !!conditionalRouting;
    const needsInfo = rejected[strategy].needsInformation;
    let reason = rejected[strategy].reason;
    if (selected) reason = selectedReasons[strategy];
    else if (strategy !== "routing" && separate) {
      reason = separate.monthlyCost >= baseline.monthlyTotal
        ? "This change alone does not reduce the current cost."
        : "Another configuration costs less or wins the tie.";
    }
    if (strategy === "routing") reason += " " + routingWarning(ctx);
    if (strategy === "caching") {
      reason = `${prefix} potentially reusable tokens per request. ${reason}`;
      if (assumptions.cacheHitRate !== undefined) reason += ` Supplied hit rate is ${assumptions.cacheHitRate * 100}%.`;
      if (cacheDetails && !selected) reason += " " + cacheDetails;
    }
    return {
      strategy, selected, reason,
      eligibility: available ? "eligible" : needsInfo ? "needs_information" : "ineligible",
      confidence: conditional ? "conditional" : available ? "estimated" : "unavailable",
      ...(separate && { standalone: {
        monthlyCost: separate.monthlyCost, monthlySavings: baseline.monthlyTotal - separate.monthlyCost,
        segments: separate.segments,
      } }),
    };
  });
  rows.push({
    strategy: "commitment", selected: false, reason: commitment.reason,
    eligibility: commitment.status === "ineligible" ? "ineligible"
      : assumptions.commitmentEligible && commitment.eligibleMonthlySpend > 0 ? "eligible" : "needs_information",
    confidence: commitment.status === "conditional" ? "conditional" : "unavailable",
  });
  return rows;
}
