import { z } from "zod";
import { getExplicitMaxInputTokens, getModelByKey } from "../catalogue/models";
import { qualityRequirementSchema } from "../catalogue/quality";
import { cacheWriteTtlSchema, modelKeySchema, taskTypeSchema } from "../catalogue/schemas";

const count = z.int().nonnegative();

/** A homogeneous estimate. Evaluate each pricing band or schedule segment separately. */
export const workloadSchema = z.strictObject({
  modelKey: modelKeySchema,
  monthlyRequests: count,
  /** All input, including realized cache reads and separately billed writes. */
  inputTokensPerRequest: count,
  /** All billable output, including reasoning tokens where applicable. */
  outputTokensPerRequest: count,
  taskType: taskTypeSchema,
  qualityRequirement: qualityRequirementSchema,
  processingMode: z.enum(["standard", "batch"]),
  cache: z.strictObject({
    readTokensPerRequest: count.optional(),
    writeTokensPerRequest: count.optional(),
    writeTtlMinutes: cacheWriteTtlSchema.optional(),
    /** Presence declares explicit storage. Duration covers this billing month. */
    storage: z.strictObject({
      storedTokens: count.optional(),
      billableHours: z.number().nonnegative().optional(),
    }).optional(),
  }).optional(),
  schedule: z.strictObject({
    scheduledAt: z.date(),
    isChinesePublicHoliday: z.boolean().optional(),
  }).optional(),
}).superRefine((workload, context) => {
  const { modelKey, inputTokensPerRequest: input, outputTokensPerRequest: output, monthlyRequests } = workload;
  const read = workload.cache?.readTokensPerRequest ?? 0;
  const write = workload.cache?.writeTokensPerRequest ?? 0;
  const issue = (path: string[], message: string) => context.addIssue({ code: "custom", path, message });

  if (read > input || write > input - read) {
    issue(["cache"], "Cache reads and writes together cannot exceed total input tokens");
  }
  if (workload.cache?.writeTtlMinutes !== undefined && write === 0) {
    issue(["cache", "writeTtlMinutes"], "A cache-write TTL requires cache-write tokens");
  }
  if (!Number.isSafeInteger(input + output)) {
    issue(["inputTokensPerRequest"], "Total tokens per request exceed the safe integer range");
  }
  for (const [field, tokens] of [
    ["inputTokensPerRequest", input], ["outputTokensPerRequest", output],
  ] as const) {
    if (!Number.isSafeInteger(tokens * monthlyRequests)) {
      issue([field], "Monthly token count exceeds the safe integer range");
    }
  }

  const model = getModelByKey(modelKey);
  if (!model) {
    issue(["modelKey"], "Model key does not exist in the pricing snapshot");
    return;
  }
  const maxInput = getExplicitMaxInputTokens(model);
  if (maxInput !== null && input > maxInput) {
    issue(["inputTokensPerRequest"], `Input exceeds the model's ${maxInput}-token maximum`);
  }
  if (model.maxOutputTokens !== null && output > model.maxOutputTokens) {
    issue(["outputTokensPerRequest"], `Output exceeds the model's ${model.maxOutputTokens}-token maximum`);
  }
  if (model.contextAndTimeConditions.contextType !== "separate_input_output_limits" &&
      model.contextWindowTokens !== null && input + output > model.contextWindowTokens) {
    issue(["inputTokensPerRequest"], `Total input and output exceed the ${model.contextWindowTokens}-token context window`);
  }
});

export const pricingOptionsSchema = z.strictObject({
  includePreview: z.boolean().optional(),
  missingSchedulePolicy: z.enum(["unresolved", "assume_peak"]).optional(),
});

export type Workload = z.infer<typeof workloadSchema>;
export type PricingOptions = z.infer<typeof pricingOptionsSchema>;
