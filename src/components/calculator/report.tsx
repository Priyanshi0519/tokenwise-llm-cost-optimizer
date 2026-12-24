import type { Calculation } from "@/calculator/calculation";
import { pricingMessage } from "@/calculator/validation";
import { getModelByKey } from "@/catalogue/models";
import { pricingFreshness } from "@/catalogue/freshness";
import { snapshot } from "@/catalogue/snapshot";
import type { WorkloadOptimisationResult } from "@/optimisation/types";
import { Disclosure } from "./fields";
import { ReportNextSteps, type ReportActions } from "./report-actions";
import { AttributionChart, ReportSummary, SpendingChart } from "./report-summary";
import { ConditionalOpportunities, WorkloadRecommendation } from "./report-workload";

function PricingNotes({ date, workloads }: { date: string; workloads: WorkloadOptimisationResult[] }) {
  const modelKeys = new Set(workloads.flatMap(line => line.kind === "invalid_input" ? [] : line.kind === "unresolved"
    ? [line.workload.modelKey]
    : [line.workload.modelKey, ...line.selectedPlan.segments.map(({ cost }) => cost.modelKey),
      ...(line.conditionalRouting?.segments ?? []).map(({ cost }) => cost.modelKey), ...line.alternatives.map(model => model.modelKey)]));
  const sources = new Map<string, Set<string>>();
  const models = [...modelKeys].map(getModelByKey).filter(model => model !== undefined);
  for (const model of models) {
    const url = model.pricingSourceUrl;
    const providers = sources.get(url) ?? new Set<string>();
    providers.add(model.providerName);
    sources.set(url, providers);
  }
  const freshness = pricingFreshness(date, models, new Date().toISOString().slice(0, 10));

  return (
    <section className="result-surface result-panel" aria-labelledby="pricing-notes-title">
      <div>
        <h3 id="pricing-notes-title">Pricing assumptions and sources</h3>
        <p>Pricing snapshot <time dateTime={date}>{date}</time> · Catalogue verified <time dateTime={snapshot.pricing.verifiedAt}>{snapshot.pricing.verifiedAt}</time></p>
        <p>These estimates use dated list prices. Check provider pricing before making a budget decision.</p>
      </div>
      {freshness.olderThan90Days && <p className="calc-note">This pricing snapshot is at least 90 days old. Rates may have changed.</p>}
      {freshness.cacheWriteChanges.map(change => <p className="calc-note" key={change.date}>
        Google announced new Gemini 4 non-batch cache-write pricing starting{" "}
        <time dateTime={change.date}>{change.date}</time>.{" "}
        {change.effective && "That date has passed. "}The estimate uses the earlier snapshot rates.{" "}
        <a className="result-source" href={change.sourceUrl}>Google caching and pricing details</a>
      </p>)}
      <Disclosure title="What these estimates cover">
        <ul className="result-notes">
          <li>Costs project the entered monthly request volume and average input and billable output tokens. Annual figures assume the same usage and rates for 12 months.</li>
          <li>Quality tiers are task-specific assessments based on public evidence and engineering judgment. Validate quality and token usage on representative requests.</li>
          <li>A reusable prompt prefix gives a request a chance to use cached input. Actual hits depend on traffic and provider rules. Writes, retention and storage can affect the bill.</li>
          <li>Batch rates apply to eligible asynchronous requests. Confirm supported features, completion windows and whether caching can be combined with batching.</li>
          <li>Providers may vary rates by context size, schedule, region or service mode. Preview pricing, features and availability may change.</li>
          <li>Commitment discounts are hypothetical. Confirm eligibility, minimum spend and whether batch and cache rates qualify. Estimates exclude taxes and charges outside the supported pricing model, such as tools, hosting and infrastructure costs unless entered as routing overhead.</li>
        </ul>
        {sources.size > 0 && <div>
          <h4 className="text-sm font-bold">Official pricing for models in this report</h4>
          <ul className="mt-1 flex flex-wrap gap-x-5">
            {[...sources].map(([url, providers]) => <li key={url}>
              <a className="result-source" href={url}>{[...providers].join(", ")} pricing <span className="text-slate-600">({new URL(url).hostname})</span></a>
            </li>)}
          </ul>
        </div>}
      </Disclosure>
    </section>
  );
}

export function Results({ calculation, names, onEdit, actions }: {
  calculation: Calculation;
  names: ReadonlyMap<string, string>;
  onEdit: (workloadId?: string) => void;
  actions?: ReportActions;
}) {
  const { result, classification } = calculation;
  if (result.kind === "invalid_input") return (
    <div className="result-dashboard">
      <section className="result-surface result-panel" role="alert">
        <h3>The portfolio could not be calculated</h3>
        <ul className="result-notes">{result.issues.map((issue, index) => <li key={index}>{issue.message}</li>)}</ul>
      </section>
      <ReportNextSteps classification="incomplete" onEdit={onEdit} />
    </div>
  );

  const complete = result.kind === "success";
  const totals = complete ? result.totals : result.knownTotals;
  const workloadCount = result.workloads.length;
  const priced = complete ? workloadCount : workloadCount - result.unresolvedIds.length;

  return (
    <div className="result-dashboard">
      <ReportSummary totals={totals} complete={complete} priced={priced} workloadCount={workloadCount} />
      {complete && classification === "meterline_consultation" && actions?.meterline_consultation && (
        <a className="action action-primary justify-self-start" href="#report-action">Register interest in a Meterline call</a>
      )}
      {totals && <div className="result-chart-grid">
        <SpendingChart totals={totals} complete={complete} />
        <AttributionChart totals={totals} complete={complete} />
      </div>}
      <section className="result-workload-list" aria-labelledby="report-workloads-title">
        <h3 id="report-workloads-title" tabIndex={-1}>Workload recommendations</h3>
        <p className="text-sm text-slate-700">Quality tiers are evidence-based engineering assessments. Accuracy on your workload must be verified.</p>
        {result.workloads.map((line, index) => {
          const id = line.id ?? undefined;
          const name = (id && names.get(id)) || `Workload ${index + 1}`;
          if (line.kind === "success") return <WorkloadRecommendation key={line.id} line={line} name={name} />;
          const model = line.kind === "unresolved" ? getModelByKey(line.workload.modelKey) : undefined;
          return <article className="result-surface result-panel" key={id ?? index}>
            <div>
              <h4 className="text-base font-bold">{name}</h4>
              {model && <p>{model.providerName} · {model.displayName}</p>}
            </div>
            <p className="calc-note"><strong>{line.kind === "unresolved" ? "Pricing unresolved." : "Check inputs."}</strong>{" "}
              {line.kind === "unresolved" ? pricingMessage(line.baseline) : line.issues.map(issue => issue.message).join(" ")}</p>
            <button type="button" className="action action-secondary justify-self-start" onClick={() => onEdit(id)}>Edit {name}</button>
          </article>;
        })}
      </section>
      <ConditionalOpportunities workloads={result.workloads} names={names} complete={complete} commitmentSavings={totals?.conditionalCommitmentSavings ?? 0} />
      <PricingNotes date={result.pricingSnapshotDate} workloads={result.workloads} />
      <ReportNextSteps classification={classification} onEdit={onEdit} actions={actions} />
    </div>
  );
}
