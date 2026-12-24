import { z } from "zod";
import { getExplicitMaxInputTokens, getModelByKey } from "../catalogue/models";
import { qualityRequirementSchema } from "../catalogue/quality";
import { cacheWriteTtlSchema, modelKeySchema, taskTypeSchema } from "../catalogue/schemas";

const count = z.int().nonnegative();
export const MAX_MONTHLY_CACHE_STORAGE_HOURS = 744;
export const monthlyCacheStorageHours = z.number().nonnegative().max(MAX_MONTHLY_CACHE_STORAGE_HOURS, {
  error: `Monthly cache storage cannot exceed ${MAX_MONTHLY_CACHE_STORAGE_HOURS} billable hours.`,
});

/** Check published token limits when one or both per-request counts are known. */
export function modelTokenLimitIssues(model: NonNullable<ReturnType<typeof getModelByKey>>, input?: number, output?: number) {
  const issues: { field: "inputTokensPerRequest" | "outputTokensPerRequest"; message: string }[] = [];
  const maxInput = getExplicitMaxInputTokens(model);
  if (maxInput !== null && input !== undefined && input > maxInput) {
    issues.push({ field: "inputTokensPerRequest", message: `Input exceeds the model's ${maxInput}-token maximum` });
  }
  if (model.maxOutputTokens !== null && output !== undefined && output > model.maxOutputTokens) {
    issues.push({ field: "outputTokensPerRequest", message: model.contextAndTimeConditions.longDecodeMaxOutputTokens
      ? `Output exceeds the ${model.maxOutputTokens}-token default synchronous maximum. Long decode is outside this estimate.`
      : `Output exceeds the model's ${model.maxOutputTokens}-token maximum` });
  }
  if (model.contextAndTimeConditions.contextType !== "separate_input_output_limits" &&
      model.contextWindowTokens !== null && (input ?? 0) + (output ?? 0) > model.contextWindowTokens) {
    issues.push({ field: "inputTokensPerRequest", message: `Total input and output exceed the ${model.contextWindowTokens}-token context window` });
  }
  return issues;
}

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
      billableHours: monthlyCacheStorageHours.optional(),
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
  for (const { field, message } of modelTokenLimitIssues(model, input, output)) issue([field], message);
});

export const pricingOptionsSchema = z.strictObject({
  includePreview: z.boolean().optional(),
  missingSchedulePolicy: z.enum(["unresolved", "assume_peak"]).optional(),
});

export type Workload = z.infer<typeof workloadSchema>;
export type PricingOptions = z.infer<typeof pricingOptionsSchema>;
