import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { normaliseExtraction } from "../src/ai-intake/normalisation";
import { resolveIntakeModel } from "../src/ai-intake/model-resolution";
import { extractionSchema, type ExtractedWorkload } from "../src/ai-intake/schema";
import { wireSchema } from "../src/ai-intake/wire";
import {
  addWorkload, defaultDraft, editWorkload, exampleDraft, MAX_WORKLOADS, readDraft, removeWorkload, replaceWithIntake,
  saveBrowserDraft, selectModel, serialiseDraft,
} from "../src/calculator/draft";
import { confirmIntake } from "../src/calculator/provenance";
import { spendingStatus, validateDraft } from "../src/calculator/validation";
import { WorkloadCard } from "../src/components/calculator/workload-card";
import { Review, SpendingPanel } from "../src/components/calculator/workload-review";
import { description, inferred, missing, provided, workload } from "./fixtures/ai-intake";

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

  it("enforces the workload limit and keeps compact server objects closed and fully required", () => {
    expect(extractionSchema.safeParse({ workloads: Array.from({ length: MAX_WORKLOADS + 1 }, () => workload()) }).success).toBe(false);
    const inspect = (node: unknown) => {
      if (Array.isArray(node)) node.forEach(inspect);
      else if (node && typeof node === "object") {
        if ("type" in node && node.type === "object" && "properties" in node && node.properties) {
          expect(node).toMatchObject({ additionalProperties: false, required: Object.keys(node.properties) });
        }
        Object.values(node).forEach(inspect);
      }
    };
    inspect(z.toJSONSchema(wireSchema));
  });

  it("checks source evidence, rejects numeric invention, and keeps exact zeros", () => {
    expect(normaliseExtraction({ workloads: [workload({ name: inferred("Billing", "made-up source") })] }, description)).toBeNull();
    expect(normaliseExtraction({ workloads: [workload({ inputTokensPerRequest: inferred(2_000, "2k input tokens per request") })] }, description)).toBeNull();
    expect(normaliseExtraction({ workloads: [workload({ inputTokensPerRequest: provided(2, "2k input tokens per request") })] }, description)).toBeNull();
    expect(normaliseExtraction({ workloads: [workload({ requests: provided({ count: 100_000, basis: "month" }, "100k") })] }, description)).toBeNull();
    expect(normaliseExtraction({ workloads: [workload({ inputTokensPerRequest: provided(1, "1e6 input tokens per request") })] },
      `${description} 1e6 input tokens per request.`)).toBeNull();
    expect(mapped({ outputTokensPerRequest: provided(0, "0 output tokens") }, `${description} 0 output tokens`).workloads[0].outputTokensPerRequest).toBe("0");
  });

  it.each([
    ["1.5 million monthly requests", 1_500_000, "month", "1500000", null],
    ["2k daily requests", 2_000, "day", "60000", { count: 2_000, basis: "day" }],
    ["101 requests per week", 101, "week", "433", { count: 101, basis: "week" }],
  ] as const)("normalises %s with its original time basis", (source, count, basis, monthly, note) => {
    const draft = mapped({ requests: provided({ count, basis }, source) }, `${description} ${source}.`);
    const [line] = draft.workloads;
    expect(line.monthlyRequests).toBe(monthly);
    expect(draft.intake[line.id]).toMatchObject({ requestBasis: note, fields: { monthlyRequests: note ? "inferred" : "provided" } });
  });

  it("rejects monthly token totals and counts above a known model limit", () => {
    expect(normaliseExtraction({ workloads: [workload({ inputTokensPerRequest: provided(20_000, "20k monthly input tokens") })] },
      `${description} 20k monthly input tokens.`)).toBeNull();
    expect(normaliseExtraction({ workloads: [workload({ outputTokensPerRequest: provided(2_000_000, "2 million output tokens per request") })] },
      `${description} 2 million output tokens per request.`)).toBeNull();
  });
});

describe("catalogue resolution", () => {
  it.each([
    ["gpt-6.2-sol", null, "openai:gpt-6.2-sol"],
    ["GPT-6.2 Sol", "OpenAI", "openai:gpt-6.2-sol"],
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
    const draft = { ...defaultDraft(), ...mapped({ taskType: inferred("chat", "customer chat"), batchEligiblePercent: missing }) };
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
    const source = `${description} Unlisted Model X.`;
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
    expect(readDraft(raw)).toEqual(draft);
    expect(readDraft(serialiseDraft({ ...draft, intake: confirmIntake(draft.intake) }))).toBeNull();
    const complete = { ...defaultDraft(), ...mapped() };
    const reviewed = { ...complete, intake: confirmIntake(complete.intake) };
    expect(readDraft(serialiseDraft(reviewed))).toEqual(reviewed);
    const mixed = { ...reviewed, workloads: [{ ...manual.workloads[0], id: "constructor" }, ...reviewed.workloads] };
    expect(validateDraft(readDraft(serialiseDraft(mixed))!).lines[0].baseline?.kind).toBe("success");
    expect(validateDraft(readDraft(serialiseDraft(draft))!).submission).toBeNull();
  });
});
