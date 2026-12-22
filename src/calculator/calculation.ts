import { classifySavings, optimisePortfolio, type PortfolioOptimisationResult } from "../optimisation";
import type { CalculatorDraft } from "./draft";
import type { CalculatorSubmission } from "./validation";

export function calculatePortfolio(submission: CalculatorSubmission): Calculation {
  const result = optimisePortfolio(submission.workloads, submission.preferences);
  return { result, classification: classifySavings(result) };
}

export type Calculation = { result: PortfolioOptimisationResult; classification: ReturnType<typeof classifySavings> };
export type CompletedCalculation = { source: CalculatorDraft; calculation: Calculation };
export type WorkerReply = { calculation: Calculation } | { error: string };
export const calculationFailure = "Calculation couldn’t finish. Try again or return to your workloads.";

export function resultForDraft(completed: CompletedCalculation | null, draft: CalculatorDraft) {
  return completed?.source === draft ? completed.calculation : null;
}
