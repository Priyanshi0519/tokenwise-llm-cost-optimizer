import { Check, Plus } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";

const principles = [
  { title: "Deterministic calculations", copy: "The same inputs and rates will produce the same estimate." },
  { title: "Official pricing sources", copy: "Estimates will use published provider rates." },
  { title: "Transparent assumptions", copy: "Reports will show which inputs and assumptions drive the estimate." },
  { title: "No mandatory signup", copy: "The calculator is designed to work without an account." },
  { title: "No API keys required", copy: "You’ll be able to estimate costs without connecting your provider accounts." },
];

const faqs = [
  { question: "Is TokenWise free?", answer: "Yes. The calculator is planned as a free tool with no account required. It is currently under development." },
  { question: "How accurate are the savings estimates?", answer: "The planned estimates will depend on the usage you enter, published rates and the assumptions shown in your report. Your actual bill may differ as usage or rates change." },
  { question: "Is my data stored?", answer: "The current site does not collect workload or contact information. Storage details for future features will be explained when they become available." },
  { question: "Which LLM providers are in the research catalogue?", answer: "The research snapshot covers OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq and Together AI. The calculator is still under development." },
  { question: "Do I need to connect my API keys?", answer: "No. The calculator is designed to estimate costs from workload details without asking for your LLM API keys." },
];

export function ClosingSections() {
  return (
    <>
      <section className="shell section trust-grid" aria-labelledby="trust-title">
        <div>
          <p className="eyebrow">Trust and transparency</p>
          <h2 id="trust-title" className="section-title">See how the numbers add up</h2>
          <p className="section-intro">The calculator is being designed around these principles.</p>
        </div>
        <dl className="trust-list">
          {principles.map(({ title, copy }) => (
            <div key={title}>
              <dt><Check size={18} aria-hidden="true" />{title}</dt>
              <dd>{copy}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section id="faq" className="section tinted" aria-labelledby="faq-title">
        <div className="shell faq-grid">
          <div><p className="eyebrow">FAQ</p><h2 id="faq-title" className="section-title">Frequently asked questions</h2></div>
          <div className="faq-list">
            {faqs.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}<Plus size={19} aria-hidden="true" /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="section shell" aria-labelledby="cta-title">
        <div className="closing-cta">
          <div><h2 id="cta-title">Smarter model choices. Lower AI costs.</h2><p>The free workload calculator is under development.</p></div>
          <ActionLink href="/calculator">Calculate savings</ActionLink>
        </div>
      </section>
    </>
  );
}
