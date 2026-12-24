import { describe, expect, it, vi } from "vitest";
import * as catalogue from "../src/catalogue/models";
import { getModelByKey } from "../src/catalogue/models";
import { meetsQualityRequirement } from "../src/catalogue/quality";
import { calculateBaselineCost } from "../src/cost-engine";
import { usd } from "../src/calculator/labels";
import { allocateDecimal } from "../src/optimisation/decimal-allocation";
import {
  classifySavings, optimisePortfolio, optimiseWorkload,
  type OptimisationAssumptions, type OptimisationPreferences, type OptimisationWorkload,
  type OptimisedWorkload, type StrategyIdentifier,
} from "../src/optimisation";

const sol = {
  id: "code", modelKey: "openai:gpt-6.2-sol", monthlyRequests: 100_000, inputTokensPerRequest: 2000,
  outputTokensPerRequest: 500, taskType: "code_generation", qualityRequirement: "must_stay_frontier",
  repeatedPrefixPercent: 0, batchEligiblePercent: 0,
} satisfies OptimisationWorkload;
const chat = { ...sol, id: "chat", taskType: "chat", qualityRequirement: "good_enough_is_fine" } satisfies OptimisationWorkload;
const luna = "openai:gpt-6-luna";
const astra = "openai:gpt-6.3-astra";
const preview = "groq:qwen/qwen3.8-27b";
const groq = "groq:openai/gpt-oss-120b";
const enterprise = "groq:llama-3.1-8b-instant";
const deep = "deepseek:deepseek-flash";
const lite = "google:gemini-3.5-flash-lite";
const migrate = { allowCrossProvider: true };
const fixed = { allowModelSwitch: false };
const cache = { cacheHitRate: 0.5, cacheWriteRate: 0.1, cacheWriteTtlMinutes: 30 } as const;
const reuse = { repeatedPrefixPercent: 100 };
const split = { easyRequestPercent: 25, easyQualityRequirement: "cheapest_that_works" } as const;

function run(changes: Partial<OptimisationWorkload> = {}, preferences: OptimisationPreferences = {}, assumptions: OptimisationAssumptions = {}) {
  const result = optimiseWorkload({ ...sol, ...changes }, preferences, assumptions);
  if (result.kind !== "success") throw new Error(JSON.stringify(result));
  return result;
}
function row(result: OptimisedWorkload, strategy: StrategyIdentifier) {
  const match = result.evaluations.find(e => e.strategy === strategy);
  if (!match) throw new Error("Missing evaluation");
  return match;
}
function reconcile(result: OptimisedWorkload) {
  const { selectedPlan: plan, baseline, monthlySavings, attribution } = result;
  expect(plan.segments.reduce((n, s) => n + s.cost.monthlyRequests, 0)).toBe(baseline.monthlyRequests);
  expect(plan.segments.reduce((n, s) => n + s.monthlyCost, 0)).toBe(result.operationalMonthlyCost);
  expect(baseline.monthlyTotal - plan.monthlyCost).toBe(monthlySavings);
  expect(result.annualSavings).toBe(monthlySavings * 12);
  expect(Object.values(attribution).reduce((n, value) => n + value, 0)).toBeCloseTo(monthlySavings, 9);
  for (const { cost, cache, monthlyCost, routingOverhead } of plan.segments) {
    expect(cost.monthlyOrdinaryInputTokens + cost.monthlyCacheReadTokens + cost.monthlyCacheWriteTokens).toBe(cost.monthlyInputTokens);
    expect(monthlyCost).toBe(cost.monthlyTotal + routingOverhead);
    const { modelKey, monthlyRequests, processingMode, inputTokensPerRequest, outputTokensPerRequest, taskType, qualityRequirement } = cost;
    expect(calculateBaselineCost({
      modelKey, monthlyRequests, processingMode, inputTokensPerRequest, outputTokensPerRequest, taskType, qualityRequirement, cache,
    })).toEqual(cost);
    if (plan.strategies.length) expect(meetsQualityRequirement(modelKey, taskType, qualityRequirement)).toBe(true);
  }
}

describe("financial audit regressions", () => {
  it.each([
    [0, 0.72, 0, 0], [1, 0, 0, 0], [1, 1, 1, 1], [1, 0.001, 0, 1],
    [1100, 0.28, 308, 308], [1100, 0.287, 315, 316],
    [Number.MAX_SAFE_INTEGER, 0.5, 4503599627370495, 4503599627370496],
    [Number.MAX_SAFE_INTEGER, 1, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  ])("allocates %s tokens at share %s", (count, share, floor, ceiling) => {
    expect(allocateDecimal(count, share, "fraction")).toBe(floor);
    expect(allocateDecimal(count, share, "fraction", "ceil")).toBe(ceiling);
  });

  it.each([
    [0.72, 0.28, 0, 792, 308, 584.92],
    [0.713, 0.287, 0, 784, 316, 586.84],
    [0.72, 0.28, 50, 792, 308, 438.69],
  ])("prices cache shares %s and %s with %s%% batch", (cacheHitRate, cacheWriteRate, batchEligiblePercent, reads, writes, cost) => {
    const result = run({ ...reuse, inputTokensPerRequest: 1100, batchEligiblePercent }, fixed, {
      cacheHitRate, cacheWriteRate, cacheWriteTtlMinutes: 30, easyRequestPercent: 0,
    });
    expect(result.currentMonthlyCost).toBe(720);
    expect(result.operationalMonthlyCost).toBeCloseTo(cost, 9);
    expect(result.monthlySavings).toBeCloseTo(720 - cost, 9);
    expect(result.annualSavings).toBeCloseTo((720 - cost) * 12, 8);
    for (const segment of result.selectedPlan.segments) {
      expect(segment.cache).toMatchObject({ readTokensPerRequest: reads, writeTokensPerRequest: writes });
    }
    reconcile(result);
  });

  it("rejects overlapping shares even when binary addition rounds their sum to one", () => {
    expect(0.9999999999999999 + 2e-16).toBe(1);
    expect(optimiseWorkload(sol, {}, { cacheHitRate: 0.9999999999999999, cacheWriteRate: 2e-16 }))
      .toMatchObject({ kind: "invalid_input", issues: [{ path: ["assumptions", "cacheWriteRate"] }] });
  });

  it.each([[400_000, 50], [8_000_000, 1000]])("classifies %s priced requests with $%s in savings", (monthlyRequests, savings) => {
    const result = optimisePortfolio([{ ...sol, monthlyRequests, inputTokensPerRequest: 70, outputTokensPerRequest: 111, batchEligiblePercent: 20 }]);
    if (result.kind !== "success") throw new Error("Expected a complete report");
    expect(result.totals.monthlySavings).toBeCloseTo(savings, 9);
    expect(classifySavings(result)).toBe("standard_report");
    expect(result.totals.conditionalCommitmentSavings).toBeGreaterThan(0);
  });

  it.each([
    [49.99499999999999, "low_savings_price_alert"], [49.995, "standard_report"],
    [49.99999999999999, "standard_report"], [50.00000000000001, "standard_report"],
    [999.9999999999999, "standard_report"], [1000.0000000000001, "standard_report"],
    [1000.0049999999999, "standard_report"], [1000.005, "meterline_consultation"],
    [Number.MAX_VALUE, "meterline_consultation"],
  ])("classifies half-cent, residue and extreme values (%s)", (monthlySavings, expected) => {
    expect(classifySavings({ kind: "success", monthlySavings })).toBe(expected);
  });

  it.each([
    [49_994_900, "$49.99", "low_savings_price_alert"],
    [49_995_100, "$50.00", "standard_report"],
    [50_005_100, "$50.01", "standard_report"],
    [999_994_900, "$999.99", "standard_report"],
    [1_000_004_900, "$1,000.00", "standard_report"],
    [1_000_005_100, "$1,000.01", "meterline_consultation"],
  ])("classifies %s requests consistently with displayed savings %s", (monthlyRequests, displayed, expected) => {
    // One Sol input token costs $2/M standard and $1/M batch.
    const result = optimisePortfolio([{ ...sol, monthlyRequests, inputTokensPerRequest: 1, outputTokensPerRequest: 0, batchEligiblePercent: 100 }]);
    if (result.kind !== "success") throw new Error("Expected a complete report");
    expect(usd(result.totals.monthlySavings)).toBe(displayed);
    expect(classifySavings(result)).toBe(expected);
  });
});

describe("task evidence and standard comparisons", () => {
  it("selects the cheapest eligible model, using both token charges", () => {
    const result = run(chat, migrate);
    expect(result.operationalMonthlyCost).toBe(45);
    expect(result.alternatives.map(a => a.modelKey)).toEqual(["anthropic:claude-haiku-5-5", luna, "groq:openai/gpt-oss-20b"]);
    expect(result.selectedPlan.segments[0].cost.modelKey).toBe(result.alternatives[0].modelKey);
    expect(result.alternatives[0]).toMatchObject({
      standardMonthlyCost: 45, standardAnnualCost: 540, monthlySavings: 855, savingsPercentage: 95,
      quality: { tier: "Standard", sourceUrls: [expect.stringMatching(/^https:/)] },
    });
    expect(result.alternatives[0].limitations.join(" ")).toMatch(/migration.*API compatibility.*tokenizer.*regional/);
  });

  it("ranks by output cost even when the input price is higher", () => {
    const result = run({ ...chat, inputTokensPerRequest: 1, outputTokensPerRequest: 10000 }, migrate);
    expect(result.alternatives[0].modelKey).toBe("groq:openai/gpt-oss-20b");
    expect(result.alternatives[0].standardMonthlyCost).toBeCloseTo(360.017);
  });

  it("excludes Basic for Standard, accepts it explicitly for simple coding", () => {
    expect(run({ qualityRequirement: "good_enough_is_fine" }).alternatives.map(a => a.modelKey)).not.toContain(luna);
    expect(run({ qualityRequirement: "cheapest_that_works" }).alternatives[0].modelKey).toBe(luna);
  });

  it("keeps Frontier, retains max-effort evidence and returns fewer than three", () => {
    const result = run();
    expect(result.alternatives).toHaveLength(1);
    expect(result.alternatives[0].quality).toMatchObject({ tier: "Frontier", evidence: expect.stringContaining("max effort") });
    expect(result.alternatives[0].monthlySavings).toBeLessThan(0);
    expect(result.selectedPlan.strategies).toEqual([]);
  });

  it("flags a noncompliant baseline without presenting it as an eligible plan", () => {
    const result = run({ taskType: "summarisation", batchEligiblePercent: 100 }, migrate);
    expect(result.baselineQualityCompliant).toBe(false);
    expect(result.monthlySavings).toBe(0);
    expect(result.alternativesReason).toMatch(/No other model/);
    expect(result.warnings.join(" ")).toMatch(/fails the selected/);
    expect(result.selectedPlan.reason).toContain("No qualifying Frontier model");
  });

  it("does not recommend moving to a legacy model but still optimises its existing workload", () => {
    const modelKey = "anthropic:claude-sonnet-5-5";
    const comparison = run({ modelKey: "anthropic:claude-fable-5-2" });
    expect(comparison.exclusions).toContainEqual({ modelKey, reason: expect.stringContaining("Active legacy") });
    const incumbent = run({ modelKey, batchEligiblePercent: 50 }, fixed);
    expect(incumbent.baseline.modelKey).toBe(modelKey);
    expect(incumbent.selectedPlan.strategies).toEqual(["batching"]);
    expect(incumbent.monthlySavings).toBe(225);
  });

  it("rejects unverified evidence even at the lowest requirement", () => {
    const result = run({ taskType: "summarisation", qualityRequirement: "cheapest_that_works" }, migrate);
    expect(result.exclusions).toContainEqual({ modelKey: groq, reason: expect.stringContaining("Unverified") });
  });

  it("rejects unknown prices, schedules, limits, enterprise quotes and previews", () => {
    const result = run(chat, migrate);
    expect(result.exclusions).toEqual(expect.arrayContaining([
      { modelKey: enterprise, reason: "enterprise_contact_sales" }, { modelKey: preview, reason: "preview_excluded" },
      { modelKey: deep, reason: "missing_schedule" },
      { modelKey: "together:Qwen/Qwen3.5-9B", reason: expect.stringContaining("unverified") },
    ]));
  });

  it("opts into preview explicitly", () => {
    const result = run({ ...chat, modelKey: groq }, { includePreview: true });
    expect(result.alternatives.map(a => a.modelKey)).toContain(preview);
    expect(result.alternatives.find(a => a.modelKey === preview)?.limitations.join(" ")).toContain("Preview");
  });

  it("honours required features", () => {
    const result = run({ ...chat, modelKey: groq }, { includePreview: true, requiredCapabilities: ["batch"] });
    expect(result.exclusions).toContainEqual({ modelKey: preview, reason: expect.stringContaining("unsupported") });
  });

  it.each([{ inputTokensPerRequest: 131000 }, { outputTokensPerRequest: 65537 }])("checks model limits for each candidate %j", limits => {
    const result = run({ ...chat, ...limits }, migrate);
    expect(result.exclusions).toContainEqual({ modelKey: groq, reason: expect.stringMatching(/exceed/i) });
    expect(result.qualityEvidence[groq]).toBeUndefined();
  });

  it("does not replace an equally cheap incumbent", () => {
    const result = run({ ...chat, modelKey: luna }, migrate);
    expect(result.alternatives[0].monthlySavings).toBe(0);
    expect(result.selectedPlan.strategies).toEqual([]);
  });
});

describe("cache projections", () => {
  it.each([
    [0, /No reusable/], [50, /1024-token/], [60, /hit rate/],
  ] as const)("does not infer cache use at %i percent", (repeatedPrefixPercent, expected) => {
    const result = run({ repeatedPrefixPercent });
    expect(row(result, "caching").reason).toMatch(expected);
    expect(result.monthlySavings).toBe(0);
  });
  it.each([{ cacheHitRate: 0.5 }, { ...cache, cacheWriteTtlMinutes: 5 }] as const)("requires lifecycle and applicable TTL %j", assumptions => {
    const result = run(reuse, {}, assumptions);
    expect(row(result, "caching").reason).toMatch(/ttl/i);
    expect(result.monthlySavings).toBe(0);
  });
  it("distinguishes reusable prefix from realised reads and charges writes once", () => {
    const result = run(reuse, {}, cache);
    expect(result.selectedPlan.segments[0].cost).toMatchObject({
      monthlyOrdinaryInputTokens: 80_000_000, monthlyCacheReadTokens: 100_000_000,
      monthlyCacheWriteTokens: 20_000_000, inputCost: 160, cacheReadCost: 10, cacheWriteCost: 50,
    });
    expect(result.operationalMonthlyCost).toBe(720);
    reconcile(result);
  });
  it("rejects a write-heavy cache with negative savings", () => {
    const result = run(reuse, {}, { cacheHitRate: 0.1, cacheWriteRate: 0.9, cacheWriteTtlMinutes: 720 });
    expect(row(result, "caching").standalone?.monthlySavings).toBeLessThan(0);
    expect(result.monthlySavings).toBe(0);
  });
  it("prices implicit cache misses as ordinary input", () => {
    const result = run({ ...reuse, modelKey: "google:gemini-4-neon", inputTokensPerRequest: 5000 }, fixed, { cacheHitRate: 0.5 });
    expect(result.selectedPlan.segments[0].cost).toMatchObject({
      monthlyOrdinaryInputTokens: 352_500_000, monthlyCacheReadTokens: 147_500_000, monthlyCacheWriteTokens: 0,
    });
    expect(result.monthlySavings).toBeGreaterThan(0);
    reconcile(result);
  });

  it.each([
    ["google:gemini-4-carbon", 400, 7550, 2450],
    ["google:gemini-4-neon", 2049, 5901, 4099],
    ["google:gemini-4-neon", 2050, 7950, 2050],
    ["google:gemini-4-neon", 2051, 7949, 2051],
  ] as const)("prices %s follow-ups with %i new tokens", (modelKey, fresh, read, ordinary) => {
    const result = run({ modelKey, inputTokensPerRequest: 10_000, monthlyRequests: 1,
      repeatedPrefixPercent: (10_000 - fresh) / 100 }, fixed, { cacheHitRate: 1, geminiCachePattern: "follow_up" });
    expect(result.selectedPlan.segments[0].cost).toMatchObject({
      monthlyCacheReadTokens: read, monthlyOrdinaryInputTokens: ordinary, monthlyCacheWriteTokens: 0,
    });
    reconcile(result);
  });

  it("caps independent Gemini requests at the current recomputation window without snapping back", () => {
    const result = run({ modelKey: "google:gemini-4-neon", inputTokensPerRequest: 10_000, monthlyRequests: 1,
      repeatedPrefixPercent: 96 }, fixed, { cacheHitRate: 1, geminiCachePattern: "independent" });
    expect(result.selectedPlan.segments[0].cost).toMatchObject({
      monthlyCacheReadTokens: 7950, monthlyOrdinaryInputTokens: 2050,
    });
    reconcile(result);
  });

  it("keeps the documented minimum prefix check for Gemini projections", () => {
    const result = run({ modelKey: "google:gemini-4-neon", inputTokensPerRequest: 5000, repeatedPrefixPercent: 81.9 },
      fixed, { cacheHitRate: 1, geminiCachePattern: "independent" });
    expect(result.selectedPlan.strategies).toEqual([]);
    expect(row(result, "caching").reason).toContain("4096-token minimum");
  });

  it("applies the Gemini cache window before billing a mixed standard and batch plan", () => {
    const result = run({ modelKey: "google:gemini-4-neon", inputTokensPerRequest: 10_000, monthlyRequests: 2,
      repeatedPrefixPercent: 96, batchEligiblePercent: 50 }, fixed, { cacheHitRate: 1 });
    expect(result.selectedPlan.strategies).toEqual(["caching", "batching"]);
    expect(result.selectedPlan.segments.map(({ cost }) => [cost.processingMode, cost.monthlyCacheReadTokens,
      cost.monthlyOrdinaryInputTokens])).toEqual([["standard", 7550, 2450], ["batch", 7550, 2450]]);
    reconcile(result);
  });
  it("does not infer a minimum from storage prices", () => {
    const result = run({ ...chat, ...reuse, modelKey: lite }, fixed, { cacheHitRate: 1, cacheStorage: { storedTokens: 2000, billableHours: 24 } });
    expect(row(result, "caching").reason).toMatch(/minimum.*unknown/);
    expect(result.monthlySavings).toBe(0);
  });
  it("charges existing storage once across a split, excluding storage from the contract", () => {
    const result = run({ ...chat, modelKey: lite, batchEligiblePercent: 50,
      cache: { readTokensPerRequest: 1000, storage: { storedTokens: 2_000_000, billableHours: 12 } },
    }, fixed, { stacksWithCache: true, stacksWithBatch: true });
    expect(result.baseline.cacheStorageCost).toBe(24);
    expect(result.selectedPlan.segments.map(s => s.cost.cacheStorageCost)).toEqual([24, 0]);
    expect(result.commitment.excludedMonthlySpend).toBeCloseTo(24);
    reconcile(result);
  });
  it("blocks unknown cache pricing", () => {
    const result = optimiseWorkload({ ...chat, modelKey: "mistral:mistral-small-4-0-26-03", cache: { readTokensPerRequest: 10 } });
    expect(result).toMatchObject({ kind: "unresolved", baseline: { reason: "caching" } });
  });
  it("includes explicit storage in a projection with a synthetic verified minimum", () => {
    // Only change the eligibility fixture. All charges still come from the snapshot.
    const synthetic = catalogue.listModels().map(m => m.key === lite
      ? { ...m, minimumCacheablePrefixTokens: 1000, minimumCacheablePrefixStatus: "supported" as const } : m);
    const models = vi.spyOn(catalogue, "listModels").mockReturnValue(synthetic);
    try {
      const result = run({ ...chat, ...reuse, modelKey: lite }, fixed, {
        cacheHitRate: 0.5, cacheStorage: { storedTokens: 1_000_000, billableHours: 100 },
      });
      expect(row(result, "caching").standalone?.segments[0].cost.cacheStorageCost).toBe(100);
      expect(row(result, "caching").standalone?.monthlySavings).toBeCloseTo(-73);
      expect(result.monthlySavings).toBe(0);
    } finally {
      models.mockRestore();
    }
  });
});

describe("batch partitions and combined search", () => {
  it("reproduces the Sol 50% batch regression", () => {
    const result = run({ batchEligiblePercent: 50 });
    expect(result).toMatchObject({
      currentMonthlyCost: 900, operationalMonthlyCost: 675, operationalAnnualCost: 8100,
      monthlySavings: 225, annualSavings: 2700, savingsPercentage: 25,
      attribution: { modelSwitch: 0, caching: 0, routing: 0, batching: 225 },
    });
    expect(result.selectedPlan.segments.map(s => [s.cost.processingMode, s.cost.monthlyRequests, s.monthlyCost]))
      .toEqual([["standard", 50000, 450], ["batch", 50000, 225]]);
    expect(result.warnings.join(" ")).toContain("24-hour");
    reconcile(result);
  });
  it.each([[0, [7]], [50, [4, 3]], [100, [7]]])("allocates %i percent in whole requests", (batchEligiblePercent, counts) => {
    const result = run({ monthlyRequests: 7, batchEligiblePercent });
    expect(result.selectedPlan.segments.map(s => s.cost.monthlyRequests)).toEqual(counts);
    expect(result.selectedPlan.segments.at(-1)?.cost.processingMode).toBe(batchEligiblePercent ? "batch" : "standard");
    reconcile(result);
  });
  it.each([
    [preview, "unsupported_feature"], [deep, "unresolved_pricing"],
  ] as const)("blocks unsupported or unknown batch for %s", (modelKey, failure) => {
    const result = run({ ...chat, modelKey, batchEligiblePercent: 100 }, { ...fixed, includePreview: true, missingSchedulePolicy: "assume_peak" });
    expect(result.monthlySavings).toBe(0);
    expect(row(result, "batching").reason).toContain(failure);
  });
  it("uses the batch cache rates and does not add standalone opportunities", () => {
    const result = run({ ...reuse, batchEligiblePercent: 100 }, {}, cache);
    expect(result.selectedPlan.segments[0].cost).toMatchObject({
      processingMode: "batch", inputCost: 80, cacheReadCost: 5, cacheWriteCost: 25, outputCost: 250,
    });
    expect(row(result, "batching").standalone?.monthlySavings).toBe(450);
    expect(row(result, "caching").standalone?.monthlySavings).toBe(180);
    expect(result.attribution).toMatchObject({ caching: 180, batching: 360 });
    expect(result.monthlySavings).toBe(540);
    reconcile(result);
  });
  it("never stacks Groq cache and batch, retaining a negative cache marginal", () => {
    const result = run({ ...chat, modelKey: groq, batchEligiblePercent: 50, cache: { readTokensPerRequest: 1000 } }, fixed);
    expect(result.selectedPlan.segments.map(s => s.cost.monthlyCacheReadTokens)).toEqual([50_000_000, 0]);
    expect(result.attribution.caching).toBeLessThan(0);
    expect(result.attribution.batching).toBeGreaterThan(result.monthlySavings);
    reconcile(result);
  });
  it("retains a previously batched and cached baseline without claiming the same discounts", () => {
    const result = run({ ...reuse, processingMode: "batch", batchEligiblePercent: 100,
      cache: { readTokensPerRequest: 1000, writeTokensPerRequest: 200, writeTtlMinutes: 30 },
    }, {}, cache);
    expect(result.currentMonthlyCost).toBe(360);
    expect(result.selectedPlan.strategies).toEqual([]);
    expect(result.monthlySavings).toBe(0);
    reconcile(result);
  });
  it("prices switching, caching and batching together", () => {
    const result = run({ ...chat, ...reuse, batchEligiblePercent: 50 }, {}, cache);
    expect(result.selectedPlan.strategies).toEqual(["modelSwitch", "caching", "batching"]);
    expect(result.alternatives[0].standardMonthlyCost).toBe(45);
    expect(result.operationalMonthlyCost).toBeCloseTo(27.375);
    reconcile(result);
  });
  it("does not credit an existing batch discount to a new model migration", () => {
    const result = run({ ...chat, processingMode: "batch" });
    expect(result.operationalMonthlyCost).toBe(22.5);
    expect(result.selectedPlan.strategies).toEqual(["modelSwitch"]);
    expect(result.attribution).toMatchObject({ modelSwitch: 427.5, batching: 0 });
    reconcile(result);
  });
  it("evaluates more than the cheapest standard model", () => {
    const result = run({ ...chat, inputTokensPerRequest: 4000, outputTokensPerRequest: 0, repeatedPrefixPercent: 50 },
      migrate, { cacheHitRate: 0.9, cacheWriteRate: 0.1, cacheWriteTtlMinutes: 30 });
    expect(result.alternatives[0].modelKey).toBe("anthropic:claude-haiku-5-5");
    expect(result.selectedPlan.segments[0].cost.modelKey).toBe(luna);
    expect(result.operationalMonthlyCost).toBeLessThan(result.alternatives[0].standardMonthlyCost);
    reconcile(result);
  });
});

describe("routing and contracts", () => {
  it.each([0, 100])("requires two non-empty routes at %i percent", easyRequestPercent => {
    const result = run({}, {}, { ...split, easyRequestPercent });
    expect(result.selectedPlan.routing).toBeNull();
    expect(row(result, "routing").eligibility).toBe("ineligible");
  });
  it("uses the illustrative share only in a separate conditional scenario", () => {
    const result = run(chat, fixed);
    expect(result.conditionalRouting?.routing).toMatchObject({ illustrative: true, easyRequests: 30000 });
    expect(row(result, "routing").confidence).toBe("conditional");
    expect(result.suppliedAssumptions).not.toHaveProperty("easyRequestPercent");
    expect(result.defaults.illustrativeEasyPercent).toBe(30);
    expect(result.monthlySavings).toBe(0);
    expect(result.warnings.join(" ")).toMatch(/overhead is excluded/);
  });
  it("keeps Frontier for both routes unless the caller opts into another easy minimum", () => {
    const result = run({ modelKey: astra }, fixed, { easyRequestPercent: 25 });
    expect(result.selectedPlan.routing?.easyModelKey).toBe(sol.modelKey);
    expect(result.selectedPlan.segments.map(s => result.qualityEvidence[s.cost.modelKey]?.tier)).toEqual(["Frontier", "Frontier"]);
    reconcile(result);
  });
  it("permits explicit easy quality, exact allocations and a single routing fee", () => {
    const result = run({ monthlyRequests: 101 }, {}, { ...split, monthlyRoutingOverhead: 0.01 });
    expect(result.selectedPlan.routing).toMatchObject({ easyRequests: 25, complexRequests: 76, easyModelKey: luna });
    expect(result.operationalMonthlyCost).toBeCloseTo(76 * 0.009 + 25 * 0.00045 + 0.01);
    expect(result.commitment.excludedMonthlySpend).toBeCloseTo(0.01);
    reconcile(result);
  });
  it("rejects a loss after overhead", () => {
    const result = run({}, {}, { ...split, monthlyRoutingOverhead: 1000 });
    expect(row(result, "routing").standalone?.monthlySavings).toBeLessThan(0);
    expect(result.selectedPlan.routing).toBeNull();
  });
  it("uses neither route when a candidate exceeds context or output limits", () => {
    const result = run({ ...chat, inputTokensPerRequest: 200000 }, migrate, { easyRequestPercent: 30 });
    const segments = row(result, "routing").standalone?.segments;
    expect(segments).toHaveLength(2);
    for (const { cost } of segments ?? []) {
      expect(getModelByKey(cost.modelKey)?.contextWindowTokens).toBeGreaterThanOrEqual(200500);
      expect(getModelByKey(cost.modelKey)?.maxOutputTokens).toBeGreaterThanOrEqual(500);
    }
  });
  it("prices cache and batch independently on each route", () => {
    const result = run({ ...reuse, batchEligiblePercent: 50 }, {}, { ...split, ...cache });
    expect(result.selectedPlan.segments.map(s => s.cost.monthlyRequests)).toEqual([37500, 37500, 12500, 12500]);
    expect(result.selectedPlan.strategies).toEqual(["routing", "caching", "batching"]);
    reconcile(result);
  });
  it("applies 20% only to compatible residual spending", () => {
    const result = run({ batchEligiblePercent: 100 }, {}, { commitmentEligible: true, commitmentDiscount: 0.2, stacksWithBatch: true });
    expect(result.monthlySavings).toBe(450);
    expect(result.commitment).toMatchObject({
      status: "conditional", eligibleMonthlySpend: 450, monthlySavings: 90, finalMonthlyCost: 360, totalMonthlySavings: 540,
    });
    expect(row(result, "commitment").selected).toBe(false);
    reconcile(result);
  });
  it("does not presume stacking when contract compatibility is unknown", () => {
    const result = run({ batchEligiblePercent: 50 });
    expect(result.commitment).toMatchObject({ discount: 0.2, eligibleMonthlySpend: 450, excludedMonthlySpend: 225, monthlySavings: 90 });
    expect(result.operationalMonthlyCost).toBe(675);
    expect(run(reuse, {}, cache).commitment.monthlySavings).toBe(0);
    expect(run({ ...reuse, batchEligiblePercent: 100 }, {}, { ...cache, stacksWithBatch: true }).commitment.monthlySavings).toBe(0);
  });
  it("accepts configurable terms and explicit ineligibility", () => {
    expect(run({}, {}, { commitmentDiscount: 0.1 }).commitment.monthlySavings).toBe(90);
    expect(run({}, {}, { commitmentEligible: false }).commitment).toMatchObject({ status: "ineligible", monthlySavings: 0 });
  });
});

describe("validation, portfolios and dashboard classification", () => {
  it.each([
    { repeatedPrefixPercent: -1 }, { batchEligiblePercent: 101 }, { monthlyRequests: 0.2 },
    { monthlyRequests: Number.POSITIVE_INFINITY }, { inputTokensPerRequest: NaN }, { id: " " },
    { modelKey: "openai:missing" }, { outputTokensPerRequest: 128001 }, { cache: { readTokensPerRequest: 2001 } },
  ] as const)("rejects invalid inputs %j", changes => {
    expect(optimiseWorkload({ ...sol, ...changes }).kind).toBe("invalid_input");
  });
  it.each([
    { cacheHitRate: 0.8, cacheWriteRate: 0.3 }, { commitmentDiscount: 20 }, { monthlyRoutingOverhead: -1 },
    { cacheStorage: { storedTokens: 2000, billableHours: 800 } }, { easyRequestPercent: Infinity },
  ])("validates supplied assumptions %j", assumptions => {
    expect(optimiseWorkload(sol, {}, assumptions).kind).toBe("invalid_input");
  });
  it("returns a null percentage for zero spend", () => {
    const result = run({ monthlyRequests: 0 });
    expect(result).toMatchObject({ savingsPercentage: null, monthlySavings: 0 });
    expect(result.alternatives[0].savingsPercentage).toBeNull();
    reconcile(result);
  });
  it("preserves an unresolved baseline and conservative schedule provenance", () => {
    const workload = { ...chat, modelKey: deep } as const;
    const result = optimiseWorkload(workload);
    expect(result).toMatchObject({ kind: "unresolved", baseline: { reason: "missing_schedule" }, pricingSnapshotDate: "2026-12-21" });
    expect(result).not.toHaveProperty("monthlySavings");
    expect(result).not.toHaveProperty("savingsPercentage");
    expect(run(workload, { missingSchedulePolicy: "assume_peak" }).baseline.assumptions.join(" ")).toMatch(/Conservative peak/);
  });
  it("is deterministic, serialisable and finite", () => {
    const evaluate = () => run({ ...reuse, batchEligiblePercent: 37.5 }, migrate, { ...cache, ...split });
    const result = evaluate();
    expect(result).toEqual(evaluate());
    JSON.stringify(result, (_, value) => {
      if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
      return value;
    });
    reconcile(result);
  });
  it("weights savings by baseline spending, retaining local assumptions", () => {
    const portfolio = optimisePortfolio([
      { ...sol, batchEligiblePercent: 50, assumptions: { stacksWithBatch: true } },
      { ...chat, monthlyRequests: 50000 },
    ]);
    if (portfolio.kind !== "success") throw new Error("Expected complete totals");
    expect(portfolio.totals).toMatchObject({
      currentMonthlyCost: 1350, currentAnnualCost: 16200, operationalMonthlyCost: 697.5, operationalAnnualCost: 8370,
      monthlySavings: 652.5, annualSavings: 7830, conditionalCommitmentSavings: 139.5, conditionalFinalMonthlyCost: 558,
      attribution: { modelSwitch: 427.5, batching: 225, caching: 0, routing: 0 },
    });
    expect(portfolio.totals.savingsPercentage).toBeCloseTo(48.3333333);
    expect(classifySavings(portfolio)).toBe("standard_report");
  });
  it("never publishes partial spending as complete or triggers a high CTA", () => {
    const portfolio = optimisePortfolio([{ ...chat, modelKey: astra }, { ...sol, modelKey: deep }]);
    expect(portfolio).toMatchObject({ kind: "partial", knownTotals: { monthlySavings: 3555 }, unresolvedIds: ["code"] });
    expect(portfolio).not.toHaveProperty("totals");
    expect(classifySavings(portfolio)).toBe("incomplete");
  });
  it("returns no totals if all lines fail", () => {
    const portfolio = optimisePortfolio([{ ...chat, modelKey: enterprise }]);
    expect(portfolio).toMatchObject({ kind: "unresolved", knownTotals: null });
    expect(classifySavings(portfolio)).toBe("incomplete");
  });
  it("rejects empty portfolios and duplicate trimmed IDs", () => {
    expect(optimisePortfolio([]).kind).toBe("invalid_input");
    expect(optimisePortfolio([chat, { ...sol, id: " chat " }])).toMatchObject({
      kind: "invalid_input", issues: [{ path: ["workloads", "1", "id"] }],
    });
  });
  it.each([
    [0, "low_savings_price_alert"], [49.99, "low_savings_price_alert"], [50, "standard_report"],
    [1000, "standard_report"], [1000.01, "meterline_consultation"],
  ] as const)("uses the operational CTA at USD %i", (monthlySavings, expected) => {
    expect(classifySavings({ kind: "success", monthlySavings })).toBe(expected);
  });
  it("does not inflate CTA with a conditional contract", () => {
    const result = run();
    expect(result.commitment.monthlySavings).toBeGreaterThan(50);
    expect(classifySavings(result)).toBe("low_savings_price_alert");
  });
});
