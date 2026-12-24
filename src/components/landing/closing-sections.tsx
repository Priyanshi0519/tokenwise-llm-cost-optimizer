import { Check, Plus } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";

const principles = [
  { title: "Deterministic calculations", copy: "The same inputs and rates will produce the same estimate." },
  { title: "Official pricing sources", copy: "Estimates use a dated snapshot of published provider rates." },
  { title: "Transparent assumptions", copy: "Reports show which assumptions drive the estimate." },
  { title: "No mandatory signup", copy: "Use the calculator without an account." },
  { title: "No API keys required", copy: "Estimate costs without connecting your provider accounts." },
];

const faqs = [
  { question: "Is TokenWise free?", answer: "Yes. The calculator is free and requires no account." },
  { question: "How accurate are the savings estimates?", answer: "Estimates use your workload inputs, published rates and the assumptions shown in your report. Your actual bill may differ." },
  { question: "Is my data stored?", answer: "If you use AI intake, our server sends your description to Groq. Editable drafts are saved in this browser. Unreviewed AI names and unresolved model labels stay in the active form. Names and other text you enter or confirm can be saved locally. Avoid sensitive information and use Clear form to remove the saved draft." },
  { question: "What happens when I save or share a report?", answer: "If you choose to save a report, Supabase stores your email and any optional contact details separately from the report. Anyone with the link can view its shareable workload estimates and recommendations. Contact details stay out of the report. When enabled, Brevo sends the report email. Social platforms may retain previews they fetch." },
  { question: "Which LLM providers are in the research catalogue?", answer: "The research snapshot covers OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq and Together AI." },
  { question: "Do I need to connect my API keys?", answer: "No. The calculator estimates costs from workload details without asking for your LLM API keys." },
];

export function ClosingSections() {
  return (
    <>
      <section className="shell section trust-grid" aria-labelledby="trust-title">
        <div>
          <p className="eyebrow">Trust and transparency</p>
          <h2 id="trust-title" className="section-title">See how the numbers add up</h2>
          <p className="section-intro">See the rates and assumptions behind each estimate.</p>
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
          <div><h2 id="cta-title">Smarter model choices. Lower AI costs.</h2><p>Estimate your workload costs with the free calculator.</p></div>
          <ActionLink href="/calculator">Calculate savings</ActionLink>
        </div>
      </section>
    </>
  );
}
