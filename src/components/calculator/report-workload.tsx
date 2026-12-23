import { count, percentage, qualities, strategies, tasks, usd } from "@/calculator/labels";
import { getModelByKey } from "@/catalogue/models";
import type { Evidence, OptimisedWorkload, WorkloadOptimisationResult } from "@/optimisation/types";
import { Disclosure } from "./fields";

function QualityDetails({ evidence, name }: { evidence: Evidence; name: string }) {
  return <>
    <p>{evidence.benchmarkOrDocumentation}. {evidence.evidence}</p>
    <p>{evidence.placementReason}</p>
    <p>{evidence.limitations}</p>
    <ul className="flex flex-wrap gap-x-4">
      {evidence.sourceUrls.map((url, index) => <li key={url}>
        <a className="result-source" href={url}>Quality evidence{evidence.sourceUrls.length > 1 && ` ${index + 1}`}<span className="sr-only"> for {name}</span></a>
      </li>)}
    </ul>
  </>;
}

function Alternatives({ line }: { line: OptimisedWorkload }) {
  const { selectedPlan: plan } = line;
  const primary = plan.segments.find(segment => segment.role !== "easy")?.cost.modelKey;
  return (
    <Disclosure title={`Eligible model alternatives (${line.alternatives.length})`}>
      <p className="text-sm text-slate-600">{line.alternativesReason}</p>
      {line.alternatives.length > 0 && <ul className="divide-y divide-line">
        {line.alternatives.map(model => {
          const selected = model.modelKey === primary ? "Recommended primary model"
            : model.modelKey === plan.routing?.easyModelKey ? "Recommended for the easy route" : "Alternative";
          return <li key={model.modelKey} className="result-alternative">
            <div>
              <h5 className="font-bold">{model.modelName}</h5>
              <p>{model.provider} · {model.quality.tier} tier{getModelByKey(model.modelKey)?.availability === "preview" && " · Preview"}</p>
              <p className="font-semibold text-slate-700">{selected}</p>
            </div>
            <p className="font-bold text-ink tabular-nums">{usd(model.standardMonthlyCost)} <span className="font-normal">/ month</span></p>
            <div className="result-alternative-evidence">
              <QualityDetails evidence={model.quality} name={model.modelName} />
              {[...new Set([...model.limitations, ...model.assumptions])].filter(note => note !== model.quality.limitations)
                .map(note => <p key={note}>{note}</p>)}
            </div>
          </li>;
        })}
      </ul>}
    </Disclosure>
  );
}

export function WorkloadRecommendation({ line, name }: { line: OptimisedWorkload; name: string }) {
  const { selectedPlan: plan, baseline, workload } = line;
  const modelChange = plan.strategies.includes("modelSwitch") || plan.routing !== null;
  const status = modelChange ? "Model change" : plan.strategies.length ? "Same-model optimisation" : "No recommended change";
  const options = [...new Map(plan.segments.map(({ cost, role }) => [role, cost])).entries()];
  const assumptions = [...new Set([
    ...baseline.assumptions,
    ...plan.segments.flatMap(({ cost }) => cost.assumptions),
    ...line.evaluations.filter(row => row.eligibility === "needs_information" && row.strategy !== "commitment").map(row => row.reason),
  ])];

  return (
    <article className="result-surface result-workload">
      <div className="result-workload-heading">
        <div>
          <h4>{name}</h4>
          <p>{tasks[workload.taskType]} · {qualities[workload.qualityRequirement].label}</p>
        </div>
        <span className={plan.strategies.length ? "calc-chip" : "result-neutral-chip"}>{status}</span>
      </div>
      <dl className="result-workload-costs">
        <div><dt>Current monthly cost</dt><dd>{usd(line.currentMonthlyCost)}</dd></div>
        <div><dt>Optimised monthly cost</dt><dd>{usd(line.operationalMonthlyCost)}</dd></div>
        <div><dt>Monthly savings</dt><dd>{usd(line.monthlySavings)}{line.savingsPercentage !== null && <span> · {percentage(line.savingsPercentage)}</span>}</dd></div>
      </dl>
      <dl className="result-models">
        <div><dt>Current model</dt><dd>{baseline.providerName} · {baseline.modelDisplayName}
          {getModelByKey(baseline.modelKey)?.availability === "active_legacy" && " · Active legacy"}</dd>
          <dd className="result-model-tier">{line.qualityEvidence[baseline.modelKey]?.tier ?? "Unverified"} tier</dd></div>
        <div><dt>{plan.routing ? "Recommended routing models" : plan.strategies.length ? "Recommended model" : "Model in the retained baseline"}</dt>
          {options.map(([role, cost]) => <dd key={role}>
            {role !== "single" && (role === "easy" ? "Easy route · " : "Complex route · ")}
            {cost.providerName} · {cost.modelDisplayName}
            <span className="result-model-tier">{line.qualityEvidence[cost.modelKey]?.tier ?? "Unverified"} tier
              {getModelByKey(cost.modelKey)?.availability === "preview" && " · Preview"}</span>
          </dd>)}
        </div>
      </dl>
      <p className="text-sm text-slate-700">{plan.reason}</p>
      {plan.strategies.length > 0 && <ul className="result-strategies" aria-label="Applied optimisation strategies">
        {line.evaluations.filter(row => row.selected).map(row => row.strategy !== "commitment" &&
          <li key={row.strategy}><strong>{strategies[row.strategy]}</strong><p>{row.reason}</p></li>)}
      </ul>}
      {line.warnings.length > 0 && <ul className="result-warnings" aria-label="Workload warnings">
        {line.warnings.map(warning => <li key={warning}>{warning}</li>)}
      </ul>}
      <Alternatives line={line} />
      <Disclosure title="Workload assumptions and quality evidence">
        <dl className="calc-dl">
          <div><dt>Monthly requests</dt><dd>{count(workload.monthlyRequests)}</dd></div>
          <div><dt>Avg. input / output tokens per request</dt><dd>{count(workload.inputTokensPerRequest)} / {count(workload.outputTokensPerRequest)}</dd></div>
          <div><dt>Model comparisons</dt><dd>{line.preferences.allowCrossProvider ? "Across providers" : "Current provider only"}</dd></div>
          <div><dt>Preview models</dt><dd>{line.preferences.includePreview ? "Allowed" : "Excluded"}</dd></div>
          {plan.routing && <div><dt>Easy-route quality requirement</dt>
            <dd>{qualities[line.suppliedAssumptions.easyQualityRequirement ?? workload.qualityRequirement].label}</dd></div>}
        </dl>
        <ul className="result-notes">
          {assumptions.map(note => <li key={note}>{note}</li>)}
        </ul>
        <ul className="space-y-2 text-sm text-slate-700">
          {[...new Map([baseline, ...options.map(([, cost]) => cost)].map(cost => [cost.modelKey, cost])).values()].map(cost => {
            const evidence = line.qualityEvidence[cost.modelKey];
            return <li key={cost.modelKey}><strong>{cost.modelDisplayName}</strong>
              {evidence ? <QualityDetails evidence={evidence} name={cost.modelDisplayName} /> : <p>Task-specific quality evidence is unavailable.</p>}
            </li>;
          })}
        </ul>
      </Disclosure>
    </article>
  );
}

export function ConditionalOpportunities({ workloads, names, complete, commitmentSavings }: {
  workloads: WorkloadOptimisationResult[];
  names: ReadonlyMap<string, string>;
  complete: boolean;
  commitmentSavings: number;
}) {
  const scenarios = workloads.filter((line): line is OptimisedWorkload => line.kind === "success")
    .filter(line => line.conditionalRouting?.routing || (line.commitment.status === "conditional" && line.commitment.monthlySavings > 0));
  if (!scenarios.length) return null;

  return (
    <section className="result-surface result-panel" aria-labelledby="conditional-title">
      <div>
        <h3 id="conditional-title">Conditional savings opportunities</h3>
        <p>These scenarios sit outside operational savings. Verify the assumptions before relying on these figures or combining scenarios.</p>
      </div>
      {commitmentSavings > 0 && <p className="text-sm text-slate-700">
        <strong className="text-ink">{usd(commitmentSavings)} / month</strong> in potential additional commitment savings on the operational plan{complete ? "" : " for priced workloads"}.
      </p>}
      <Disclosure title={`Scenario details (${scenarios.length} ${scenarios.length === 1 ? "workload" : "workloads"})`}>
        <ul className="divide-y divide-line">
          {scenarios.map(line => {
            const scenario = line.conditionalRouting;
            const routing = scenario?.routing;
            const contract = line.commitment;
            return <li key={line.id} className="space-y-3 py-3 text-sm text-slate-700">
              <h4 className="font-bold text-ink">{names.get(line.id)}</h4>
              {routing && scenario && <div>
                <h5 className="font-semibold text-ink">Hypothetical routing</h5>
                <p>At an assumed {percentage(routing.easyRequestPercent)} of easy requests, the routing plan would cost <strong>{usd(scenario.monthlyCost)} / month</strong>.</p>
                <p>Test the share of requests you can route safely and verify quality, latency and token counts. {line.suppliedAssumptions.monthlyRoutingOverhead === undefined
                  ? "Measure routing overhead, which is excluded from this estimate." : `Verify the entered overhead of ${usd(routing.monthlyOverhead)} per month.`}</p>
              </div>}
              {contract.status === "conditional" && contract.monthlySavings > 0 && <div>
                <h5 className="font-semibold text-ink">Hypothetical committed capacity</h5>
                <p><strong>{usd(contract.monthlySavings)} / month</strong> in additional savings at an assumed {percentage(contract.discount * 100)} discount on eligible spend.</p>
                <p>{contract.reason}</p>
              </div>}
            </li>;
          })}
        </ul>
      </Disclosure>
    </section>
  );
}
