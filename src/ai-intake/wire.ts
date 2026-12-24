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
export const wireSchema = z.strictObject({ overflow: z.boolean(), workloads: workloads.max(MAX_AI_WORKLOADS) })
  .refine(result => !result.overflow || result.workloads.length === 0);

export type WireExtraction = z.infer<typeof wireSchema>;
