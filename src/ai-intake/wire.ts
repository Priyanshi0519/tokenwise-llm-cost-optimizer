import { z } from "zod";
import { qualityRequirementSchema } from "../catalogue/quality";
import { taskTypeSchema } from "../catalogue/schemas";
import { MAX_AI_WORKLOADS } from "./contract";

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
const wireEnvelope = z.strictObject({ overflow: z.boolean(), workloads });
export const wireSchema = wireEnvelope.extend({ workloads: workloads.max(MAX_AI_WORKLOADS) })
  .refine(result => !result.overflow || result.workloads.length === 0);

export type WireExtraction = z.infer<typeof wireSchema>;

// Groq strict schema accepts the shape and unions. Lengths, overflow
// consistency and source validation are enforced before any draft is returned.
const omittedKeywords = new Set(["$schema", "minLength", "maxLength", "maxItems"]);
function groqSubset(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(groqSubset);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node)
    .filter(([key]) => !omittedKeywords.has(key))
    .map(([key, value]) => [key, groqSubset(value)]));
}
export const extractionJsonSchema = groqSubset(z.toJSONSchema(wireEnvelope));
