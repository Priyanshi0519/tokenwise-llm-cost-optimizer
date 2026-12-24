import { describe, expect, it, vi } from "vitest";
import { resolveModelPricingBand } from "../src/catalogue/pricing-conditions";
import { getModelByKey } from "../src/catalogue/models";
import type { PricingRate } from "../src/catalogue/schemas";
import {
  calculateBaselineCost, calculateRateCharge, compareCosts, type BaselineCostResult, type Workload,
} from "../src/cost-engine";

const sol = {
  modelKey: "openai:gpt-6.2-sol", monthlyRequests: 100_000,
  inputTokensPerRequest: 2000, outputTokensPerRequest: 500,
  taskType: "chat", qualityRequirement: "must_stay_frontier", processingMode: "standard",
} satisfies Workload;
const deepseek = { ...sol, modelKey: "deepseek:deepseek-v4-pro" } satisfies Workload;
const flashLite = { ...sol, modelKey: "google:gemini-3.5-flash-lite" } satisfies Workload;
const preview = { ...sol, modelKey: "groq:qwen/qwen3.8-27b" } satisfies Workload;
const groq = { ...sol, modelKey: "groq:openai/gpt-oss-120b" } satisfies Workload;
const kimi = { ...sol, modelKey: "together:moonshotai/Kimi-K3.1-Pro" } satisfies Workload;

describe("Gemini 4 audited limits and measured usage", () => {
  it.each(["google:gemini-4-carbon", "google:gemini-4-neon"] as const)(
    "enforces the default output and unified context limits for %s", (modelKey) => {
      const workload = { ...sol, modelKey, inputTokensPerRequest: 983_040, outputTokensPerRequest: 65_536 };
      expect(calculateBaselineCost(workload).kind).toBe("success");
      expect(calculateBaselineCost({ ...workload, outputTokensPerRequest: 65_537, inputTokensPerRequest: 2000 }))
        .toMatchObject({ kind: "invalid_input", issues: [{ path: ["outputTokensPerRequest"], message: expect.stringContaining("Long decode") }] });
      expect(calculateBaselineCost({ ...workload, inputTokensPerRequest: 983_041 }).kind).toBe("invalid_input");
    },
  );

  it("prices the provider-reported cached token count directly", () => {
    const cost = success(calculateBaselineCost({ ...sol, modelKey: "google:gemini-4-neon", monthlyRequests: 1_000,
      inputTokensPerRequest: 10_000, cache: { readTokensPerRequest: 9000 } }));
    expect(cost).toMatchObject({
      monthlyCacheReadTokens: 9_000_000, monthlyOrdinaryInputTokens: 1_000_000, monthlyInputTokens: 10_000_000,
      inputCost: 3, cacheWriteCost: 0,
    });
    expect(cost.cacheReadCost).toBeCloseTo(1.35);
  });
});

function success(result: BaselineCostResult) {
  expect(result.kind).toBe("success");
  if (result.kind !== "success") throw new Error(JSON.stringify(result));
  return result;
}

describe("snapshot cost regressions", () => {
  it("A: prices standard Sol input and output", () => {
    const result = success(calculateBaselineCost(sol));
    expect(result.sourceUrls).toContain("https://developers.openai.com/api/docs/pricing");
    expect(result).toMatchObject({
      modelKey: sol.modelKey, modelDisplayName: "GPT-6.2 Sol", providerId: "openai",
      pricingBand: { bandId: "short" }, processingMode: "standard", monthlyRequests: 100_000,
      monthlyInputTokens: 200_000_000, monthlyOrdinaryInputTokens: 200_000_000,
      monthlyOutputTokens: 50_000_000, inputCost: 400, outputCost: 500,
      cacheReadCost: 0, cacheWriteCost: 0, cacheStorageCost: 0,
      monthlyTotal: 900, annualTotal: 10_800, averageCostPerRequest: 0.009,
      currency: "USD", pricingSnapshotDate: "2026-12-21",
    });
  });

  it("B: uses published Sol batch rates", () => {
    expect(success(calculateBaselineCost({ ...sol, processingMode: "batch" }))).toMatchObject({
      inputCost: 200, outputCost: 250, monthlyTotal: 450, annualTotal: 5400,
    });
  });

  it("C: uses realized cache reads without enforcing a per-request prefix from the average", () => {
    const result = success(calculateBaselineCost({ ...sol, cache: { readTokensPerRequest: 1000 } }));
    expect(result).toMatchObject({
      monthlyOrdinaryInputTokens: 100_000_000, monthlyCacheReadTokens: 100_000_000,
      inputCost: 200, cacheReadCost: 10, outputCost: 500, monthlyTotal: 710,
    });
    expect(result.warnings.join(" ")).toContain("realized usage");
  });

  it("D: estimates Luna with the supplied token counts and quality requirement", () => {
    expect(success(calculateBaselineCost({ ...sol, modelKey: "openai:gpt-6-luna" }))).toMatchObject({
      inputCost: 20, outputCost: 25, monthlyTotal: 45,
    });
  });

  it("E: calculates savings across processing modes", () => {
    expect(compareCosts(calculateBaselineCost(sol), calculateBaselineCost({ ...sol, processingMode: "batch" })))
      .toEqual({ kind: "success", monthlySavings: 450, annualSavings: 5400, savingsPercentage: 50, monthlyCostDifference: -450 });
  });
});

describe("validation and eligibility", () => {
  it("handles zero requests without dividing by zero", () => {
    expect(success(calculateBaselineCost({ ...sol, monthlyRequests: 0 }))).toMatchObject({
      monthlyInputTokens: 0, monthlyOutputTokens: 0, monthlyTotal: 0, annualTotal: 0, averageCostPerRequest: null,
    });
  });

  it.each([
    ["inputTokensPerRequest", 0, "inputCost"],
    ["outputTokensPerRequest", 0, "outputCost"],
  ] as const)("prices zero %s", (field, value, cost) => {
    expect(success(calculateBaselineCost({ ...sol, [field]: value }))[cost]).toBe(0);
  });

  it.each([
    ["monthlyRequests", -1], ["monthlyRequests", 0.1],
    ["inputTokensPerRequest", -1], ["outputTokensPerRequest", 0.5],
    ["inputTokensPerRequest", Number.NaN], ["outputTokensPerRequest", Infinity],
    ["modelKey", "openai:missing"], ["processingMode", "realtime"],
  ])("rejects invalid %s (%s) with a field issue", (field, value) => {
    expect(calculateBaselineCost({ ...sol, [field]: value })).toMatchObject({
      kind: "invalid_input", issues: expect.arrayContaining([expect.objectContaining({ path: [field] })]),
    });
  });

  it("rejects overlapping cache token categories", () => {
    expect(calculateBaselineCost({ ...sol, cache: { readTokensPerRequest: 1001, writeTokensPerRequest: 1000 } }))
      .toMatchObject({ kind: "invalid_input", issues: [{ path: ["cache"] }] });
  });

  it("blocks preview by default and allows explicit opt-in", () => {
    expect(calculateBaselineCost(preview)).toMatchObject({ kind: "ineligible_model", reason: "preview_excluded" });
    expect(success(calculateBaselineCost(preview, { includePreview: true })).warnings.join(" ")).toContain("Preview model");
  });

  it("rejects enterprise pricing without a public price", () => {
    expect(calculateBaselineCost({ ...sol, modelKey: "groq:llama-3.1-8b-instant" }, { includePreview: true }))
      .toMatchObject({ kind: "ineligible_model", reason: "enterprise_contact_sales" });
  });

  it.each([
    [{ inputTokensPerRequest: 922_001 }, "inputTokensPerRequest", /maximum/],
    [{ outputTokensPerRequest: 128_001 }, "outputTokensPerRequest", /maximum/],
    [{ modelKey: "openai:gpt-6-luna", inputTokensPerRequest: 1_049_999, outputTokensPerRequest: 2 }, "inputTokensPerRequest", /context window/],
  ] as const)("validates verified model limits (%j)", (overrides, field, message) => {
    expect(calculateBaselineCost({ ...sol, ...overrides })).toMatchObject({
      kind: "invalid_input", issues: [{ path: [field], message: expect.stringMatching(message) }],
    });
  });

  it("applies Gemini Flash-Lite's independent input and output limits", () => {
    expect(calculateBaselineCost({ ...flashLite, inputTokensPerRequest: 1_048_576, outputTokensPerRequest: 65_536 }).kind)
      .toBe("success");
    expect(calculateBaselineCost({ ...flashLite, inputTokensPerRequest: 1_048_577 }).kind).toBe("invalid_input");
  });

  it("reports unknown separate limits while applying known context", () => {
    expect(success(calculateBaselineCost(kimi)).warnings.join(" ")).toContain("maximum output limit is unverified");
    expect(calculateBaselineCost({ ...kimi, inputTokensPerRequest: 1_048_576 }).kind).toBe("invalid_input");
  });

  it("accepts exact safe monthly token counts and rejects overflow", () => {
    const largest = { ...sol, monthlyRequests: Number.MAX_SAFE_INTEGER, inputTokensPerRequest: 1, outputTokensPerRequest: 0 };
    expect(success(calculateBaselineCost(largest)).monthlyInputTokens).toBe(Number.MAX_SAFE_INTEGER);
    expect(calculateBaselineCost({ ...largest, inputTokensPerRequest: 2 }).kind).toBe("invalid_input");
    expect(calculateBaselineCost({ ...largest, monthlyRequests: Number.MAX_SAFE_INTEGER + 1 }).kind).toBe("invalid_input");
  });
});

describe("pricing bands and schedules", () => {
  it.each([[272_000, "short", 0.544, 0.005], [272_001, "long", 1.088004, 0.0075]])(
    "applies whole-request rates with %i per-request input tokens", (inputTokensPerRequest, bandId, inputCost, outputCost) => {
      const result = success(calculateBaselineCost({ ...sol, monthlyRequests: 1, inputTokensPerRequest }));
      expect(result.pricingBand.bandId).toBe(bandId);
      expect(result.inputCost).toBeCloseTo(inputCost, 12);
      expect(result.outputCost).toBeCloseTo(outputCost, 12);
    },
  );

  it("counts cache reads and writes in snapshot context thresholds", () => {
    const result = success(calculateBaselineCost({
      ...sol, inputTokensPerRequest: 273_000,
      cache: { readTokensPerRequest: 500, writeTokensPerRequest: 500, writeTtlMinutes: 30 },
    }));
    expect(result.pricingBand.bandId).toBe("long");
  });

  it.each([
    ["2026-12-21T01:00:00Z", false, "peak", 462],
    ["2026-12-21T04:00:00Z", false, "off_peak", 231],
    ["2026-12-21T01:00:00Z", true, "off_peak", 231],
  ])("prices a DeepSeek schedule at %s with holiday status %s", (instant, isChinesePublicHoliday, bandId, total) => {
    const result = success(calculateBaselineCost({ ...deepseek, schedule: { scheduledAt: new Date(instant), isChinesePublicHoliday } }));
    expect(result.pricingBand.bandId).toBe(bandId);
    expect(result.monthlyTotal).toBeCloseTo(total, 10);
  });

  it("requires schedule and holiday status where they affect the price", () => {
    expect(calculateBaselineCost(deepseek)).toMatchObject({ kind: "unresolved_pricing", reason: "missing_schedule" });
    expect(calculateBaselineCost({ ...deepseek, schedule: { scheduledAt: new Date("2026-12-21T01:00:00Z") } }))
      .toMatchObject({ kind: "unresolved_pricing", reason: "missing_holiday_status" });
  });

  it("labels explicit conservative peak and rejects invalid schedules", () => {
    const options = { missingSchedulePolicy: "assume_peak" };
    const result = success(calculateBaselineCost(deepseek, options));
    expect(result.pricingBand.bandId).toBe("peak");
    expect(result.assumptions.join(" ")).toContain("Conservative peak");
    expect(calculateBaselineCost({ ...deepseek, schedule: { scheduledAt: new Date(NaN) } }, options).kind)
      .toBe("invalid_input");
  });

  it("keeps announced future prices out of a later estimate", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-04-01T00:00:00Z"));
      const result = success(calculateBaselineCost({
        ...sol, modelKey: "google:gemini-4-carbon", schedule: { scheduledAt: new Date() },
      }));
      expect(result).toMatchObject({ monthlyTotal: 1800, pricingSnapshotDate: "2026-12-21" });
      expect(result.warnings.join(" ")).toContain("Announced pricing changes are excluded");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("cache and storage billing", () => {
  it.each([[30, 250], [720, 500]])("replaces ordinary input with the Sol %i minute write rate", (writeTtlMinutes, cacheWriteCost) => {
    expect(success(calculateBaselineCost({
      ...sol, cache: { readTokensPerRequest: 500, writeTokensPerRequest: 1000, writeTtlMinutes },
    }))).toMatchObject({
      monthlyOrdinaryInputTokens: 50_000_000, monthlyCacheReadTokens: 50_000_000,
      monthlyCacheWriteTokens: 100_000_000, inputCost: 100, cacheReadCost: 5, cacheWriteCost,
      monthlyTotal: 605 + cacheWriteCost,
    });
  });

  it("validates provider-specific write TTL and requires a TTL when needed", () => {
    expect(calculateBaselineCost({ ...sol, cache: { writeTokensPerRequest: 1000, writeTtlMinutes: 7 } }).kind)
      .toBe("invalid_input");
    expect(calculateBaselineCost({ ...sol, cache: { writeTokensPerRequest: 1000, writeTtlMinutes: 5 } }))
      .toMatchObject({ kind: "invalid_input", issues: [{ code: "invalid_cache_write_ttl" }] });
    expect(calculateBaselineCost({ ...sol, cache: { writeTokensPerRequest: 1000 } }))
      .toMatchObject({ kind: "unresolved_pricing", reason: "missing_cache_write_ttl" });
  });

  it("uses combined batch read and write rates", () => {
    expect(success(calculateBaselineCost({
      ...sol, processingMode: "batch", cache: { readTokensPerRequest: 500, writeTokensPerRequest: 1000, writeTtlMinutes: 30 },
    }))).toMatchObject({ inputCost: 50, cacheReadCost: 2.5, cacheWriteCost: 125, outputCost: 250, monthlyTotal: 427.5 });
  });

  it("uses documented derived Anthropic batch write rates and retains the caveat", () => {
    const result = success(calculateBaselineCost({
      ...sol, modelKey: "anthropic:claude-haiku-5-5", processingMode: "batch",
      cache: { writeTokensPerRequest: 1000, writeTtlMinutes: 60 },
    }));
    expect(result.cacheWriteCost).toBe(10);
    expect(result.warnings.join(" ")).toContain("documented batch factor");
  });

  it("rejects unsupported batch and cache stacking, and leaves unknown batch unresolved", () => {
    expect(calculateBaselineCost({ ...groq, processingMode: "batch", cache: { readTokensPerRequest: 1000 } }))
      .toMatchObject({ kind: "unsupported_feature", reason: "cache_and_batch" });
    expect(calculateBaselineCost({ ...deepseek, processingMode: "batch" }, { missingSchedulePolicy: "assume_peak" }))
      .toMatchObject({ kind: "unresolved_pricing", reason: "batch" });
    expect(calculateBaselineCost({ ...groq, processingMode: "batch", cache: { readTokensPerRequest: 0 } }).kind)
      .toBe("success");
  });

  it("distinguishes an unknown cached input rate from unused caching", () => {
    const workload = { ...sol, modelKey: "mistral:mistral-small-4-0-26-03" };
    expect(calculateBaselineCost({ ...workload, cache: { readTokensPerRequest: 100 } }).kind).toBe("unresolved_pricing");
    expect(calculateBaselineCost({ ...workload, cache: { readTokensPerRequest: 0 } }).kind).toBe("success");
  });

  it("prices storage independently, including with zero requests", () => {
    const cache = { storage: { storedTokens: 2_000_000, billableHours: 2.25 } };
    expect(success(calculateBaselineCost({ ...flashLite, cache, monthlyRequests: 0 }))).toMatchObject({
      cacheStorageCost: 4.5, monthlyTotal: 4.5, annualTotal: 54, averageCostPerRequest: null,
    });
    expect(success(calculateBaselineCost({ ...flashLite, cache, processingMode: "batch" })).cacheStorageCost).toBe(4.5);
  });

  it("requires storage inputs when declared and never assumes an unknown storage rate is free", () => {
    const cache = { storage: { storedTokens: 10_000, billableHours: 2 } };
    expect(calculateBaselineCost({ ...flashLite, cache: { storage: { storedTokens: 10_000 } } }))
      .toMatchObject({ kind: "unresolved_pricing", reason: "missing_storage_usage" });
    expect(calculateBaselineCost({ ...kimi, cache })).toMatchObject({ kind: "unresolved_pricing", reason: "cacheStorageCost" });
    expect(calculateBaselineCost({ ...sol, cache })).toMatchObject({ kind: "unsupported_feature", reason: "cacheStorageCost" });
    expect(success(calculateBaselineCost({ ...kimi, cache: { storage: { storedTokens: 10_000, billableHours: 0 } } })).cacheStorageCost)
      .toBe(0);
  });

  it.each([0, 2.25, 743.99, 744])("prices %s monthly hours for one million stored tokens", billableHours => {
    const cache = { storage: { storedTokens: 1_000_000, billableHours } };
    expect(success(calculateBaselineCost({ ...flashLite, cache })).cacheStorageCost).toBe(billableHours);
  });

  it.each([744.01, 745, 7440, -1, Infinity, NaN])("rejects invalid monthly storage hours (%s)", billableHours => {
    const cache = { storage: { storedTokens: 1_000_000, billableHours } };
    expect(calculateBaselineCost({ ...flashLite, cache })).toMatchObject({
      kind: "invalid_input", issues: [{ path: ["cache", "storage", "billableHours"] }],
    });
  });

  it("rejects invalid storage duration and protects against overflow", () => {
    expect(calculateBaselineCost({ ...flashLite, cache: { storage: { storedTokens: 1, billableHours: -1 } } }).kind)
      .toBe("invalid_input");
    expect(calculateBaselineCost({ ...flashLite, cache: { storage: { storedTokens: 10, billableHours: Number.MAX_VALUE } } }).kind)
      .toBe("invalid_input");
    expect(calculateBaselineCost({ ...flashLite, cache: { storage: { storedTokens: 1_000_000, billableHours: 1e308 } } }).kind)
      .toBe("invalid_input");
  });
});

describe("rate arithmetic and comparison", () => {
  const published = (value: number): PricingRate => ({ status: "supported", value, origin: "published", explanation: "Synthetic rate" });
  const unknown = { status: "unknown", value: null, origin: null, explanation: "Unverified rate" } satisfies PricingRate;

  it("distinguishes a valid zero rate from an unknown rate with or without usage", () => {
    expect(calculateRateCharge(10, published(0), 1_000_000)).toEqual({ kind: "success", cost: 0 });
    expect(calculateRateCharge(0, unknown, 1_000_000)).toEqual({ kind: "success", cost: 0 });
    expect(calculateRateCharge(10, unknown, 1_000_000).kind).toBe("unresolved_pricing");
  });

  it("supports usage-based rate checking without changing the default catalogue resolver", () => {
    const model = getModelByKey(sol.modelKey);
    if (!model) throw new Error("Missing Sol fixture");
    const synthetic = {
      ...model,
      pricingBands: model.pricingBands.map(band => ({ ...band, batch: { ...band.batch, output: unknown } })),
    };
    const request = { inputTokens: 2000, mode: "batch" } as const;
    expect(resolveModelPricingBand(synthetic, "2026-12-21", request)).toMatchObject({ reason: "unavailable_mode" });
    const resolution = resolveModelPricingBand(synthetic, "2026-12-21", { ...request, requireBaseRates: false });
    if (resolution.kind !== "resolved") throw new Error("No band selected");
    expect(calculateRateCharge(0, resolution.rates.output, 1_000_000).kind).toBe("success");
    expect(calculateRateCharge(1, resolution.rates.output, 1_000_000).kind).toBe("unresolved_pricing");
  });

  it("retains sub-cent precision and uses the configured unit", () => {
    const result = success(calculateBaselineCost({
      ...sol, monthlyRequests: 1, inputTokensPerRequest: 1, outputTokensPerRequest: 1,
    }));
    expect(result.monthlyTotal).toBeCloseTo(0.000012, 15);
    expect(result.annualTotal).toBeCloseTo(0.000144, 15);
    expect(calculateRateCharge(50, published(2), 100)).toEqual({ kind: "success", cost: 1 });
    expect(calculateRateCharge(100, published(Number.MAX_VALUE), 1).kind).toBe("invalid_input");
  });

  it("leaves zero baseline percentage undefined and preserves negative savings", () => {
    const standard = success(calculateBaselineCost(sol));
    const batch = success(calculateBaselineCost({ ...sol, processingMode: "batch" }));
    const zero = { ...standard, monthlyTotal: 0, annualTotal: 0 };
    expect(compareCosts(zero, batch)).toMatchObject({ kind: "success", monthlySavings: -450, savingsPercentage: null });
    expect(compareCosts(batch, standard)).toEqual({
      kind: "success", monthlySavings: -450, annualSavings: -5400, savingsPercentage: -100, monthlyCostDifference: 450,
    });
  });

  it("rejects unsuccessful and incompatible comparisons", () => {
    expect(compareCosts(calculateBaselineCost(sol), calculateBaselineCost(deepseek)))
      .toEqual({ kind: "incompatible", reason: "unsuccessful_estimate" });
    expect(compareCosts(calculateBaselineCost(sol), calculateBaselineCost({ ...sol, monthlyRequests: 1 })))
      .toEqual({ kind: "incompatible", reason: "different_workload_basis" });
  });
});
