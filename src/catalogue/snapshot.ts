import models from "../data/models.json";
import quality from "../data/model-tiers.json";
import type { ModelCatalogue, QualityCatalogue, ReadonlyData } from "./schemas";
import { validateCatalogues } from "./validation";

function freezeData(value: unknown): void {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const child of Object.values(value)) freezeData(child);
  }
}

export const snapshot: ReadonlyData<{ pricing: ModelCatalogue; quality: QualityCatalogue }> =
  validateCatalogues(models, quality);
freezeData(snapshot);
