import { z } from "zod";
import { blankWorkload, intakeDraftSchema, type IntakeDraft, type WorkloadDraft } from "../calculator/draft";
import { approximateIntakeFields, monthlyRequestEstimate, type WorkloadProvenance } from "../calculator/provenance";
import { getModelByKey } from "../catalogue/models";
import { modelTokenLimitIssues } from "../cost-engine/workload";
import { resolveIntakeModel, resolveIntakeProvider } from "./model-resolution";
import { extractionFields, extractionSchema, type ExtractedWorkload, type Extraction } from "./schema";
import { diagnoseSchema, validationFailure, type ValidationResult } from "./validation-diagnostics";
import type { WireExtraction } from "./wire";

const quantity = /(?<![\w.,+\-−])((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:\s*(million\b|thousand\b|[km]\b))?(?!\w|[.,]\d)/gi;
const sourceQuantity = /\bhalf\b|(?<![\w.,])[+\-−]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:e[+\-]?\d+|\s*(?:million\b|thousand\b|[km]\b))?(?!\w|[.,]\d)/gi;
const period = /\b(monthly|weekly|daily)\b|(?:\b(?:per|each|every|a)\s+(?:calendar\s+)?|\/\s*)(month|week|day)\b/gi;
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
  if (percentage && ((value === 100 && Number(whole) === 100 && /[1-9]/.test(fraction)) ||
      (value === 0 && /[1-9]/.test(fraction)))) return null;
  return saysHalf && value !== 50 ? null : value;
}

function statedBasis(evidence: string) {
  const bases = new Set([...evidence.matchAll(period)].map(([, adjective, noun]) =>
    noun?.toLowerCase() ?? (adjective.toLowerCase() === "daily" ? "day" : adjective.toLowerCase().slice(0, -2))));
  const [basis] = bases;
  return bases.size === 1 && (basis === "month" || basis === "week" || basis === "day") ? basis : null;
}


const missing = { value: null, provenance: "missing", evidence: null } as const;
const unresolved = { ...missing, provenance: "unresolved" } as const;
const quoteSchema = z.string().trim().min(1).max(160);
const quotedValue = z.object({ value: z.unknown(), quote: quoteSchema });
const numericQuote = quotedValue.partial({ value: true });
const request = (quote: string) => {
  const count = statedNumber(quote, false);
  const basis = statedBasis(quote);
  return count === null || basis === null ? null : { count, basis };
};

function literal(raw: unknown) {
  const parsed = quoteSchema.safeParse(raw);
  return parsed.success ? { value: parsed.data, provenance: "provided" as const, evidence: parsed.data } : unresolved;
}

function category(raw: unknown, infer = false) {
  const parsed = quotedValue.safeParse(raw);
  return parsed.success ? { value: parsed.data.value, provenance: infer ? "inferred" as const : "provided" as const,
    evidence: parsed.data.quote } : unresolved;
}

function numeric(raw: unknown, parse: (quote: string) => number | ReturnType<typeof request>, share = false) {
  const wrapped = numericQuote.safeParse(raw).data;
  const candidate = literal(wrapped?.quote ?? raw);
  if (candidate.value === null) return unresolved;
  const value = parse(candidate.value);
  // A redundant number is harmless only when it agrees with its quote.
  const claimed = wrapped?.value;
  const stated = typeof claimed === "string" && share ? statedNumber(claimed, true) : claimed;
  const count = typeof value === "object" ? value?.count : value;
  if (wrapped && Object.hasOwn(wrapped, "value") && (stated == null || count !== stated)) return unresolved;
  return { ...candidate, value };
}

function readField<K extends keyof ExtractedWorkload>(key: K, raw: unknown, expand: (raw: unknown) => unknown) {
  if (raw == null) return missing;
  return extractionFields[key].safeParse(expand(raw)).data ?? unresolved;
}

export function expandExtraction(wire: WireExtraction): ValidationResult<Extraction> {
  const count = (quote: string) => statedNumber(quote, false);
  const share = (raw: unknown) => numeric(raw, quote => statedNumber(quote, true), true);
  const workloads = wire.workloads.map(line => ({
    name: readField("name", line.name, raw => typeof raw === "string" ? literal(raw) : category(raw, true)),
    provider: readField("provider", line.provider, literal),
    model: readField("model", line.model, literal),
    requests: readField("requests", line.requests, raw => numeric(raw, request)),
    inputTokensPerRequest: readField("inputTokensPerRequest", line.input, raw => numeric(raw, count)),
    outputTokensPerRequest: readField("outputTokensPerRequest", line.output, raw => numeric(raw, count)),
    taskType: readField("taskType", line.task, raw => category(raw, true)),
    qualityRequirement: readField("qualityRequirement", line.quality, category),
    repeatedPrefixPercent: readField("repeatedPrefixPercent", line.prefix, share),
    batchEligiblePercent: readField("batchEligiblePercent", line.batch, share),
    processingMode: readField("processingMode", line.mode, category),
    cacheReadTokensPerRequest: readField("cacheReadTokensPerRequest", line.cacheRead, raw => numeric(raw, count)),
    cacheHitRate: readField("cacheHitRate", line.cacheHit, share),
    easyRequestPercent: readField("easyRequestPercent", line.easy, share),
  }));
  const parsed = extractionSchema.safeParse({ workloads });
  return parsed.success ? { ok: true, data: parsed.data } :
    { ok: false, validation: diagnoseSchema("expansion", parsed.error, { workloads }) };
}

type Field = keyof ExtractedWorkload;
type ExtractedField = ExtractedWorkload[Field];
const shareContext = {
  repeatedPrefixPercent: /\b(?:prefix|repeat(?:ed|ing|able)?|reus(?:e|able|ing)|identical prompt)\b/i,
  batchEligiblePercent: /\bbatch(?:es|ed|ing)?\b/i,
  cacheHitRate: /\b(?:cache[- ]hits?|hit rate)\b/i,
  easyRequestPercent: /\b(?:rout(?:e|ed|ing)|easy requests?)\b/i,
};
type ShareField = keyof typeof shareContext;
type NumericField = ShareField | "requests" | "inputTokensPerRequest" | "outputTokensPerRequest" | "cacheReadTokensPerRequest";

const clauseBoundary = /[!?;\n]|\.(?=\s|$)/g;
const clauses = (source: string) => source.split(clauseBoundary);
const possible = /\b(?:can|could|may|might|eligible|eligibility|plan(?:ned)?|would|should|if|potential|projected)\b/i;
const negated = /\b(?:not|never|no|neither|nor|without|instead of|rather than|don['’]t|doesn['’]t|isn['’]t|aren['’]t)\b/i;
const uncertain = /\b(?:either|or|possibly|maybe|depends)\b/i;
const cacheRead = /\b(?:cached (?:input|tokens?)|cache[- ]read(?:s)?)\b/i;

function mentionsCurrentMode(phrase: string) {
  return !possible.test(phrase) && (modeEvidence.batch.test(phrase) ||
    /\b(?:synchronous(?:ly)?|real[- ]time|online processing|standard (?:mode|processing|requests?|api)|(?:mode|processing):\s*standard)\b/i.test(phrase));
}

function tokenRole(before: string, after: string) {
  const left = before.match(/(?:\b(?:cached input|cache[- ]read|input|output)[ -]?(?:tokens?|count)?\s*[:=]?\s*)$/i)?.[0];
  const right = after.match(/^\s*(?:(?:cached input|cached|cache[- ]read|input|output)\b(?:[ -]tokens?)?|tokens?\s+(?:of\s+)?(?:cached input|cached|cache[- ]read|input|output)\b)/i)?.[0];
  const role = right || left;
  if (!role) return;
  if (cacheRead.test(role)) return "cacheReadTokensPerRequest";
  if (/\binput\b/i.test(role)) return "inputTokensPerRequest";
  if (/\boutput\b/i.test(role)) return "outputTokensPerRequest";
}

type Claim = { index: number; end: number; signature: string | null };

// Scan the full workload segment, including text the provider left out of the
// quote. A short quote cannot hide a competing claim, range, or billing period.
function numericClaims(source: string, key: NumericField): Claim[] {
  const result: Claim[] = [];
  let offset = 0;
  for (const clause of clauses(source)) {
    const quantities = [...clause.matchAll(sourceQuantity)];
    quantities.forEach((match, index) => {
      const start = match.index;
      const end = start + match[0].length;
      const prev = quantities[index - 1];
      const before = clause.slice(prev ? prev.index + prev[0].length : 0, start);
      const after = clause.slice(end, quantities[index + 1]?.index);
      const original = match[0];
      const percentUnit = after.match(/^\s*(?:%|percent\b|per cent\b)/i)?.[0] ?? "";
      const percentage = !!percentUnit || /^half$/i.test(original);
      const phrase = before + original + after;
      const hasRange = /(?:[–—/-]|\b(?:to|or|between))\s*$/i.test(before) ||
        !!quantities[index + 1] && (/\b(?:or|to)\s+(?:(?:maybe|roughly|about)\s*)?$/i.test(after) ||
          /^\s*(?:[–—/-]|\bor\b|\bto\b)\s*$/i.test(after));
      const invalid = hasRange || /(?:[+\-−]|\b(?:minus|negative|not|never|instead of|rather than))\s*$/i.test(before);

      let signature: string | null;
      if (key in shareContext) {
        const fields = (Object.keys(shareContext) as ShareField[]).filter(field => shareContext[field].test(phrase));
        if (!percentage || !fields.includes(key as ShareField)) return;
        const value = statedNumber(original + percentUnit, true);
        signature = fields.length !== 1 || (key === "batchEligiblePercent" && !/\b(?:can|could|eligible|eligibility|potential)\b/i.test(phrase)) ||
          (key !== "batchEligiblePercent" && key !== "easyRequestPercent" && possible.test(phrase)) ||
          negated.test(phrase) || uncertain.test(phrase) || value === null || value < 0 || value > 100 ? null : String(value);
      } else if (key === "requests") {
        if (percentage || !(/\b(?:requests?|calls?)(?:\s+(?:per|each|every|a)\s+(?:month|week|day))?\s*(?::|=)?\s*$/i.test(before) ||
            /^\s*(?:(?:daily|weekly|monthly)\s+)?(?:requests?|calls?)\b/i.test(after))) return;
        const basis = statedBasis(phrase);
        const count = statedNumber(original, false);
        signature = count === null || !basis ? null : JSON.stringify({ count, basis });
      } else {
        if (percentage || tokenRole(before, after) !== key) return;
        const count = statedNumber(original, false);
        // Request frequency belongs to its own quantity. A period attached to
        // this token count denotes a total, even if omitted from the quote.
        const isTotal = !!statedBasis(after) ||
          /\b(?:daily|weekly|monthly)(?:\s+(?:input|output|cached|cache[- ]read|tokens?)){0,3}\s*[:=]?\s*$/i.test(before);
        signature = count === null || isTotal || (key === "cacheReadTokensPerRequest" && (possible.test(phrase) || negated.test(phrase)))
          ? null : String(count);
      }
      result.push({ index: offset + start, end: offset + end + percentUnit.length, signature: invalid ? null : signature });
    });
    offset += clause.length + 1;
  }
  return result;
}

function quoteLocations(source: string, quote: string, identifier?: "model" | "provider") {
  const word = /[\p{L}\p{N}]/u;
  // Match case and common API-ID hyphens in catalogue names while keeping
  // source offsets and still requiring a complete label.
  const comparable = (text: string) => {
    const folded = text.replace(/[A-Z]/g, letter => letter.toLowerCase());
    return identifier === "model" ? folded.replaceAll("-", " ") : folded;
  };
  const search = identifier ? comparable(source) : source;
  const term = identifier ? comparable(quote) : quote;
  const matches: number[] = [];
  for (let index = search.indexOf(term); index !== -1; index = search.indexOf(term, index + 1)) {
    const before = source[index - 1] ?? "";
    const after = source[index + quote.length] ?? "";
    if (word.test(quote[0]) && word.test(before) || word.test(quote.at(-1) ?? "") && word.test(after)) continue;
    if (identifier && ((/[./:_-]/.test(before) && word.test(source[index - 2] ?? "")) ||
        (/[./:_-]/.test(after) && word.test(source[index + quote.length + 1] ?? "")))) continue;
    matches.push(index);
  }
  return matches;
}

function supportsNumeric(key: NumericField, field: ExtractedField, source: string, locations: number[]) {
  const quote = field.evidence!;
  const signature = key === "requests" ? JSON.stringify(request(quote)) :
    String(statedNumber(quote, key in shareContext));
  if (signature !== (key === "requests" ? JSON.stringify(field.value) : String(field.value))) return false;
  const claims = numericClaims(source, key);
  return claims.every(claim => claim.signature === signature) && claims.some(claim =>
    locations.some(index => index <= claim.index && index + quote.length >= claim.end));
}

function mentionsField(source: string, key: Field) {
  if (key === "processingMode") return clauses(source).some(mentionsCurrentMode);
  if (key === "cacheReadTokensPerRequest") return cacheRead.test(source);
  if (key === "batchEligiblePercent") return clauses(source).some(phrase =>
    shareContext.batchEligiblePercent.test(phrase) && possible.test(phrase));
  if (key in shareContext) return shareContext[key as ShareField].test(source);
  return false;
}

function supportedCategory(key: "taskType" | "qualityRequirement" | "processingMode", field: ExtractedField, source: string, locations: number[]) {
  const quote = field.evidence!;
  const value = String(field.value);
  const patterns = key === "taskType" ? taskEvidence : key === "qualityRequirement" ? qualityEvidence : modeEvidence;
  if (!supportsCategory(quote, value, patterns, key === "taskType")) return false;
  if (key === "processingMode" && possible.test(quote)) return false;
  const segments = clauses(source);
  if (key !== "taskType") {
    const competing = Object.entries(patterns).filter(([category]) => category !== value);
    if (segments.some(phrase => !negated.test(phrase) &&
        (key !== "processingMode" || mentionsCurrentMode(phrase)) &&
        competing.some(([, pattern]) => pattern.test(phrase)))) return false;
  }
  return locations.some(index => {
    let start = 0;
    const phrase = segments.find(clause => {
      const contains = start <= index && index < start + clause.length;
      start += clause.length + 1;
      return contains;
    }) ?? quote;
    if (key === "processingMode" && (!mentionsCurrentMode(phrase) ||
        /\bhalf\b|\d\s*(?:%|percent\b)/i.test(phrase))) return false;
    const before = source.slice(Math.max(0, index - 60), index);
    const after = source.slice(index + quote.length);
    return !/\b(?:either|or|not|never|without|rather than|instead of)\s+(?:(?:currently|actually|use|run|need|require|want|in|a|the)\s+)*$/i.test(before) &&
      !/^\s+(?:or\b|(?:(?:is|are|was|were)\s+)?(?:disabled|not\s+(?:used|required|needed|enabled))\b)/i.test(after);
  });
}

function fieldInSource(key: Field, field: ExtractedField, source: string, scoped: boolean): ExtractedField {
  if (field.value === null) {
    const defaults = key === "processingMode" || key === "repeatedPrefixPercent" || key === "batchEligiblePercent";
    return field.provenance === "missing" && (mentionsField(source, key) || (!scoped && defaults)) ? unresolved : field;
  }
  const quote = field.evidence;
  if (!quote || !quote.trim()) return unresolved;
  const locations = quoteLocations(source, quote, key === "model" || key === "provider" ? key : undefined);
  if (!locations.length) return unresolved;
  if (key === "taskType" || key === "qualityRequirement" || key === "processingMode") {
    if (!supportedCategory(key, field, source, locations)) return unresolved;
    // Category IDs are application classifications. Only a verbatim category
    // label counts as an explicitly supplied task.
    if (key === "taskType") return { ...field, provenance:
      quote.trim().toLowerCase() === String(field.value).replaceAll("_", " ") ? "provided" : "inferred" };
    return field.provenance === "provided" ? field : unresolved;
  }
  if (key === "name" && field.provenance === "inferred") return field;
  if (field.provenance !== "provided") return unresolved;
  if (key === "name" || key === "provider" || key === "model") return field.value === quote ? field : unresolved;
  return supportsNumeric(key, field, source, locations) ? field : unresolved;
}

function workloadSources(entries: ExtractedWorkload[], source: string) {
  if (entries.length < 2) return [{ text: source, scoped: true }];
  const boundaries = [0, ...[...source.matchAll(clauseBoundary)].map(match => match.index + 1)];
  const starts = entries.map(entry => {
    const anchors = [entry.name, entry.model, entry.taskType].flatMap(field => {
      const matches = field.evidence ? quoteLocations(source, field.evidence, field === entry.model ? "model" : undefined) : [];
      return matches.length === 1 ? matches : [];
    });
    return anchors.length ? boundaries.findLast(start => start <= Math.min(...anchors)) : undefined;
  });
  return entries.map((entry, index) => {
    const start = starts[index];
    const prev = starts[index - 1];
    const next = starts[index + 1];
    if (start !== undefined && (index === 0 || prev !== undefined && prev < start) &&
        (index === entries.length - 1 || next !== undefined && next > start)) {
      return { text: source.slice(index === 0 ? 0 : start, next), scoped: true };
    }
    // With no reliable boundary, retain uniquely anchored identity but never
    // borrow quantities or draft defaults from another workload.
    const text = [entry.name, entry.model, entry.taskType].flatMap(field =>
      field.evidence && quoteLocations(source, field.evidence).length === 1 ? [field.evidence] : []).join("\n");
    return { text, scoped: false };
  });
}

function normaliseWorkload(entry: ExtractedWorkload): { line: WorkloadDraft; provenance: WorkloadProvenance } {
  const provider = entry.provider.value;
  const modelText = entry.model.value;
  const resolution = modelText && entry.provider.provenance !== "unresolved" ? resolveIntakeModel(modelText, provider) : null;
  const model = resolution?.kind === "resolved" ? resolution.model : undefined;
  const matchedModel = model ?? (resolution?.candidates?.length === 1 ? getModelByKey(resolution.candidates[0]) : undefined);
  const providerId = matchedModel?.providerId ?? resolveIntakeProvider(provider);
  const volume = entry.requests.value;
  let requestBasis = volume && volume.basis !== "month" ? { count: volume.count, basis: volume.basis } : null;
  let monthlyRequests = requestBasis ? monthlyRequestEstimate(requestBasis.count, requestBasis.basis) : volume?.count;
  let requestOrigin = requestBasis ? "inferred" as const : entry.requests.provenance;
  if (monthlyRequests !== undefined && !Number.isSafeInteger(monthlyRequests)) {
    monthlyRequests = undefined;
    requestBasis = null;
    requestOrigin = "unresolved";
  }

  let input = entry.inputTokensPerRequest;
  let output = entry.outputTokensPerRequest;
  if (matchedModel) {
    if (modelTokenLimitIssues(matchedModel, input.value ?? undefined).length) input = unresolved;
    if (modelTokenLimitIssues(matchedModel, undefined, output.value ?? undefined).length) output = unresolved;
    // If the counts fit independently but exceed a shared limit together,
    // neither can be picked as the correct figure without human review.
    if (modelTokenLimitIssues(matchedModel, input.value ?? undefined, output.value ?? undefined).length) {
      input = unresolved;
      output = unresolved;
    }
  }
  const reads = input.value !== null && entry.cacheReadTokensPerRequest.value !== null &&
    entry.cacheReadTokensPerRequest.value > input.value ? unresolved : entry.cacheReadTokensPerRequest;
  const text = (value: number | null | undefined) => value == null ? "" : String(value);
  const withDefault = (field: ExtractedField) => field.provenance === "missing" ? "defaulted" as const : field.provenance;

  const blank = blankWorkload();
  const line: WorkloadDraft = {
    ...blank, name: entry.name.value ?? "", providerId: providerId ?? "", modelKey: model?.key ?? "",
    monthlyRequests: text(monthlyRequests), inputTokensPerRequest: text(input.value), outputTokensPerRequest: text(output.value),
    taskType: entry.taskType.value ?? "", qualityRequirement: entry.qualityRequirement.value ?? "",
    repeatedPrefixPercent: entry.repeatedPrefixPercent.provenance === "missing" ? "0" : text(entry.repeatedPrefixPercent.value),
    batchEligiblePercent: entry.batchEligiblePercent.provenance === "missing" ? "0" : text(entry.batchEligiblePercent.value),
    cacheHitRate: text(entry.cacheHitRate.value), easyRequestPercent: text(entry.easyRequestPercent.value),
    current: { ...blank.current, processingMode: entry.processingMode.value ??
      (entry.processingMode.provenance === "missing" ? "standard" : ""), readTokens: text(reads.value) },
  };
  const evidence = {
    monthlyRequests: requestOrigin !== "unresolved" ? entry.requests.evidence : null,
    inputTokensPerRequest: input.evidence, outputTokensPerRequest: output.evidence,
    repeatedPrefixPercent: entry.repeatedPrefixPercent.evidence, batchEligiblePercent: entry.batchEligiblePercent.evidence,
    "current.readTokens": reads.evidence, cacheHitRate: entry.cacheHitRate.evidence, easyRequestPercent: entry.easyRequestPercent.evidence,
  };
  const provenance: WorkloadProvenance = {
    fields: {
      name: entry.name.provenance,
      providerId: providerId ? provider ? "provided" : "inferred" :
        provider || entry.provider.provenance === "unresolved" ? "unresolved" : "missing",
      modelKey: model ? "provided" : modelText || entry.model.provenance === "unresolved" ? "unresolved" : "missing",
      monthlyRequests: requestOrigin,
      inputTokensPerRequest: input.provenance, outputTokensPerRequest: output.provenance,
      taskType: entry.taskType.provenance, qualityRequirement: entry.qualityRequirement.provenance,
      repeatedPrefixPercent: withDefault(entry.repeatedPrefixPercent), batchEligiblePercent: withDefault(entry.batchEligiblePercent),
      "current.processingMode": withDefault(entry.processingMode), "current.readTokens": reads.provenance,
      cacheHitRate: entry.cacheHitRate.provenance, easyRequestPercent: entry.easyRequestPercent.provenance,
    },
    reviewed: false, requestBasis,
    approximate: approximateIntakeFields.filter(field => /\b(?:about|around|roughly|approximately|approx)\b|[~≈]/i.test(evidence[field] ?? "")),
    modelIssue: resolution && resolution.kind !== "resolved" && modelText
      ? { reason: resolution.kind, model: modelText, provider, candidates: [...resolution.candidates] } : null,
  };
  return { line, provenance };
}

export function normaliseExtractionResult(extraction: Extraction, description: string): ValidationResult<IntakeDraft> {
  const draft: IntakeDraft = { workloads: [], intake: {} };
  const sources = workloadSources(extraction.workloads, description);
  for (const [index, entry] of extraction.workloads.entries()) {
    const { text, scoped } = sources[index];
    const grounded = Object.fromEntries(Object.entries(entry).map(([key, field]) =>
      [key, fieldInSource(key as Field, field, text, scoped)])) as ExtractedWorkload;
    if (!Object.values(grounded).some(field => field.value !== null)) continue;
    const { line, provenance } = normaliseWorkload(grounded);
    draft.workloads.push(line);
    draft.intake[line.id] = provenance;
  }
  if (!draft.workloads.length) return { ok: false, validation: validationFailure("source", "source_evidence_mismatch", ["workloads"]) };
  const parsed = intakeDraftSchema.safeParse(draft);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, validation: diagnoseSchema("draft", parsed.error, draft) };
}

export function normaliseExtraction(extraction: Extraction, description: string): IntakeDraft | null {
  const result = normaliseExtractionResult(extraction, description);
  return result.ok ? result.data : null;
}
