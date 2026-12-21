import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { ActionLink } from "@/components/ui/action-link";

export const metadata: Metadata = {
  title: "Calculator",
  description: "The free TokenWise workload calculator is under development.",
};

export default function CalculatorPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="calculator-main shell">
        <div className="calculator-card">
          <p className="eyebrow">Under development</p>
          <h1 className="section-title">Workload calculator</h1>
          <p className="section-intro">TokenWise is building a free calculator to help you estimate LLM API costs and compare potential savings for your workloads.</p>
          <ActionLink href="/" secondary>Back to TokenWise</ActionLink>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
