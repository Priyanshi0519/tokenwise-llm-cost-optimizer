import { z } from "zod";
import type { WorkloadDraft } from "./draft";

export const provenanceSchema = z.enum(["provided", "inferred", "defaulted", "missing", "unresolved"]);
export const provenanceLabels = {
  provided: "Provided", inferred: "AI inferred", defaulted: "Suggested default", missing: "Needs input", unresolved: "Needs verification",
} satisfies Record<z.infer<typeof provenanceSchema>, string>;

export const intakeFields = {
  name: "Workload name", providerId: "Provider", modelKey: "Current model", monthlyRequests: "Monthly requests",
  inputTokensPerRequest: "Average input tokens", outputTokensPerRequest: "Average output tokens", taskType: "Task type",
  qualityRequirement: "Quality requirement", repeatedPrefixPercent: "Repeated prompt prefix",
  batchEligiblePercent: "Batch eligibility", "current.processingMode": "Current request processing",
  "current.readTokens": "Current cache read tokens", cacheHitRate: "Expected cache hit rate", easyRequestPercent: "Easy requests",
} as const;

export type IntakeField = keyof typeof intakeFields;
const fieldKeys = Object.keys(intakeFields) as [IntakeField, ...IntakeField[]];
export const optionalIntakeFields = new Set<IntakeField>(["current.readTokens", "cacheHitRate", "easyRequestPercent"]);
export const approximateIntakeFields = ["monthlyRequests", "inputTokensPerRequest", "outputTokensPerRequest",
  "repeatedPrefixPercent", "batchEligiblePercent", "current.readTokens", "cacheHitRate", "easyRequestPercent"] as const;

const modelIssueSchema = z.enum([
  "unknown_provider", "unknown_model", "ambiguous", "preview_excluded", "enterprise_contact_sales", "missing_standard_prices",
]);
export const workloadProvenanceSchema = z.strictObject({
  fields: z.record(z.enum(fieldKeys), provenanceSchema),
  reviewed: z.boolean(),
  nameEdited: z.literal(true).optional(),
  approximate: z.array(z.enum(approximateIntakeFields)).max(approximateIntakeFields.length)
    .refine(fields => new Set(fields).size === fields.length),
  requestBasis: z.strictObject({ count: z.int().nonnegative(), basis: z.enum(["day", "week"]) }).nullable(),
  modelIssue: z.strictObject({
    reason: modelIssueSchema,
    model: z.string().min(1).max(200),
    provider: z.string().min(1).max(100).nullable(),
    candidates: z.array(z.string().min(1).max(200)).max(20),
  }).nullable(),
});

export type WorkloadProvenance = z.infer<typeof workloadProvenanceSchema>;
export const intakeReviewSchema = z.record(z.string().regex(/^[A-Za-z0-9_-]{1,80}$/), workloadProvenanceSchema)
  .refine(review => Object.keys(review).length > 0);
export type IntakeReview = z.infer<typeof intakeReviewSchema>;

export function reviewForWorkload(intake: IntakeReview | undefined, id: string) {
  return intake && Object.hasOwn(intake, id) ? intake[id] : undefined;
}

export function intakeFieldValue(line: WorkloadDraft, field: IntakeField) {
  if (field === "current.processingMode") return line.current.processingMode;
  if (field === "current.readTokens") return line.current.readTokens;
  return line[field];
}

export function intakeOriginLabel(review: WorkloadProvenance, field: IntakeField) {
  if (field === "monthlyRequests" && review.requestBasis) return "Converted estimate";
  if (field === "providerId" && review.fields.providerId === "inferred") return "Catalogue match";
  if (review.fields[field] === "missing" && optionalIntakeFields.has(field)) return "Optional · not specified";
  if (review.approximate.some(approximate => approximate === field)) return "Provided estimate";
  return provenanceLabels[review.fields[field]];
}

export function updateIntakeFields(review: WorkloadProvenance, before: WorkloadDraft, after: WorkloadDraft, editedField?: string): WorkloadProvenance {
  const fields = { ...review.fields };
  const approximate = review.approximate.filter(field => field !== editedField && intakeFieldValue(after, field) === intakeFieldValue(before, field));
  let requestBasis = review.requestBasis;
  let modelIssue = review.modelIssue;
  for (const field of fieldKeys) {
    const value = intakeFieldValue(after, field);
    if (field !== editedField && value === intakeFieldValue(before, field)) continue;
    fields[field] = !value.trim() ? "missing" : field === "current.processingMode" && editedField && field !== editedField
      ? "defaulted" : "provided";
    if (field === "monthlyRequests") requestBasis = null;
    if (field === "modelKey" && value) modelIssue = null;
  }
  return { ...review, fields, approximate, requestBasis, modelIssue, reviewed: false,
    ...(editedField === "name" && { nameEdited: true as const }) };
}

export function confirmIntake(review: IntakeReview): IntakeReview {
  return Object.fromEntries(Object.entries(review).map(([id, line]) => [id, { ...line, reviewed: true }]));
}

export function hasUnreviewedIntake(review?: IntakeReview) {
  return Object.values(review ?? {}).some(line => !line.reviewed);
}

export function monthlyRequestEstimate(count: number, basis: "day" | "week") {
  const monthly = BigInt(count) * BigInt(30);
  return Number(basis === "day" ? monthly : (monthly + BigInt(3)) / BigInt(7));
}
