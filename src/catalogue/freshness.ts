import type { ModelSpecification, ReadonlyData } from "./schemas";

const millisecondsPerDay = 86_400_000;

export function pricingFreshness(
  snapshotDate: string, models: readonly ReadonlyData<Pick<ModelSpecification, "announcedChanges">>[], today: string,
) {
  const changes = new Map<string, { date: string; sourceUrl: string }>();
  for (const model of models) {
    for (const change of model.announcedChanges) {
      if (change.scope !== "Gemini 4 non-batch implicit cache writes") continue;
      changes.set(change.effectiveFrom, { date: change.effectiveFrom, sourceUrl: change.sourceUrl });
    }
  }
  return {
    olderThan90Days: Date.parse(today) - Date.parse(snapshotDate) >= 90 * millisecondsPerDay,
    cacheWriteChanges: [...changes.values()].map(change => ({ ...change, effective: today >= change.date })),
  };
}
