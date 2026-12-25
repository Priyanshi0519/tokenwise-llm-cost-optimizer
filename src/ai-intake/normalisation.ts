import { blankWorkload, draftFromWorkload, intakeDraftSchema, type IntakeDraft, type WorkloadDraft } from "../calculator/draft";
import { approximateIntakeFields, monthlyRequestEstimate, type WorkloadProvenance } from "../calculator/provenance";
import { getModelByKey } from "../catalogue/models";
import { modelTokenLimitIssues } from "../cost-engine/workload";
import { optimisationWorkloadSchema } from "../optimisation/types";
import { resolveIntakeModel, resolveIntakeProvider } from "./model-resolution";
import { extractionSchema, type ExtractedWorkload, type Extraction } from "./schema";
import { diagnoseSchema, validationFailure, type ValidationDiagnostic, type ValidationResult } from "./validation-diagnostics";
import type { WireExtraction } from "./wire";

const quantity = /(?<![\w.,+\-−])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:\s*(million\b|thousand\b|[km]\b))?(?!\w|[.,]\d)/gi;
const period = /\b(monthly|weekly|daily)\b|(?:\b(?:per|each|every|a)\s+(?:calendar\s+)?|\/\s*)(month|week|day)\b/gi;
const tokenFields = ["inputTokensPerRequest", "outputTokensPerRequest", "cacheReadTokensPerRequest"] as const;
const percentageFields = ["repeatedPrefixPercent", "batchEligiblePercent", "cacheHitRate", "easyRequestPercent"] as const;
const numericFields = new Set<string>(["requests", ...tokenFields, ...percentageFields]);

const qualityEvidence = {
  must_stay_frontier: /\b(?:frontier|top[- ]tier|highest quality|best (?:possible )?quality)\b/i,
  good_enough_is_fine: /\b(?:good enough|standard quality|mid[- ]tier quality|adequate quality)\b/i,
  cheapest_that_works: /\b(?:cheapest|lowest[- ]cost|lowest price|basic quality)\b/i,
};
const modeEvidence = {
  standard: /\b(?:standard|synchronous(?:ly)?|real[- ]time|online processing)\b/i,
  batch: /\b(?:batch(?:ed|es|ing)?|asynchronous batch)\b/i,
};
const taskEvidence = {
  chat: /\b(?:chat(?:bot|bots)?|conversational (?:assistant|support))\b/i,
  classification_extraction: /\b(?:classif(?:y|ies|ication)|extract(?:s|ing|ion)? (?:data|fields|entities)|data extraction)\b/i,
  summarisation: /\bsummari[sz](?:e[sd]?|ing|ation)\b|\bsummar(?:y|ies)\b/i,
  code_generation: /\b(?:cod(?:e|ing) (?:generation|review|assistant)|generat(?:e|es|ing) code)\b/i,
  rag_qa: /\b(?:rag|retrieval[- ]augmented|retrieval (?:q\s*&\s*a|question answering)|question answering)\b/i,
  agentic_multi_step: /\b(?:agentic|multi[- ]step|tool[- ]calling agent)\b/i,
};

function supportsCategory(
  evidence: string, value: string, patterns: Record<string, RegExp>, inferred = false,
) {
  if (/\b(?:no|not|never|without|instead of|rather than|except|don't|doesn't|isn't|aren't)\b/i.test(evidence)) return false;
  if (/\b(?:either|or|possibly|maybe|depends)\b/i.test(evidence)) return false;
  const matches = Object.entries(patterns).filter(([, pattern]) => pattern.test(evidence));
  return matches.length === 1 ? matches[0][0] === value : inferred && matches.length === 0;
}

function statedNumber(evidence: string, percentage: boolean) {
  const matches = [...evidence.matchAll(quantity)];
  const saysHalf = percentage && /\bhalf\b/i.test(evidence);
  if (!matches.length && saysHalf) return 50;
  if (matches.length !== 1 || /\d\s*[–—-]|\d\s*\/\s*\d|\b(?:between|to)\s+\d/i.test(evidence)) return null;
  if (/(?:[+\-−]|\b(?:plus|minus|negative))\s*$/i.test(evidence.slice(0, matches[0].index))) return null;
  const [, raw, unit] = matches[0];
  const power = unit ? (/^m/i.test(unit) ? 6 : 3) : 0;
  if (percentage && (unit || !/\d\s*(?:%|percent\b|per cent\b)/i.test(evidence))) return null;
  if (!percentage && /%|\bpercent\b|\bper cent\b/i.test(evidence)) return null;
  const [whole, fraction = ""] = raw.replaceAll(",", "").split(".");
  if (!percentage && /[1-9]/.test(fraction.slice(power))) return null;
  const value = Number(`${whole}${fraction}e${power - fraction.length}`);
  return saysHalf && value !== 50 ? null : value;
}

function statedBasis(evidence: string) {
  const bases = new Set([...evidence.matchAll(period)].map(([, adjective, noun]) =>
    noun?.toLowerCase() ?? (adjective.toLowerCase() === "daily" ? "day" : adjective.toLowerCase().slice(0, -2))));
  const [basis] = bases;
  return bases.size === 1 && (basis === "month" || basis === "week" || basis === "day") ? basis : null;
}

const missing = { value: null, provenance: "missing", evidence: null } as const;

function quotedField<T>(quote: string | null, parse: (quote: string) => T | null) {
  return quote === null ? missing : { value: parse(quote), provenance: "provided" as const, evidence: quote };
}

function sourcedField<T>(field: { value: T; quote: string; inferred?: boolean } | null) {
  return field === null ? missing : {
    value: field.value, provenance: field.inferred ? "inferred" as const : "provided" as const, evidence: field.quote,
  };
}

export function expandExtraction(wire: WireExtraction): ValidationResult<Extraction> {
  const literal = (quote: string) => quote;
  const tokens = (quote: string) => statedNumber(quote, false);
  const percentage = (quote: string) => statedNumber(quote, true);
  const workloads = wire.workloads.map(line => ({
    name: typeof line.name === "object" ? sourcedField(line.name && { ...line.name, inferred: true }) : quotedField(line.name, literal),
    provider: quotedField(line.provider, literal),
    model: quotedField(line.model, literal),
    requests: quotedField(line.requests, quote => {
      const count = statedNumber(quote, false);
      const basis = statedBasis(quote);
      return count === null || basis === null ? null : { count, basis };
    }),
    inputTokensPerRequest: quotedField(line.input, tokens),
    outputTokensPerRequest: quotedField(line.output, tokens),
    taskType: sourcedField(line.task),
    qualityRequirement: sourcedField(line.quality),
    repeatedPrefixPercent: quotedField(line.prefix, percentage),
    batchEligiblePercent: quotedField(line.batch, percentage),
    processingMode: sourcedField(line.mode),
    cacheReadTokensPerRequest: quotedField(line.cacheRead, tokens),
    cacheHitRate: quotedField(line.cacheHit, percentage),
    easyRequestPercent: quotedField(line.easy, percentage),
  }));
  const input = { workloads };
  const parsed = extractionSchema.safeParse(input);
  return parsed.success ? { ok: true, data: parsed.data } :
    { ok: false, validation: diagnoseSchema("expansion", parsed.error, input) };
}

function evidenceAppears(description: string, evidence: string, key: string) {
  const word = /[\p{L}\p{N}]/u;
  for (let index = description.indexOf(evidence); index !== -1; index = description.indexOf(evidence, index + 1)) {
    const before = description.slice(0, index);
    const after = description.slice(index + evidence.length);
    if (word.test(evidence[0]) && word.test(before.at(-1) ?? "")) continue;
    if (word.test(evidence.at(-1) ?? "") && word.test(after[0] ?? "")) continue;
    if (numericFields.has(key) && !completeNumericEvidence(evidence, before, after, key)) continue;
    if (key === "taskType" || key === "qualityRequirement" || key === "processingMode") {
      if (/\b(?:either|or)\s*$/i.test(before) || /^\s+or\b/i.test(after) ||
          /\b(?:not|never|no|neither|nor|without|instead of|rather than|don't|doesn't|isn't|aren't)\s+(?:(?:currently|actually|use|run|need|require|want|in|a|the)\s+)*$/i.test(before) ||
          /^\s+(?:(?:is|are|was|were)\s+)?(?:disabled|unnecessary|not\s+(?:used|required|needed|enabled))\b/i.test(after)) continue;
    }
    if (key === "processingMode" &&
        (/\b(?:can|could|may|might|would|should|plan to)\s+(?:(?:be|use|run|process|in)\s+)*$/i.test(before) ||
          /^\s+eligible\b/i.test(after))) continue;
    return true;
  }
  return false;
}

function completeNumericEvidence(evidence: string, before: string, after: string, key: string) {
  const startsWithQuantity = /^(?:\d|\.\d)/.test(evidence.trimStart());
  if (startsWithQuantity && (/(?:[+\-−]|\b(?:plus|minus|negative))\s*$/i.test(before) || /\d[.,]$/.test(before) ||
      /\d\s*[–—/]\s*$/.test(before))) return false;
  if (/\d$/.test(evidence.trimEnd()) && /^(?:[.,]\d|\s*(?:%|percent\b|per cent\b|million\b|thousand\b|[km]\b)|\s*[-–—/]\s*\d)/i.test(after)) return false;
  const precedingPeriod = startsWithQuantity ? before.match(/\b(?:daily|weekly|monthly)(?:\s+(?:volume|requests))?\s*[:=]?\s*$/i)?.[0] : undefined;
  if (key === "requests") return !precedingPeriod || statedBasis(precedingPeriod) === statedBasis(evidence);
  if (key !== "inputTokensPerRequest" && key !== "outputTokensPerRequest" && key !== "cacheReadTokensPerRequest") return true;

  // Include adjacent role labels for short quotes such as "500 tokens" in
  // "500 tokens of output", without borrowing labels from the next quantity.
  const prefix = startsWithQuantity ? before.match(/\b(?:input|output)(?:\s+tokens?)?\s*(?:[:=]\s*|\s+)$/i)?.[0] ?? "" : "";
  const suffix = after.match(/^\s*(?:(?:tokens?|of|are|were)\s+)*(?:input|output)\b/i)?.[0] ?? "";
  const phrase = prefix + evidence + suffix;
  if (key !== "outputTokensPerRequest" && /\boutput\b/i.test(phrase)) return false;
  if (key === "outputTokensPerRequest" && /\binput\b/i.test(phrase)) return false;
  // A quote that omits an adjacent billing period is still a period total.
  return !precedingPeriod &&
    !/^\s*(?:(?:input|output|cached|tokens?)\s+)*(?:per|each|every|a|\/)\s*(?:calendar\s+)?(?:month|week|day)\b/i.test(after);
}

function groundingFailure(line: ExtractedWorkload, description: string, index: number): ValidationDiagnostic | undefined {
  const path = ["workloads", index];
  const evidenceMismatch = (field: string) => validationFailure("source", "source_evidence_mismatch", [...path, field]);
  const badProvenance = (field: string) => validationFailure("source", "provenance_validation_failure", [...path, field]);
  const badNumber = (field: string) => validationFailure("source", "invalid_numeric_value", [...path, field]);
  if (!Object.values(line).some(field => field.value !== null)) return validationFailure("source", "other_contract_violation", path);
  for (const [key, field] of Object.entries(line)) {
    if (field.value === null) continue;
    if (!field.evidence) return badProvenance(key);
    if (!evidenceAppears(description, field.evidence, key)) return evidenceMismatch(key);
    if (field.provenance === "inferred" && key !== "name" && key !== "taskType") return badProvenance(key);
  }
  for (const key of ["name", "provider", "model"] as const) {
    const field = line[key];
    if (field.provenance === "provided" && !field.evidence?.includes(field.value ?? "")) return evidenceMismatch(key);
  }
  const { requests } = line;
  if (requests.value && (!requests.evidence || requests.value.count !== statedNumber(requests.evidence, false) ||
      requests.value.basis !== statedBasis(requests.evidence))) return badNumber("requests");
  for (const key of tokenFields) {
    const field = line[key];
    if (field.value !== null && (!field.evidence || field.value !== statedNumber(field.evidence, false) || [...field.evidence.matchAll(period)].length)) {
      return badNumber(key);
    }
  }
  for (const key of percentageFields) {
    const field = line[key];
    if (field.value !== null && (!field.evidence || field.value !== statedNumber(field.evidence, true))) return badNumber(key);
  }
  const { taskType, qualityRequirement, processingMode } = line;
  if (taskType.value && (!taskType.evidence || !supportsCategory(taskType.evidence, taskType.value, taskEvidence, taskType.provenance === "inferred"))) {
    return evidenceMismatch("taskType");
  }
  if (qualityRequirement.value && (!qualityRequirement.evidence || !supportsCategory(qualityRequirement.evidence, qualityRequirement.value, qualityEvidence))) {
    return evidenceMismatch("qualityRequirement");
  }
  if (processingMode.value && (!processingMode.evidence || !supportsCategory(processingMode.evidence, processingMode.value, modeEvidence) ||
      /\b(?:can|could|may|might|eligible|plan(?:ned)?|would|should|if)\b/i.test(processingMode.evidence))) {
    return evidenceMismatch("processingMode");
  }
}

function normaliseWorkload(entry: ExtractedWorkload, index: number): ValidationResult<{ line: WorkloadDraft; provenance: WorkloadProvenance }> {
  const provider = entry.provider.value?.trim() ?? null;
  const modelText = entry.model.value?.trim() ?? null;
  const resolution = modelText ? resolveIntakeModel(modelText, provider) : null;
  const model = resolution?.kind === "resolved" ? resolution.model : undefined;
  const matchedModel = model ?? (resolution && resolution.kind !== "resolved" && resolution.candidates.length === 1
    ? getModelByKey(resolution.candidates[0]) : undefined);
  const providerId = model?.providerId ?? matchedModel?.providerId ?? resolveIntakeProvider(provider);
  const volume = entry.requests.value;
  const requestBasis = volume && volume.basis !== "month" ? { count: volume.count, basis: volume.basis } : null;
  const monthlyRequests = requestBasis ? monthlyRequestEstimate(requestBasis.count, requestBasis.basis) : volume?.count;
  const inputTokens = entry.inputTokensPerRequest.value;
  const outputTokens = entry.outputTokensPerRequest.value;
  const badNumber = (key: string) => ({
    ok: false as const, validation: validationFailure("normalisation", "invalid_numeric_value", ["workloads", index, key]),
  });
  if (monthlyRequests !== undefined && !Number.isSafeInteger(monthlyRequests)) return badNumber("requests");
  if (matchedModel) {
    const [issue] = modelTokenLimitIssues(matchedModel, inputTokens ?? undefined, outputTokens ?? undefined);
    if (issue) return badNumber(issue.field);
  }

  const blank = blankWorkload();
  const name = entry.name.value?.trim() ?? "";
  const readTokens = entry.cacheReadTokensPerRequest.value;
  const input = {
    id: blank.id, modelKey: model?.key,
    monthlyRequests, inputTokensPerRequest: inputTokens, outputTokensPerRequest: outputTokens,
    taskType: entry.taskType.value, qualityRequirement: entry.qualityRequirement.value,
    repeatedPrefixPercent: entry.repeatedPrefixPercent.value ?? 0,
    batchEligiblePercent: entry.batchEligiblePercent.value ?? 0,
    processingMode: entry.processingMode.value ?? "standard" as const,
    cache: readTokens === null ? undefined : { readTokensPerRequest: readTokens },
  };
  const parsed = optimisationWorkloadSchema.safeParse(input);
  const text = (value: number | null | undefined) => value == null ? "" : String(value);
  const assumptions = {
    cacheHitRate: text(entry.cacheHitRate.value), easyRequestPercent: text(entry.easyRequestPercent.value),
  };
  const line: WorkloadDraft = parsed.success && name ? { ...draftFromWorkload(parsed.data, name), ...assumptions } : {
    ...blank, ...assumptions, name, providerId: providerId ?? "", modelKey: model?.key ?? "",
    monthlyRequests: text(monthlyRequests), inputTokensPerRequest: text(inputTokens), outputTokensPerRequest: text(outputTokens),
    taskType: input.taskType ?? "", qualityRequirement: input.qualityRequirement ?? "",
    repeatedPrefixPercent: text(input.repeatedPrefixPercent), batchEligiblePercent: text(input.batchEligiblePercent),
    current: { ...blank.current, processingMode: input.processingMode, readTokens: text(readTokens) },
  };
  const evidence = {
    monthlyRequests: entry.requests.evidence,
    inputTokensPerRequest: entry.inputTokensPerRequest.evidence,
    outputTokensPerRequest: entry.outputTokensPerRequest.evidence,
    repeatedPrefixPercent: entry.repeatedPrefixPercent.evidence,
    batchEligiblePercent: entry.batchEligiblePercent.evidence,
    "current.readTokens": entry.cacheReadTokensPerRequest.evidence,
    cacheHitRate: entry.cacheHitRate.evidence, easyRequestPercent: entry.easyRequestPercent.evidence,
  };
  const provenance: WorkloadProvenance = {
    fields: {
      name: entry.name.provenance,
      providerId: !providerId ? "missing" : provider ? "provided" : "inferred",
      modelKey: model ? "provided" : "missing",
      monthlyRequests: requestBasis ? "inferred" : entry.requests.provenance,
      inputTokensPerRequest: entry.inputTokensPerRequest.provenance, outputTokensPerRequest: entry.outputTokensPerRequest.provenance,
      taskType: entry.taskType.provenance, qualityRequirement: entry.qualityRequirement.provenance,
      repeatedPrefixPercent: entry.repeatedPrefixPercent.value === null ? "defaulted" : "provided",
      batchEligiblePercent: entry.batchEligiblePercent.value === null ? "defaulted" : "provided",
      "current.processingMode": entry.processingMode.value === null ? "defaulted" : "provided",
      "current.readTokens": entry.cacheReadTokensPerRequest.provenance,
      cacheHitRate: entry.cacheHitRate.provenance, easyRequestPercent: entry.easyRequestPercent.provenance,
    },
    reviewed: false, requestBasis, approximate: approximateIntakeFields.filter(field =>
      /\b(?:about|around|roughly|approximately|approx)\b|[~≈]/i.test(evidence[field] ?? "")),
    modelIssue: resolution && resolution.kind !== "resolved" && modelText
      ? { reason: resolution.kind, model: modelText, provider, candidates: [...resolution.candidates] } : null,
  };
  return { ok: true, data: { line, provenance } };
}

export function normaliseExtractionResult(extraction: Extraction, description: string): ValidationResult<IntakeDraft> {
  const draft: IntakeDraft = { workloads: [], intake: {} };
  for (const [index, entry] of extraction.workloads.entries()) {
    const validation = groundingFailure(entry, description, index);
    if (validation) return { ok: false, validation };
    const result = normaliseWorkload(entry, index);
    if (!result.ok) return result;
    const { line, provenance } = result.data;
    draft.workloads.push(line);
    draft.intake[line.id] = provenance;
  }
  const parsed = intakeDraftSchema.safeParse(draft);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, validation: diagnoseSchema("draft", parsed.error, draft) };
}

export function normaliseExtraction(extraction: Extraction, description: string): IntakeDraft | null {
  const result = normaliseExtractionResult(extraction, description);
  return result.ok ? result.data : null;
}
