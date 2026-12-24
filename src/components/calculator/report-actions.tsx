import type { ReactNode } from "react";
import type { Calculation } from "@/calculator/calculation";

export type ReportActions = Partial<Record<Exclude<Calculation["classification"], "incomplete">, ReactNode>>;

export function ReportNextSteps({ classification, onEdit, actions }: {
  classification: Calculation["classification"];
  onEdit: () => void;
  actions?: ReportActions;
}) {
  return (
    <section className="result-next" aria-labelledby="report-next-steps" id="report-action">
      {classification === "incomplete" ? <>
        <h3 id="report-next-steps">Complete your estimate</h3>
        <p>Review the affected workloads, supply the missing information or use a model with supported prices, then calculate again.</p>
        <button type="button" className="action action-primary" onClick={onEdit}>Edit workloads</button>
      </> : classification === "meterline_consultation" ? <>
        <h3 id="report-next-steps">Meterline consultation</h3>
        <p>Your projected operational savings exceed $1,000 per month. A Meterline call would help you review additional savings opportunities and plan how to capture them.</p>
        <p>Meterline is fictional. Use this demo form to register your interest in a call.</p>
        {actions?.meterline_consultation}
      </> : classification === "low_savings_price_alert" ? <>
        <h3 id="report-next-steps">Price-drop alerts</h3>
        <p>We found less than $50 per month in projected operational savings. Your setup may already be efficient for the workloads and quality requirements you entered.</p>
        <p>You can sign up for future price-drop notifications for your stack. Notification delivery is currently unavailable.</p>
        {actions?.low_savings_price_alert}
      </> : <>
        <h3 id="report-next-steps">Put your savings report to work</h3>
        <p>Start with a representative sample of requests and compare quality, latency and billed usage before rolling out changes.</p>
        {actions?.standard_report ?? <a className="action action-primary" href="#report-workloads-title">Review recommendations</a>}
      </>}
    </section>
  );
}
