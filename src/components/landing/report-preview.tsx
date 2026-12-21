import { ChartNoAxesColumn, TrendingDown } from "lucide-react";

export function ReportPreview() {
  return (
    <figure className="report" aria-labelledby="report-title">
      <div className="report-head">
        <div className="flex items-center gap-3">
          <span className="icon-tile"><ChartNoAxesColumn size={19} aria-hidden="true" /></span>
          <h2 id="report-title">Savings report</h2>
        </div>
        <span className="sample-label">Illustrative example</span>
      </div>
      <dl className="report-highlight">
        <div>
          <dt>Potential monthly savings</dt>
          <dd className="main-value">$1,560</dd>
        </div>
        <div className="saving-rate">
          <dt className="sr-only">Savings percentage</dt>
          <dd><TrendingDown size={16} aria-hidden="true" /> 65% lower</dd>
        </div>
      </dl>
      <dl className="comparison">
        <div>
          <div className="bar-label"><dt>Current monthly spend</dt><dd>$2,400</dd></div>
          <div className="bar-track" aria-hidden="true"><div className="bar bar-current" /></div>
        </div>
        <div>
          <div className="bar-label"><dt>Optimised monthly spend</dt><dd>$840</dd></div>
          <div className="bar-track" aria-hidden="true"><div className="bar bar-optimised" /></div>
        </div>
      </dl>
      <dl className="annual"><div><dt>Potential annual savings</dt><dd>$18,720</dd></div></dl>
      <figcaption>All figures are illustrative.</figcaption>
    </figure>
  );
}
