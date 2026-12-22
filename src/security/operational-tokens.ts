import { Buffer } from "node:buffer";
import type { PreparedGroqRequest } from "../ai-intake/providers/groq";

export type OperationalTokenEstimate = {
  estimatedOperationalInputTokens: number;
  estimatedOperationalGeneratedTokens: number;
  estimatedOperationalTotalTokens: number;
  estimationMethod: "weighted-utf8";
  estimationVersion: 1;
};

// Server-side heuristic calibrated against the offline Harmony fixtures. The
// exact wire body includes both messages, their roles, and the complete schema.
// Groq's hosted rendering and quota accounting may differ from this estimate.
export function estimateOperationalTokens(request: PreparedGroqRequest): OperationalTokenEstimate {
  let quarterTokens = 0;
  for (const byte of Buffer.from(request.body, "utf8")) {
    if (byte === 0x5c) quarterTokens += 4; // Charge one token per JSON escape backslash.
    else quarterTokens += byte >= 0x80 ? 2 : 1;
  }
  const estimatedOperationalInputTokens = Math.ceil(quarterTokens * 115 / 400) + 192;
  const estimatedOperationalGeneratedTokens = request.maxCompletionTokens;
  return {
    estimatedOperationalInputTokens,
    estimatedOperationalGeneratedTokens,
    estimatedOperationalTotalTokens: estimatedOperationalInputTokens + estimatedOperationalGeneratedTokens,
    estimationMethod: "weighted-utf8",
    estimationVersion: 1,
  };
}
