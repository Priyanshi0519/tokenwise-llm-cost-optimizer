import type { QualityRequirement } from "../catalogue/quality";
import type { TaskType } from "../catalogue/schemas";
import type { OperationalStrategy } from "../optimisation";

export const tasks: Record<TaskType, string> = {
  chat: "Chat",
  classification_extraction: "Classification / extraction",
  summarisation: "Summarisation",
  code_generation: "Code generation",
  rag_qa: "RAG / Q&A",
  agentic_multi_step: "Agentic / multi-step",
};

export const qualities: Record<QualityRequirement, { label: string; description: string }> = {
  must_stay_frontier: { label: "Must stay frontier", description: "Compare only models rated Frontier for this task." },
  good_enough_is_fine: { label: "Good enough is fine", description: "Compare models rated Standard or higher for this task." },
  cheapest_that_works: { label: "Cheapest that works", description: "Include models rated Basic or higher. Test quality on your own requests." },
};

export const strategies: Record<OperationalStrategy, string> = {
  modelSwitch: "Model switching", caching: "Prompt caching", batching: "Batch processing", routing: "Request routing",
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 8 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("en-US");

export function usd(value: number) {
  if (!Number.isFinite(value)) return "Unavailable";
  if (value > 0 && value < 0.01) return "<$0.01";
  if (value < 0 && value > -0.01) return "−<$0.01";
  return money.format(value === 0 ? 0 : value);
}

export const price = (value: number | null) => value === null || !Number.isFinite(value) ? "Unverified" : rate.format(value);
export const percentage = (value: number | null) => value === null || !Number.isFinite(value) ? "Unavailable" : percent.format(value / 100);
export const count = (value: number | bigint) => integer.format(value);
