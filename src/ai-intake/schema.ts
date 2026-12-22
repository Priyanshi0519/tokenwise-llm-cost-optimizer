import { z } from "zod";
import { MAX_WORKLOADS } from "../calculator/draft";
import { qualityRequirementSchema } from "../catalogue/quality";
import { taskTypeSchema } from "../catalogue/schemas";
import { MAX_DESCRIPTION_LENGTH } from "./contract";

export const requestSchema = z.strictObject({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).trim().min(1),
});

const text = (max: number) => z.string().min(1).max(max);
const count = z.int().min(0);
const percent = z.number().min(0).max(100);

function field<T extends z.ZodType>(value: T) {
  return z.strictObject({
    value: value.nullable(),
    provenance: z.enum(["provided", "inferred", "missing"]),
    evidence: text(160).nullable(),
  });
}

export const extractionSchema = z.strictObject({
  workloads: z.array(z.strictObject({
    name: field(text(100)),
    provider: field(text(100)),
    model: field(text(200)),
    requests: field(z.strictObject({ count, basis: z.enum(["month", "week", "day"]) })),
    inputTokensPerRequest: field(count),
    outputTokensPerRequest: field(count),
    taskType: field(taskTypeSchema),
    qualityRequirement: field(qualityRequirementSchema),
    repeatedPrefixPercent: field(percent),
    batchEligiblePercent: field(percent),
    processingMode: field(z.enum(["standard", "batch"])),
    cacheReadTokensPerRequest: field(count),
    cacheHitRate: field(percent),
    easyRequestPercent: field(percent),
  })).max(MAX_WORKLOADS),
}).superRefine(({ workloads }, context) => {
  workloads.forEach((line, index) => {
    for (const [key, { value, provenance, evidence }] of Object.entries(line)) {
      const consistent = provenance === "missing" ? value === null && evidence === null :
        value !== null && !!evidence?.trim() && (typeof value !== "string" || !!value.trim());
      if (!consistent) context.addIssue({ code: "custom", path: ["workloads", index, key],
        message: "Present values require evidence. Missing values and evidence must be null." });
    }
  });
});

export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractedWorkload = Extraction["workloads"][number];

// Runtime refinements and numeric/string bounds are enforced locally. Keep the
// provider schema within Groq's documented strict structured-output subset.
const { $schema: dialect, ...jsonSchema } = z.toJSONSchema(extractionSchema);
void dialect;
function groqSubset(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(groqSubset);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node)
    .filter(([key]) => !["minLength", "maxLength", "minimum", "maximum", "maxItems"].includes(key))
    .map(([key, value]) => [key, groqSubset(value)]));
}
export const extractionJsonSchema = groqSubset(jsonSchema);
