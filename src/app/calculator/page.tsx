import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { Calculator } from "@/components/calculator/calculator";
import { liveIntakeAvailable } from "@/ai-intake/live";

export const metadata: Metadata = {
  title: "Calculator",
  description: "Estimate LLM API spending and compare cost optimisations across your workloads.",
};

export default function CalculatorPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="calc-main">
        <div className="shell">
          <div className="calc-intro">
            <h1 className="section-title">Workload calculator</h1>
            <p className="section-intro">Estimate your LLM API costs and compare practical ways to reduce spending across your workloads.</p>
          </div>
          <Calculator aiAvailable={liveIntakeAvailable()} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
