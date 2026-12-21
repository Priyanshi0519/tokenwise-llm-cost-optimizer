import { z } from "zod";
import { getEligibleModels, type EligibilityOptions } from "./models";
import type { ModelQualityProfile, QualityTier, ReadonlyData, TaskType } from "./schemas";
import { snapshot } from "./snapshot";

const qualityByKey = new Map<string, ReadonlyData<ModelQualityProfile>>(
  snapshot.quality.models.map(model => [model.key, model]),
);

export const qualityRequirementSchema = z.enum(["must_stay_frontier", "good_enough_is_fine", "cheapest_that_works"]);
export type QualityRequirement = z.infer<typeof qualityRequirementSchema>;

const passingTiers: Record<QualityRequirement, readonly QualityTier[]> = {
  must_stay_frontier: ["Frontier"],
  good_enough_is_fine: ["Frontier", "Standard"],
  cheapest_that_works: ["Frontier", "Standard", "Basic"],
};

export function getModelQualityProfile(modelKey: string) {
  return qualityByKey.get(modelKey);
}

export function getQualityAssessment(modelKey: string, taskType: TaskType) {
  return getModelQualityProfile(modelKey)?.tasks[taskType];
}

export function getModelsByQualityTier(taskType: TaskType, tier: QualityTier) {
  return snapshot.quality.models.filter(model => model.tasks[taskType].tier === tier);
}

export function meetsQualityRequirement(modelKey: string, taskType: TaskType, requirement: QualityRequirement): boolean {
  const assessment = getQualityAssessment(modelKey, taskType);
  return assessment !== undefined && passingTiers[requirement].includes(assessment.tier);
}

type QualitySelection =
  | { kind: "eligible_models"; models: ReturnType<typeof getEligibleModels> }
  | { kind: "no_eligible_model" };

export function getQualityEligibleModels(
  taskType: TaskType,
  requirement: QualityRequirement,
  options: EligibilityOptions = {},
): QualitySelection {
  const models = getEligibleModels(options).filter(model => meetsQualityRequirement(model.key, taskType, requirement));
  return models.length ? { kind: "eligible_models", models } : { kind: "no_eligible_model" };
}
