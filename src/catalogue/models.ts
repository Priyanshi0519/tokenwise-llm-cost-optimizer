import { getActivePricingBands, hasBaseRates, resolveModelPricingBand, type PricingRequest, type PricingResolution } from "./pricing-conditions";
import { providerIdSchema, type ProviderId } from "./schemas";
import { snapshot } from "./snapshot";

export interface ProviderMetadata {
  providerId: ProviderId;
  displayName: string;
  website: string;
  pricingUrl: string;
  description: string;
  /** Current and production entries with public standard prices. */
  availableModelCount: number;
}

const providerDetails = {
  openai: { displayName: "OpenAI", website: "https://openai.com/", pricingUrl: "https://developers.openai.com/api/docs/pricing", description: "GPT models from the OpenAI API." },
  anthropic: { displayName: "Anthropic", website: "https://www.anthropic.com/", pricingUrl: "https://platform.claude.com/docs/en/about-claude/pricing", description: "Claude models from the Anthropic API." },
  google: { displayName: "Google Gemini", website: "https://ai.google.dev/", pricingUrl: "https://ai.google.dev/gemini-api/docs/pricing", description: "Gemini models from the Gemini API." },
  mistral: { displayName: "Mistral", website: "https://mistral.ai/", pricingUrl: "https://docs.mistral.ai/inference/pricing", description: "Mistral text models from its inference API." },
  deepseek: { displayName: "DeepSeek", website: "https://www.deepseek.com/", pricingUrl: "https://api-docs.deepseek.com/quick_start/pricing/", description: "DeepSeek models from its direct API." },
  groq: { displayName: "Groq", website: "https://groq.com/", pricingUrl: "https://console.groq.com/docs/models", description: "Open-weight text models served through GroqCloud." },
  together: { displayName: "Together AI", website: "https://www.together.ai/", pricingUrl: "https://www.together.ai/pricing", description: "Open-weight text models served through Together AI serverless inference." },
} satisfies Record<ProviderId, Omit<ProviderMetadata, "providerId" | "availableModelCount">>;

const modelByKey = new Map<string, (typeof snapshot.pricing.models)[number]>(
  snapshot.pricing.models.map(model => [model.key, model]),
);

export function listModels() {
  return snapshot.pricing.models;
}

export function getModelByKey(key: string) {
  return modelByKey.get(key);
}

/** Separate input caps stated in the snapshot specification notes. */
export function getExplicitMaxInputTokens(model: NonNullable<ReturnType<typeof getModelByKey>>): number | null {
  if (model.contextAndTimeConditions.contextType === "separate_input_output_limits") {
    return model.contextWindowTokens;
  }
  // The notes name Astra and Sol specifically. Luna's standalone input cap is unverified.
  if (model.key === "openai:gpt-6.3-astra" || model.key === "openai:gpt-6.2-sol") return 922_000;
  return null;
}

export function getModelsByProvider(providerId: ProviderId) {
  return listModels().filter(model => model.providerId === providerId);
}

export interface EligibilityOptions {
  includePreview?: boolean;
}

export type ModelEligibility =
  | { eligible: true }
  | { eligible: false; reason: "unknown_model" | "enterprise_contact_sales" | "preview_excluded" | "missing_standard_prices" };

export function getModelEligibility(modelKey: string, options: EligibilityOptions = {}): ModelEligibility {
  const model = getModelByKey(modelKey);
  if (!model) return { eligible: false, reason: "unknown_model" };
  if (model.availability === "enterprise_contact_sales") return { eligible: false, reason: "enterprise_contact_sales" };
  if (model.availability === "preview" && !options.includePreview) return { eligible: false, reason: "preview_excluded" };
  const bands = getActivePricingBands(model.pricingBands, snapshot.pricing.asOf);
  if (!model.standardPricingAvailable || !bands.length || bands.some(band => !hasBaseRates(band.standard))) {
    return { eligible: false, reason: "missing_standard_prices" };
  }
  return { eligible: true };
}

export function getEligibleModels(options: EligibilityOptions = {}) {
  return listModels().filter(model => getModelEligibility(model.key, options).eligible);
}

export function listProviders(): ProviderMetadata[] {
  const eligible = getEligibleModels();
  return providerIdSchema.options.map(providerId => ({
    providerId,
    ...providerDetails[providerId],
    availableModelCount: eligible.filter(model => model.providerId === providerId).length,
  }));
}

export function getPricingBands(modelKey: string) {
  return getModelByKey(modelKey)?.pricingBands;
}

export function getModelAvailability(modelKey: string) {
  return getModelByKey(modelKey)?.availability;
}

export function supportsCaching(modelKey: string) {
  return getModelByKey(modelKey)?.features.caching.status;
}

export function supportsBatch(modelKey: string) {
  return getModelByKey(modelKey)?.features.batch.status;
}

export function supportsCombinedCachingAndBatch(modelKey: string) {
  return getModelByKey(modelKey)?.features.cacheAndBatch.status;
}

export function resolvePricingBand(modelKey: string, request: PricingRequest = {}): PricingResolution {
  const model = getModelByKey(modelKey);
  if (!model) return { kind: "unresolved", reason: "unknown_model" };
  return resolveModelPricingBand(model, snapshot.pricing.asOf, request);
}
