import { getModelEligibility, listModels } from "../catalogue/models";
import { getQualityAssessment, meetsQualityRequirement } from "../catalogue/quality";
import { calculateBaselineCost, compareCosts, type BaselineCost, type PricingOptions, type Workload } from "../cost-engine";
import type { Evidence, ModelAlternative, OptimisationAssumptions, OptimisationPreferences } from "./types";

export type Model = ReturnType<typeof listModels>[number];
export interface Context {
  input: Workload;
  options: PricingOptions;
  preferences: OptimisationPreferences;
  assumptions: OptimisationAssumptions;
  baseline: BaselineCost;
  prefix: number;
  batchPercent: number;
  easyPercent: number;
}

export interface Candidate {
  model: Model;
  quality: Evidence;
  standard: BaselineCost;
  reference: BaselineCost;
  main: boolean;
  easy: boolean;
}

export function migrationWarnings(cost: BaselineCost, baseline: BaselineCost): string[] {
  if (cost.modelKey === baseline.modelKey) return [];
  return [
    "Evaluate accuracy and billable output on real requests. Quality tiers do not establish equivalence. High or maximum reasoning effort may change token usage.",
    ...(cost.providerId === baseline.providerId ? [] : [
      "Budget for migration and API compatibility differences. Check tokenizer behaviour, output token counts, data handling and regional restrictions before changing provider.",
    ]),
  ];
}

export function candidates(ctx: Context) {
  const { input, preferences, options, assumptions, baseline } = ctx;
  const accepted: Candidate[] = [];
  const exclusions: { modelKey: Model["key"]; reason: string }[] = [];
  for (const model of listModels()) {
    const modelKey = model.key;
    const reject = (reason: string) => exclusions.push({ modelKey, reason });
    const eligibility = getModelEligibility(modelKey, options);
    if (!eligibility.eligible) {
      reject(eligibility.reason);
      continue;
    }
    if (model.availability === "active_legacy" && modelKey !== input.modelKey) {
      reject("Active legacy model. Eligible for an existing workload on that model.");
      continue;
    }
    if (model.providerId !== baseline.providerId && !preferences.allowCrossProvider) {
      reject("Cross-provider migration requires opt-in.");
      continue;
    }
    const missing = preferences.requiredCapabilities?.find(feature => model.features[feature].status !== "supported");
    if (missing) {
      reject(`Required capability ${missing} is ${model.features[missing].status}.`);
      continue;
    }
    const quality = getQualityAssessment(modelKey, input.taskType);
    const main = meetsQualityRequirement(modelKey, input.taskType, input.qualityRequirement);
    const easy = meetsQualityRequirement(modelKey, input.taskType, assumptions.easyQualityRequirement ?? input.qualityRequirement);
    if (!quality || (!main && !easy)) {
      reject(`${quality?.tier ?? "Missing"} evidence fails the task quality requirement.`);
      continue;
    }
    if (model.contextWindowTokens === null || (input.outputTokensPerRequest > 0 && model.maxOutputTokens === null)) {
      reject("Context or maximum output is unverified. Verify limits before recommending this model.");
      continue;
    }
    const standard = calculateBaselineCost({ ...input, modelKey, processingMode: "standard", cache: undefined }, options);
    if (standard.kind !== "success") {
      reject(standard.kind === "invalid_input" ? standard.issues.map(i => i.message).join(" ") : standard.reason);
      continue;
    }
    // Carry an existing batch mode through a migration when resolvable. A cache
    // belongs to the original model and cannot be transferred automatically.
    let reference = standard;
    if (modelKey === baseline.modelKey) reference = baseline;
    else if (input.processingMode === "batch") {
      const batch = calculateBaselineCost({ ...input, modelKey, cache: undefined }, options);
      if (batch.kind === "success") reference = batch;
    }
    accepted.push({ model, quality, standard, reference, main, easy });
  }
  accepted.sort((a, b) => a.standard.monthlyTotal - b.standard.monthlyTotal ||
    (a.model.key < b.model.key ? -1 : a.model.key > b.model.key ? 1 : 0));
  return { accepted, exclusions };
}

export function alternatives(pool: Candidate[], baseline: BaselineCost): ModelAlternative[] {
  return pool.filter(c => c.main && c.model.key !== baseline.modelKey).slice(0, 3).map(({ standard, quality }) => {
    const compared = compareCosts(baseline, standard);
    if (compared.kind !== "success") throw new Error("Inconsistent standard comparison basis");
    return {
      provider: standard.providerName, modelName: standard.modelDisplayName, modelKey: standard.modelKey,
      standardMonthlyCost: standard.monthlyTotal, standardAnnualCost: standard.annualTotal,
      monthlySavings: compared.monthlySavings, savingsPercentage: compared.savingsPercentage,
      quality, sourceUrls: [...new Set([...standard.sourceUrls, ...quality.sourceUrls])],
      assumptions: standard.assumptions,
      limitations: [quality.limitations, ...migrationWarnings(standard, baseline), ...standard.warnings],
      suitability: `${quality.tier} evidence for ${standard.taskType}. ${quality.placementReason}`,
    };
  });
}
