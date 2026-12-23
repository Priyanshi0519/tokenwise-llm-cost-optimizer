import type { ReactNode } from "react";
import type { Calculation } from "@/calculator/calculation";
import { Disclosure } from "./fields";

export type ReportActions = Partial<Record<Exclude<Calculation["classification"], "incomplete">, ReactNode>>;

export function ReportNextSteps({ classification, onEdit, actions }: {
  classification: Calculation["classification"];
  onEdit: () => void;
  actions?: ReportActions;
}) {
  return (
    <section className="result-next" aria-labelledby="report-next-steps">
      {classification === "incomplete" ? <>
        <h3 id="report-next-steps">Complete your estimate</h3>
        <p>Review the affected workloads, supply the missing information or use a model with supported prices, then calculate again.</p>
        <button type="button" className="action action-primary" onClick={onEdit}>Edit workloads</button>
      </> : classification === "meterline_consultation" ? <>
        <h3 id="report-next-steps">Meterline consultation</h3>
        <p>Your projected operational savings exceed $1,000 per month. Prepare a rollout plan with quality, latency and billing checks.</p>
        {actions?.meterline_consultation ?? <Disclosure title="Prepare for a Meterline consultation">
          <p>Booking will be available in a future release. Gather representative requests, a recent usage breakdown and your rollout constraints.</p>
        </Disclosure>}
      </> : classification === "low_savings_price_alert" ? <>
        <h3 id="report-next-steps">Price-drop alerts</h3>
        <p>Your projected operational savings are below $50 per month. Check whether the potential savings justify changing your setup.</p>
        {actions?.low_savings_price_alert ?? <Disclosure title="About price-drop alerts">
          <p>Alert sign-up will be available in a future release. Revisit this estimate as model prices or usage change.</p>
        </Disclosure>}
      </> : <>
        <h3 id="report-next-steps">Put your savings report to work</h3>
        <p>Start with a representative sample of requests and compare quality, latency and billed usage before rolling out changes.</p>
        {actions?.standard_report ?? <a className="action action-primary" href="#report-workloads-title">Review recommendations</a>}
      </>}
    </section>
  );
}
