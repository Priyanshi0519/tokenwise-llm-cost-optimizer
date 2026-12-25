import { getModelEligibility, listModels, listProviders, type EligibilityOptions } from "../catalogue/models";

const normalise = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const providerAliases = new Map([
  ["gemini", "google"], ["google ai", "google"], ["groqcloud", "groq"], ["together.ai", "together"],
]);
const modelAliases = new Map<string, readonly string[]>([
  ["gpt-oss-20b", ["groq:openai/gpt-oss-20b"]],
  ["gpt-oss-120b", ["groq:openai/gpt-oss-120b"]],
  ["deepseek flash", ["deepseek:deepseek-flash", "together:deepseek-ai/DeepSeek-V4.1-Flash-1214"]],
]);
const providers = listProviders();

export function resolveIntakeProvider(text: string | null) {
  if (!text) return undefined;
  const name = normalise(text);
  return providers.find(provider => name === provider.providerId || name === normalise(provider.displayName) ||
    providerAliases.get(name) === provider.providerId)?.providerId;
}

export function resolveIntakeModel(model: string, provider: string | null, options: EligibilityOptions = {}) {
  const providerId = resolveIntakeProvider(provider);
  if (provider && !providerId) return { kind: "unknown_provider", candidates: [] } as const;
  const name = normalise(model);
  const eligibleScope = listModels().filter(entry => !providerId || entry.providerId === providerId);
  const exact = eligibleScope.filter(entry => [
    entry.key, entry.modelId, entry.displayName, [entry.providerName, entry.displayName].join(" "),
    [entry.providerName, entry.modelId].join(" "),
  ].some(value => normalise(value) === name));
  const matches = exact.length ? exact : eligibleScope.filter(entry => modelAliases.get(name)?.includes(entry.key));
  const candidates = matches.map(entry => entry.key);
  if (!matches.length) return { kind: "unknown_model", candidates } as const;
  if (matches.length > 1) return { kind: "ambiguous", candidates } as const;
  const entry = matches[0];
  const eligibility = getModelEligibility(entry.key, options);
  return eligibility.eligible ? { kind: "resolved", model: entry } as const : { kind: eligibility.reason, candidates } as const;
}
