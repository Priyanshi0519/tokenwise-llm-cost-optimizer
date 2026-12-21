import type { ModelSpecification, PricingBand, PricingMode, PricingRate, ReadonlyData } from "./schemas";

type Band = ReadonlyData<PricingBand>;
type Model = ReadonlyData<ModelSpecification>;

export function getActivePricingBands(bands: readonly Band[], snapshotDate: string) {
  return bands.filter(({ effectiveFrom, effectiveUntil }) =>
    (effectiveFrom === null || effectiveFrom <= snapshotDate) &&
    (effectiveUntil === null || snapshotDate < effectiveUntil),
  );
}

export function hasBaseRates(mode: ReadonlyData<PricingMode>): boolean {
  return mode.input.status === "supported" && mode.output.status === "supported";
}

export interface PricingRequest {
  /** Input used by the pricing threshold. For the supplied bands, include cached reads and writes. */
  inputTokens?: number;
  /** Input excluding cache reads and writes, for a band that excludes those categories. */
  ordinaryInputTokens?: number;
  /** Request instant used for UTC schedule matching. */
  scheduledAt?: Date;
  /** Caller-verified Chinese public holiday status for this request instant. */
  isChinesePublicHoliday?: boolean;
  missingSchedulePolicy?: "unresolved" | "assume_peak";
  includePreview?: boolean;
  mode?: "standard" | "batch";
  useCachedInput?: boolean;
  /** Disable the base-rate check when the caller validates rates against actual usage. */
  requireBaseRates?: boolean;
}

type ScheduleGap = "missing_schedule" | "missing_holiday_status";
type Assumption =
  | { kind: "none" }
  | { kind: "conservative_peak"; reason: ScheduleGap };
type UnresolvedReason = ScheduleGap | "invalid_schedule" | "invalid_holiday_status" |
  "missing_input_tokens" | "invalid_input_tokens" | "no_matching_band" | "ambiguous_bands" |
  "unknown_model" | "preview_excluded" | "no_public_standard_pricing" | "unavailable_mode" | "unavailable_cached_input";
export type PricingResolution =
  | { kind: "resolved"; band: Band; mode: "standard" | "batch"; rates: ReadonlyData<PricingMode>; assumption: Assumption }
  | { kind: "unresolved"; reason: UnresolvedReason };

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function resolveTimeCondition(
  condition: Extract<Band["condition"], { kind: "time_window" }>,
  request: PricingRequest,
): boolean | ScheduleGap | "invalid_schedule" | "invalid_holiday_status" {
  const instant = request.scheduledAt;
  if (instant === undefined) return "missing_schedule";
  if (!Number.isFinite(instant.getTime())) return "invalid_schedule";

  const weekday = weekdays[instant.getUTCDay()];
  const utcTime = instant.toISOString().slice(11, 16);
  const isPeakWindow = condition.weekdays.includes(weekday) &&
    condition.peakIntervals.some(({ start, end }) => start <= utcTime && utcTime < end);

  if (isPeakWindow && condition.excludeChinesePublicHolidays) {
    if (request.isChinesePublicHoliday === undefined) return "missing_holiday_status";
    if (typeof request.isChinesePublicHoliday !== "boolean") return "invalid_holiday_status";
  }
  return isPeakWindow && (!condition.excludeChinesePublicHolidays || !request.isChinesePublicHoliday);
}

/** Resolve rates from validated model data and the supplied snapshot date. */
export function resolveModelPricingBand(model: Model, snapshotDate: string, request: PricingRequest = {}): PricingResolution {
  const mode = request.mode ?? "standard";
  if (model.availability === "enterprise_contact_sales" || !model.standardPricingAvailable) {
    return { kind: "unresolved", reason: "no_public_standard_pricing" };
  }
  if (model.availability === "preview" && !request.includePreview) {
    return { kind: "unresolved", reason: "preview_excluded" };
  }
  const matches: { band: Band; assumption: Assumption }[] = [];
  for (const band of getActivePricingBands(model.pricingBands, snapshotDate)) {
    const condition = band.condition;
    if (condition.kind === "input_tokens") {
      const count = condition.includesCachedAndWrites ? request.inputTokens : request.ordinaryInputTokens;
      if (count === undefined) return { kind: "unresolved", reason: "missing_input_tokens" };
      if (!Number.isSafeInteger(count) || count < 0) return { kind: "unresolved", reason: "invalid_input_tokens" };
      const matchesThreshold = condition.operator === "lte" ? count <= condition.thresholdTokens : count > condition.thresholdTokens;
      if (!matchesThreshold) continue;
    }
    if (condition.kind === "time_window") {
      const peak = resolveTimeCondition(condition, request);
      if (peak === "missing_schedule" || peak === "missing_holiday_status") {
        if (request.missingSchedulePolicy !== "assume_peak") return { kind: "unresolved", reason: peak };
        if (condition.match === "peak") {
          matches.push({ band, assumption: { kind: "conservative_peak", reason: peak } });
        }
        continue;
      }
      if (typeof peak !== "boolean") return { kind: "unresolved", reason: peak };
      if (peak !== (condition.match === "peak")) continue;
    }
    matches.push({ band, assumption: { kind: "none" } });
  }

  if (matches.length === 0) return { kind: "unresolved", reason: "no_matching_band" };
  if (matches.length > 1) return { kind: "unresolved", reason: "ambiguous_bands" };
  const { band, assumption } = matches[0];
  const rates = band[mode];
  if ((request.requireBaseRates !== false && !hasBaseRates(rates)) ||
      (mode === "batch" && model.features.batch.status !== "supported")) {
    return { kind: "unresolved", reason: "unavailable_mode" };
  }
  if (request.useCachedInput) {
    const feature = mode === "batch" ? model.features.cacheAndBatch : model.features.caching;
    if (feature.status !== "supported" || rates.cachedInput.status !== "supported") {
      return { kind: "unresolved", reason: "unavailable_cached_input" };
    }
  }
  return { kind: "resolved", band, mode, rates, assumption };
}

/** A supported zero remains zero. Rates without a verified numeric value remain null. */
export function getNumericRate(rate: ReadonlyData<PricingRate>): number | null {
  return rate.status === "supported" ? rate.value : null;
}
