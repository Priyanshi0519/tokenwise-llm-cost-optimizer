import { z } from "zod";

export const providerIdSchema = z.enum([
  "openai", "anthropic", "google", "mistral", "deepseek", "groq", "together",
]);
const categorySchema = z.enum(["flagship", "mid-tier", "smallest"]);
const availabilitySchema = z.enum(["current", "production", "active_legacy", "preview", "enterprise_contact_sales"]);
const statusSchema = z.enum(["supported", "unsupported", "unknown", "not_applicable"]);
export const taskTypeSchema = z.enum([
  "chat", "classification_extraction", "summarisation", "code_generation", "rag_qa", "agentic_multi_step",
]);
const qualityTierSchema = z.enum(["Frontier", "Standard", "Basic", "Unverified"]);
export const taskTypes = taskTypeSchema.options;

const text = z.string().refine(value => value.trim().length > 0, "Expected non-blank text");
const httpsUrl = z.url({ protocol: /^https$/ }).refine(value => /^https:\/\/[^/\s]/i.test(value), "Expected an absolute HTTPS URL");
const date = z.iso.date();
const historicalDate = z.union([date, z.iso.datetime()]);
const tokenLimit = z.int().positive();
const price = z.number().nonnegative();
const multiplier = z.number().positive();
export const cacheWriteTtlSchema = z.union([z.literal(5), z.literal(30), z.literal(60), z.literal(720)]);
const ttl = cacheWriteTtlSchema;
const modelIdSchema = z.string().regex(/^[^:\s]+$/);
export const modelKeySchema = z.templateLiteral([providerIdSchema, ":", modelIdSchema]);
const identityFields = {
  key: modelKeySchema,
  providerId: providerIdSchema,
  providerName: text,
  modelId: modelIdSchema,
  displayName: text,
  category: categorySchema,
};

function validateIdentities(
  catalogue: { models: { key: string; providerId: string; modelId: string }[] },
  context: z.RefinementCtx,
) {
  const seen = new Set<string>();
  catalogue.models.forEach((model, index) => {
    const path = ["models", index, "key"];
    if (model.key !== `${model.providerId}:${model.modelId}`) {
      context.addIssue({ code: "custom", path, message: "Key must equal providerId:modelId, preserving case" });
    }
    if (seen.has(model.key)) {
      context.addIssue({ code: "custom", path, message: `Duplicate model key ${model.key}` });
    }
    seen.add(model.key);
  });
}

const rateSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("supported"),
    value: price,
    origin: z.enum(["published", "derived_from_official_rule"]),
    explanation: text,
  }),
  z.strictObject({
    status: statusSchema.exclude(["supported"]),
    value: z.null(),
    origin: z.null(),
    explanation: text,
  }),
]);
const cacheWriteSchema = z.strictObject({ ttlMinutes: ttl, rate: rateSchema });
const pricingModeSchema = z.strictObject({
  input: rateSchema,
  output: rateSchema,
  cachedInput: rateSchema,
  cacheWrite: z.array(cacheWriteSchema).refine(
    entries => new Set(entries.map(entry => entry.ttlMinutes)).size === entries.length,
    "Cache-write TTL entries must be unique within each pricing mode",
  ),
  cacheStorageUsdPerMillionTokenHour: rateSchema,
  cacheWriteUnspecifiedRate: rateSchema.optional(),
});

const operatorSchema = z.enum(["lte", "gt"]);
const weekdaySchema = z.enum(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const intervalSchema = z.strictObject({ start: clock, end: clock })
  .refine(interval => interval.start < interval.end, "Peak intervals must end after they start");
const conditionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("unconditional") }),
  z.strictObject({
    kind: z.literal("input_tokens"),
    operator: operatorSchema,
    thresholdTokens: tokenLimit,
    includesCachedAndWrites: z.boolean(),
    appliesTo: z.literal("entire_request"),
  }),
  z.strictObject({
    kind: z.literal("time_window"),
    timezone: z.literal("UTC"),
    weekdays: z.array(weekdaySchema).min(1).refine(
      days => new Set(days).size === days.length, "Peak weekdays must be unique",
    ),
    peakIntervals: z.array(intervalSchema).min(1).refine(
      intervals => intervals.every((interval, index) => index === 0 || intervals[index - 1].end <= interval.start),
      "Peak intervals must be ordered and non-overlapping",
    ),
    intervalStartInclusive: z.literal(true),
    intervalEndExclusive: z.literal(true),
    excludeChinesePublicHolidays: z.boolean(),
    holidayCalendarRequired: z.boolean(),
    match: z.enum(["peak", "complement"]),
  }).refine(
    condition => condition.excludeChinesePublicHolidays === condition.holidayCalendarRequired,
    "Holiday exclusion requires an explicit holiday calendar",
  ),
]);

const pricingBandSchema = z.strictObject({
  bandId: z.enum(["short", "long", "base", "peak", "off_peak"]),
  condition: conditionSchema,
  effectiveFrom: date.nullable(),
  effectiveUntil: date.nullable(),
  standard: pricingModeSchema,
  batch: pricingModeSchema,
  notes: z.string(),
}).superRefine((band, context) => {
  const { condition } = band;
  const expectedId = condition.kind === "unconditional" ? "base"
    : condition.kind === "input_tokens" ? (condition.operator === "lte" ? "short" : "long")
      : (condition.match === "peak" ? "peak" : "off_peak");
  if (band.bandId !== expectedId) {
    context.addIssue({ code: "custom", path: ["bandId"], message: `Expected band ID ${expectedId} for this condition` });
  }
  if (band.effectiveFrom && band.effectiveUntil && band.effectiveFrom >= band.effectiveUntil) {
    context.addIssue({ code: "custom", path: ["effectiveUntil"], message: "Exclusive end date must follow the start date" });
  }
});

// These fields describe provider-specific modes and caveats outside the standard/batch bands.
const conditionMetadataSchema = z.strictObject({
  contextThresholdTokens: tokenLimit.nullable(),
  thresholdOperator: operatorSchema.nullable().optional(),
  appliesTo: z.literal("entire_request").nullable().optional(),
  timeDependent: z.boolean(),
  otherServiceTiers: z.strictObject({
    fastMultiplier: multiplier,
    flexMultiplier: multiplier.nullable(),
    background2hMultiplier: multiplier,
    background8hMultiplier: multiplier,
    ultrafastMultiplier: multiplier.nullable(),
  }).optional(),
  regionalProcessingPremium: price.optional(),
  fedrampPremium: price.optional(),
  privateInferencePremium: price.optional(),
  notes: text.optional(),
  regionalUSOnlyMultiplier: multiplier.nullable().optional(),
  defaultMaxOutputTokens: tokenLimit.optional(),
  longDecodeMaxOutputTokens: tokenLimit.optional(),
  implicitCacheRecomputeTokens: tokenLimit.optional(),
  contextType: z.enum(["unified", "separate_input_output_limits"]).optional(),
  explicitCacheStorageUsdPerMillionTokenHour: price.nullable().optional(),
  regionalInferencePremium: price.optional(),
  regionalEligibility: text.optional(),
  peakTimezone: z.literal("UTC").optional(),
  chineseHolidaysExcluded: z.boolean().optional(),
  nonStackingCacheBatch: z.boolean().optional(),
  minimumCacheablePrefixRangeTokens: z.tuple([tokenLimit, tokenLimit]).refine(
    ([min, max]) => min <= max, "Minimum cacheable prefix range must be ordered",
  ).optional(),
  conditionalBatchPricing: z.strictObject({
    eligibilityVerified: z.literal(false),
    inputUsdPerMillion: price,
    outputUsdPerMillion: price,
    rule: text,
  }).optional(),
});
const announcedChangeFields = {
  effectiveFrom: date,
  applyToCurrentPrices: z.literal(false),
  sourceUrl: httpsUrl,
};
const announcedChangeSchema = z.discriminatedUnion("scope", [
  z.strictObject({
    ...announcedChangeFields,
    scope: z.literal("ultrafast_only"),
    timezone: z.literal("America/Los_Angeles"),
    multiplier,
    currentMultiplier: multiplier,
  }),
  z.strictObject({
    ...announcedChangeFields,
    scope: z.literal("Gemini 4 non-batch implicit cache writes"),
    writeRateMultiplier: multiplier,
    defaultMinimumTtlMinutes: ttl,
    batchExcluded: z.literal(true),
  }),
]);
const sourceFields = {
  pricingSourceUrl: httpsUrl,
  modelDocumentationUrl: httpsUrl,
  cachingSourceUrl: httpsUrl.nullable(),
  batchSourceUrl: httpsUrl.nullable(),
  additionalSourceUrls: z.array(httpsUrl),
  verifiedAt: date,
  pricingEffectiveDate: date.nullable(),
  effectiveDateExplanation: text,
  pricingEffectiveDates: z.array(z.strictObject({ date: historicalDate, scope: text, sourceUrl: httpsUrl })),
};
const featureSchema = z.strictObject({ status: statusSchema, conditions: text });
const modelSchema = z.strictObject({
  ...identityFields,
  ...sourceFields,
  developer: text,
  modelVersion: text.optional(),
  categoryRationale: text,
  availability: availabilitySchema,
  standardPricingAvailable: z.boolean(),
  contextWindowTokens: tokenLimit.nullable(),
  maxOutputTokens: tokenLimit.nullable(),
  minimumCacheablePrefixTokens: tokenLimit.nullable(),
  specificationNotes: text,
  features: z.strictObject({
    caching: featureSchema,
    cacheWrite: featureSchema,
    batch: featureSchema,
    cacheAndBatch: featureSchema,
  }),
  pricingBands: z.array(pricingBandSchema).min(1),
  contextAndTimeConditions: conditionMetadataSchema,
  announcedChanges: z.array(announcedChangeSchema),
  notes: z.string(),
  contextWindowPrecision: z.enum(["published_numeric", "decimal_normalized_from_shorthand"]),
  maxOutputStatus: statusSchema,
  minimumCacheablePrefixStatus: statusSchema,
  minimumCacheablePrefixExplanation: text,
}).superRefine((model, context) => {
  for (const [field, status] of [
    ["maxOutputTokens", model.maxOutputStatus],
    ["minimumCacheablePrefixTokens", model.minimumCacheablePrefixStatus],
  ] as const) {
    if ((status === "supported") !== (model[field] !== null)) {
      context.addIssue({ code: "custom", path: [field], message: `Token limit disagrees with status ${status}` });
    }
  }
  if (new Set(model.pricingBands.map(band => band.bandId)).size !== model.pricingBands.length) {
    context.addIssue({ code: "custom", path: ["pricingBands"], message: "Pricing band IDs must be unique within each model" });
  }
  const { longDecodeMaxOutputTokens, contextType, implicitCacheRecomputeTokens } = model.contextAndTimeConditions;
  if (longDecodeMaxOutputTokens !== undefined && (
    model.maxOutputTokens === null || longDecodeMaxOutputTokens <= model.maxOutputTokens ||
    model.contextWindowTokens === null || longDecodeMaxOutputTokens > model.contextWindowTokens || contextType !== "unified"
  )) {
    context.addIssue({ code: "custom", path: ["contextAndTimeConditions", "longDecodeMaxOutputTokens"],
      message: "Long decode must extend the default output limit within the unified context window" });
  }
  if (implicitCacheRecomputeTokens !== undefined && model.features.caching.status !== "supported") {
    context.addIssue({ code: "custom", path: ["contextAndTimeConditions", "implicitCacheRecomputeTokens"],
      message: "An implicit cache window requires supported caching" });
  }
});

export const modelCatalogueSchema = z.strictObject({
  schemaVersion: z.literal("1.0.0"),
  asOf: date,
  verifiedAt: date,
  currency: z.literal("USD"),
  tokensPerRateUnit: z.literal(1_000_000),
  scope: text,
  statusDefinitions: z.record(statusSchema, text),
  modelCount: z.int().positive(),
  providerCount: z.int().positive(),
  models: z.array(modelSchema).min(1),
  researchGaps: z.array(z.strictObject({ provider: text, gap: text })),
}).superRefine(validateIdentities);

const qualityAssessmentSchema = z.strictObject({
  tier: qualityTierSchema,
  evidenceType: z.enum(["benchmark", "official_documentation_and_engineering_judgment", "insufficient_task_specific_evidence"]),
  sourceUrls: z.array(httpsUrl).min(1),
  benchmarkOrDocumentation: text,
  evidence: text,
  placementReason: text,
  limitations: text,
  verifiedAt: date,
}).refine(
  assessment => (assessment.tier === "Unverified") === (assessment.evidenceType === "insufficient_task_specific_evidence"),
  { path: ["tier"], message: "Quality tier disagrees with evidence type" },
);
const qualityModelSchema = z.strictObject({
  ...identityFields,
  tasks: z.record(taskTypeSchema, qualityAssessmentSchema),
});
export const qualityCatalogueSchema = z.strictObject({
  schemaVersion: z.literal("1.0.0"),
  asOf: date,
  methodology: z.strictObject({
    taskKeys: z.array(taskTypeSchema).length(taskTypes.length).refine(
      keys => new Set(keys).size === taskTypes.length, "Methodology must list every task key once",
    ),
    tierDefinitions: z.record(qualityTierSchema, text),
    rules: z.array(text).min(1),
    researchCutoff: date,
  }),
  models: z.array(qualityModelSchema).min(1),
}).superRefine(validateIdentities);

export type ProviderId = z.infer<typeof providerIdSchema>;
export type ModelKey = z.infer<typeof modelKeySchema>;
export type ModelCategory = z.infer<typeof categorySchema>;
export type ModelAvailability = z.infer<typeof availabilitySchema>;
export type PricingFeatureStatus = z.infer<typeof statusSchema>;
export type PricingRate = z.infer<typeof rateSchema>;
export type PricingMode = z.infer<typeof pricingModeSchema>;
export type CacheWritePricing = z.infer<typeof cacheWriteSchema>;
export type PricingBand = z.infer<typeof pricingBandSchema>;
export type PricingCondition = z.infer<typeof conditionSchema>;
export type ModelSpecification = z.infer<typeof modelSchema>;
export type PricingSourceMetadata = Pick<ModelSpecification, keyof typeof sourceFields>;
export type TaskType = z.infer<typeof taskTypeSchema>;
export type QualityTier = z.infer<typeof qualityTierSchema>;
export type QualityAssessment = z.infer<typeof qualityAssessmentSchema>;
export type ModelCatalogue = z.infer<typeof modelCatalogueSchema>;
export type QualityCatalogue = z.infer<typeof qualityCatalogueSchema>;
export type ModelQualityProfile = z.infer<typeof qualityModelSchema>;

export type ReadonlyData<T> = T extends object ? { readonly [K in keyof T]: ReadonlyData<T[K]> } : T;
