import { calculatePortfolio, calculationFailure, type WorkerReply } from "./calculation";
import type { CalculatorSubmission } from "./validation";

self.addEventListener("message", (event: MessageEvent<CalculatorSubmission>) => {
  let reply: WorkerReply;
  try {
    reply = { calculation: calculatePortfolio(event.data) };
  } catch {
    reply = { error: calculationFailure };
  }
  self.postMessage(reply);
});
