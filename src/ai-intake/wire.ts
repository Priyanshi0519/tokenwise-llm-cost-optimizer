import { z } from "zod";
import { MAX_AI_WORKLOADS } from "./contract";

// Validate the response envelope here. Individual candidates are untrusted
// until expanded and grounded. Unknown workload keys are discarded.
const workload = z.object({
  name: z.unknown().optional(),
  provider: z.unknown().optional(),
  model: z.unknown().optional(),
  requests: z.unknown().optional(),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
  task: z.unknown().optional(),
  quality: z.unknown().optional(),
  prefix: z.unknown().optional(),
  batch: z.unknown().optional(),
  mode: z.unknown().optional(),
  cacheRead: z.unknown().optional(),
  cacheHit: z.unknown().optional(),
  easy: z.unknown().optional(),
});

export const wireSchema = z.strictObject({
  overflow: z.boolean().optional(),
  workloads: z.array(workload).max(MAX_AI_WORKLOADS),
}).refine(result => !result.overflow || result.workloads.length === 0);

export type WireExtraction = z.infer<typeof wireSchema>;
