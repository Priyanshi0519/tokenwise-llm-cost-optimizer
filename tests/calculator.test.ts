import { describe, expect, it, vi } from "vitest";
import { getModelByKey } from "../src/catalogue/models";
import { calculateBaselineCost } from "../src/cost-engine";
import { optimiseWorkload } from "../src/optimisation";
import { calculatePortfolio, resultForDraft } from "../src/calculator/calculation";
import {
  addWorkload, blankWorkload, defaultDraft, draftFromWorkload, exampleDraft, isBlankDraft, MAX_WORKLOADS,
  loadBrowserDraft, readDraft, removeWorkload, saveBrowserDraft, selectModel, selectProvider, selectableModels, serialiseDraft, STORAGE_KEY, updatePreferences,
  type CalculatorDraft, type WorkloadDraft,
} from "../src/calculator/draft";
import { pricingMessage, spendingPreview, validateDraft } from "../src/calculator/validation";

function patchLine(form: CalculatorDraft, data: Partial<WorkloadDraft>): CalculatorDraft {
  return { ...form, workloads: [{ ...form.workloads[0], ...data }, ...form.workloads.slice(1)] };
}

function submission(form: CalculatorDraft) {
  const { submission, lines } = validateDraft(form);
  if (!submission) throw new Error(JSON.stringify(lines.map(line => line.errors)));
  return submission;
}

describe("calculator workload editing", () => {
  it("preserves Gemini cache traffic through a draft and its engine submission", () => {
    const form = patchLine(exampleDraft(), {
      providerId: "google", modelKey: "google:gemini-4-neon", inputTokensPerRequest: "10000",
      repeatedPrefixPercent: "96", cacheHitRate: "100", geminiCachePattern: "independent",
    });
    const restored = readDraft(serialiseDraft(form));
    expect(restored?.workloads[0].geminiCachePattern).toBe("independent");
    expect(submission(restored!).workloads[0].assumptions?.geminiCachePattern).toBe("independent");
    expect(submission(patchLine(form, { geminiCachePattern: "" })).workloads[0].assumptions?.geminiCachePattern).toBeUndefined();
  });

  it("starts with an editable workload and standard uncached usage", () => {
    const form = defaultDraft("initial");
    expect(form).toMatchObject({
      workloads: [{ id: "initial", name: "", modelKey: "", monthlyRequests: "", repeatedPrefixPercent: "0",
        batchEligiblePercent: "0", current: { processingMode: "standard", readTokens: "" },
      }],
      preferences: { allowCrossProvider: false, includePreview: false, assumePeak: false },
    });
    expect(validateDraft(form).submission).toBeNull();
  });

  it("filters selectable models by provider, public eligibility and preview opt-in", () => {
    expect(selectableModels("", false)).toEqual([]);
    expect(selectableModels("openai", false)).toHaveLength(3);
    expect(selectableModels("groq", false)).toHaveLength(2);
    expect(selectableModels("groq", true).map(model => model.availability)).toContain("preview");
    expect(selectableModels("groq", true).map(model => model.availability)).not.toContain("enterprise_contact_sales");
  });

  it("clears incompatible selections and model-specific usage when changing providers", () => {
    const line = { ...exampleDraft().workloads[0], cacheWriteTtl: "5", cacheHitRate: "70" };
    expect(selectProvider(line, "openai")).toBe(line);
    expect(selectProvider(line, "anthropic")).toMatchObject({
      providerId: "anthropic", modelKey: "", cacheWriteTtl: "", cacheHitRate: "70", name: line.name, id: line.id,
    });
    expect(selectModel(line, "openai:gpt-6-luna").id).toBe(line.id);
  });

  it("adds, duplicates and removes independent workloads with stable unique IDs", () => {
    const start = exampleDraft();
    const original = start.workloads[0];
    const expanded = addWorkload(addWorkload(start), original);
    const [, added, duplicate] = expanded.workloads;
    expect(new Set(expanded.workloads.map(line => line.id)).size).toBe(3);
    expect(added).toMatchObject({ name: "", providerId: "", monthlyRequests: "" });
    expect(duplicate).toMatchObject({ name: "Code review assistant (copy)", modelKey: original.modelKey, current: original.current });
    expect(duplicate.current).not.toBe(original.current);
    duplicate.current.readTokens = "42";
    expect(original.current.readTokens).toBe("");
    expect(removeWorkload(expanded, added.id).workloads.map(line => line.id)).toEqual([original.id, duplicate.id]);
    expect(removeWorkload(start, original.id)).toBe(start);
  });

  it("enforces the same maximum for adding, duplicating and submitting", () => {
    let form = exampleDraft();
    for (let index = 1; index < MAX_WORKLOADS; index++) form = addWorkload(form);
    expect(form.workloads).toHaveLength(MAX_WORKLOADS);
    expect(addWorkload(form)).toBe(form);
    expect(addWorkload(form, form.workloads[0])).toBe(form);
    expect(validateDraft({ ...form, workloads: [...form.workloads, blankWorkload()] }).formError).toContain(String(MAX_WORKLOADS));
  });

  it("rejects duplicate identifiers and mismatched model providers", () => {
    const form = exampleDraft();
    expect(validateDraft({ ...form, workloads: [...form.workloads, ...form.workloads] }).lines[1].errors.id).toMatch(/unique/);
    expect(validateDraft(patchLine(form, { providerId: "groq" })).lines[0].errors.modelKey).toMatch(/provider/);
  });

  it("requires preview opt-in for form validation and clears the model when previews are disabled", () => {
    const form = patchLine(exampleDraft(), { providerId: "groq", modelKey: "groq:qwen/qwen3.8-27b" });
    expect(validateDraft(form).lines[0].errors.modelKey).toMatch(/opt-in/);
    const optedIn = updatePreferences(form, { ...form.preferences, includePreview: true });
    expect(submission(optedIn).preferences.includePreview).toBe(true);
    expect(validateDraft(optedIn).lines[0].baseline?.kind).toBe("success");
    expect(updatePreferences(optedIn, form.preferences).workloads[0].modelKey).toBe("");
  });

  it("requires example replacement confirmation only when a draft has something to replace", () => {
    const blank = defaultDraft("blank");
    expect(isBlankDraft(blank)).toBe(true);
    expect(isBlankDraft(readDraft(serialiseDraft(blank))!)).toBe(true);
    expect(isBlankDraft(patchLine(blank, { monthlyRequests: "0" }))).toBe(false);
    expect(isBlankDraft(updatePreferences(blank, { ...blank.preferences, includePreview: true }))).toBe(false);
    expect(isBlankDraft(addWorkload(blank))).toBe(false);
  });
});

describe("calculator validation and mapping", () => {
  it.each(["-1", "1.5", "NaN", "1e3", "9007199254740992", ""])("rejects an invalid monthly request count %j", monthlyRequests => {
    const form = patchLine(exampleDraft(), { monthlyRequests });
    expect(validateDraft(form).lines[0].errors.monthlyRequests).toBe("Enter a valid monthly request count.");
    expect(validateDraft(form).submission).toBeNull();
  });

  it("keeps empty, invalid and zero token fields distinct", () => {
    const form = exampleDraft();
    expect(validateDraft(patchLine(form, { inputTokensPerRequest: "" })).lines[0].errors.inputTokensPerRequest).toMatch(/valid/);
    expect(validateDraft(patchLine(form, { outputTokensPerRequest: "-5" })).lines[0].errors.outputTokensPerRequest).toMatch(/valid/);
    const zero = submission(patchLine(form, { monthlyRequests: "0", inputTokensPerRequest: "0", outputTokensPerRequest: "0" }));
    expect(zero.workloads[0]).toMatchObject({ monthlyRequests: 0, inputTokensPerRequest: 0, outputTokensPerRequest: 0 });
    expect(calculatePortfolio(zero).result).toMatchObject({ kind: "success", totals: { savingsPercentage: null, monthlySavings: 0 } });
  });

  it("rejects invalid percentages individually and keeps fractional percentages", () => {
    const form = patchLine(exampleDraft(), { repeatedPrefixPercent: "101", batchEligiblePercent: "-0.5", cacheHitRate: " " });
    expect(validateDraft(form).lines[0].errors).toMatchObject({
      repeatedPrefixPercent: "Enter a percentage between 0 and 100.",
      batchEligiblePercent: "Enter a percentage between 0 and 100.",
    });
    expect(submission(patchLine(form, { repeatedPrefixPercent: "40.5", batchEligiblePercent: "0.5" })).workloads[0])
      .toMatchObject({ repeatedPrefixPercent: 40.5, batchEligiblePercent: 0.5 });
  });

  it("rejects decimals that round down to a limit or underflow to zero", () => {
    const form = patchLine(exampleDraft(), {
      repeatedPrefixPercent: "100.000000000000001",
      easyRequestPercent: "1e-400",
      cacheHitRate: "5e-324",
      monthlyRoutingOverhead: "9007199254740991.1",
    });
    const evaluation = validateDraft(form);
    expect(evaluation.lines[0].errors).toMatchObject({
      repeatedPrefixPercent: expect.any(String), easyRequestPercent: expect.any(String),
      cacheHitRate: expect.any(String), monthlyRoutingOverhead: expect.any(String),
    });
    expect(evaluation.submission).toBeNull();
    expect(submission(patchLine(exampleDraft(), { batchEligiblePercent: "1.000e2", cacheHitRate: "0e-400" })).workloads[0])
      .toMatchObject({ batchEligiblePercent: 100, assumptions: { cacheHitRate: 0 } });
  });

  it("surfaces engine token limits, context windows and overflow on the corresponding fields", () => {
    const form = exampleDraft();
    const model = getModelByKey(form.workloads[0].modelKey)!;
    expect(validateDraft(patchLine(form, { outputTokensPerRequest: String(model.maxOutputTokens! + 1) })).lines[0].errors.outputTokensPerRequest).toMatch(/maximum/);
    const context = patchLine(form, { modelKey: "openai:gpt-6-luna" });
    const luna = getModelByKey(context.workloads[0].modelKey)!;
    expect(validateDraft(patchLine(context, { inputTokensPerRequest: String(luna.contextWindowTokens), outputTokensPerRequest: "1" })).lines[0].errors.inputTokensPerRequest).toMatch(/context/);
    expect(validateDraft(patchLine(form, { monthlyRequests: String(Number.MAX_SAFE_INTEGER) })).lines[0].errors.inputTokensPerRequest).toMatch(/safe integer/);
  });

  it("keeps observed usage separate from mapped optimisation assumptions", () => {
    let form = patchLine(exampleDraft(), {
      repeatedPrefixPercent: "55", cacheHitRate: "62.5", cacheWriteRate: "12.5", cacheWriteTtl: "5",
      easyRequestPercent: "38.5", monthlyRoutingOverhead: "25.50", commitmentEligible: "yes", commitmentDiscount: "18",
      stacksWithCache: "yes", stacksWithBatch: "no", scheduledAt: "2026-12-21T07:30", isChinesePublicHoliday: "no",
    });
    form = patchLine(form, { current: { ...form.workloads[0].current, processingMode: "batch", readTokens: "32" } });
    form = updatePreferences(form, { allowCrossProvider: true, includePreview: true, assumePeak: true });
    const mapped = submission(form);
    expect(mapped.preferences).toMatchObject({ allowCrossProvider: true, includePreview: true, missingSchedulePolicy: "assume_peak" });
    const input = mapped.workloads[0];
    expect(input).toMatchObject({
      modelKey: "openai:gpt-6.2-sol", monthlyRequests: 100_000, inputTokensPerRequest: 2_000, outputTokensPerRequest: 500,
      taskType: "code_generation", qualityRequirement: "must_stay_frontier",
      processingMode: "batch", cache: { readTokensPerRequest: 32 },
      schedule: { scheduledAt: new Date("2026-12-21T07:30Z"), isChinesePublicHoliday: false },
      assumptions: {
        cacheHitRate: 0.625, cacheWriteRate: 0.125, cacheWriteTtlMinutes: 5,
        easyRequestPercent: 38.5, monthlyRoutingOverhead: 25.5, commitmentEligible: true,
        commitmentDiscount: 0.18, stacksWithCache: true, stacksWithBatch: false,
      },
    });
    expect(draftFromWorkload(input, "Restored").scheduledAt).toBe("2026-12-21T07:30");
  });

  it.each(["0", "2.25", "743.99", "744"])("accepts %s current storage hours after draft restoration", storageHours => {
    const form = exampleDraft();
    const restored = readDraft(serialiseDraft(patchLine(form, {
      providerId: "google", modelKey: "google:gemini-3.5-flash-lite",
      current: { ...form.workloads[0].current, storedTokens: "1000000", storageHours },
    })))!;
    expect(submission(restored).workloads[0].cache?.storage?.billableHours).toBe(Number(storageHours));
  });

  it.each(["744.01", "745", "7440", "-1", "Infinity", "NaN"])("keeps invalid restored storage value %s editable and blocks calculation", storageHours => {
    const form = exampleDraft();
    const restored = readDraft(serialiseDraft(patchLine(form, {
      providerId: "google", modelKey: "google:gemini-3.5-flash-lite",
      current: { ...form.workloads[0].current, storedTokens: "1000000", storageHours },
    })))!;
    expect(restored.workloads[0].current.storageHours).toBe(storageHours);
    const evaluated = validateDraft(restored);
    expect(evaluated.submission).toBeNull();
    expect(evaluated.lines[0].errors["current.storageHours"]).toContain("744");
  });

  it("converts cache percentages without a binary division before the allocation", () => {
    const form = patchLine(exampleDraft(), {
      inputTokensPerRequest: "1100", repeatedPrefixPercent: "100", batchEligiblePercent: "0",
      cacheHitRate: "71.3", cacheWriteRate: "2.87e1", cacheWriteTtl: "30",
    });
    const input = submission(form);
    expect(input.workloads[0].assumptions).toMatchObject({ cacheHitRate: 0.713, cacheWriteRate: 0.287 });
    const { result } = calculatePortfolio(input);
    expect(result).toMatchObject({ kind: "success", workloads: [{ selectedPlan: { segments: [
      { cache: { readTokensPerRequest: 784, writeTokensPerRequest: 316 } },
    ] } }] });
    expect(submission(patchLine(form, draftFromWorkload(input.workloads[0], "Restored"))).workloads[0].assumptions)
      .toEqual(input.workloads[0].assumptions);
  });

  it("maps proposed and existing storage independently and requires both fields when storage is declared", () => {
    const form = patchLine(exampleDraft(), {
      providerId: "google", modelKey: "google:gemini-3.5-flash-lite", cacheStoredTokens: "3000",
    });
    expect(validateDraft(form).lines[0].errors.cacheStorageHours).toMatch(/duration/);
    const current = { ...form.workloads[0].current, storedTokens: "2000" };
    expect(validateDraft(patchLine(form, { current })).lines[0].errors["current.storageHours"]).toMatch(/duration/);
    expect(submission(patchLine(form, { cacheStorageHours: "7.5", current: { ...current, storageHours: "5.5" } })).workloads[0])
      .toMatchObject({ cache: { storage: { storedTokens: 2000, billableHours: 5.5 } }, assumptions: { cacheStorage: { storedTokens: 3000, billableHours: 7.5 } } });
  });

  it("rejects overlapping cache-hit and write assumptions and invalid working modes", () => {
    const form = exampleDraft();
    expect(validateDraft(patchLine(form, { cacheHitRate: "80", cacheWriteRate: "40" })).lines[0].errors.cacheWriteRate).toMatch(/disjoint/);
    const current = { ...form.workloads[0].current, processingMode: "batch" as const, readTokens: "50" };
    const groq = patchLine(form, { providerId: "groq", modelKey: "groq:openai/gpt-oss-120b", current });
    expect(validateDraft(groq).lines[0].errors["current.processingMode"]).toBeTruthy();
  });

  it("does not fill unprovided cache, routing or contract assumptions", () => {
    const input = submission(patchLine(exampleDraft(), { repeatedPrefixPercent: "80" })).workloads[0];
    expect(input.assumptions?.cacheHitRate).toBeUndefined();
    expect(input.assumptions?.easyRequestPercent).toBeUndefined();
    expect(input.assumptions?.commitmentDiscount).toBeUndefined();
    expect(input.assumptions?.stacksWithBatch).toBeUndefined();
  });
});

describe("calculator persistence", () => {
  it("loads without writing and only saves or clears the calculator key on explicit changes", () => {
    const form = addWorkload(patchLine(exampleDraft(), { monthlyRequests: "", cacheHitRate: "62.5", stacksWithCache: "yes" }));
    const storage = {
      getItem: vi.fn(() => serialiseDraft(form)),
      setItem: vi.fn<(key: string, value: string) => void>(),
      removeItem: vi.fn(),
    };
    expect(loadBrowserDraft(() => storage)).toEqual({ draft: form, notice: "" });
    expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(STORAGE_KEY);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(saveBrowserDraft(form, () => storage)).toBe("");
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(storage.setItem.mock.calls[0][0]).toBe(STORAGE_KEY);
    expect(readDraft(storage.setItem.mock.calls[0][1])).toEqual(form);
    expect(saveBrowserDraft(null, () => storage)).toBe("");
    expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(STORAGE_KEY);
  });

  it("keeps the form usable when storage is blocked and rejects extra fields on write", () => {
    const unavailable = () => { throw new Error("Blocked"); };
    expect(loadBrowserDraft(unavailable)).toMatchObject({ notice: expect.stringContaining("unavailable"), draft: { example: false } });
    expect(saveBrowserDraft(exampleDraft(), unavailable)).toMatch(/could not be saved/);
    expect(saveBrowserDraft(null, unavailable)).toMatch(/saved copy could not be removed/);
    const storage = { setItem: vi.fn(), removeItem: vi.fn() };
    const form = { ...exampleDraft(), extra: "outside the form schema" };
    expect(saveBrowserDraft(form, () => storage)).toMatch(/could not be saved/);
    expect(storage.setItem).not.toHaveBeenCalled();
  });
  it("restores editable text (including incomplete values), preferences and stable IDs", () => {
    const form = addWorkload(patchLine(exampleDraft(), { monthlyRequests: "", cacheHitRate: "." }));
    form.preferences.allowCrossProvider = true;
    expect(readDraft(serialiseDraft(form))).toEqual(form);
  });

  it.each([null, "{", "{}", '{"version":1,"form":{"workloads":[]}}', '{"version":2}'])("rejects corrupt or mismatched data %j", raw => {
    expect(readDraft(raw)).toBeNull();
  });

  it("rejects over-limit or duplicate persisted drafts and never serialises results", () => {
    const form = exampleDraft();
    expect(readDraft(serialiseDraft({ ...form, workloads: [...form.workloads, ...form.workloads] }))).toBeNull();
    const persisted = JSON.parse(serialiseDraft(form));
    expect(Object.keys(persisted)).toEqual(["version", "form"]);
    expect(Object.keys(persisted.form)).toEqual(["workloads", "preferences", "example"]);
  });

  it("reset creates a fresh blank workload and restores default preferences", () => {
    const old = exampleDraft();
    const reset = defaultDraft();
    expect(reset.workloads[0].id).not.toBe(old.workloads[0].id);
    expect(reset.example).toBe(false);
    expect(reset.workloads[0].name).toBe("");
    expect(reset.preferences).toEqual({ allowCrossProvider: false, includePreview: false, assumePeak: false });
  });
});

describe("calculator engine integration", () => {
  it("aggregates multiple priced workloads while preserving zero baselines and safe large counts", () => {
    const form = exampleDraft();
    const zero = { ...form.workloads[0], id: "zero-requests", monthlyRequests: "0" };
    const mixed = { ...form, workloads: [...form.workloads, zero, { ...form.workloads[0], id: "second-priced" }] };
    expect(calculatePortfolio(submission(mixed))).toMatchObject({
      classification: "standard_report",
      result: { kind: "success", totals: { currentMonthlyCost: 1800, operationalMonthlyCost: 1350,
        monthlySavings: 450, annualSavings: 5400, savingsPercentage: 25 },
        workloads: [expect.any(Object), { currentMonthlyCost: 0, savingsPercentage: null }, expect.any(Object)],
      },
    });
    const large = patchLine(form, { monthlyRequests: String(Number.MAX_SAFE_INTEGER), inputTokensPerRequest: "1", outputTokensPerRequest: "0", batchEligiblePercent: "45" });
    const evaluated = validateDraft(large);
    const current = spendingPreview(evaluated.lines);
    expect(current.requests).toBe(BigInt(Number.MAX_SAFE_INTEGER));
    expect(Number.isFinite(current.monthly)).toBe(true);
    expect(calculatePortfolio(submission(large)).result).toMatchObject({
      kind: "success", totals: { currentMonthlyCost: current.monthly },
      workloads: [{ selectedPlan: { segments: [
        { cost: { processingMode: "standard", monthlyRequests: 4953959590107546 } },
        { cost: { processingMode: "batch", monthlyRequests: 4053239664633445 } },
      ] } }],
    });
  });
  it("calculates the example from the existing baseline, workload and portfolio APIs", () => {
    const form = exampleDraft();
    const submitted = submission(form);
    const [{ assumptions, id, repeatedPrefixPercent, batchEligiblePercent, ...observed }] = submitted.workloads;
    const baseline = calculateBaselineCost({ ...observed, processingMode: "standard" });
    expect(baseline).toMatchObject({ kind: "success", monthlyTotal: 900 });
    const line = optimiseWorkload({ ...observed, id, repeatedPrefixPercent, batchEligiblePercent }, submitted.preferences, assumptions);
    const { result, classification } = calculatePortfolio(submitted);
    expect(result).toMatchObject({
      kind: "success", workloads: [line], totals: { currentMonthlyCost: 900, operationalMonthlyCost: 675, monthlySavings: 225,
        annualSavings: 2700, savingsPercentage: 25, conditionalCommitmentSavings: 90,
      },
    });
    expect(classification).toBe("standard_report");
  });

  it("keeps unresolved pricing and known spending separate until schedule details are supplied", () => {
    const form = exampleDraft();
    const deepseek = {
      ...form.workloads[0], id: "time", name: "Scheduled workload", providerId: "deepseek" as const, modelKey: "deepseek:deepseek-v4-pro",
    };
    const mixed = { ...form, workloads: [...form.workloads, deepseek] };
    const evaluation = validateDraft(mixed);
    const unresolved = evaluation.lines[1].baseline;
    expect(unresolved?.kind === "unresolved_pricing" && pricingMessage(unresolved)).toMatch(/scheduling/);
    expect(spendingPreview(evaluation.lines)).toMatchObject({ monthly: 900, requests: BigInt(200000), priced: 1, complete: false });
    expect(calculatePortfolio(submission(mixed))).toMatchObject({
      result: { kind: "partial", unresolvedIds: ["time"], knownTotals: { currentMonthlyCost: 900 } }, classification: "incomplete",
    });
    expect(calculatePortfolio(submission({ ...form, workloads: [deepseek] }))).toMatchObject({
      result: { kind: "unresolved", knownTotals: null }, classification: "incomplete",
    });
    expect(spendingPreview(validateDraft({ ...form, workloads: [deepseek] }).lines)).toMatchObject({
      monthly: null, hasUnresolved: true, complete: false,
    });
    const peak = updatePreferences(mixed, { ...form.preferences, assumePeak: true });
    expect(calculatePortfolio(submission(peak)).result.kind).toBe("success");
  });

  it("prices the explicit UTC schedule and validates invalid schedule text", () => {
    const form = patchLine(exampleDraft(), {
      providerId: "deepseek", modelKey: "deepseek:deepseek-v4-pro",
      scheduledAt: "2026-12-21T03:00", isChinesePublicHoliday: "no",
    });
    expect(validateDraft(form).lines[0].baseline).toMatchObject({ kind: "success", pricingBand: { bandId: "peak" } });
    expect(validateDraft(patchLine(form, { scheduledAt: "2026-02-30T01:00" })).lines[0].errors.scheduledAt).toMatch(/valid/);
  });

  it("keeps conditional routing and hypothetical contracts outside operational totals and CTA classification", () => {
    const draft = patchLine(exampleDraft(), { taskType: "chat", qualityRequirement: "must_stay_frontier",
      monthlyRequests: "10000", batchEligiblePercent: "0", commitmentDiscount: "99",
    });
    const calculation = calculatePortfolio(submission(draft));
    expect(calculation).toMatchObject({ classification: "low_savings_price_alert", result: {
      kind: "success", totals: { monthlySavings: 0 }, workloads: [{ conditionalRouting: null }],
    } });
    const high = patchLine(exampleDraft(), { monthlyRequests: "1000000" });
    expect(calculatePortfolio(submission(high)).classification).toBe("meterline_consultation");
    const mixed = patchLine(exampleDraft(), { taskType: "chat", qualityRequirement: "good_enough_is_fine", batchEligiblePercent: "0" });
    const { result } = calculatePortfolio(submission(updatePreferences(mixed, { ...mixed.preferences, allowCrossProvider: true })));
    expect(result.kind).toBe("success");
    if (result.kind !== "success") return;
    const line = result.workloads[0];
    expect(line.kind).toBe("success");
    if (line.kind !== "success") return;
    expect(line.selectedPlan.routing).toBeNull();
    expect(line.conditionalRouting?.routing?.illustrative).toBe(true);
    expect(result.totals.monthlySavings).toBe(line.monthlySavings);
    expect(result.totals.conditionalCommitmentSavings).toBeGreaterThan(0);
  });

  it("only displays results calculated for the unchanged draft", () => {
    const form = exampleDraft();
    const calculation = calculatePortfolio(submission(form));
    expect(resultForDraft({ source: form, calculation }, form)).toBe(calculation);
    expect(resultForDraft({ source: form, calculation }, patchLine(form, { monthlyRequests: "140000" }))).toBeNull();
    expect(resultForDraft({ source: form, calculation }, readDraft(serialiseDraft(form))!)).toBeNull();
  });
});
