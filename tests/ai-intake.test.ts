import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { expandExtraction, normaliseExtraction, normaliseExtractionResult } from "../src/ai-intake/normalisation";
import { resolveIntakeModel } from "../src/ai-intake/model-resolution";
import { extractionSchema, type ExtractedWorkload } from "../src/ai-intake/schema";
import { wireSchema } from "../src/ai-intake/wire";
import {
  addWorkload, defaultDraft, editWorkload, exampleDraft, MAX_WORKLOADS, readDraft, removeWorkload, replaceWithIntake,
  saveBrowserDraft, scrubBrowserDraft, selectModel, serialiseDraft, STORAGE_KEY,
} from "../src/calculator/draft";
import { confirmIntake } from "../src/calculator/provenance";
import { spendingStatus, validateDraft } from "../src/calculator/validation";
import { WorkloadCard } from "../src/components/calculator/workload-card";
import { Review, SpendingPanel } from "../src/components/calculator/workload-review";
import { controlledSupportDescription, controlledSupportWorkload, description, inferred, missing, provided, wireWorkload, workload } from "./fixtures/ai-intake";

function fromWire(source: string, ...workloads: ReturnType<typeof wireWorkload>[]) {
  const expanded = expandExtraction(wireSchema.parse({ overflow: false, workloads }));
  return expanded.ok ? normaliseExtractionResult(expanded.data, source) : expanded;
}

const emptyWire = wireWorkload({
  name: null, provider: null, model: null, requests: null, input: null, output: null, task: null,
  quality: null, prefix: null, batch: null, mode: null, cacheRead: null, cacheHit: null, easy: null,
});

describe("source evidence regressions", () => {
  const audit = "Private ticket. 1,500 input tokens and 60 output tokens. Standard mode. We require frontier quality.";
  const incorrect = { ...emptyWire, name: "Private ticket", input: "500 input tokens", output: "60 output tokens",
    mode: { value: "batch", quote: "Standard mode" }, quality: { value: "cheapest_that_works", quote: "frontier quality" },
  } as const;

  it("keeps grounded fields when other evidence is invalid", () => {
    expect(fromWire(audit, incorrect)).toMatchObject({ ok: true, data: { workloads: [{
      inputTokensPerRequest: "", outputTokensPerRequest: "60", qualityRequirement: "",
      current: { processingMode: "" },
    }] } });
    const quality = { value: "must_stay_frontier", quote: "frontier quality" } as const;
    expect(fromWire(audit, { ...incorrect, input: "1,500 input tokens", quality, mode: { value: "standard", quote: "Standard mode" } }))
      .toMatchObject({ ok: true, data: { workloads: [{
        inputTokensPerRequest: "1500", outputTokensPerRequest: "60", qualityRequirement: "must_stay_frontier",
        current: { processingMode: "standard" },
      }] } });
  });

  it.each([
    ["1,500 input tokens", "500 input tokens"], ["150 input tokens", "50 input tokens"],
    ["2.5 input tokens", "5 input tokens"], ["2.5 input tokens", "2"],
    ["−500 input tokens", "500 input tokens"], ["- 500 input tokens", "500 input tokens"],
    ["- 500 input tokens", "- 500 input tokens"], ["+500 input tokens", "500 input tokens"],
    ["120% input growth", "20"], ["20 percent", "20"], ["1.5 million input tokens", "1.5"],
    ["500 output tokens", "500 output tokens"], ["output tokens: 500", "500"],
    ["500 tokens of output", "500 tokens"], ["500 input tokens per day", "500 input tokens"],
  ])("rejects %s when supplied as input evidence %s", (source, input) => {
    expect(fromWire(source, { ...emptyWire, input }).ok).toBe(false);
  });

  it("rejects a clipped percentage, a swapped output quote and a mismatched request period", () => {
    expect(fromWire("120% of requests", { ...emptyWire, batch: "20% of requests" }).ok).toBe(false);
    expect(fromWire("100 input tokens and 40 output tokens", {
      ...emptyWire, input: "40 output tokens", output: "100 input tokens",
    }).ok).toBe(false);
    expect(fromWire("100 input tokens", { ...emptyWire, output: "100 input tokens" }).ok).toBe(false);
    expect(mapped({ requests: provided({ count: 2000, basis: "month" }, "2k daily requests") },
      description + " 2k daily requests.").workloads[0].monthlyRequests).toBe("");
    expect(fromWire("Daily volume: 500 requests per month", { ...emptyWire, requests: "500 requests per month" }).ok).toBe(false);
  });

  it("keeps punctuation, abbreviations, decimal percentages and daily conversion", () => {
    const input = fromWire("Usage: (1,500 input tokens), 0.2k output tokens. 2k daily requests. Reuse 12.5% of the prefix.", {
      ...emptyWire, input: "1,500 input tokens", output: "0.2k output tokens", requests: "2k daily requests", prefix: "12.5%",
    });
    expect(input).toMatchObject({ ok: true, data: { workloads: [{
      inputTokensPerRequest: "1500", outputTokensPerRequest: "200", monthlyRequests: "60000", repeatedPrefixPercent: "12.5",
    }] } });
    if (!input.ok) throw new Error("Expected draft");
    expect(Object.values(input.data.intake)[0]).toMatchObject({ fields: { monthlyRequests: "inferred" }, requestBasis: { basis: "day" } });
  });

  it("expands a half batch share and rejects a contradictory numeric share", () => {
    const source = "We use OpenAI GPT-6.2 Sol for a customer support chatbot. We make 100,000 requests per month with 2,000 input tokens and 500 output tokens per request. We must stay at frontier quality. Half of our requests can be processed in batches.";
    const valid = fromWire(source, wireWorkload({
      name: "customer support chatbot",
      requests: "100,000 requests per month", input: "2,000 input tokens", output: "500 output tokens",
      task: { value: "chat", quote: "customer support chatbot", inferred: true },
      quality: { value: "must_stay_frontier", quote: "must stay at frontier quality" },
      prefix: null, batch: "Half of our requests can be processed in batches",
    }));
    expect(valid).toMatchObject({ ok: true, data: { workloads: [{ batchEligiblePercent: "50", repeatedPrefixPercent: "0" }] } });
    const numericSource = source.replace("Half of our requests can be processed in batches", "25% of our requests can be processed in batches");
    expect(fromWire(numericSource, wireWorkload({
      name: "customer support chatbot", requests: "100,000 requests per month",
      input: "2,000 input tokens", output: "500 output tokens",
      task: { value: "chat", quote: "customer support chatbot", inferred: true },
      quality: { value: "must_stay_frontier", quote: "must stay at frontier quality" },
      prefix: null, batch: "25% of our requests can be processed in batches",
    }))).toMatchObject({ ok: true, data: { workloads: [{ batchEligiblePercent: "25", repeatedPrefixPercent: "0" }] } });
    expect(fromWire(source, wireWorkload({
      name: "customer support chatbot",
      requests: "100,000 requests per month", input: "2,000 input tokens", output: "500 output tokens",
      task: { value: "chat", quote: "customer support chatbot", inferred: true },
      quality: { value: "must_stay_frontier", quote: "must stay at frontier quality" },
      prefix: null, batch: "Half of our requests, or 25%, can be processed in batches",
     }))).toMatchObject({ ok: true, data: { workloads: [{ batchEligiblePercent: "" }] } });
    expect(fromWire(source, wireWorkload({
      name: "customer support chatbot",
      requests: "100,000 requests per month", input: "2,000 input tokens", output: "500 output tokens",
      task: { value: "chat", quote: "customer support chatbot", inferred: true },
      quality: { value: "must_stay_frontier", quote: "must stay at frontier quality" },
      prefix: null, batch: "Many requests can be processed in batches",
     }))).toMatchObject({ ok: true, data: { workloads: [{ batchEligiblePercent: "" }] } });
  });

  it.each([
    [50, ""], ["50%", ""], [{ value: 25, quote: "Half the requests can be batched" }, ""],
    [{ value: 50, quote: "Half the requests can be batched" }, "50"],
    [null, ""],
  ])("keeps only verifiable representations of batch eligibility %#", (batch, expected) => {
    const result = fromWire(description, wireWorkload({ batch }));
    expect(result).toMatchObject({ ok: true, data: { workloads: [{ batchEligiblePercent: expected, repeatedPrefixPercent: "30" }] } });
    if (!result.ok) throw new Error("Expected partial draft");
    const line = result.data.workloads[0];
    expect(result.data.intake[line.id].fields.batchEligiblePercent).toBe(expected ? "provided" : "unresolved");
  });

  it.each([
    ["batch or standard", "batch"], ["not batch", "batch"], ["we can use batch", "batch"],
    ["batch eligible", "batch"], ["we do not currently use batch", "batch"], ["batch is disabled", "batch"],
  ] as const)("rejects ambiguous, negated or proposed processing in %s", (source, value) => {
    expect(fromWire(source, { ...emptyWire, mode: { value, quote: "batch" } }).ok).toBe(false);
  });

  it("rejects ambiguous quality and contradictory or ungrounded task labels", () => {
    const quality = { ...emptyWire, quality: { value: "must_stay_frontier", quote: "frontier or good enough" } } as const;
    expect(fromWire("We need frontier or good enough", quality).ok).toBe(false);
    expect(fromWire("We need frontier or good enough", {
      ...emptyWire, quality: { value: "good_enough_is_fine", quote: "good enough" },
    }).ok).toBe(false);
    const task = { ...emptyWire, task: { value: "chat", quote: "nightly document summarisation", inferred: true } } as const;
    expect(fromWire("nightly document summarisation", task).ok).toBe(false);
    const semantic = fromWire("help our users", { task: { value: "chat", quote: "help our users", inferred: false } });
    expect(semantic).toMatchObject({ ok: true, data: { workloads: [{ taskType: "chat" }] } });
    if (!semantic.ok) throw new Error("Expected draft");
    expect(Object.values(semantic.data.intake)[0].fields.taskType).toBe("inferred");
  });

  it("preserves the historical Groq example and a second task and quality in a synthetic response", () => {
    const second = "We use Anthropic Claude Sonnet 5.5 for nightly document summarisation. We require top-tier quality. Currently processed in batches.";
    const result = fromWire(controlledSupportDescription + "\n" + second, controlledSupportWorkload, {
      ...emptyWire, provider: "Anthropic", model: "Claude Sonnet 5.5",
      task: { value: "summarisation", quote: "nightly document summarisation", inferred: true },
      quality: { value: "must_stay_frontier", quote: "top-tier quality" },
      mode: { value: "batch", quote: "Currently processed in batches" },
    });
    expect(result).toMatchObject({ ok: true, data: { workloads: [
      { providerId: "openai", modelKey: "openai:gpt-6.2-sol", monthlyRequests: "10000", inputTokensPerRequest: "1000",
        outputTokensPerRequest: "200", taskType: "chat", qualityRequirement: "good_enough_is_fine", batchEligiblePercent: "0" },
      { providerId: "anthropic", taskType: "summarisation", qualityRequirement: "must_stay_frontier", monthlyRequests: "",
        current: { processingMode: "batch" } },
    ] } });
    if (!result.ok) throw new Error("Expected draft");
    expect(Object.values(result.data.intake)[0]).toMatchObject({ reviewed: false, fields: { taskType: "inferred", qualityRequirement: "provided" } });
  });
});

describe("structured extraction", () => {
  it("accepts one workload, independent workloads, and an empty no-workload result", () => {
    for (const workloads of [[], [workload()], [workload(), workload({ qualityRequirement: missing })]]) {
      expect(extractionSchema.parse({ workloads })).toEqual({ workloads });
    }
  });

  it("accepts explicit nulls for missing usage and rejects omitted fields", () => {
    const partial = workload({ requests: missing, outputTokensPerRequest: missing });
    expect(extractionSchema.parse({ workloads: [partial] }).workloads[0].requests.value).toBeNull();
    const { requests, ...omitted } = partial;
    expect(requests).toEqual(missing);
    expect(extractionSchema.safeParse({ workloads: [omitted] }).success).toBe(false);
  });

  it.each([
    ["task", { taskType: provided("marketing", "marketing") }],
    ["quality", { qualityRequirement: provided("average", "average") }],
    ["percent above 100", { batchEligiblePercent: provided(101, "101%") }],
    ["negative percent", { repeatedPrefixPercent: provided(-1, "-1%") }],
    ["negative token count", { inputTokensPerRequest: provided(-1, "-1") }],
    ["fractional token count", { inputTokensPerRequest: provided(1.5, "1.5") }],
    ["unsafe count", { requests: provided({ count: Number.MAX_SAFE_INTEGER + 1, basis: "month" }, "many") }],
    ["unknown provenance", { taskType: { value: "chat", provenance: "guessed", evidence: "chat" } }],
    ["provider-assigned default", { batchEligiblePercent: { value: 0, provenance: "defaulted", evidence: null } }],
    ["missing with a value", { requests: { ...missing, value: { count: 0, basis: "month" } } }],
    ["provided without evidence", { name: { value: "Support desk", provenance: "provided", evidence: null } }],
    ["unexpected financial data", { monthlySavingsUsd: 900 }],
  ])("rejects %s", (_label, patch) => {
    expect(extractionSchema.safeParse({ workloads: [{ ...workload(), ...patch }] }).success).toBe(false);
  });

  it("enforces workload limits and validates the sparse wire envelope", () => {
    expect(extractionSchema.safeParse({ workloads: Array.from({ length: MAX_WORKLOADS + 1 }, () => workload()) }).success).toBe(false);
    expect(wireSchema.safeParse({ workloads: Array.from({ length: 4 }, () => ({})) }).success).toBe(false);
    expect(wireSchema.parse({ workloads: [{ model: "GPT-6.2 Sol", extra: "ignored" }] }))
      .toEqual({ workloads: [{ model: "GPT-6.2 Sol" }] });
  });

  it("leaves invented or ungrounded fields blank and preserves explicit zeros", () => {
    expect(mapped({ name: inferred("Billing", "made-up source") }).workloads[0].name).toBe("");
    expect(mapped({ inputTokensPerRequest: inferred(2_000, "2k input tokens per request") }).workloads[0].inputTokensPerRequest).toBe("");
    expect(mapped({ inputTokensPerRequest: provided(2, "2k input tokens per request") }).workloads[0].inputTokensPerRequest).toBe("");
    expect(mapped({ requests: provided({ count: 100_000, basis: "month" }, "100k") }).workloads[0].monthlyRequests).toBe("");
    expect(mapped({ inputTokensPerRequest: provided(1, "1e6 input tokens per request") },
      description.replace("2k input tokens per request", "1e6 input tokens per request")).workloads[0].inputTokensPerRequest).toBe("");
    expect(mapped({ outputTokensPerRequest: provided(0, "0 output tokens") },
      description.replace("500 output tokens", "0 output tokens")).workloads[0].outputTokensPerRequest).toBe("0");
  });

  it.each([
    ["1.5 million monthly requests", 1_500_000, "month", "1500000", null],
    ["2k daily requests", 2_000, "day", "60000", { count: 2_000, basis: "day" }],
    ["101 requests per week", 101, "week", "433", { count: 101, basis: "week" }],
  ] as const)("normalises %s with its original time basis", (source, count, basis, monthly, note) => {
    const draft = mapped({ requests: provided({ count, basis }, source) }, description.replace("100k requests per month", source));
    const [line] = draft.workloads;
    expect(line.monthlyRequests).toBe(monthly);
    expect(draft.intake[line.id]).toMatchObject({ requestBasis: note, fields: { monthlyRequests: note ? "inferred" : "provided" } });
  });

  it("keeps monthly token totals and over-limit counts out of the calculator", () => {
    expect(mapped({ inputTokensPerRequest: provided(20_000, "20k monthly input tokens") },
      description.replace("2k input tokens per request", "20k monthly input tokens")).workloads[0].inputTokensPerRequest).toBe("");
    expect(mapped({ outputTokensPerRequest: provided(2_000_000, "2 million output tokens per request") },
      description.replace("500 output tokens per request", "2 million output tokens per request")).workloads[0].outputTokensPerRequest).toBe("");
  });

  it("detects contradictory counts outside the provider quote and gates calculation", () => {
    const source = description + " We also report 120k requests per month.";
    const partial = fromWire(source, wireWorkload());
    expect(partial).toMatchObject({ ok: true, data: { workloads: [{ monthlyRequests: "", inputTokensPerRequest: "2000" }] } });
    if (!partial.ok) throw new Error("Expected partial draft");
    const form = { ...defaultDraft(), ...partial.data };
    const [line] = form.workloads;
    expect(form.intake[line.id].fields.monthlyRequests).toBe("unresolved");
    expect(validateDraft(form)).toMatchObject({ canReview: false, submission: null });
    const fixed = editWorkload(form, { ...line, monthlyRequests: "100000" }, "monthlyRequests");
    expect(validateDraft(fixed)).toMatchObject({ canReview: true, needsConfirmation: true, submission: null });
    expect(validateDraft({ ...fixed, intake: confirmIntake(fixed.intake!) }).submission).not.toBeNull();
  });

  it("keeps two workloads with the same model independent and blocks one with a missing output", () => {
    const source = "Support uses OpenAI GPT-6.2 Sol for chat. It handles 15k monthly requests with 400 input and 200 output tokens. Good enough quality.\n" +
      "Reports uses OpenAI GPT-6.2 Sol to summarize notes. It handles 900 monthly requests with 3000 input tokens. Must stay frontier.";
    const result = fromWire(source, {
      name: "Support", model: "OpenAI GPT-6.2 Sol", requests: "15k monthly requests", input: "400 input", output: "200 output tokens",
      task: { value: "chat", quote: "chat" }, quality: { value: "good_enough_is_fine", quote: "Good enough quality" },
    }, {
      name: "Reports", provider: "openai", model: "gpt-6.2-sol", requests: "900 monthly requests", input: "3000 input tokens",
      output: "200 output tokens", task: { value: "summarisation", quote: "summarize notes" },
      quality: { value: "must_stay_frontier", quote: "Must stay frontier" },
    });
    expect(result).toMatchObject({ ok: true, data: { workloads: [
      { modelKey: "openai:gpt-6.2-sol", monthlyRequests: "15000", inputTokensPerRequest: "400", outputTokensPerRequest: "200" },
      { modelKey: "openai:gpt-6.2-sol", monthlyRequests: "900", inputTokensPerRequest: "3000", outputTokensPerRequest: "" },
    ] } });
    if (!result.ok) throw new Error("Expected both drafts");
    const evaluation = validateDraft({ ...defaultDraft(), ...result.data });
    expect(evaluation).toMatchObject({ canReview: false, needsConfirmation: true, submission: null });
    expect(evaluation.lines[0].errors).toEqual({});
    expect(evaluation.lines[1].errors).toHaveProperty("outputTokensPerRequest");
  });

});

describe("catalogue resolution", () => {
  it.each([
    ["gpt-6.2-sol", null, "openai:gpt-6.2-sol"],
    ["GPT-6.2 Sol", "OpenAI", "openai:gpt-6.2-sol"],
    ["OpenAI GPT-6.2 Sol", null, "openai:gpt-6.2-sol"],
    ["  GPT-6.2    SOL  ", "  openAI ", "openai:gpt-6.2-sol"],
    ["deepseek flash", "together.ai", "together:deepseek-ai/DeepSeek-V4.1-Flash-1214"],
    ["deepseek flash", "DeepSeek", "deepseek:deepseek-flash"],
    ["gpt-oss-20b", "GroqCloud", "groq:openai/gpt-oss-20b"],
  ])("resolves %s via %s", (name, provider, key) => {
    expect(resolveIntakeModel(name, provider)).toMatchObject({ kind: "resolved", model: { key } });
  });

  it("keeps ambiguous, unknown, and mismatched models unresolved", () => {
    expect(resolveIntakeModel("deepseek flash", null)).toMatchObject({ kind: "ambiguous", candidates: ["deepseek:deepseek-flash", "together:deepseek-ai/DeepSeek-V4.1-Flash-1214"] });
    expect(resolveIntakeModel("GPT-6.2 Solver", "OpenAI").kind).toBe("unknown_model");
    expect(resolveIntakeModel("GPT-6.2 Sol", "Groq").kind).toBe("unknown_model");
    expect(resolveIntakeModel("OpenAI GPT-6.2 Sol", "Groq").kind).toBe("unknown_model");
    expect(resolveIntakeModel("GPT-6.2 Sol", "Unknown host").kind).toBe("unknown_provider");
  });

  it("requires preview opt-in and excludes enterprise-only pricing", () => {
    expect(resolveIntakeModel("qwen/qwen3.8-27b", "Groq").kind).toBe("preview_excluded");
    expect(resolveIntakeModel("qwen/qwen3.8-27b", "Groq", { includePreview: true }).kind).toBe("resolved");
    expect(resolveIntakeModel("llama-3.1-8b-instant", "Groq", { includePreview: true }).kind).toBe("enterprise_contact_sales");
  });
});

function mapped(patch: Partial<ExtractedWorkload> = {}, source = description) {
  const result = normaliseExtraction({ workloads: [workload(patch)] }, source);
  if (!result) throw new Error("Expected the fixture to map to the calculator");
  return result;
}

describe("editable draft and human review", () => {
  it("distinguishes incomplete extraction, pending confirmation, and pricing readiness in the preview", () => {
    const draft = { ...defaultDraft(), ...mapped() };
    const pending = validateDraft(draft);
    const markup = renderToStaticMarkup(createElement(SpendingPanel, { evaluation: pending, intake: draft.intake, working: false }));
    expect(markup).toContain("Awaiting human confirmation");
    expect(markup).not.toContain("USD per month");
    expect(pending.submission).toBeNull();

    const incomplete = validateDraft({ ...defaultDraft(), ...mapped({ requests: missing }) });
    expect(spendingStatus(incomplete, false)).toBe("Check missing or invalid inputs");
    const reviewed = validateDraft({ ...draft, intake: confirmIntake(draft.intake) });
    expect(spendingStatus(reviewed, false)).toBe("Ready to calculate");
    expect(spendingStatus(reviewed, true)).toBe("Calculating savings…");
    expect(reviewed.submission).not.toBeNull();
  });

  it("keeps provenance separate from form labels and exposes supplied and inferred values in review", () => {
    const draft = { ...defaultDraft(), ...mapped({ taskType: inferred("chat", "customer chat"), batchEligiblePercent: missing },
      description.replace(" Half the requests can be batched.", "")) };
    const evaluation = validateDraft(draft);
    const [entry] = evaluation.lines;
    const id = `workload-${entry.line.id}-providerId`;
    const markup = renderToStaticMarkup(createElement(WorkloadCard, {
      evaluation: entry, index: 0, prefs: draft.preferences, provenance: draft.intake[entry.line.id], showErrors: false,
      onChange: vi.fn(), onRemove: vi.fn(), onDuplicate: vi.fn(), canAdd: true, canRemove: false,
    }));
    expect(markup).toContain(`<div class="calc-label-row"><label for="${id}">Provider<span aria-hidden="true"> *</span></label><span id="${id}-source"`);
    expect(markup).toContain(`aria-describedby="${id}-source"`);
    const review = renderToStaticMarkup(createElement(Review, { lines: evaluation.lines, preferences: draft.preferences, intake: draft.intake }));
    expect(review).toContain("Supplied workload values");
    expect(review).toContain("AI inferred");
    expect(review).toContain("Suggested default");
  });

  it("maps complete data into the existing form and gates pricing and submission until review", () => {
    const draft = { ...defaultDraft(), ...mapped() };
    expect(draft.workloads[0]).toMatchObject({ modelKey: "openai:gpt-6.2-sol", name: "Support desk", monthlyRequests: "100000",
      inputTokensPerRequest: "2000", outputTokensPerRequest: "500", batchEligiblePercent: "50", repeatedPrefixPercent: "30" });
    expect(draft.intake[draft.workloads[0].id].approximate).toEqual(["repeatedPrefixPercent"]);
    expect(validateDraft(draft)).toMatchObject({ canReview: true, needsConfirmation: true, submission: null, lines: [{ baseline: null }] });
    const confirmed = { ...draft, intake: confirmIntake(draft.intake) };
    const result = validateDraft(confirmed);
    expect(result.lines[0].baseline?.kind).toBe("success");
    expect(result.submission?.workloads[0]).toMatchObject({ id: draft.workloads[0].id, monthlyRequests: 100_000 });
    expect(result.submission?.workloads[0]).not.toHaveProperty("intake");
  });

  it("preserves blank mandatory fields, labels defaults, and requires resolving unknown models", () => {
    const source = description.replace(" Half the requests can be batched.", " Unlisted Model X.");
    const draft = { ...defaultDraft(), ...mapped({ requests: missing, qualityRequirement: missing, taskType: missing,
      batchEligiblePercent: missing, model: provided("Unlisted Model X", "Unlisted Model X") }, source) };
    const [line] = draft.workloads;
    expect(line).toMatchObject({ modelKey: "", monthlyRequests: "", qualityRequirement: "", taskType: "", batchEligiblePercent: "0" });
    expect(draft.intake[line.id]).toMatchObject({ modelIssue: { reason: "unknown_model", model: "Unlisted Model X" },
      fields: { batchEligiblePercent: "defaulted", qualityRequirement: "missing" } });
    const fixedModel = editWorkload(draft, selectModel(line, "openai:gpt-6.2-sol"), "modelKey");
    expect(fixedModel.intake?.[line.id].modelIssue).toBeNull();
    expect(validateDraft(fixedModel)).toMatchObject({ canReview: false, submission: null });
  });

  it("gives multiple workloads stable unique IDs, tracks edits, and copies/removes provenance with cards", () => {
    const extracted = normaliseExtraction({ workloads: [workload(), workload({ name: inferred("Chat workload", "customer chat") })] }, description)!;
    const [first, second] = extracted.workloads;
    expect(first.id).not.toBe(second.id);
    const draft = { ...defaultDraft(), ...extracted, intake: confirmIntake(extracted.intake) };
    const edited = editWorkload(draft, { ...first, taskType: "rag_qa" }, "taskType");
    expect(edited.intake?.[first.id]).toMatchObject({ reviewed: false, fields: { taskType: "provided" } });
    expect(edited.intake?.[second.id]).toMatchObject({ reviewed: true, fields: { taskType: "inferred" } });
    const duplicated = addWorkload(edited, second);
    const duplicate = duplicated.workloads[2];
    expect(duplicated.intake?.[duplicate.id]).toMatchObject({ reviewed: false, fields: { name: "provided", taskType: "inferred" } });
    expect(removeWorkload(duplicated, second.id).intake?.[second.id]).toBeUndefined();
  });

  it("requires confirmation to replace an existing manual draft and preserves inputs on cancellation", () => {
    const manual = exampleDraft();
    const extracted = mapped();
    expect(replaceWithIntake(defaultDraft(), extracted).kind).toBe("applied");
    const pending = replaceWithIntake(manual, extracted);
    expect(pending.kind).toBe("confirmation_required");
    expect(pending.draft).toBe(manual);
    expect(validateDraft(pending.draft).submission?.workloads[0].id).toBe(manual.workloads[0].id);
    expect(replaceWithIntake(pending.draft, extracted, true).draft.workloads).toEqual(extracted.workloads);
  });

  it("migrates manual v1 and persists only editable fields and validated review metadata", () => {
    const manual = exampleDraft();
    expect(readDraft(JSON.stringify({ version: 1, form: manual }))).toEqual(manual);
    const draft = { ...defaultDraft(), ...mapped({ qualityRequirement: missing }) };
    const storage = { setItem: vi.fn(), removeItem: vi.fn() };
    expect(saveBrowserDraft(draft, () => storage)).toBe("");
    const raw: string = storage.setItem.mock.calls[0][1];
    expect(JSON.parse(raw).version).toBe(2);
    for (const privateText of [description, "evidence", "providerResponse", "apiKey", "Authorization", "customer chat"]) {
      expect(raw).not.toContain(privateText);
    }
    expect(readDraft(raw)?.workloads[0]).toEqual({ ...draft.workloads[0], name: "" });
    expect(readDraft(serialiseDraft({ ...draft, intake: confirmIntake(draft.intake) }))).toBeNull();
    const complete = { ...defaultDraft(), ...mapped() };
    const reviewed = { ...complete, intake: confirmIntake(complete.intake) };
    expect(readDraft(serialiseDraft(reviewed))).toEqual(reviewed);
    const mixed = { ...reviewed, workloads: [{ ...manual.workloads[0], id: "constructor" }, ...reviewed.workloads] };
    expect(validateDraft(readDraft(serialiseDraft(mixed))!).lines[0].baseline?.kind).toBe("success");
    expect(validateDraft(readDraft(serialiseDraft(draft))!).submission).toBeNull();
  });

  it("preserves structured values and manual names while scrubbing two unreviewed AI workloads, including old v2 records", () => {
    const source = "Private project label";
    const extracted = fromWire(source, { ...emptyWire, name: source, model: "project label" },
      { ...emptyWire, name: { value: "Sensitive inferred name", quote: source } });
    if (!extracted.ok) throw new Error("Expected draft");
    const complete = mapped();
    const manual = exampleDraft().workloads[0];
    const draft = { ...defaultDraft(), workloads: [manual, ...extracted.data.workloads, ...complete.workloads],
      intake: { ...extracted.data.intake, ...complete.intake } };
    const legacy = JSON.stringify({ version: 2, form: draft });
    const storage = { getItem: () => legacy, setItem: vi.fn(), removeItem: vi.fn() };
    expect(scrubBrowserDraft(() => storage)).toBe("");
    const [key, raw] = storage.setItem.mock.calls[0];
    expect(key).toBe(STORAGE_KEY);
    for (const privateText of [source, "project label", "Sensitive inferred name", "evidence", "providerResponse"]) {
      expect(raw).not.toContain(privateText);
    }
    const restored = readDraft(legacy)!;
    expect(readDraft(raw)).toEqual(restored);
    expect(readDraft(serialiseDraft(draft))).toEqual(restored);
    expect(restored.workloads.map(line => line.id)).toEqual(draft.workloads.map(line => line.id));
    expect(restored.workloads[0]).toEqual(manual);
    expect(restored.workloads[3]).toEqual({ ...complete.workloads[0], name: "" });
    expect(restored.intake?.[restored.workloads[1].id]).toMatchObject({ reviewed: false, modelIssue: null, fields: { name: "missing" } });
    expect(extracted.data.workloads[0].name).toBe(source);
    expect(saveBrowserDraft(null, () => storage)).toBe("");
    expect(storage.removeItem).toHaveBeenCalledWith(STORAGE_KEY);
  });

  it("lets users correct a restored name and requires confirmation again after an edit", () => {
    const restored = readDraft(serialiseDraft({ ...defaultDraft(), ...mapped() }))!;
    expect(validateDraft(restored)).toMatchObject({ canReview: false, needsConfirmation: true, submission: null });
    const renamed = editWorkload(restored, { ...restored.workloads[0], name: "My workload" }, "name");
    const roundTrip = readDraft(serialiseDraft(renamed))!;
    expect(roundTrip.workloads[0].name).toBe("My workload");
    expect(validateDraft(roundTrip)).toMatchObject({ canReview: true, needsConfirmation: true, submission: null });
    const confirmed = { ...roundTrip, intake: confirmIntake(roundTrip.intake!) };
    expect(validateDraft(confirmed).submission).not.toBeNull();
    const changed = editWorkload(confirmed, { ...confirmed.workloads[0], outputTokensPerRequest: "600" }, "outputTokensPerRequest");
    expect(validateDraft(changed)).toMatchObject({ canReview: true, needsConfirmation: true, submission: null });
  });
});
