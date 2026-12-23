import type { Candidate, Context } from "./models";
import { allocate, blocked, priceLegs, segment, usesCache, type Leg } from "./segments";
import type { OperationalStrategy, OptimisationRecommendation, SavingsAttribution } from "./types";

export function zeroAttribution(): SavingsAttribution {
  return { modelSwitch: 0, routing: 0, caching: 0, batching: 0 };
}

function unchanged({ baseline, input }: Context): OptimisationRecommendation {
  return {
    segments: [segment(baseline, "single", {
      cache: input.cache, cacheBasis: usesCache(baseline) ? "existing" : "none",
    })],
    monthlyCost: baseline.monthlyTotal, annualCost: baseline.annualTotal,
    strategies: [], routing: null, attribution: zeroAttribution(),
    reason: "Keep the baseline. No eligible plan reduced cost under the supplied constraints.",
  };
}

function plan(ctx: Context, primary: Leg, easy?: Leg): OptimisationRecommendation {
  const { baseline, assumptions } = ctx;
  const switched = primary.candidate.model.key !== baseline.modelKey;
  const legs = easy ? [primary, easy] : [primary];
  const segments = legs.flatMap(l => l.segments);
  const monthlyCost = segments.reduce((sum, s) => sum + s.monthlyCost, 0);
  const strategies: OperationalStrategy[] = [];
  if (switched) strategies.push("modelSwitch");
  if (easy) strategies.push("routing");
  if (legs.some(l => l.cacheChanged)) strategies.push("caching");
  if (legs.some(l => l.batchChanged)) strategies.push("batching");

  const afterSwitch = primary.candidate.reference.monthlyTotal;
  const afterRouting = easy ? primary.referenceCost + easy.referenceCost : afterSwitch;
  const afterCache = strategies.includes("batching")
    ? legs.reduce((sum, leg) => sum + leg.beforeBatchCost, 0) : monthlyCost;
  return {
    segments, monthlyCost, annualCost: monthlyCost * 12, strategies,
    routing: easy ? {
      complexModelKey: primary.candidate.model.key, complexRequests: primary.requests,
      easyModelKey: easy.candidate.model.key, easyRequests: easy.requests,
      easyRequestPercent: ctx.easyPercent, illustrative: assumptions.easyRequestPercent === undefined,
      monthlyOverhead: assumptions.monthlyRoutingOverhead ?? 0,
    } : null,
    attribution: {
      modelSwitch: baseline.monthlyTotal - afterSwitch,
      routing: afterSwitch - afterRouting,
      caching: afterRouting - afterCache,
      batching: afterCache - monthlyCost,
    },
    reason: "Lowest estimated monthly cost among the eligible configurations evaluated.",
  };
}

// Preserve the first plan for numerical ties, starting with the actual baseline.
function cheaper(next: OptimisationRecommendation, best?: OptimisationRecommendation) {
  return !best || best.monthlyCost - next.monthlyCost > 1e-12 * best.monthlyCost;
}

const ranks = { Frontier: 3, Standard: 2, Basic: 1, Unverified: 0 };

export function search(ctx: Context, pool: Candidate[]) {
  const { input, preferences, assumptions } = ctx;
  const main = pool.filter(c => c.main && (c.model.key === input.modelKey || preferences.allowModelSwitch !== false));
  const standalone: Partial<Record<OperationalStrategy, OptimisationRecommendation>> = {};
  let best = unchanged(ctx);
  const routes: { best?: OptimisationRecommendation } = {};
  let cacheReason = blocked("Current model failed eligibility checks.");
  let batchReason = cacheReason;

  function consider(candidate: OptimisationRecommendation) {
    if (!Number.isFinite(candidate.annualCost)) return;
    if (candidate.strategies.length === 1) {
      const strategy = candidate.strategies[0];
      if (cheaper(candidate, standalone[strategy])) standalone[strategy] = candidate;
    }
    if (candidate.routing) {
      if (cheaper(candidate, routes.best)) routes.best = candidate;
      if (candidate.routing.illustrative) return;
    }
    if (cheaper(candidate, best)) best = candidate;
  }

  for (const candidate of main) {
    const result = priceLegs(ctx, candidate, "single", input.monthlyRequests);
    if (candidate.model.key === input.modelKey) {
      cacheReason = result.cacheReason;
      batchReason = result.batchReason;
    }
    for (const leg of result.legs) consider(plan(ctx, leg));
  }

  const easyCount = allocate(input.monthlyRequests, ctx.easyPercent);
  const complexCount = input.monthlyRequests - easyCount;
  if (easyCount && complexCount) {
    // Each side is priced independently once per model, then paired on fixed volumes.
    const easyLegs = pool.filter(c => c.easy).flatMap(c => priceLegs(ctx, c, "easy", easyCount).legs);
    for (const candidate of main) {
      const complexLegs = priceLegs(ctx, candidate, "complex", complexCount).legs;
      for (const easy of easyLegs) {
        if (easy.candidate.standard.monthlyTotal >= candidate.standard.monthlyTotal ||
            ranks[easy.candidate.quality.tier] > ranks[candidate.quality.tier]) continue;
        for (const complex of complexLegs) consider(plan(ctx, complex, easy));
      }
    }
  }
  const routed = routes.best;
  const conditionalRouting = assumptions.easyRequestPercent === undefined && routed
    ? { ...routed, reason: "Illustrative split only. Measure the easy share and evaluate router errors before use." }
    : null;
  if (!best.strategies.length && !main.length) {
    best.reason = input.qualityRequirement === "must_stay_frontier"
      ? "No qualifying Frontier model is available for this task under the selected constraints. The current cost is retained as a baseline."
      : "No eligible primary model. The baseline is retained for accounting only.";
  }
  return {
    best, standalone, conditionalRouting, cacheReason, batchReason,
    routingReason: !easyCount || !complexCount ? "Both routes need at least one request."
      : !routed ? "No eligible cheaper easy route with a compatible quality tier."
      : assumptions.easyRequestPercent === undefined ? `The ${ctx.easyPercent}% easy share is illustrative and excluded from operational savings.`
      : "Routing did not beat the selected configuration after overhead.",
    hasRoute: !!routed,
  };
}

export type SearchResult = ReturnType<typeof search>;
