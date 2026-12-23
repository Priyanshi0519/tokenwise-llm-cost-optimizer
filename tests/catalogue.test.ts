import { describe, expect, it, vi } from "vitest";
import { pricingFreshness } from "../src/catalogue/freshness";
import {
  getEligibleModels, getModelAvailability, getModelByKey, getModelEligibility, getModelsByProvider,
  getPricingBands, listModels, listProviders, resolvePricingBand,
  supportsBatch, supportsCaching, supportsCombinedCachingAndBatch,
} from "../src/catalogue/models";
import {
  getModelQualityProfile, getModelsByQualityTier, getQualityAssessment,
  getQualityEligibleModels, meetsQualityRequirement,
} from "../src/catalogue/quality";

const preview = "groq:qwen/qwen3.8-27b";
const enterprise = "groq:llama-3.1-8b-instant";
const groq = "groq:openai/gpt-oss-120b";
const deepseek = "deepseek:deepseek-v4-pro";
const openai = "openai:gpt-6.3-astra";

describe("model catalogue", () => {
  it("retains the exact active legacy Sonnet identifier and its quality profile", () => {
    const legacy = "anthropic:claude-sonnet-5-5";
    expect(getModelAvailability(legacy)).toBe("active_legacy");
    expect(getModelEligibility(legacy).eligible).toBe(true);
    expect(Object.keys(getModelQualityProfile(legacy)?.tasks ?? {})).toHaveLength(6);
    expect(getModelByKey("anthropic:claude-sonnet-5-6")).toBeUndefined();
  });

  it("flags dated estimates and the known Gemini change at the correct boundaries", () => {
    const models = getModelsByProvider("google");
    expect(pricingFreshness("2026-12-21", models, "2027-01-11")).toMatchObject({
      olderThan90Days: false, cacheWriteChanges: [{ date: "2027-01-12", effective: false }],
    });
    expect(pricingFreshness("2026-12-21", models, "2027-01-12").cacheWriteChanges)
      .toEqual([{ date: "2027-01-12", effective: true, sourceUrl: "https://aistudio.google.com/docs/caching" }]);
    expect(pricingFreshness("2026-12-21", models, "2027-03-20").olderThan90Days).toBe(false);
    expect(pricingFreshness("2026-12-21", models, "2027-03-21").olderThan90Days).toBe(true);
    expect(pricingFreshness("2026-12-21", getModelsByProvider("openai"), "2027-01-12").cacheWriteChanges).toEqual([]);
  });

  it("looks up providers and derives current public model counts", () => {
    const providers = listProviders();
    expect(providers.map(provider => provider.providerId))
      .toEqual(["openai", "anthropic", "google", "mistral", "deepseek", "groq", "together"]);
    expect(providers.map(provider => provider.availableModelCount)).toEqual([3, 3, 3, 3, 2, 2, 3]);
    expect(getModelsByProvider("groq")).toHaveLength(4);
    expect(getModelsByProvider("deepseek").map(model => model.category)).toEqual(["flagship", "smallest"]);
    expect(listModels()).toHaveLength(21);
  });

  it("preserves case and the provider namespace in API model keys", () => {
    expect(getModelByKey(groq)?.modelId).toBe("openai/gpt-oss-120b");
    expect(getModelByKey("openai/openai/gpt-oss-120b")).toBeUndefined();
    expect(getModelByKey("openai:openai/gpt-oss-120b")).toBeUndefined();
    expect(getModelByKey("together:Qwen/Qwen3.5-9B")?.providerId).toBe("together");
    expect(getModelByKey("together:qwen/qwen3.5-9b")).toBeUndefined();
    expect(getPricingBands(deepseek)?.map(band => band.bandId)).toEqual(["peak", "off_peak"]);
    expect(getPricingBands("missing")).toBeUndefined();
  });

  it("includes 19 current or production models by default and enables priced preview explicitly", () => {
    expect(getEligibleModels()).toHaveLength(19);
    expect(getEligibleModels().map(model => model.key)).not.toContain(preview);
    expect(getModelAvailability(preview)).toBe("preview");
    expect(getModelEligibility(preview)).toEqual({ eligible: false, reason: "preview_excluded" });
    const withPreview = getEligibleModels({ includePreview: true });
    expect(withPreview).toHaveLength(20);
    expect(withPreview.map(model => model.key)).toContain(preview);
    expect(resolvePricingBand(preview)).toEqual({ kind: "unresolved", reason: "preview_excluded" });
    expect(resolvePricingBand(preview, { includePreview: true }).kind).toBe("resolved");
  });

  it("retains enterprise-only models and excludes them from automatic cost eligibility", () => {
    expect(getModelAvailability(enterprise)).toBe("enterprise_contact_sales");
    expect(getModelEligibility(enterprise, { includePreview: true }))
      .toEqual({ eligible: false, reason: "enterprise_contact_sales" });
    expect(resolvePricingBand(enterprise)).toEqual({ kind: "unresolved", reason: "no_public_standard_pricing" });
    expect(getModelEligibility("missing")).toEqual({ eligible: false, reason: "unknown_model" });
  });

  it("distinguishes supported, unsupported, unknown and not applicable feature statuses", () => {
    expect(supportsCaching(groq)).toBe("supported");
    expect(supportsCaching(preview)).toBe("unsupported");
    expect(supportsBatch(deepseek)).toBe("unknown");
    expect(supportsCombinedCachingAndBatch(preview)).toBe("not_applicable");
    expect(supportsCombinedCachingAndBatch(groq)).toBe("unsupported");
    expect(supportsCombinedCachingAndBatch(openai)).toBe("supported");
    expect(supportsBatch(enterprise)).toBe("supported");
    expect(supportsBatch("missing")).toBeUndefined();
  });
});

describe("quality catalogue", () => {
  it("returns complete evidence together with model and task information", () => {
    const assessment = getQualityAssessment(openai, "chat");
    expect(getModelQualityProfile(openai)?.tasks.chat).toBe(assessment);
    expect(assessment).toMatchObject({
      tier: "Frontier",
      evidenceType: "benchmark",
      evidence: expect.stringContaining("max effort"),
      placementReason: expect.any(String),
      limitations: expect.stringContaining("effort"),
      sourceUrls: [expect.stringMatching(/^https:/)],
    });
    expect(getModelsByQualityTier("chat", "Frontier").map(model => model.key)).toContain(openai);
  });

  it("applies minimum tiers without passing Unverified or absent models", () => {
    expect(meetsQualityRequirement(openai, "chat", "must_stay_frontier")).toBe(true);
    expect(meetsQualityRequirement(openai, "summarisation", "must_stay_frontier")).toBe(false);
    expect(meetsQualityRequirement(openai, "summarisation", "good_enough_is_fine")).toBe(true);
    expect(meetsQualityRequirement("openai:gpt-6-luna", "code_generation", "good_enough_is_fine")).toBe(false);
    expect(meetsQualityRequirement("openai:gpt-6-luna", "code_generation", "cheapest_that_works")).toBe(true);
    expect(meetsQualityRequirement(deepseek, "summarisation", "cheapest_that_works")).toBe(false);
    expect(meetsQualityRequirement("missing", "chat", "cheapest_that_works")).toBe(false);
  });

  it("returns explicit empty results and applies price eligibility to quality candidates", () => {
    expect(getQualityEligibleModels("classification_extraction", "must_stay_frontier"))
      .toEqual({ kind: "no_eligible_model" });
    const candidates = getQualityEligibleModels("chat", "cheapest_that_works", { includePreview: true });
    expect(candidates.kind).toBe("eligible_models");
    if (candidates.kind === "eligible_models") {
      expect(candidates.models).toHaveLength(20);
      expect(candidates.models.map(model => model.key)).not.toContain(enterprise);
    }
  });
});

describe("snapshot pricing resolution", () => {
  it.each([
    [openai, 272_000, 8, 16],
    ["anthropic:claude-haiku-5-5", 100_000, 0.1, 0.5],
  ])("selects whole-request rates at and above the input threshold for %s", (key, threshold, shortRate, longRate) => {
    expect(resolvePricingBand(key, { inputTokens: threshold })).toMatchObject({
      kind: "resolved", band: { bandId: "short" }, rates: { input: { value: shortRate } },
      assumption: { kind: "none" },
    });
    expect(resolvePricingBand(key, { inputTokens: threshold + 1 })).toMatchObject({
      kind: "resolved", band: { bandId: "long", condition: { includesCachedAndWrites: true, appliesTo: "entire_request" } },
      rates: { input: { value: longRate } },
    });
    expect(resolvePricingBand(key)).toEqual({ kind: "unresolved", reason: "missing_input_tokens" });
    expect(resolvePricingBand(key, { inputTokens: -1 })).toEqual({ kind: "unresolved", reason: "invalid_input_tokens" });
  });

  it.each([
    ["2026-12-21T00:59:59Z", "off_peak"],
    ["2026-12-21T01:00:00Z", "peak"],
    ["2026-12-21T03:59:59Z", "peak"],
    ["2026-12-21T04:00:00Z", "off_peak"],
    ["2026-12-21T05:59:59Z", "off_peak"],
    ["2026-12-21T06:00:00Z", "peak"],
    ["2026-12-21T09:59:59Z", "peak"],
    ["2026-12-21T10:00:00Z", "off_peak"],
    ["2026-12-20T01:00:00Z", "off_peak"],
  ])("applies DeepSeek UTC weekday and interval boundaries at %s", (instant, bandId) => {
    expect(resolvePricingBand(deepseek, {
      scheduledAt: new Date(instant), isChinesePublicHoliday: false,
    })).toMatchObject({ kind: "resolved", band: { bandId }, assumption: { kind: "none" } });
  });

  it("uses verified holiday status only where it changes the scheduled band", () => {
    const scheduledAt = new Date("2026-12-21T01:00:00Z");
    expect(resolvePricingBand(deepseek, { scheduledAt, isChinesePublicHoliday: true }))
      .toMatchObject({ kind: "resolved", band: { bandId: "off_peak" } });
    expect(resolvePricingBand(deepseek, { scheduledAt }))
      .toEqual({ kind: "unresolved", reason: "missing_holiday_status" });
    expect(resolvePricingBand(deepseek, { scheduledAt: new Date("2026-12-20T01:00:00Z") }))
      .toMatchObject({ kind: "resolved", band: { bandId: "off_peak" } });
  });

  it("only assumes peak when the caller opts in and records why", () => {
    expect(resolvePricingBand(deepseek)).toEqual({ kind: "unresolved", reason: "missing_schedule" });
    expect(resolvePricingBand(deepseek, { missingSchedulePolicy: "assume_peak" })).toMatchObject({
      kind: "resolved", band: { bandId: "peak" }, assumption: { kind: "conservative_peak", reason: "missing_schedule" },
    });
    expect(resolvePricingBand(deepseek, {
      scheduledAt: new Date("2026-12-21T01:00:00Z"), missingSchedulePolicy: "assume_peak",
    })).toMatchObject({
      kind: "resolved", band: { bandId: "peak" }, assumption: { kind: "conservative_peak", reason: "missing_holiday_status" },
    });
    expect(resolvePricingBand(deepseek, { scheduledAt: new Date(NaN), missingSchedulePolicy: "assume_peak" }))
      .toEqual({ kind: "unresolved", reason: "invalid_schedule" });
  });

  it("uses published batch prices only where available and blocks unsupported or unknown stacking", () => {
    expect(resolvePricingBand(groq, { mode: "batch", useCachedInput: true }))
      .toEqual({ kind: "unresolved", reason: "unavailable_cached_input" });
    expect(resolvePricingBand("mistral:mistral-large-4-0", { mode: "batch", useCachedInput: true }))
      .toEqual({ kind: "unresolved", reason: "unavailable_cached_input" });
    expect(resolvePricingBand(deepseek, { mode: "batch", missingSchedulePolicy: "assume_peak" }))
      .toEqual({ kind: "unresolved", reason: "unavailable_mode" });
    expect(resolvePricingBand(groq, { mode: "batch" }))
      .toMatchObject({ kind: "resolved", rates: { input: { value: 0.165 }, cachedInput: { value: null } } });
    expect(resolvePricingBand(openai, { inputTokens: 1024, mode: "batch", useCachedInput: true }))
      .toMatchObject({ kind: "resolved", rates: { cachedInput: { value: 0.2 }, cacheWrite: [
        { ttlMinutes: 30, rate: { value: 5 } }, { ttlMinutes: 720, rate: { value: 10 } },
      ] } });
    expect(resolvePricingBand("google:gemini-3.5-flash-lite", { useCachedInput: true }))
      .toMatchObject({ kind: "resolved", rates: { cacheStorageUsdPerMillionTokenHour: { value: 1 } } });
  });

  it("keeps announced prices separate even after their effective date passes", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-04-01T00:00:00Z"));
      const key = "google:gemini-4-carbon";
      expect(getModelByKey(key)?.announcedChanges).toMatchObject([
        { effectiveFrom: "2027-01-12", writeRateMultiplier: 1.25, applyToCurrentPrices: false },
      ]);
      expect(resolvePricingBand(key)).toMatchObject({
        kind: "resolved", rates: { input: { value: 4 }, cacheWriteUnspecifiedRate: { value: null } },
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
