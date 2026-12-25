import { count, percentage, qualities, strategies, tasks, usd } from "@/calculator/labels";
import type { PublicReport } from "@/leads/public-report-schema";
import { AttributionChart, ReportSummary, SpendingChart } from "./report-summary";

type Workload = PublicReport["workloads"][number];
const routeLabels = { single: "Model", easy: "Easy route", complex: "Complex route" } as const;
const modes = { standard: "Standard processing", batch: "Batch processing" } as const;
const caching = { none: "No caching", existing: "Existing cache", projected: "Projected cache" } as const;

const qualityOrder = ["cheapest_that_works", "good_enough_is_fine", "must_stay_frontier"] as const;

function PlanSegments({ plan, primaryQuality }: { plan: Workload["selectedPlan"]; primaryQuality: Workload["qualityRequirement"] }) {
  const routed = plan.strategies.includes("routing");
  const allocation = "routing" in plan ? plan.routing : null;
  const relaxed = allocation && qualityOrder.indexOf(allocation.easyQualityRequirement) < qualityOrder.indexOf(primaryQuality);
  return (
    <>
    {allocation && <div className="text-sm text-slate-700">
      <p>{relaxed ? "Relaxed easy-route quality requirement" : "Easy-route quality requirement"}: {qualities[allocation.easyQualityRequirement].label}.</p>
      <p>{count(allocation.easyRequests)} easy requests and {count(allocation.complexRequests)} complex requests per month.</p>
    </div>}
    {routed && !("routing" in plan) && <p className="text-sm text-slate-700">
      This historical snapshot does not record easy-route quality or request allocations.
    </p>}
    <ul className="result-notes">
      {plan.segments.map((segment, index) => (
        <li key={index} className="wrap-anywhere">
          <strong>{routeLabels[segment.role]}:</strong> {segment.modelKey} · {modes[segment.mode]} · {caching[segment.cacheBasis]}
        </li>
      ))}
    </ul>
    </>
  );
}

function SavedWorkload({ workload }: { workload: Workload }) {
  const { totals, selectedPlan } = workload;
  return (
    <article className="result-surface result-workload">
      <div className="result-workload-heading">
        <div><h4>{workload.label}</h4><p>{tasks[workload.taskType]}</p></div>
      </div>
      <dl className="result-workload-costs">
        <div><dt>Current monthly cost</dt><dd>{usd(totals.currentMonthlyCost)}</dd></div>
        <div><dt>Optimised monthly cost</dt><dd>{usd(totals.operationalMonthlyCost)}</dd></div>
        <div><dt>Monthly savings</dt><dd>{usd(totals.monthlySavings)}</dd></div>
      </dl>
      <p className="text-sm wrap-anywhere"><strong>Current model:</strong> {workload.modelKey}</p>
      <p className="text-sm"><strong>Primary quality requirement:</strong> {qualities[workload.qualityRequirement].label}</p>
      {"baselineQualityCompliant" in workload
        ? !workload.baselineQualityCompliant && <p className="text-sm text-slate-700">
          The current model fails the primary task quality requirement. {workload.accountingOnlyBaseline
            ? "The retained baseline is for accounting only." : "Its costs are shown as an accounting reference."}
        </p>
        : <p className="text-sm text-slate-700">This historical snapshot does not record baseline quality compliance.</p>}
      <div>
        <h5 className="font-semibold">{selectedPlan.strategies.length ? "Recommended plan" : "Retained plan"}</h5>
        {selectedPlan.strategies.length > 0 && <p className="text-sm text-slate-700">
          {selectedPlan.strategies.map(strategy => strategies[strategy]).join(" · ")}
        </p>}
        <PlanSegments plan={selectedPlan} primaryQuality={workload.qualityRequirement} />
      </div>
      {workload.alternatives.length > 0 && <div>
        <h5 className="font-semibold">Eligible model alternatives</h5>
        <ul className="result-notes">
          {workload.alternatives.map(model => (
            <li key={model.modelKey} className="wrap-anywhere">
              {model.modelKey} · {usd(model.standardMonthlyCost)} per month at standard rates
            </li>
          ))}
        </ul>
      </div>}
    </article>
  );
}

export function SavedReportDashboard({ report }: { report: PublicReport }) {
  const { totals, workloads } = report;
  const conditional = workloads.filter(line => line.conditionalRouting ||
    (line.commitment.status === "conditional" && line.commitment.monthlySavings > 0));
  const sources = [...new Set(workloads.flatMap(line => line.pricingSources))];

  return (
    <section className="result-dashboard" aria-labelledby="saved-estimate-title">
      <h2 className="sr-only" id="saved-estimate-title">Portfolio estimate</h2>
      <ReportSummary totals={totals} complete priced={workloads.length} workloadCount={workloads.length} />
      <div className="result-chart-grid">
        <SpendingChart totals={totals} complete />
        <AttributionChart totals={totals} complete />
      </div>
      <section className="result-workload-list" aria-labelledby="report-workloads-title">
        <h3 id="report-workloads-title">Workload recommendations</h3>
        <p className="text-sm text-slate-700">Quality tiers are evidence-based engineering assessments. Accuracy on your workload must be verified.</p>
        {workloads.map((workload, index) => <SavedWorkload key={index} workload={workload} />)}
      </section>
      {conditional.length > 0 && <section className="result-surface result-panel" aria-labelledby="conditional-title">
        <div>
          <h3 id="conditional-title">Conditional savings opportunities</h3>
          <p>Operational savings exclude these scenarios. Verify the assumptions and provider terms before combining scenarios.</p>
        </div>
        {totals.conditionalCommitmentSavings > 0 && <p>
          Potential additional commitment savings on the operational plan of <strong>{usd(totals.conditionalCommitmentSavings)} per month</strong>.
        </p>}
        <ul className="divide-y divide-line">
          {conditional.map((line, index) => <li key={index} className="space-y-2 py-3 text-sm">
            <h4 className="font-bold">{line.label}</h4>
            {line.conditionalRouting && <div>
              <p>Hypothetical routing would cost <strong>{usd(line.conditionalRouting.monthlyCost)} per month</strong>.</p>
              <PlanSegments plan={line.conditionalRouting} primaryQuality={line.qualityRequirement} />
            </div>}
            {line.commitment.status === "conditional" && line.commitment.monthlySavings > 0 && <p>
              Assumed {percentage(line.commitment.discount * 100)} discount on eligible spend. Potential additional savings of {usd(line.commitment.monthlySavings)} per month.
            </p>}
          </li>)}
        </ul>
      </section>}
      <section className="result-surface result-panel" aria-labelledby="pricing-title">
        <div>
          <h3 id="pricing-title">Pricing assumptions and references</h3>
          <p>Catalogue snapshot <time dateTime={report.catalogueAsOf}>{report.catalogueAsOf}</time> · Verified <time dateTime={report.catalogueVerifiedAt}>{report.catalogueVerifiedAt}</time></p>
        </div>
        <ul className="result-notes">
          <li>Estimates use USD and the workload assumptions supplied when the report was saved. Annual figures assume the same monthly usage for twelve months.</li>
          <li>Batch and cache savings depend on eligible traffic and provider billing rules. Verify routing quality and infrastructure costs before rollout.</li>
          <li>Actual billed costs can vary with usage, provider prices and contract terms.</li>
        </ul>
        {sources.length > 0 && <ul className="result-notes" aria-label="Official pricing references">
          {sources.map(url => <li key={url} className="wrap-anywhere">
            <a className="result-source" href={url} rel="nofollow noreferrer">{url}</a>
          </li>)}
        </ul>}
      </section>
    </section>
  );
}
