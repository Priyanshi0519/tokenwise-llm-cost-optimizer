import { percentage, strategies, usd } from "@/calculator/labels";
import type { PortfolioTotals } from "@/optimisation/types";

// Match the engine's sequence from the current plan to the final operational plan.
const attributionOrder = ["modelSwitch", "routing", "caching", "batching"] as const;

export function ReportSummary({ totals, complete, priced, workloadCount }: {
  totals: PortfolioTotals | null;
  complete: boolean;
  priced: number;
  workloadCount: number;
}) {
  const annualHighlight = complete && totals && totals.annualSavings > 0;
  const scope = complete
    ? `${workloadCount} ${workloadCount === 1 ? "workload" : "workloads"} · Projected usage in USD`
    : `${priced} of ${workloadCount} workloads priced · Projected usage in USD`;
  return (
    <section className="result-surface" aria-labelledby="portfolio-summary">
      <div className="result-highlight">
        <h3 id="portfolio-summary">{annualHighlight ? "Projected annual savings" : !complete
          ? totals ? "Partial portfolio estimate" : "Portfolio pricing unresolved"
          : totals?.monthlySavings === 0 ? "No operational savings found" : "Projected spending increase"}</h3>
        {annualHighlight && <p className="result-annual">{usd(totals.annualSavings)}</p>}
        <p className="text-sm text-slate-700">{scope}</p>
        {!complete && <p className="text-sm text-slate-700">{totals
          ? "Known subtotals cover priced workloads only. Resolve the remaining prices to see full portfolio savings."
          : "Complete the missing pricing information to see costs and savings."}</p>}
      </div>
      {totals && <dl className={complete && !annualHighlight ? "result-metrics result-metrics-five" : "result-metrics"}>
        <div><dt>{complete ? "Current monthly cost" : "Current monthly subtotal"}</dt><dd>{usd(totals.currentMonthlyCost)}</dd></div>
        <div><dt>{complete ? "Optimised monthly cost" : "Optimised monthly subtotal"}</dt><dd>{usd(totals.operationalMonthlyCost)}</dd></div>
        <div><dt>{complete ? "Monthly savings" : "Monthly savings on priced workloads"}</dt><dd>{usd(totals.monthlySavings)}</dd></div>
        {complete && <div><dt>Percentage savings</dt><dd>{percentage(totals.savingsPercentage)}
          {totals.savingsPercentage === null && <span className="block text-xs font-normal text-slate-600">Current cost is zero.</span>}</dd></div>}
        {complete && !annualHighlight && <div><dt>Annual savings</dt><dd>{usd(totals.annualSavings)}</dd></div>}
      </dl>}
    </section>
  );
}

export function SpendingChart({ totals, complete }: { totals: PortfolioTotals; complete: boolean }) {
  const rows = [
    { label: "Current", value: totals.currentMonthlyCost, colour: "bg-slate-500" },
    { label: "Optimised", value: totals.operationalMonthlyCost, colour: "bg-brand-dark" },
  ];
  const max = Math.max(...rows.map(row => row.value));
  return (
    <figure className="result-surface result-panel" aria-labelledby="spending-comparison-title">
      <figcaption>
        <h3 id="spending-comparison-title">Monthly spending comparison</h3>
        <p>{complete ? "Projected monthly cost in USD" : "Projected monthly subtotals for priced workloads in USD"}</p>
      </figcaption>
      <dl className="space-y-4">
        {rows.map(({ label, value, colour }) => <div key={label}>
          <div className="result-chart-label"><dt>{label}</dt><dd>{usd(value)}</dd></div>
          <div className="result-chart-track" aria-hidden="true">
            {max > 0 && <div className={colour} style={{ width: `${value / max * 100}%` }} />}
          </div>
        </div>)}
      </dl>
    </figure>
  );
}

export function AttributionChart({ totals, complete }: { totals: PortfolioTotals; complete: boolean }) {
  const rows = attributionOrder.map(strategy => ({ strategy, value: totals.attribution[strategy] }));
  const max = Math.max(...rows.map(row => Math.abs(row.value)));
  const signed = rows.some(row => row.value < 0);
  return (
    <figure className="result-surface result-panel" aria-labelledby="savings-attribution-title">
      <figcaption>
        <h3 id="savings-attribution-title">Savings by strategy</h3>
        <p>Monthly contribution in USD{complete ? "" : " for priced workloads"}.{signed && " Cost increases extend left of zero."}</p>
      </figcaption>
      {max === 0 ? <p className="text-sm text-slate-700">No strategy changed the monthly cost under the supplied assumptions.</p> : <>
        <dl className="space-y-3">
          {rows.map(({ strategy, value }) => <div key={strategy}>
            <div className="result-chart-label"><dt>{strategies[strategy]}</dt><dd>{usd(value)}</dd></div>
            <div className={signed ? "result-chart-track result-chart-signed" : "result-chart-track"} aria-hidden="true">
              <div className={value < 0 ? "bg-amber-700" : "bg-brand-dark"}
                style={{ width: `${Math.abs(value) / max * (signed ? 50 : 100)}%`,
                  ...(signed && (value < 0 ? { right: "50%" } : { left: "50%" })) }} />
            </div>
          </div>)}
        </dl>
        <dl className="border-t border-line pt-3 font-semibold">
          <div className="result-chart-label">
            <dt>{complete ? "Operational monthly savings" : "Operational savings on priced workloads"}</dt>
            <dd>{usd(totals.monthlySavings)}</dd>
          </div>
        </dl>
        <p className="text-xs leading-relaxed text-slate-600">Each amount is the change after the preceding strategies. Applying them in order counts overlapping savings once.{signed && " A negative amount means that step increased cost."} Displayed values may differ slightly when rounded.</p>
      </>}
    </figure>
  );
}
