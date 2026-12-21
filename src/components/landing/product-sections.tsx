import { ChartNoAxesColumn, FileText, Layers, Route, SlidersHorizontal, Timer, TrendingDown, Zap } from "lucide-react";

const steps = [
  { icon: FileText, title: "Describe your workload", copy: "Start with the models you use, how often you call them, and how many tokens each request typically uses." },
  { icon: ChartNoAxesColumn, title: "Analyse your costs", copy: "Use your request volume and model rates to estimate a monthly baseline." },
  { icon: TrendingDown, title: "Discover optimisation opportunities", copy: "Compare changes that fit your workload and see where the biggest savings could come from." },
];

const features = [
  { icon: SlidersHorizontal, title: "Model selection", copy: "Use a less expensive model for tasks where it meets your quality needs." },
  { icon: Zap, title: "Prompt caching", copy: "Pay less for repeated prompt content when your provider offers cached input pricing." },
  { icon: Layers, title: "Batch processing", copy: "Group requests that can wait and use discounted batch rates where available." },
  { icon: Route, title: "Request routing", copy: "Send routine requests to a cheaper model and reserve more capable models for harder tasks." },
  { icon: Timer, title: "Committed capacity", copy: "Explore whether committing to steady usage could lower your costs." },
];

export function ProductSections() {
  return (
    <>
      <section id="how-it-works" className="section shell" aria-labelledby="workflow-title">
        <p className="eyebrow">How it works</p>
        <h2 id="workflow-title" className="section-title">From workload to savings</h2>
        <p className="section-intro">Here’s how the planned calculator will turn your usage into a cost estimate.</p>
        <ol className="step-grid">
          {steps.map(({ icon: Icon, title, copy }) => (
            <li className="info-card" key={title}>
              <span className="icon-tile"><Icon size={21} aria-hidden="true" /></span>
              <h3>{title}</h3><p>{copy}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="features" className="section tinted" aria-labelledby="features-title">
        <div className="shell">
          <p className="eyebrow">Optimisation strategies</p>
          <h2 id="features-title" className="section-title">Five ways to lower your LLM bill</h2>
          <ul className="feature-grid">
            {features.map(({ icon: Icon, title, copy }) => (
              <li className="info-card" key={title}>
                <span className="icon-tile"><Icon size={21} aria-hidden="true" /></span>
                <h3>{title}</h3><p>{copy}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
