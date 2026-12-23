import { hasBaseRates } from "../catalogue/pricing-conditions";
import { calculateBaselineCost, type BaselineCost, type Workload } from "../cost-engine";
import type { Candidate, Context, Model } from "./models";
import type { CostSegment } from "./types";

type Cache = NonNullable<Workload["cache"]>;
type Role = CostSegment["role"];
type CacheChoice = Pick<CostSegment, "cache" | "cacheBasis">;
const uncached: CacheChoice = { cacheBasis: "none" };

export function allocate(count: number, percent: number) {
  if (percent === 100) return count;
  if (percent === 0 || count === 0) return 0;
  // Multiply the decimal share exactly before flooring so large safe counts
  // never give a route or batch more whole requests than the supplied share.
  const [coefficient, exponent = "0"] = String(percent).split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const decimalPlaces = fraction.length + 2 - Number(exponent);
  return Number(BigInt(count) * BigInt(whole + fraction) / (BigInt(10) ** BigInt(decimalPlaces)));
}

export function usesCache(cost: BaselineCost) {
  return cost.monthlyCacheReadTokens > 0 || cost.monthlyCacheWriteTokens > 0 || cost.cacheStorageCost > 0;
}

export interface Blocker {
  reason: string;
  needsInformation: boolean;
}

export function blocked(reason: string, needsInformation = false): Blocker {
  return { reason, needsInformation };
}

function projectCache(ctx: Context, model: Model): Cache | Blocker {
  const { prefix, assumptions: a } = ctx;
  const { caching, cacheWrite } = model.features;
  if (!prefix) return blocked("No reusable prefix tokens.");
  if (caching.status !== "supported") return blocked(`Caching is ${caching.status}. ${caching.conditions}`, caching.status === "unknown");
  const minimum = model.minimumCacheablePrefixTokens;
  if (minimum === null) return blocked("The minimum cacheable prefix is unknown.", true);
  if (prefix < minimum) return blocked(`The prefix falls below the ${minimum}-token minimum.`);
  // The Mistral snapshot specifies whole blocks of the recorded minimum size.
  const reusable = model.providerId === "mistral" ? Math.floor(prefix / minimum) * minimum : prefix;
  const window = model.contextAndTimeConditions.implicitCacheRecomputeTokens;
  let readable = reusable;
  if (window !== undefined) {
    const freshInput = ctx.input.inputTokensPerRequest - reusable;
    // Short follow-ups reprocess the prior turn's tail as well as fresh input.
    // Independent requests only need to leave the current trailing window unread.
    readable = a.geminiCachePattern !== "independent" && freshInput < window
      ? Math.max(0, reusable - window)
      : Math.min(reusable, Math.max(0, ctx.input.inputTokensPerRequest - window));
  }
  if (cacheWrite.status === "unknown") return blocked("Cache write pricing is unknown.", true);
  if (a.cacheHitRate === undefined) return blocked("Supply a cache hit rate for matching prefixes.", true);
  const readTokensPerRequest = Math.floor(readable * a.cacheHitRate);
  if (!readTokensPerRequest) return blocked("No expected cache reads after rounding.");
  const cache: Cache = { readTokensPerRequest, storage: a.cacheStorage };
  if (a.cacheStorage && a.cacheStorage.storedTokens < reusable) return blocked("Storage must cover the reusable prefix.", true);
  if (cacheWrite.status === "supported") {
    if (!a.cacheWriteRate || !a.cacheWriteTtlMinutes) return blocked("Supply a positive cache write frequency and a documented TTL.", true);
    cache.writeTokensPerRequest = Math.ceil(reusable * a.cacheWriteRate);
    cache.writeTtlMinutes = a.cacheWriteTtlMinutes;
    if (cache.writeTokensPerRequest + readTokensPerRequest > reusable) return blocked("Rounded writes and reads exceed the reusable prefix.", true);
  }
  return cache;
}

export function segment(cost: BaselineCost, role: Role, choice: CacheChoice, routingOverhead = 0): CostSegment {
  return { role, cost, ...choice, routingOverhead, monthlyCost: cost.monthlyTotal + routingOverhead };
}

export interface Leg {
  candidate: Candidate;
  requests: number;
  segments: CostSegment[];
  referenceCost: number;
  beforeBatchCost: number;
  cacheChanged: boolean;
  batchChanged: boolean;
}

// Reprice fixed traffic partitions before and after each change. Storage belongs to
// the model cache once per month, even when two service modes share it.
export function priceLegs(ctx: Context, candidate: Candidate, role: Role, requests: number) {
  const { input, baseline, assumptions, options } = ctx;
  const current = candidate.model.key === input.modelKey;
  const initialMode = candidate.reference.processingMode;
  const initial: CacheChoice = current && usesCache(baseline)
    ? { cacheBasis: "existing", cache: input.cache } : uncached;
  const overhead = role === "easy" ? assumptions.monthlyRoutingOverhead ?? 0 : 0;
  const qualityRequirement = role === "easy" && assumptions.easyQualityRequirement
    ? assumptions.easyQualityRequirement : input.qualityRequirement;
  let cacheReason = blocked("No traffic to cache.");
  let batchReason = blocked("No traffic to batch.");
  const legs: Leg[] = [];

  function price(count: number, mode: Workload["processingMode"], choice: CacheChoice) {
    const result = calculateBaselineCost({
      ...input, qualityRequirement, modelKey: candidate.model.key, monthlyRequests: count,
      processingMode: mode, cache: choice.cache,
    }, options);
    if (result.kind === "success") {
      if (mode === "batch" && !hasBaseRates(result.pricingBand.batch)) {
        batchReason = blocked("Batch input or output pricing is unavailable.", true);
        return;
      }
      return result;
    }
    const reason = result.kind === "invalid_input" ? result.issues.map(i => i.message).join(" ")
      : result.kind === "ineligible_model" ? result.reason : `${result.kind} (${result.reason}). ${result.message}`;
    const issue = blocked(reason, result.kind === "unresolved_pricing" || result.kind === "invalid_input");
    if (choice.cache && (mode === initialMode || choice.cacheBasis === "projected")) cacheReason = issue;
    if (mode === "batch") batchReason = issue;
  }

  const reference = role === "single" ? candidate.reference : price(requests, initialMode, initial);
  const projected = projectCache(ctx, candidate.model);
  const choices = [initial];
  if ("reason" in projected) cacheReason = projected;
  else if (initial.cache?.storage && !projected.storage) cacheReason = blocked("Specify the replacement cache storage lifecycle.", true);
  else choices.push({ cacheBasis: "projected", cache: projected });

  const batchCount = initialMode === "batch" ? 0 : allocate(requests, ctx.batchPercent);
  if (!batchCount) batchReason = blocked(initialMode === "batch" ? "Already fully batched." : "No whole requests eligible for batch.");
  if (!reference || !requests) return { legs, cacheReason, batchReason };
  const referenceCost = reference.monthlyTotal + overhead;

  function add(standard: number, first: CacheChoice, batch: number, second: CacheChoice) {
    const segments: CostSegment[] = [];
    let beforeBatchCost = 0;
    let cacheChanged = false;
    const parts = [
      [standard, initialMode, first], [batch, "batch", second],
    ] as const;
    for (const [count, mode, choice] of parts) {
      if (!count) continue;
      const applied = segments.length && choice.cache?.storage
        ? { ...choice, cache: { ...choice.cache, storage: undefined } } : choice;
      const priced = price(count, mode, applied);
      if (!priced) return;
      const before = mode === initialMode ? priced : price(count, initialMode, applied);
      if (!before) return;
      beforeBatchCost += before.monthlyTotal;
      cacheChanged ||= choice.cacheBasis !== initial.cacheBasis;
      segments.push(segment(priced, role, applied, segments.length ? 0 : overhead));
    }
    const monthlyCost = segments.reduce((sum, s) => sum + s.monthlyCost, 0);
    if (!Number.isFinite(monthlyCost * 12)) return;
    legs.push({
      candidate, requests, segments, referenceCost,
      beforeBatchCost: cacheChanged ? beforeBatchCost + overhead : referenceCost,
      cacheChanged, batchChanged: batch > 0,
    });
  }

  for (const choice of choices) {
    add(requests, choice, 0, uncached);
    if (!batchCount) continue;
    add(requests - batchCount, choice, batchCount, choice);
    // A non-stacking provider can still cache the synchronous partition.
    if (choice.cache && (!choice.cache.storage || batchCount < requests)) {
      add(requests - batchCount, choice, batchCount, uncached);
    }
  }
  return { legs, cacheReason, batchReason };
}
