import { getExplicitMaxInputTokens, getModelByKey, getModelEligibility, resolvePricingBand } from "../catalogue/models";
import type { PricingResolution } from "../catalogue/pricing-conditions";
import type { PricingFeatureStatus, PricingRate, ProviderId, ReadonlyData } from "../catalogue/schemas";
import { snapshot } from "../catalogue/snapshot";
import { calculateRateCharge } from "./rates";
import { pricingOptionsSchema, workloadSchema, type Workload } from "./workload";

const chargeFields = ["inputCost", "outputCost", "cacheReadCost", "cacheWriteCost", "cacheStorageCost"] as const;
type ChargeField = typeof chargeFields[number];
type ResolvedBand = Extract<PricingResolution, { kind: "resolved" }>;
type InvalidInput = { kind: "invalid_input"; issues: { path: string[]; code: string; message: string }[] };
type PricingFailure = { kind: "unsupported_feature" | "unresolved_pricing"; reason: string; message: string };

export type BaselineCost = Readonly<{
  kind: "success";
  modelKey: Workload["modelKey"];
  modelDisplayName: string;
  providerId: ProviderId;
  providerName: string;
  pricingBand: ResolvedBand["band"];
  processingMode: Workload["processingMode"];
  taskType: Workload["taskType"];
  qualityRequirement: Workload["qualityRequirement"];
  monthlyRequests: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  monthlyOrdinaryInputTokens: number;
  monthlyCacheReadTokens: number;
  monthlyCacheWriteTokens: number;
  monthlyTotal: number;
  annualTotal: number;
  averageCostPerRequest: number | null;
  pricingSnapshotDate: string;
  sourceUrls: readonly string[];
  assumptions: readonly string[];
  warnings: readonly string[];
  currency: "USD";
} & Record<ChargeField, number>>;

export type BaselineCostResult = BaselineCost | InvalidInput | PricingFailure |
  { kind: "ineligible_model"; modelKey: Workload["modelKey"]; reason: string };

function invalid(path: string[], code: string, message: string): InvalidInput {
  return { kind: "invalid_input", issues: [{ path, code, message }] };
}

function checkFeature(feature: { status: PricingFeatureStatus; conditions: string }, reason: string): PricingFailure | undefined {
  if (feature.status === "supported") return;
  return {
    kind: feature.status === "unknown" ? "unresolved_pricing" : "unsupported_feature",
    reason,
    message: feature.conditions,
  };
}

/** Estimate one homogeneous workload from the validated snapshot without I/O or a wall clock. */
export function calculateBaselineCost(input: unknown, pricingOptions: unknown = {}): BaselineCostResult {
  const parsed = workloadSchema.safeParse(input);
  const options = pricingOptionsSchema.safeParse(pricingOptions);
  if (!parsed.success || !options.success) {
    const issues = [
      ...(parsed.error?.issues.map(issue => ({ ...issue, path: issue.path.map(String) })) ?? []),
      ...(options.error?.issues.map(issue => ({ ...issue, path: ["pricingOptions", ...issue.path.map(String)] })) ?? []),
    ].map(({ path, code, message }) => ({ path, code, message }));
    return { kind: "invalid_input", issues };
  }

  const workload = parsed.data;
  const { modelKey, processingMode, monthlyRequests, inputTokensPerRequest, outputTokensPerRequest, cache } = workload;
  const model = getModelByKey(modelKey);
  if (!model) return invalid(["modelKey"], "unknown_model", "Model key does not exist in the pricing snapshot");
  const eligibility = getModelEligibility(modelKey, options.data);
  if (!eligibility.eligible) return { kind: "ineligible_model", modelKey, reason: eligibility.reason };

  const read = cache?.readTokensPerRequest ?? 0;
  const write = cache?.writeTokensPerRequest ?? 0;
  const ordinary = inputTokensPerRequest - read - write;
  const monthlyCacheReadTokens = read * monthlyRequests;
  const monthlyCacheWriteTokens = write * monthlyRequests;
  const monthlyOrdinaryInputTokens = ordinary * monthlyRequests;
  const monthlyOutputTokens = outputTokensPerRequest * monthlyRequests;
  const storage = cache?.storage;
  const usesStorage = storage !== undefined && storage.storedTokens !== 0 && storage.billableHours !== 0;
  const usesCache = monthlyCacheReadTokens > 0 || monthlyCacheWriteTokens > 0 || usesStorage;
  const isBatch = processingMode === "batch";

  if (isBatch) {
    const failure = checkFeature(model.features.batch, "batch");
    if (failure) return failure;
    if (usesCache) {
      if (model.contextAndTimeConditions.nonStackingCacheBatch) {
        return { kind: "unsupported_feature", reason: "cache_and_batch", message: model.features.cacheAndBatch.conditions };
      }
      const combinedFailure = checkFeature(model.features.cacheAndBatch, "cache_and_batch");
      if (combinedFailure) return combinedFailure;
    }
  }
  if (usesCache) {
    const failure = checkFeature(model.features.caching, "caching");
    if (failure) return failure;
  }

  const resolved = resolvePricingBand(modelKey, {
    ...options.data,
    ...workload.schedule,
    inputTokens: inputTokensPerRequest,
    ordinaryInputTokens: ordinary,
    mode: processingMode,
    requireBaseRates: false,
  });
  if (resolved.kind === "unresolved") {
    return { kind: "unresolved_pricing", reason: resolved.reason, message: `Cannot select a snapshot pricing band (${resolved.reason})` };
  }

  const { band, rates } = resolved;
  const ttl = cache?.writeTtlMinutes;
  let writeRate: ReadonlyData<PricingRate> | undefined;
  if (monthlyCacheWriteTokens > 0 || ttl !== undefined) {
    const failure = checkFeature(model.features.cacheWrite, "cache_write");
    if (failure) return failure;
    if (model.providerId !== "openai" && model.providerId !== "anthropic") {
      return { kind: "unsupported_feature", reason: "cache_write_accounting", message: "Replacement pricing for cache-write tokens is unverified for this provider" };
    }
    if (ttl === undefined && rates.cacheWrite.length > 0) {
      return { kind: "unresolved_pricing", reason: "missing_cache_write_ttl", message: "Specify the TTL of separately billed cache writes" };
    }
    const ttlRate = rates.cacheWrite.find(entry => entry.ttlMinutes === ttl);
    if (ttl !== undefined && !ttlRate) {
      return invalid(["cache", "writeTtlMinutes"], "invalid_cache_write_ttl", "This TTL has no entry in the selected pricing mode and band");
    }
    writeRate = ttlRate?.rate ?? rates.cacheWriteUnspecifiedRate;
  }

  let tokenHours = 0;
  if (storage !== undefined) {
    if (storage.storedTokens === undefined || storage.billableHours === undefined) {
      return { kind: "unresolved_pricing", reason: "missing_storage_usage", message: "Explicit storage requires stored tokens and monthly billable hours" };
    }
    tokenHours = storage.storedTokens * storage.billableHours;
  }

  const { pricing } = snapshot;
  const usage = {
    inputCost: [monthlyOrdinaryInputTokens, rates.input],
    outputCost: [monthlyOutputTokens, rates.output],
    cacheReadCost: [monthlyCacheReadTokens, rates.cachedInput],
    cacheWriteCost: [monthlyCacheWriteTokens, writeRate],
    cacheStorageCost: [tokenHours, rates.cacheStorageUsdPerMillionTokenHour],
  } satisfies Record<ChargeField, [number, ReadonlyData<PricingRate> | undefined]>;
  const charges = { inputCost: 0, outputCost: 0, cacheReadCost: 0, cacheWriteCost: 0, cacheStorageCost: 0 };
  const appliedRateNotes = new Set<string>();
  for (const field of chargeFields) {
    const [quantity, rate] = usage[field];
    const charge = calculateRateCharge(quantity, rate, pricing.tokensPerRateUnit);
    if (charge.kind === "invalid_input") return invalid([field], "numeric_range", charge.message);
    if (charge.kind !== "success") return { ...charge, reason: field };
    charges[field] = charge.cost;
    if (quantity > 0 && rate?.status === "supported" && rate.origin === "derived_from_official_rule") {
      appliedRateNotes.add(rate.explanation);
    }
  }

  const monthlyTotal = Object.values(charges).reduce((total, charge) => total + charge, 0);
  const annualTotal = monthlyTotal * 12;
  if (!Number.isFinite(annualTotal)) return invalid(["monthlyRequests"], "numeric_range", "Monthly or annual cost exceeds the finite numeric range");

  const assumptions = [
    "Average token counts describe a homogeneous workload in one pricing band, not an exact invoice.",
    "Annual cost assumes 12 months at the same usage and rates.",
  ];
  if (resolved.assumption.kind === "conservative_peak") {
    assumptions.push(`Conservative peak pricing was explicitly allowed (${resolved.assumption.reason}).`);
  }
  if (usesCache && storage === undefined) assumptions.push("No explicitly billed cache storage was declared.");
  const warnings = [
    model.notes, band.notes, model.specificationNotes, model.effectiveDateExplanation, ...appliedRateNotes,
  ].filter(Boolean);
  if (model.availability === "preview") warnings.push("Preview model included by explicit opt-in.");
  if (model.availability === "active_legacy") warnings.push("This active legacy model remains eligible for your existing workload.");
  if (getExplicitMaxInputTokens(model) === null) warnings.push("A separate maximum input limit is unverified.");
  if (model.contextWindowTokens === null) warnings.push("The context limit is unverified.");
  if (model.maxOutputTokens === null) warnings.push("A separate maximum output limit is unverified.");
  if (usesCache) {
    warnings.push(model.features.caching.conditions, "Cache token counts describe realized usage. Prefix eligibility depends on the actual requests.");
  }
  if (monthlyCacheWriteTokens > 0) warnings.push(model.features.cacheWrite.conditions);
  if (usesCache && storage === undefined && rates.cacheStorageUsdPerMillionTokenHour.status === "unknown") {
    warnings.push(rates.cacheStorageUsdPerMillionTokenHour.explanation);
  }
  if (isBatch) warnings.push(model.features.batch.conditions);
  if (isBatch && usesCache) warnings.push(model.features.cacheAndBatch.conditions);
  if (model.announcedChanges.length > 0) warnings.push("Announced pricing changes are excluded from the snapshot rates.");

  const sourceUrls = [...new Set([
    model.pricingSourceUrl, model.modelDocumentationUrl, ...model.additionalSourceUrls,
    ...model.pricingEffectiveDates.map(entry => entry.sourceUrl),
    ...(usesCache && model.cachingSourceUrl ? [model.cachingSourceUrl] : []),
    ...(isBatch && model.batchSourceUrl ? [model.batchSourceUrl] : []),
  ])];

  return {
    kind: "success", modelKey, modelDisplayName: model.displayName, providerId: model.providerId,
    providerName: model.providerName, pricingBand: band, processingMode,
    taskType: workload.taskType, qualityRequirement: workload.qualityRequirement,
    monthlyRequests, inputTokensPerRequest, outputTokensPerRequest,
    monthlyInputTokens: inputTokensPerRequest * monthlyRequests, monthlyOutputTokens,
    monthlyOrdinaryInputTokens, monthlyCacheReadTokens, monthlyCacheWriteTokens,
    ...charges, monthlyTotal, annualTotal,
    averageCostPerRequest: monthlyRequests === 0 ? null : monthlyTotal / monthlyRequests,
    pricingSnapshotDate: pricing.asOf, sourceUrls, assumptions, warnings: [...new Set(warnings)],
    currency: pricing.currency,
  };
}
