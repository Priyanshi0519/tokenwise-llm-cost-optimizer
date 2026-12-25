import { z } from "zod";
import { qualityRequirementSchema } from "../catalogue/quality";
import { taskTypeSchema } from "../catalogue/schemas";
import { MAX_AI_WORKLOADS } from "./contract";
import { findShareEvidence, hasShareClaim, hasShareContext, isShareEvidence, parseSharePercentage, type ShareField } from "./share-evidence";

const text = (max: number) => z.string().min(1).max(max);
const quote = text(160);
const optionalQuote = quote.nullable();
const sourced = <T extends z.ZodType>(value: T) => z.strictObject({ value, quote }).nullable();
const workloads = z.array(z.strictObject({
  name: z.union([text(100), z.strictObject({ value: text(100), quote })]).nullable(),
  provider: text(100).nullable(),
  model: optionalQuote,
  requests: optionalQuote,
  input: optionalQuote,
  output: optionalQuote,
  task: z.strictObject({ value: taskTypeSchema, quote, inferred: z.boolean() }).nullable(),
  quality: sourced(qualityRequirementSchema),
  prefix: optionalQuote,
  batch: optionalQuote,
  mode: sourced(z.enum(["standard", "batch"])),
  cacheRead: optionalQuote,
  cacheHit: optionalQuote,
  easy: optionalQuote,
}));
export const wireSchema = z.strictObject({ overflow: z.boolean(), workloads: workloads.max(MAX_AI_WORKLOADS) })
  .refine(result => !result.overflow || result.workloads.length === 0);

export type WireExtraction = z.infer<typeof wireSchema>;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function numericShare(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return undefined;
  const parsed = parseSharePercentage(value);
  if (parsed !== null) return parsed;
  return /^\s*\d+(?:\.\d+)?\s*$/.test(value) ? Number(value) : undefined;
}

function canonicalShare(value: unknown, field: ShareField, description: string): unknown {
  if (value === undefined) return findShareEvidence(description, field)?.quote ?? null;
  if (value === null) return findShareEvidence(description, field)?.quote ?? null;
  if (typeof value === "string") {
    const parsed = parseSharePercentage(value);
    if (parsed !== null && (parsed < 0 || parsed > 100)) return value;
    if (isShareEvidence(value, field, description)) return value;
    if (description.includes(value) && hasShareContext(value, field) && hasShareClaim(value)) return value;
    const numeric = /^\s*[+-]?(?:\d+(?:\.\d+)?|\.\d+)\s*$/.test(value) ? Number(value) : undefined;
    if (numeric !== undefined && (numeric < 0 || numeric > 100)) return value;
    return findShareEvidence(description, field, numeric)?.quote ?? null;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value > 100) return value;
    return findShareEvidence(description, field, value)?.quote ?? null;
  }
  if (record(value)) {
    const keys = Object.keys(value);
    if (keys.some(key => !["value", "quote", "evidence"].includes(key)) ||
        ("quote" in value && "evidence" in value)) return value;
    const quote = "quote" in value ? value.quote : value.evidence;
    const suppliedValue = value.value;
    if (quote !== undefined && typeof quote !== "string") return value;
    const numeric = suppliedValue === undefined ? undefined : numericShare(suppliedValue);
    if (suppliedValue !== undefined && (numeric === undefined || numeric < 0 || numeric > 100)) return value;
    if (typeof quote === "string") {
      const parsed = parseSharePercentage(quote);
      if (parsed !== null && isShareEvidence(quote, field, description) &&
          (numeric === undefined || numeric === parsed)) return quote;
      if (parsed !== null && (parsed < 0 || parsed > 100)) return quote;
      if (parsed !== null) return findShareEvidence(description, field, numeric ?? parsed)?.quote ?? null;
      if (description.includes(quote) && hasShareContext(quote, field) && hasShareClaim(quote)) return value;
      if (numeric !== undefined) return value;
    }
    if (numeric !== undefined) return findShareEvidence(description, field, numeric)?.quote ?? null;
    return findShareEvidence(description, field)?.quote ?? null;
  }
  return value;
}

/** Narrow compatibility for optional percentage shares; all other wire fields remain strict. */
export function normaliseProviderWire(raw: unknown, description: string): unknown {
  if (!record(raw) || !Array.isArray(raw.workloads)) return raw;
  return {
    ...raw,
    workloads: raw.workloads.map(item => {
      if (!record(item)) return item;
      const workload = { ...item };
      for (const [field, alias] of [["batch", "batchEligiblePercent"], ["prefix", "repeatedPrefixPercent"]] as const) {
        const hasCanonical = Object.hasOwn(item, field);
        const hasAlias = Object.hasOwn(item, alias);
        const canonical = canonicalShare(item[field], field, description);
        if (!hasAlias) {
          workload[field] = canonical;
          continue;
        }
        const alternate = canonicalShare(item[alias], field, description);
        if (!hasCanonical || canonical === alternate) {
          workload[field] = alternate;
          delete workload[alias];
        } else {
          workload[field] = canonical;
        }
      }
      return workload;
    }),
  };
}
