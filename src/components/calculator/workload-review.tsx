import { ClipboardList, Wallet } from "lucide-react";
import { snapshot } from "@/catalogue/snapshot";
import { getModelByKey } from "@/catalogue/models";
import type { PreferenceDraft } from "@/calculator/draft";
import { count, percentage, qualities, tasks, usd } from "@/calculator/labels";
import { intakeFields, intakeFieldValue, intakeOriginLabel, reviewForWorkload,
  type IntakeField, type IntakeReview, type WorkloadProvenance } from "@/calculator/provenance";
import { pricingMessage, spendingPreview, spendingStatus, type CalculatorEvaluation, type EvaluatedLine } from "@/calculator/validation";
import { DEFAULT_COMMITMENT_DISCOUNT, ILLUSTRATIVE_EASY_PERCENT } from "@/optimisation/types";
import { Disclosure, ProvenanceBadge } from "./fields";

export function PricingDisclosure() {
  return (
    <div className="text-xs leading-relaxed text-slate-600">
      <p className="font-semibold text-slate-700">Pricing snapshot · <time dateTime={snapshot.pricing.asOf}>{snapshot.pricing.asOf}</time></p>
      <p className="mt-1">Estimates in USD use the dated catalogue. Invoices can vary by traffic, service tier and contract.</p>
    </div>
  );
}

export function SpendingPanel({ evaluation, intake, working, children }: {
  evaluation: CalculatorEvaluation; intake?: IntakeReview; working: boolean; children?: React.ReactNode;
}) {
  const { lines } = evaluation;
  const summary = spendingPreview(lines);
  return (
    <aside className="calc-summary" aria-labelledby="spending-title">
      <div className="flex items-center gap-3">
        <span className="icon-tile"><Wallet size={19} aria-hidden="true" /></span>
        <h2 className="text-base font-bold" id="spending-title">Current spending</h2>
      </div>
      <div className="calc-spend-amount">
        <p className="text-xs font-semibold text-emerald-900">{summary.complete ? "Estimated monthly spending" : summary.monthly !== null ? "Known monthly subtotal" : "Estimated monthly spending"}</p>
        {summary.monthly !== null && <>
          <p className="mt-1 text-3xl font-bold tracking-tight wrap-anywhere tabular-nums text-emerald-950">{usd(summary.monthly)}</p>
          <p className="mt-1 text-xs text-emerald-900">USD per month</p>
        </>}
        {summary.priced > 0 && !summary.complete &&
          <p className="mt-2 text-xs text-emerald-900">{summary.priced} of {lines.length} workloads priced.</p>}
      </div>
      <p id="spending-status" className="mt-3 text-sm font-semibold text-slate-800" role="status">{spendingStatus(evaluation, working)}</p>
      <dl className="calc-dl my-4">
        <div><dt>Workloads</dt><dd>{lines.length}</dd></div>
        <div><dt>{summary.knownRequests === lines.length ? "Monthly requests" : "Known monthly requests"}</dt>
          <dd>{summary.knownRequests ? count(summary.requests) : "Pending"}</dd></div>
      </dl>
      <ul className="divide-y divide-line border-y border-line">
        {lines.map(({ line, name, baseline, errors, engineInput }, index) => {
          const review = reviewForWorkload(intake, line.id);
          const pending = !!review && !review.reviewed;
          const problem = Object.values(errors)[0];
          return (
            <li key={line.id} className="py-2.5 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 max-w-full wrap-anywhere">{name || `Workload ${index + 1}`}</span>
                <strong className="min-w-0 wrap-anywhere">{!engineInput ? "Check inputs" : baseline?.kind === "success" ? usd(baseline.monthlyTotal) :
                  pending ? "Awaiting confirmation" : "Pricing unresolved"}</strong>
              </div>
              {problem && <p className="mt-1 text-xs text-slate-600">{problem}</p>}
              {!problem && baseline?.kind === "unresolved_pricing" &&
                <p className="mt-1 text-xs text-slate-600">{pricingMessage(baseline)} A calculation can show results for priced workloads.</p>}
              {!problem && pending && <p className="mt-1 text-xs text-slate-600">Confirm extracted values in the review step to see costs.</p>}
            </li>
          );
        })}
      </ul>
      <div className="mt-4"><PricingDisclosure /></div>
      {children && <div className="mt-5 [&>.action]:w-full">{children}</div>}
    </aside>
  );
}

function ReviewLine({ entry, index, provenance }: { entry: EvaluatedLine; index: number; provenance?: WorkloadProvenance }) {
  const { line, name, engineInput: input, baseline } = entry;
  if (!input) return null;
  const model = getModelByKey(input.modelKey);
  const a = input.assumptions;
  const actualUsage = input.cache;
  const fields = Object.keys(intakeFields) as IntakeField[];
  const toConfirm = fields.filter(field =>
    provenance?.fields[field] === "inferred" || provenance?.fields[field] === "defaulted" ||
    provenance?.fields[field] === "unresolved" || provenance?.approximate.some(approximate => approximate === field));
  const supplied = fields.filter(field => provenance?.fields[field] === "provided" && !toConfirm.includes(field));
  function extractionDetails(fields: IntakeField[], highlight: boolean) {
    if (!provenance || !input) return null;
    return <dl className="space-y-3 text-sm">
      {fields.map(field => {
        const value = intakeFieldValue(line, field);
        const basis = field === "monthlyRequests" ? provenance.requestBasis : null;
        const label = !value ? "Left blank" : field === "taskType" ? tasks[input.taskType] : field === "providerId" ? model?.providerName :
          field === "modelKey" ? model?.displayName ?? input.modelKey :
          field === "qualityRequirement" ? qualities[input.qualityRequirement].label :
          field === "current.processingMode" ? (value === "batch" ? "Batch" : "Standard") :
          field.endsWith("Percent") || field === "cacheHitRate" ? percentage(Number(value)) :
          field.endsWith("PerRequest") || field === "monthlyRequests" || field === "current.readTokens" ? count(Number(value)) : value;
        return <div key={field} className="wrap-anywhere">
          <dt className="flex flex-wrap items-center gap-x-2 gap-y-1">{intakeFields[field]}<ProvenanceBadge label={intakeOriginLabel(provenance, field)} highlight={highlight} /></dt>
          <dd className="mt-0.5"><strong>{label}</strong>
            {basis && <> from {count(basis.count)} per {basis.basis}, using a 30-day month{basis.basis === "week" ? " and rounding to the nearest request" : ""}.</>}
          </dd>
        </div>;
      })}
    </dl>;
  }
  const assumptions: [string, React.ReactNode][] = [
    ["Task quality", qualities[input.qualityRequirement].label],
    ["Potentially reusable input prefix", percentage(input.repeatedPrefixPercent)],
    ["Batch-eligible requests", percentage(input.batchEligiblePercent)],
    ["Expected cache hit rate", a?.cacheHitRate === undefined ? "Unspecified · no new cache estimate" : percentage(a.cacheHitRate * 100)],
    ["Requests eligible for a simpler model", a?.easyRequestPercent === undefined ? `${ILLUSTRATIVE_EASY_PERCENT}% illustration only` : percentage(a.easyRequestPercent)],
    ["Monthly routing cost", a?.monthlyRoutingOverhead === undefined ? "No cost entered" : usd(a.monthlyRoutingOverhead)],
    ["Contract eligibility", a?.commitmentEligible === undefined ? "Unknown" : a.commitmentEligible ? "User indicated eligible" : "Ineligible"],
    ["Hypothetical contract discount", `${percentage((a?.commitmentDiscount ?? DEFAULT_COMMITMENT_DISCOUNT) * 100)}${a?.commitmentDiscount === undefined ? " (engine default)" : ""}`],
  ];
  if (a?.cacheWriteRate !== undefined) assumptions.push(["Expected cache writes", percentage(a.cacheWriteRate * 100)]);
  if (a?.cacheWriteTtlMinutes !== undefined) assumptions.push(["Projected cache-write TTL", `${a.cacheWriteTtlMinutes} minutes`]);
  if (a?.cacheStorage) assumptions.push(["Projected storage per model", `${count(a.cacheStorage.storedTokens)} tokens · ${a.cacheStorage.billableHours} billable hours`]);
  if (a?.stacksWithBatch !== undefined || input.processingMode === "batch" || input.batchEligiblePercent > 0) {
    assumptions.push(["Contract covers batch rates", a?.stacksWithBatch === undefined ? "Unconfirmed" : a.stacksWithBatch ? "Yes" : "No"]);
  }
  if (a?.stacksWithCache !== undefined || actualUsage || input.repeatedPrefixPercent > 0) {
    assumptions.push(["Contract covers cache rates", a?.stacksWithCache === undefined ? "Unconfirmed" : a.stacksWithCache ? "Yes" : "No"]);
  }
  return (
    <article className="calc-card">
      <div className="calc-card-heading">
        <div className="min-w-0">
          <h3 className="text-base font-bold wrap-anywhere">{name || `Workload ${index + 1}`}</h3>
          <p className="mt-0.5 text-sm text-slate-600 wrap-anywhere">{model?.providerName} · {model?.displayName ?? input.modelKey}</p>
        </div>
        {baseline?.kind === "success" && <strong className="min-w-0 wrap-anywhere text-sm text-brand-dark">{usd(baseline.monthlyTotal)} / mo</strong>}
      </div>
      <div className="calc-card-body space-y-4">
        <h4 className="text-sm font-bold">Usage inputs</h4>
        <dl className="calc-dl">
          <div><dt>Monthly requests</dt><dd>{count(input.monthlyRequests)}</dd></div>
          <div><dt>Avg. input / output tokens</dt><dd>{count(input.inputTokensPerRequest)} / {count(input.outputTokensPerRequest)}</dd></div>
          <div><dt>Task type</dt><dd>{tasks[input.taskType]}</dd></div>
          <div><dt>Current processing</dt><dd>{input.processingMode === "batch" ? "Batch (all requests)" : "Standard"}</dd></div>
          <div><dt>Current cache</dt><dd>{actualUsage ? "Reported usage" : provenance ? "No current cache usage entered" : "Uncached"}</dd></div>
          {actualUsage?.readTokensPerRequest !== undefined && <div><dt>Current cache reads per request</dt><dd>{count(actualUsage.readTokensPerRequest)} tokens</dd></div>}
          {actualUsage?.writeTokensPerRequest !== undefined && <div><dt>Current cache writes per request</dt><dd>{count(actualUsage.writeTokensPerRequest)} tokens</dd></div>}
          {actualUsage?.writeTtlMinutes !== undefined && <div><dt>Current cache-write TTL</dt><dd>{actualUsage.writeTtlMinutes} min</dd></div>}
          {actualUsage?.storage?.storedTokens !== undefined && actualUsage.storage.billableHours !== undefined &&
            <div><dt>Current storage</dt><dd>{count(actualUsage.storage.storedTokens)} tokens · {actualUsage.storage.billableHours} hours</dd></div>}
          {input.schedule && <div><dt>Representative schedule (UTC)</dt><dd><time dateTime={input.schedule.scheduledAt.toISOString()}>{line.scheduledAt.replace("T", " ")}</time></dd></div>}
          {input.schedule && <div><dt>Chinese public holiday</dt><dd>{input.schedule.isChinesePublicHoliday === undefined ? "Unspecified" : input.schedule.isChinesePublicHoliday ? "Yes" : "No"}</dd></div>}
        </dl>
        {!!toConfirm.length && provenance && <div className="calc-model space-y-3">
          <h4 className="font-bold">{provenance.reviewed ? "Confirmed extraction assumptions" : "Extraction assumptions to confirm"}</h4>
          {extractionDetails(toConfirm, true)}
        </div>}
        {supplied.length > 0 && <Disclosure title="Supplied workload values">{extractionDetails(supplied, false)}</Disclosure>}
        <Disclosure title="Quality and optimisation assumptions">
          <dl className="calc-dl">
            {assumptions.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </Disclosure>
        {baseline?.kind === "success" && baseline.assumptions.filter(a => a.startsWith("Conservative peak")).map(a => <p className="calc-note" key={a}>{a}</p>)}
        {baseline && baseline.kind !== "success" && baseline.kind !== "invalid_input" &&
          <p className="calc-note"><strong>Pricing unresolved.</strong> {pricingMessage(baseline)}</p>}
      </div>
    </article>
  );
}

export function Review({ lines, preferences, intake }: { lines: EvaluatedLine[]; preferences: PreferenceDraft; intake?: IntakeReview }) {
  return (
    <>
      <div className="calc-card calc-card-body">
        <h3 className="flex items-center gap-2 text-sm font-bold"><ClipboardList size={17} className="text-brand-dark" aria-hidden="true" /> Portfolio settings</h3>
        <dl className="calc-dl mt-3">
          <div><dt>Model switching</dt><dd>{preferences.allowCrossProvider ? "Across providers" : "Within the current provider"}</dd></div>
          <div><dt>Preview models</dt><dd>{preferences.includePreview ? "Included" : "Excluded"}</dd></div>
          <div><dt>Missing scheduling details</dt><dd>{preferences.assumePeak ? "Use peak rates" : "Leave pricing unresolved"}</dd></div>
        </dl>
      </div>
      {lines.map((entry, index) => <ReviewLine key={entry.line.id} entry={entry} index={index}
        provenance={reviewForWorkload(intake, entry.line.id)} />)}
    </>
  );
}
