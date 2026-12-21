import { Check, TrendingDown } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { ReportPreview } from "./report-preview";

const providers = ["OpenAI", "Anthropic", "Google Gemini", "Mistral", "DeepSeek", "Groq"];

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="shell hero-grid">
        <div>
          <p className="hero-tag"><TrendingDown size={16} aria-hidden="true" /> LLM cost optimisation</p>
          <h1 id="hero-title">Stop overpaying<br className="hero-break" /> <span>for AI.</span></h1>
          <p className="hero-copy">Understand what your LLM workloads cost and find practical ways to spend less, from choosing the right model to caching and batching requests.</p>
          <div className="hero-actions">
            <ActionLink href="/calculator">Calculate my savings</ActionLink>
            <ActionLink href="#how-it-works" secondary>See how it works</ActionLink>
          </div>
          <p className="hero-note"><Check size={16} aria-hidden="true" /> No signup required</p>
        </div>
        <ReportPreview />
      </div>
    </section>
  );
}

export function Providers() {
  return (
    <section className="providers" aria-labelledby="providers-title">
      <div className="shell">
        <h2 id="providers-title" className="eyebrow">Planned provider coverage</h2>
        <ul>{providers.map((provider) => <li key={provider}>{provider}</li>)}</ul>
      </div>
    </section>
  );
}
