import { getActivePricingBands, hasBaseRates } from "./pricing-conditions";
import {
  modelCatalogueSchema, qualityCatalogueSchema,
  type ModelSpecification, type PricingBand, type ReadonlyData,
} from "./schemas";

type ActiveBands = ReturnType<typeof getActivePricingBands>;

function hasCompleteBandSet(bands: ActiveBands, metadata: ModelSpecification["contextAndTimeConditions"]): boolean {
  const conditions = bands.map(band => band.condition);
  const [first, second] = conditions;
  if (conditions.length === 1 && first.kind === "unconditional") {
    return !metadata.timeDependent && metadata.contextThresholdTokens === null;
  }
  if (conditions.length !== 2) return false;
  if (first.kind === "input_tokens" && second.kind === "input_tokens") {
    return first.operator !== second.operator && first.thresholdTokens === second.thresholdTokens &&
      first.includesCachedAndWrites === second.includesCachedAndWrites && first.appliesTo === second.appliesTo &&
      first.thresholdTokens === metadata.contextThresholdTokens && metadata.thresholdOperator === "gt" &&
      first.appliesTo === metadata.appliesTo && !metadata.timeDependent;
  }
  if (first.kind === "time_window" && second.kind === "time_window") {
    return first.match !== second.match && first.timezone === second.timezone &&
      first.excludeChinesePublicHolidays === second.excludeChinesePublicHolidays &&
      first.holidayCalendarRequired === second.holidayCalendarRequired &&
      first.weekdays.length === second.weekdays.length && first.weekdays.every(day => second.weekdays.includes(day)) &&
      first.peakIntervals.length === second.peakIntervals.length &&
      first.peakIntervals.every((interval, index) =>
        interval.start === second.peakIntervals[index].start && interval.end === second.peakIntervals[index].end) &&
      metadata.timeDependent && metadata.contextThresholdTokens === null &&
      first.timezone === metadata.peakTimezone && first.excludeChinesePublicHolidays === metadata.chineseHolidaysExcluded;
  }
  return false;
}

function hasConsistentBatchCache(band: ReadonlyData<PricingBand>, model: ModelSpecification): boolean {
  const combined = band.batch.cachedInput.status === "supported" ||
    band.batch.cacheWrite.some(entry => entry.rate.status === "supported") ||
    band.batch.cacheWriteUnspecifiedRate?.status === "supported" ||
    band.batch.cacheStorageUsdPerMillionTokenHour.status === "supported";
  return !combined || (model.features.cacheAndBatch.status === "supported" &&
    model.features.caching.status === "supported" && model.features.batch.status === "supported" &&
    !model.contextAndTimeConditions.nonStackingCacheBatch);
}

/** Parse the supplied data and reject mismatched or internally inconsistent catalogues. */
export function validateCatalogues(pricingInput: unknown, qualityInput: unknown) {
  const pricingResult = modelCatalogueSchema.safeParse(pricingInput);
  const qualityResult = qualityCatalogueSchema.safeParse(qualityInput);
  const issues: string[] = [];
  for (const [filename, error] of [
    ["models.json", pricingResult.error],
    ["model-tiers.json", qualityResult.error],
  ] as const) {
    if (error) issues.push(`${filename}\n${error.message}`);
  }
  if (!pricingResult.success || !qualityResult.success) {
    throw new Error(`Invalid TokenWise research datasets\n${issues.join("\n")}`);
  }

  const pricing = pricingResult.data;
  const quality = qualityResult.data;
  const pricingKeys = new Set(pricing.models.map(model => model.key));
  const qualityByKey = new Map(quality.models.map(model => [model.key, model]));
  if (pricing.modelCount !== pricing.models.length || pricing.modelCount !== quality.models.length) {
    issues.push("Declared model count must match both dataset lengths");
  }
  if ([pricing.models, quality.models].some(models =>
    new Set(models.map(model => model.providerId)).size !== pricing.providerCount)) {
    issues.push("Declared provider count must match unique providers in both datasets");
  }
  if (pricing.asOf !== quality.asOf || pricing.verifiedAt !== pricing.asOf || quality.methodology.researchCutoff !== quality.asOf) {
    issues.push("Dataset research dates disagree");
  }

  for (const model of pricing.models) {
    const peer = qualityByKey.get(model.key);
    if (!peer) issues.push(`Missing quality model for ${model.key}`);
    else if (peer.providerId !== model.providerId || peer.modelId !== model.modelId || peer.category !== model.category) {
      issues.push(`Model identity or category disagrees for ${model.key}`);
    }
    const activeBands = getActivePricingBands(model.pricingBands, pricing.asOf);
    if (!hasCompleteBandSet(activeBands, model.contextAndTimeConditions)) {
      issues.push(`Active pricing bands must form a complete, consistent partition for ${model.key}`);
    }
    if (activeBands.some(band => hasBaseRates(band.standard) !== model.standardPricingAvailable)) {
      issues.push(`Standard pricing availability disagrees with input/output rates for ${model.key}`);
    }
    if (model.pricingBands.some(band => !hasConsistentBatchCache(band, model))) {
      issues.push(`Batch cache pricing disagrees with feature support for ${model.key}`);
    }
    if (model.verifiedAt !== pricing.verifiedAt) issues.push(`Pricing verification date disagrees for ${model.key}`);
    if ((model.pricingEffectiveDate && model.pricingEffectiveDate > pricing.asOf) ||
        model.pricingEffectiveDates.some(entry => entry.date.slice(0, 10) > pricing.asOf) ||
        model.announcedChanges.some(change => change.effectiveFrom <= pricing.asOf)) {
      issues.push(`Current and announced pricing dates disagree with the snapshot for ${model.key}`);
    }
  }
  for (const model of quality.models) {
    if (!pricingKeys.has(model.key)) issues.push(`Missing pricing model for ${model.key}`);
    for (const [task, assessment] of Object.entries(model.tasks)) {
      if (assessment.verifiedAt !== quality.asOf) issues.push(`Quality verification date disagrees for ${model.key} / ${task}`);
    }
  }
  if (issues.length) throw new Error(`Invalid TokenWise research datasets\n${issues.join("\n")}`);
  return { pricing, quality };
}
