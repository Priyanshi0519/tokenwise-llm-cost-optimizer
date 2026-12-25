import { Copy, Layers3, Trash2 } from "lucide-react";
import { getModelByKey, getModelsByProvider, listProviders } from "@/catalogue/models";
import { getNumericRate } from "@/catalogue/pricing-conditions";
import { providerIdSchema, taskTypes, type PricingCondition, type ReadonlyData } from "@/catalogue/schemas";
import { snapshot } from "@/catalogue/snapshot";
import { activeBands, selectableModels, selectModel, selectProvider, workloadControls, type PreferenceDraft, type WorkloadDraft } from "@/calculator/draft";
import { count, price, qualities, tasks } from "@/calculator/labels";
import { pricingMessage, type EvaluatedLine, type Field } from "@/calculator/validation";
import type { WorkloadProvenance } from "@/calculator/provenance";
import { Disclosure, Fields, fieldId } from "./fields";

const providers = listProviders();
const qualityOptions = Object.entries(qualities).map(([key, value]) => [key, value.label] as const);
const taskOptions = taskTypes.map(key => [key, tasks[key]] as const);
const yesNo = [["", "Unknown"], ["yes", "Yes"], ["no", "No"]] as const;
const modelStatus = { current: "Current", production: "Production", active_legacy: "Active legacy", preview: "Preview", enterprise_contact_sales: "Enterprise" } as const;
const ttlOptions = (values: readonly number[]) => [["", "Select a TTL"], ...values.map(value => [String(value), `${value} min`] as const)] as const;

function bandLabel(condition: ReadonlyData<PricingCondition>) {
  if (condition.kind === "input_tokens") {
    return `${condition.operator === "lte" ? "Up to" : "Over"} ${count(condition.thresholdTokens)} input tokens`;
  }
  if (condition.kind === "time_window") return condition.match === "peak" ? "Peak hours (UTC)" : "Off-peak hours (UTC)";
  return "Standard";
}

function ModelInfo({ model }: { model: NonNullable<ReturnType<typeof workloadControls>["model"]> }) {
  const bands = activeBands(model);
  const peak = bands.find(band => band.condition.kind === "time_window" && band.condition.match === "peak")?.condition;
  const cap = model.contextAndTimeConditions.contextType === "separate_input_output_limits" ? "Input limit" : "Context window";
  const longDecode = model.contextAndTimeConditions.longDecodeMaxOutputTokens;
  return (
    <div className="calc-model">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-bold wrap-anywhere">{model.displayName}</span>
        <span className={model.availability === "preview" ? "calc-chip calc-chip-warning" : "calc-chip"}>
          {modelStatus[model.availability]}
        </span>
        <span className="text-slate-600 capitalize">{model.category}</span>
      </div>
      <p className="mt-1.5 text-xs text-slate-600">
        {cap} {model.contextWindowTokens === null ? "unverified" : count(model.contextWindowTokens)}
        {" · "}{longDecode ? "Default synchronous max output" : "Max output"} {model.maxOutputTokens === null ? "unverified" : count(model.maxOutputTokens)}
      </p>
      {longDecode && <p className="mt-1.5 text-xs text-slate-600">
        Long decode can use remaining context up to {count(longDecode)} output tokens and is outside calculator estimates.
      </p>}
      <div className="mt-3 space-y-2.5 border-t border-line pt-2.5">
        <p className="text-xs font-semibold text-slate-600">Standard rates · USD / {count(snapshot.pricing.tokensPerRateUnit)} tokens</p>
        {bands.map(band => (
          <div key={band.bandId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
            {bands.length > 1 && <span className="font-semibold">{bandLabel(band.condition)}</span>}
            <span className="flex flex-wrap gap-x-4">
              <span>Input <strong>{price(getNumericRate(band.standard.input))}</strong></span>
              <span>Output <strong>{price(getNumericRate(band.standard.output))}</strong></span>
            </span>
          </div>
        ))}
        {bands.some(band => band.condition.kind === "input_tokens") && <p className="text-xs text-slate-600">
          The matching input band prices the entire request. Split traffic across bands into separate workloads.
        </p>}
        {peak?.kind === "time_window" && <p className="text-xs text-slate-600">
          Peak applies {peak.weekdays.join(", ")} during {peak.peakIntervals.map(i => `${i.start}–${i.end}`).join(", ")} UTC
          {peak.excludeChinesePublicHolidays ? ", excluding Chinese public holidays" : ""}. Set a schedule under Advanced assumptions.
        </p>}
      </div>
    </div>
  );
}

function Advanced({ line, prefs, fields, provenance }: {
  line: WorkloadDraft; prefs: PreferenceDraft; fields: ReturnType<typeof Fields>; provenance?: WorkloadProvenance;
}) {
  const controls = workloadControls(line, prefs);
  const modeOptions: [string, string][] = [["standard", "Standard"]];
  if (controls.batch) modeOptions.push(["batch", "Batch"]);
  if (!line.current.processingMode) modeOptions.unshift(["", "Select processing mode"]);
  return (
    <>
      <Disclosure title="Advanced assumptions">
        <fieldset>
          <legend className="calc-legend">Proposed prompt caching</legend>
          <p className="mb-3 text-sm text-slate-600">Set a hit rate to estimate new cache savings. A repeatable prefix alone leaves the opportunity conditional.</p>
          <div className="calc-fields">
            {fields.text("cacheHitRate", "Expected cache hit rate (%)", { mode: "decimal", placeholder: "Optional", help: "Share of requests expected to reuse the matching prefix." })}
            {controls.geminiCachePattern && fields.select("geminiCachePattern", "Gemini 4 cache traffic", [
              ["", "Unknown (conservative)"], ["follow_up", "Conversation or agent follow-ups"], ["independent", "Independent requests with a shared prefix"],
            ], { help: "Gemini 4 recomputes a trailing 2,050-token window. Short follow-ups can also reprocess the previous turn’s tail. Split mixed traffic if you can measure it separately." })}
            {controls.projectedWrites && <>
              {fields.text("cacheWriteRate", "Cache writes (% of requests)", { mode: "decimal", placeholder: "Optional", help: "Separately billed writes require their own share and a documented TTL. Hits and writes must be disjoint." })}
              {fields.select("cacheWriteTtl", "Projected cache-write TTL", ttlOptions(controls.projectedTtls), { help: "Applicable TTL depends on the model and service mode." })}
            </>}
            {controls.projectedStorage && <>
              {fields.text("cacheStoredTokens", "Projected stored tokens", { mode: "numeric", placeholder: "Optional", help: "Use with billable hours for explicit storage. Enter the storage allowance per model." })}
              {fields.text("cacheStorageHours", "Projected monthly storage hours", { mode: "decimal", placeholder: "Optional", help: "Billable time is separate from write TTL. Maximum 744 hours." })}
            </>}
          </div>
        </fieldset>
        <fieldset className="calc-fieldset">
          <legend className="calc-legend">Request routing</legend>
          <div className="calc-fields">
            {fields.text("easyRequestPercent", "Easy requests (%)", { mode: "decimal", placeholder: "Optional", help: "Leave empty for a conditional illustration. Enter 0 to disable routing." })}
            {fields.text("monthlyRoutingOverhead", "Monthly router cost (USD)", { mode: "decimal", placeholder: "Optional", help: "Include estimated routing charges. Empty excludes overhead." })}
          </div>
        </fieldset>
        <fieldset className="calc-fieldset">
          <legend className="calc-legend">Committed capacity</legend>
          <p className="mb-3 text-sm text-slate-600">The default 20% discount is hypothetical and subject to negotiation. Contract savings are shown separately.</p>
          <div className="calc-fields">
            {fields.select("commitmentEligible", "Contract eligibility", yesNo)}
            {fields.text("commitmentDiscount", "Assumed discount (%)", { mode: "decimal", placeholder: "20 (engine default)" })}
            {fields.select("stacksWithBatch", "Contract covers batch rates", yesNo)}
            {fields.select("stacksWithCache", "Contract covers cached rates", yesNo)}
          </div>
        </fieldset>
        {(controls.timed || line.scheduledAt || line.isChinesePublicHoliday) && <fieldset className="calc-fieldset">
          <legend className="calc-legend">Time-dependent prices</legend>
          <div className="calc-fields">
            {fields.text("scheduledAt", "Representative date and time (UTC)", { type: "datetime-local", help: "Use one workload per pricing schedule when your traffic spans multiple bands." })}
            {fields.select("isChinesePublicHoliday", "Chinese public holiday at that time", yesNo, { help: "Verify the date against an authoritative calendar when applicable." })}
          </div>
        </fieldset>}
      </Disclosure>
      <Disclosure title="Current usage (optional)">
        <p className="text-sm text-slate-600">Baseline starts with standard uncached usage. Enter discounts already in use to include them in current spend. For mixed standard and batch traffic, create a separate workload for each share.</p>
        {!controls.model && <p className="text-sm text-slate-600">Select a model to see its current usage options.</p>}
        {(controls.model || provenance) && <div className="calc-fields">
          {(controls.batch || provenance) && fields.select("current.processingMode", "Current request processing", modeOptions)}
          {(controls.reads || provenance?.fields["current.readTokens"] === "unresolved") &&
            fields.text("current.readTokens", "Current cache read tokens per request", { mode: "numeric", placeholder: "Optional", help: "Enter the average cached reads recorded by the provider, included in average input tokens." })}
          {controls.writes && <>
            {fields.text("current.writeTokens", "Current cache write tokens per request", { mode: "numeric", placeholder: "Optional", help: "Average separately billed writes, included in average input tokens." })}
            {fields.select("current.writeTtl", "Current cache-write TTL", ttlOptions(controls.currentTtls))}
          </>}
          {controls.currentStorage && <>
            {fields.text("current.storedTokens", "Current stored tokens", { mode: "numeric", placeholder: "Optional", help: "Enter only for separately billed storage." })}
            {fields.text("current.storageHours", "Current monthly storage hours", { mode: "decimal", placeholder: "Optional" })}
          </>}
          {!controls.batch && !controls.reads && !controls.writes && !controls.currentStorage &&
            <p className="text-sm text-slate-600">The snapshot has no supported current batch or cache usage controls for this model.</p>}
        </div>}
      </Disclosure>
    </>
  );
}

const modelIssueHelp = {
  unknown_provider: "This provider is outside the pricing catalogue. Select a provider and model to continue.",
  unknown_model: "We couldn't identify this model. Select the correct model from the catalogue.",
  ambiguous: "Several catalogue models match. Select the provider and model you use.",
  preview_excluded: "This is a preview model. Enable previews in portfolio settings, then select the model.",
  enterprise_contact_sales: "This model requires an enterprise quote. Select a publicly priced model to continue.",
  missing_standard_prices: "The catalogue is missing standard prices for this model. Select a publicly priced model to continue.",
} satisfies Record<NonNullable<WorkloadProvenance["modelIssue"]>["reason"], string>;

export function WorkloadCard({ evaluation, index, prefs, provenance, showErrors, onChange, onDuplicate, onRemove, canAdd, canRemove }: {
  evaluation: EvaluatedLine; index: number; prefs: PreferenceDraft; showErrors: boolean;
  provenance?: WorkloadProvenance;
  onChange: (line: WorkloadDraft, field: Field) => void; onDuplicate: () => void; onRemove: () => void;
  canAdd: boolean; canRemove: boolean;
}) {
  const { line, errors, baseline } = evaluation;
  const fields = Fields({ line, errors: showErrors ? errors : undefined, onChange, provenance });
  const models = selectableModels(line.providerId, prefs.includePreview);
  const providerModels = line.providerId ? getModelsByProvider(line.providerId) : [];
  const model = models.find(model => model.key === line.modelKey);
  const excludedPreview = !prefs.includePreview && providerModels.some(entry => entry.availability === "preview");
  const excludedEnterprise = providerModels.some(entry => entry.availability === "enterprise_contact_sales");
  const availabilityHint = [
    excludedPreview && "Preview models are available through portfolio settings.",
    excludedEnterprise && "Enterprise quotes without public rates are excluded.",
  ].filter(Boolean).join(" ");
  const missingHitRate = Number(line.repeatedPrefixPercent) > 0 && !line.cacheHitRate.trim();
  const title = `Workload ${index + 1}`;
  const modelIssue = provenance?.modelIssue;
  const basis = provenance?.requestBasis;
  const candidates = modelIssue?.candidates.flatMap(key => {
    const candidate = getModelByKey(key);
    return candidate ? [`${candidate.providerName} ${candidate.displayName}`] : [];
  });
  return (
    <section className="calc-card" aria-labelledby={`heading-${line.id}`}>
      <div className="calc-card-heading">
        <div className="flex min-w-0 items-center gap-3">
          <span className="icon-tile size-9"><Layers3 size={17} aria-hidden="true" /></span>
          <h3 className="text-base font-bold" id={`heading-${line.id}`}>{title}</h3>
        </div>
        <div className="flex flex-wrap gap-1">
          <button className="calc-card-action" type="button" disabled={!canAdd} aria-label={`Duplicate workload ${index + 1}`} onClick={onDuplicate}><Copy size={16} aria-hidden="true" />Duplicate</button>
          <button className="calc-card-action" type="button" disabled={!canRemove} aria-label={`Remove workload ${index + 1}`} onClick={onRemove}><Trash2 size={16} aria-hidden="true" />Remove</button>
        </div>
      </div>
      <div className="calc-card-body space-y-5">
        {showErrors && errors.id && <p id={fieldId(line, "id")} tabIndex={-1} className="calc-error">{errors.id}</p>}
        {fields.text("name", "Workload name", { maxLength: 100, placeholder: "e.g. Customer support assistant", required: true })}
        <div className="calc-fields">
          {fields.select("providerId", "Provider", [["", "Select provider"], ...providers.map(p => [p.providerId, p.displayName] as const)], {
            required: true,
            onSelect: value => onChange(selectProvider(line, providerIdSchema.safeParse(value).data ?? ""), "providerId"),
          })}
          {fields.select("modelKey", "Current model", [["", "Select model"], ...models.map(m => [m.key, `${m.displayName}${m.availability === "preview" || m.availability === "active_legacy" ? ` (${modelStatus[m.availability]})` : ""}`] as const)], {
            required: true, disabled: !line.providerId,
            help: availabilityHint || undefined,
            onSelect: value => onChange(selectModel(line, value), "modelKey"),
          })}
        </div>
        {modelIssue && <p className="calc-note">
          <strong>Unresolved model</strong> {modelIssue.model}{modelIssue.provider ? ` (${modelIssue.provider})` : ""}. {modelIssueHelp[modelIssue.reason]}
          {!!candidates?.length && <> Catalogue matches include {candidates.join(", ")}.</>}
        </p>}
        {model && <ModelInfo model={model} />}
        <div className="calc-fields calc-usage-fields">
          {fields.text("monthlyRequests", "Monthly requests", { mode: "numeric", placeholder: "e.g. 100000", required: true,
            help: basis ? `Estimated from ${count(basis.count)} per ${basis.basis} using a 30-day month${basis.basis === "week" ? ", rounded to the nearest request" : ""}.` : undefined })}
          {fields.text("inputTokensPerRequest", "Avg. input tokens / request", { mode: "numeric", placeholder: "e.g. 2000", required: true })}
          {fields.text("outputTokensPerRequest", "Avg. output tokens / request", { mode: "numeric", placeholder: "e.g. 500", required: true, help: "Include billable reasoning tokens." })}
        </div>
        <div className="calc-fields">
          {fields.select("taskType", "Task type", [["", "Select a task type"], ...taskOptions], { required: true })}
          {fields.select("qualityRequirement", "Quality requirement", [["", "Select a quality requirement"], ...qualityOptions], {
            required: true, help: line.qualityRequirement ? qualities[line.qualityRequirement].description : undefined,
          })}
        </div>
        <div className="calc-fields border-t border-line pt-5">
          {fields.text("repeatedPrefixPercent", "Repeated prompt prefix (%)", { mode: "decimal", required: true, slider: true,
            help: "Share of input tokens that may be reused. Cache hits depend on your traffic and provider." })}
          {fields.text("batchEligiblePercent", "Batch-eligible requests (%)", { mode: "decimal", required: true, slider: true,
            help: "Share of requests that can tolerate asynchronous processing." })}
        </div>
        {missingHitRate && <p className="calc-note">Add an expected hit rate under Advanced assumptions to estimate cache savings.</p>}
        {baseline?.kind === "unresolved_pricing" && <p className="calc-note">Pricing unresolved. {pricingMessage(baseline)}</p>}
        <Advanced line={line} prefs={prefs} fields={fields} provenance={provenance} />
      </div>
    </section>
  );
}
