import { CircleAlert, ClipboardList, TrendingDown, Wallet } from "lucide-react";
import { snapshot } from "@/catalogue/snapshot";
import { getModelByKey } from "@/catalogue/models";
import type { PreferenceDraft } from "@/calculator/draft";
import { count, percentage, qualities, strategies, tasks, usd } from "@/calculator/labels";
import { intakeFields, intakeFieldValue, intakeOriginLabel, reviewForWorkload,
  type IntakeField, type IntakeReview, type WorkloadProvenance } from "@/calculator/provenance";
import { pricingMessage, spendingPreview, type EvaluatedLine } from "@/calculator/validation";
import type { Calculation } from "@/calculator/calculation";
import { DEFAULT_COMMITMENT_DISCOUNT, ILLUSTRATIVE_EASY_PERCENT, type OptimisedWorkload } from "@/optimisation/types";
import { Disclosure } from "./fields";

export function PricingDisclosure() {
  return (
    <div className="text-xs leading-relaxed text-slate-600">
      <p className="font-semibold text-slate-700">Pricing snapshot · <time dateTime={snapshot.pricing.asOf}>{snapshot.pricing.asOf}</time></p>
      <p className="mt-1">Estimates in USD use the dated catalogue. Invoices can vary by traffic, service tier and contract.</p>
    </div>
  );
}

export function SpendingPanel({ lines, intake, children }: { lines: EvaluatedLine[]; intake?: IntakeReview; children?: React.ReactNode }) {
  const summary = spendingPreview(lines);
  return (
    <aside className="calc-summary" aria-labelledby="spending-title">
      <div className="flex items-center gap-3">
        <span className="icon-tile"><Wallet size={19} aria-hidden="true" /></span>
        <h2 className="text-base font-bold" id="spending-title">Current spending</h2>
      </div>
      <div className="calc-spend-amount">
        <p className="text-xs font-semibold text-emerald-900">{summary.complete ? "Estimated monthly spending" : summary.monthly !== null ? "Known monthly subtotal" : "Estimated monthly spending"}</p>
        <p className="mt-1 text-3xl font-bold tracking-tight wrap-anywhere tabular-nums text-emerald-950">
          {summary.monthly === null ? <span className="text-xl">{summary.hasUnresolved ? "Pricing unresolved" : "Awaiting inputs"}</span> : usd(summary.monthly)}
        </p>
        {summary.monthly !== null && <p className="mt-1 text-xs text-emerald-900">USD per month</p>}
        {summary.priced > 0 && !summary.complete &&
          <p className="mt-2 text-xs text-emerald-900">{summary.priced} of {lines.length} workloads priced.</p>}
      </div>
      <dl className="calc-dl my-4">
        <div><dt>Workloads</dt><dd>{lines.length}</dd></div>
        <div><dt>{summary.knownRequests === lines.length ? "Monthly requests" : "Known monthly requests"}</dt>
          <dd>{summary.knownRequests ? count(summary.requests) : "Pending"}</dd></div>
      </dl>
      <ul className="divide-y divide-line border-y border-line">
        {lines.map(({ line, name, baseline, errors }, index) => {
          const review = reviewForWorkload(intake, line.id);
          const pending = !!review && !review.reviewed;
          return (
            <li key={line.id} className="py-2.5 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 max-w-full wrap-anywhere">{name || `Workload ${index + 1}`}</span>
                <strong className="min-w-0 wrap-anywhere">{baseline?.kind === "success" ? usd(baseline.monthlyTotal) :
                  baseline && baseline.kind !== "invalid_input" ? "Unresolved" : pending ? "Awaiting review" : "Check inputs"}</strong>
              </div>
              {baseline && baseline.kind !== "success" && baseline.kind !== "invalid_input" &&
                <p className="mt-1 text-xs text-slate-600">{pricingMessage(baseline)}</p>}
              {(!baseline || baseline.kind === "invalid_input") &&
                <p className="mt-1 text-xs text-slate-600">{Object.entries(errors).find(([field]) => field !== "name")?.[1] ??
                  (pending ? "Confirm extracted values to see costs." : "Check model and usage fields.")}</p>}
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
  const toConfirm = (Object.keys(intakeFields) as IntakeField[]).filter(field =>
    provenance?.fields[field] === "inferred" || provenance?.fields[field] === "defaulted" || provenance?.approximate.some(approximate => approximate === field));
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
        {!!toConfirm.length && provenance && <div className="calc-model">
          <h4 className="font-bold">{provenance.reviewed ? "Confirmed extraction assumptions" : "Extraction assumptions to confirm"}</h4>
          <ul className="mt-2 space-y-1.5 text-sm">
            {toConfirm.map(field => {
              const value = intakeFieldValue(line, field);
              const basis = field === "monthlyRequests" ? provenance.requestBasis : null;
              const label = field === "taskType" ? tasks[input.taskType] : field === "providerId" ? model?.providerName :
                field === "current.processingMode" ? "Standard" : field.endsWith("Percent") || field === "cacheHitRate"
                  ? percentage(Number(value)) : value;
              return <li key={field} className="wrap-anywhere">
                <span className="calc-chip calc-chip-warning mr-2">{intakeOriginLabel(provenance, field)}</span>
                {intakeFields[field]} · <strong>{label}</strong>
                {basis && <> from {count(basis.count)} per {basis.basis}, using a 30-day month{basis.basis === "week" ? " and rounding to the nearest request" : ""}.</>}
              </li>;
            })}
          </ul>
        </div>}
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

const messages = {
  meterline_consultation: "Estimated operational savings exceed $1,000 per month. Validate the recommended changes on representative traffic.",
  standard_report: "Review the recommended plan against your quality and operational requirements.",
  low_savings_price_alert: "Estimated operational savings are below $50 per month at this usage and snapshot.",
  incomplete: "Resolve the pricing gaps to estimate savings for the whole portfolio.",
};

function ResultLine({ line, name }: { line: OptimisedWorkload; name: string }) {
  const { selectedPlan: plan } = line;
  const models = [...new Set(plan.segments.map(segment => segment.cost.modelDisplayName))];
  return (
    <article className="calc-card">
      <div className="calc-card-heading">
        <div className="min-w-0">
          <h3 className="text-base font-bold wrap-anywhere">{name}</h3>
          <p className="mt-0.5 text-sm text-slate-600 wrap-anywhere">{line.baseline.providerName} · {line.baseline.modelDisplayName}</p>
        </div>
        <span className="calc-chip">{line.savingsPercentage === null ? "Zero baseline cost" : `${percentage(line.savingsPercentage)} savings`}</span>
      </div>
      <div className="calc-card-body space-y-4">
        <dl className="calc-dl">
          <div><dt>Current monthly cost</dt><dd>{usd(line.currentMonthlyCost)}</dd></div>
          <div><dt>Optimised monthly cost</dt><dd>{usd(line.operationalMonthlyCost)}</dd></div>
        </dl>
        <div className="calc-model">
          <p className="font-bold">{plan.routing ? "Routing plan" : models.join(", ")}</p>
          <p className="mt-1 text-slate-700">{plan.reason}</p>
          <ul className="mt-2 space-y-1 text-xs text-slate-700">
            {plan.segments.map((segment, index) => <li key={index}>
              {segment.role === "single" ? "" : `${segment.role === "easy" ? "Easy" : "Complex"} route · `}
              {segment.cost.modelDisplayName} · {count(segment.cost.monthlyRequests)} requests · {segment.cost.processingMode}
            </li>)}
          </ul>
        </div>
        {!line.baselineQualityCompliant && <p className="calc-note">The current model is below the selected quality requirement. Its cost is used as the accounting baseline.</p>}
        <div>
          <h4 className="text-sm font-bold">Selected strategies</h4>
          {plan.strategies.length ? <ul className="mt-2 space-y-2 text-sm">
            {line.evaluations.filter(row => row.selected && row.strategy !== "commitment").map(row => row.strategy !== "commitment" &&
              <li key={row.strategy}><strong>{strategies[row.strategy]}</strong><p className="text-slate-600 wrap-anywhere">{row.reason}</p></li>)}
          </ul> : <p className="mt-1 text-sm text-slate-600">Keep the current configuration.</p>}
        </div>
        {line.conditionalRouting && <p className="calc-note"><strong>Conditional routing illustration.</strong>{" "}
          {line.conditionalRouting.routing?.easyRequestPercent}% easy requests at {usd(line.conditionalRouting.monthlyCost)} / month.
          Operational totals exclude this scenario.</p>}
        {line.commitment.status === "conditional" && <div className="calc-note">
          <p><strong>Conditional capacity contract</strong> · {usd(line.commitment.monthlySavings)} additional monthly savings at {percentage(line.commitment.discount * 100)}.</p>
          <p className="mt-1">{line.commitment.reason}</p>
        </div>}
        <Disclosure title="Eligible alternatives">
          <p className="text-sm text-slate-600">{line.alternativesReason}</p>
          <ul className="divide-y divide-line">
            {line.alternatives.map(a => <li key={a.modelKey} className="py-2 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3 wrap-anywhere"><strong>{a.modelName}</strong><span>{usd(a.standardMonthlyCost)} / mo</span></div>
              <p className="text-xs text-slate-600">{a.provider} · {a.quality.tier} · Standard uncached</p>
            </li>)}
          </ul>
        </Disclosure>
        <Disclosure title="Assumptions and warnings">
          <ul className="list-disc space-y-2 pl-4 text-sm text-slate-700 wrap-anywhere">
            {[...new Set([
              ...line.baseline.assumptions,
              ...plan.segments.flatMap(segment => segment.cost.assumptions),
              ...line.warnings,
              ...line.evaluations.filter(row => row.eligibility === "needs_information" && row.strategy !== "commitment").map(row => row.reason),
            ])].map(warning => <li key={warning}>{warning}</li>)}
          </ul>
        </Disclosure>
      </div>
    </article>
  );
}

export function Results({ calculation, entries }: { calculation: Calculation; entries: EvaluatedLine[] }) {
  const { result, classification } = calculation;
  if (result.kind === "invalid_input") return (
    <div className="calc-card calc-card-body" role="alert">
      <h3 className="font-bold">The portfolio could not be calculated</h3>
      <ul className="mt-2 space-y-1 text-sm text-slate-700">{result.issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>
    </div>
  );
  const complete = result.kind === "success";
  const totals = complete ? result.totals : result.knownTotals;
  return (
    <div className="space-y-4">
      <div className="calc-card calc-card-body">
        <h3 className="flex items-center gap-2 text-lg font-bold">
          {complete ? <TrendingDown size={20} className="text-brand-dark" aria-hidden="true" /> : <CircleAlert size={20} className="text-amber-800" aria-hidden="true" />}
          {complete ? "Portfolio estimate" : totals ? "Partial portfolio · known totals" : "Portfolio pricing unresolved"}
        </h3>
        <p className="mt-2 text-sm text-slate-700">{messages[classification]}</p>
        {totals && <>
          <dl className="calc-metrics mt-4">
            <div><dt>Current monthly cost</dt><dd>{usd(totals.currentMonthlyCost)}</dd></div>
            <div><dt>Optimised monthly cost</dt><dd>{usd(totals.operationalMonthlyCost)}</dd></div>
            <div className="calc-metric-accent"><dt>Monthly savings</dt><dd>{usd(totals.monthlySavings)}</dd></div>
            <div><dt>Annual savings</dt><dd>{usd(totals.annualSavings)}</dd></div>
            {complete && <div><dt>Overall savings</dt><dd>{percentage(totals.savingsPercentage)}</dd></div>}
          </dl>
          {totals.conditionalCommitmentSavings > 0 && <p className="calc-note mt-4"><strong>Conditional capacity contracts</strong> · {usd(totals.conditionalCommitmentSavings)} in additional monthly savings {complete ? "" : "for priced workloads "}outside operational totals.</p>}
        </>}
        <div className="mt-4"><PricingDisclosure /></div>
      </div>
      {result.workloads.map((line, index) => {
        const name = entries[index]?.name || `Workload ${index + 1}`;
        if (line.kind === "success") return <ResultLine key={line.id} line={line} name={name} />;
        return (
          <article className="calc-card calc-card-body" key={line.id ?? index}>
            <h3 className="font-bold wrap-anywhere">{name}</h3>
            <p className="calc-note mt-2">{line.kind === "unresolved" ? `Pricing unresolved. ${pricingMessage(line.baseline)}`
              : `Check inputs. ${line.issues.map(i => i.message).join(" ")}`}</p>
          </article>
        );
      })}
    </div>
  );
}
