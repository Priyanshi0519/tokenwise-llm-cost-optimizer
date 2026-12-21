import { describe, expect, it } from "vitest";
import models from "../src/data/models.json";
import quality from "../src/data/model-tiers.json";
import { getNumericRate } from "../src/catalogue/pricing-conditions";
import { validateCatalogues } from "../src/catalogue/validation";

function fixture() {
  const date = "2026-01-01";
  const source = "https://example.com/documentation";
  const available = () => ({ status: "supported", value: 1, origin: "published", explanation: "Example rate." });
  const unknown = () => ({ status: "unknown", value: null, origin: null, explanation: "Example unknown rate." });
  const mode = () => ({
    input: available(), output: available(), cachedInput: unknown(),
    cacheWrite: [{ ttlMinutes: 5, rate: available() }],
    cacheStorageUsdPerMillionTokenHour: unknown(),
  });
  const identity = {
    key: "openai:example", providerId: "openai", providerName: "OpenAI",
    modelId: "example", displayName: "Synthetic example", category: "flagship",
  };
  const feature = { status: "supported", conditions: "Synthetic conditions." };
  const model = {
    ...identity, developer: "Synthetic developer", categoryRationale: "Synthetic rationale.",
    availability: "current", standardPricingAvailable: true, contextWindowTokens: 1024,
    maxOutputTokens: 512, minimumCacheablePrefixTokens: 32, specificationNotes: "Synthetic limits.",
    features: { caching: feature, cacheWrite: feature, batch: feature, cacheAndBatch: { ...feature } },
    pricingBands: [{
      bandId: "base", condition: { kind: "unconditional" }, effectiveFrom: null, effectiveUntil: null,
      standard: mode(), batch: mode(), notes: "",
    }],
    contextAndTimeConditions: { contextThresholdTokens: null, timeDependent: false },
    pricingEffectiveDate: null, effectiveDateExplanation: "Synthetic dates.", announcedChanges: [],
    pricingSourceUrl: source, modelDocumentationUrl: source, cachingSourceUrl: source, batchSourceUrl: source,
    additionalSourceUrls: [], verifiedAt: date, notes: "", pricingEffectiveDates: [],
    contextWindowPrecision: "published_numeric", maxOutputStatus: "supported",
    minimumCacheablePrefixStatus: "supported", minimumCacheablePrefixExplanation: "Synthetic cache limit.",
  };
  const assessment = {
    tier: "Standard", evidenceType: "official_documentation_and_engineering_judgment", sourceUrls: [source],
    benchmarkOrDocumentation: "Synthetic documentation", evidence: "Synthetic evidence",
    placementReason: "Synthetic reasoning", limitations: "Synthetic limitations", verifiedAt: date,
  };
  const tasks = {
    chat: assessment, classification_extraction: assessment, summarisation: assessment,
    code_generation: assessment, rag_qa: assessment, agentic_multi_step: assessment,
  };
  return {
    pricing: {
      schemaVersion: "1.0.0", asOf: date, verifiedAt: date, currency: "USD", tokensPerRateUnit: 1_000_000,
      scope: "Synthetic text pricing", statusDefinitions: {
        supported: "Public price", unsupported: "Unavailable", unknown: "Unverified", not_applicable: "Does not apply",
      },
      modelCount: 1, providerCount: 1, models: [model], researchGaps: [],
    },
    quality: {
      schemaVersion: "1.0.0", asOf: date, methodology: {
        taskKeys: Object.keys(tasks), tierDefinitions: {
          Frontier: "Leading", Standard: "Routine", Basic: "Simple", Unverified: "Insufficient evidence",
        },
        rules: ["Synthetic rules."], researchCutoff: date,
      },
      models: [{ ...identity, tasks }],
    },
  };
}

describe("research dataset validation", () => {
  it("validates both supplied datasets without changing any field", () => {
    expect(validateCatalogues(models, quality)).toStrictEqual({ pricing: models, quality });
  });

  it("matches the snapshot counts", () => {
    const snapshot = validateCatalogues(models, quality);
    expect(snapshot.pricing.models).toHaveLength(21);
    expect(new Set(snapshot.pricing.models.map(model => model.providerId)).size).toBe(7);
    expect(snapshot.quality.models.flatMap(model => Object.values(model.tasks))).toHaveLength(126);
    const rates = snapshot.pricing.models.flatMap(model => model.pricingBands)
      .flatMap(band => [band.standard, band.batch])
      .flatMap(mode => [
        mode.input, mode.output, mode.cachedInput, mode.cacheStorageUsdPerMillionTokenHour,
        ...mode.cacheWrite.map(entry => entry.rate),
        ...(mode.cacheWriteUnspecifiedRate ? [mode.cacheWriteUnspecifiedRate] : []),
      ]);
    expect(rates).toHaveLength(290);
  });

  it("accepts a smaller, independently valid research catalogue", () => {
    const { pricing, quality } = fixture();
    expect(validateCatalogues(pricing, quality)).toStrictEqual({ pricing, quality });
  });

  it.each(["pricing", "quality"] as const)("rejects duplicate model keys in %s", dataset => {
    const data = fixture();
    const records = data[dataset].models;
    if (dataset === "pricing") data.pricing.models.push(data.pricing.models[0]);
    else data.quality.models.push(data.quality.models[0]);
    expect(records).toHaveLength(2);
    expect(() => validateCatalogues(data.pricing, data.quality)).toThrow(/Duplicate model key openai:example/);
  });

  it("rejects missing peers in both directions", () => {
    const { pricing, quality } = fixture();
    quality.models[0].key = "openai:other-example";
    quality.models[0].modelId = "other-example";
    expect(() => validateCatalogues(pricing, quality))
      .toThrow(/Missing quality model for openai:example[\s\S]*Missing pricing model for openai:other-example/);
  });

  it("rejects a mismatched composite key", () => {
    const { pricing, quality } = fixture();
    pricing.models[0].key = "anthropic:example";
    expect(() => validateCatalogues(pricing, quality)).toThrow(/Key must equal providerId:modelId/);
  });

  it("rejects mismatched category, research dates and declared counts", () => {
    const { pricing, quality } = fixture();
    quality.models[0].category = "smallest";
    quality.asOf = "2026-01-02";
    pricing.modelCount = 2;
    pricing.providerCount = 2;
    expect(() => validateCatalogues(pricing, quality))
      .toThrow(/Declared model count[\s\S]*Declared provider count[\s\S]*research dates disagree[\s\S]*category disagrees/);
  });

  it("rejects missing quality tasks and non-HTTPS sources", () => {
    const { pricing, quality } = fixture();
    Reflect.deleteProperty(quality.models[0].tasks, "rag_qa");
    pricing.models[0].pricingSourceUrl = "http://example.com";
    expect(() => validateCatalogues(pricing, quality)).toThrow(/models\.json[\s\S]*pricingSourceUrl[\s\S]*model-tiers\.json[\s\S]*rag_qa/);
  });

  it.each([-1, null, Infinity, NaN])("rejects invalid supported rates (%s)", value => {
    const { pricing, quality } = fixture();
    const { standard } = pricing.models[0].pricingBands[0];
    Object.assign(standard.input, { value });
    expect(() => validateCatalogues(pricing, quality)).toThrow(/standard[\s\S]*input[\s\S]*value/);
  });

  it.each(["unknown", "unsupported", "not_applicable"])("requires a null rate for %s", status => {
    const { pricing, quality } = fixture();
    const { standard } = pricing.models[0].pricingBands[0];
    Object.assign(standard.cachedInput, { status, value: 0 });
    expect(() => validateCatalogues(pricing, quality)).toThrow(/cachedInput[\s\S]*value/);
  });

  it("preserves supported zero and unknown null as distinct values", () => {
    const { pricing, quality } = fixture();
    pricing.models[0].pricingBands[0].standard.input.value = 0;
    const { standard } = validateCatalogues(pricing, quality).pricing.models[0].pricingBands[0];
    expect(getNumericRate(standard.input)).toBe(0);
    expect(getNumericRate(standard.cachedInput)).toBeNull();
    expect(standard.cachedInput.status).toBe("unknown");
  });

  it("rejects invalid or duplicate cache-write TTL entries", () => {
    const { pricing, quality } = fixture();
    const { standard } = pricing.models[0].pricingBands[0];
    standard.cacheWrite.push(standard.cacheWrite[0]);
    expect(() => validateCatalogues(pricing, quality)).toThrow(/TTL entries must be unique/);
    standard.cacheWrite.pop();
    standard.cacheWrite[0].ttlMinutes = 7;
    expect(() => validateCatalogues(pricing, quality)).toThrow(/ttlMinutes/);
  });

  it("rejects mismatched condition IDs and invalid effective dates", () => {
    const { pricing, quality } = fixture();
    const band = pricing.models[0].pricingBands[0];
    band.bandId = "short";
    expect(() => validateCatalogues(pricing, quality)).toThrow(/Expected band ID base/);
    band.bandId = "base";
    Object.assign(band, { effectiveFrom: "2026-02-30" });
    expect(() => validateCatalogues(pricing, quality)).toThrow(/effectiveFrom/);
  });

  it("rejects a price band set that fails to cover the snapshot", () => {
    const { pricing, quality } = fixture();
    Object.assign(pricing.models[0].pricingBands[0], { effectiveFrom: "2027-01-01" });
    expect(() => validateCatalogues(pricing, quality)).toThrow(/Active pricing bands must form a complete/);
  });
});
