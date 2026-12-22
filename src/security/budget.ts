import { z } from "zod";
import { GROQ_MODEL, MAX_COMPLETION_TOKENS } from "../ai-intake/providers/groq";
import { getModelByKey, getModelEligibility } from "../catalogue/models";

// Groq synchronous standard prices checked 2026-12-22. See ARCHITECTURE.md.
// Integer nanodollars per token, rounded up once to whole microdollars.
const inputRate = 170;
const outputRate = 360;
const contextTokens = 131_072;

export function verifiedPricing() {
  const key = `groq:${GROQ_MODEL}`;
  const model = getModelByKey(key);
  const band = model?.pricingBands[0];
  return key === "groq:openai/gpt-oss-20b" && getModelEligibility(key).eligible &&
    model?.contextWindowTokens === contextTokens && model.maxOutputTokens === 65_536 &&
    MAX_COMPLETION_TOKENS === 2_048 && model.pricingBands.length === 1 &&
    band?.condition.kind === "unconditional" && band.standard.input.value === inputRate / 1000 &&
    band.standard.output.value === outputRate / 1000;
}

export function costMicros(prompt: number, completion: number) {
  return Math.ceil((prompt * inputRate + completion * outputRate) / 1000);
}

// The input-only maximum and the most expensive joint allocation differ.
// Generation shares the context window and costs more per token.
export const monetaryBounds = Object.freeze({
  maximumBillableInputTokens: contextTokens,
  maximumBillableGeneratedTokens: MAX_COMPLETION_TOKENS,
  maximumBillableTotalTokens: contextTokens,
  monetaryReservationMicros: costMicros(contextTokens - MAX_COMPLETION_TOKENS, MAX_COMPLETION_TOKENS),
});

const count = z.int().nonnegative();
const usageSchema = z.object({
  prompt_tokens: count,
  completion_tokens: count,
  total_tokens: count.optional(),
  completion_tokens_details: z.object({ reasoning_tokens: count.optional() }).optional(),
  reasoning_tokens: count.optional(),
});

export type Settlement = {
  state: "reconciled" | "retained" | "cancelled_before_dispatch" | "violation";
  operationalInputTokens: number;
  operationalGeneratedTokens: number;
  operationalTotalTokens: number;
  monetaryMicros: number;
  discrepancy?: string;
};

// Unknown usage consumes the full joint context and each separate ceiling.
// The individual ceilings can never both be reached in the same request.
const uncertainUsage = {
  operationalInputTokens: monetaryBounds.maximumBillableInputTokens,
  operationalGeneratedTokens: monetaryBounds.maximumBillableGeneratedTokens,
  operationalTotalTokens: monetaryBounds.maximumBillableTotalTokens,
  monetaryMicros: monetaryBounds.monetaryReservationMicros,
};

// Check individual reported bounds even when another field invalidates the sum.
const reported = z.number().optional().catch(undefined);
const reportedCounts = z.object({
  prompt_tokens: reported,
  completion_tokens: reported,
  total_tokens: reported,
  completion_tokens_details: z.object({ reasoning_tokens: reported }).optional().catch(undefined),
  reasoning_tokens: reported,
});

export function accountUsage(raw: unknown): Settlement {
  const fields = reportedCounts.safeParse(raw).data;
  if (fields) {
    const { prompt_tokens: input = 0, completion_tokens: output = 0, total_tokens: total = 0,
      completion_tokens_details: details, reasoning_tokens: reasoning = 0 } = fields;
    if (input > contextTokens || output > MAX_COMPLETION_TOKENS || input + output > contextTokens ||
        total > contextTokens || Math.max(reasoning, details?.reasoning_tokens ?? 0) > MAX_COMPLETION_TOKENS) {
      return { state: "violation", ...uncertainUsage, discrepancy: JSON.stringify(fields) };
    }
  }
  const usage = usageSchema.safeParse(raw).data;
  if (usage) {
    const { prompt_tokens: input, completion_tokens: output, total_tokens: total,
      completion_tokens_details: details, reasoning_tokens: reasoning } = usage;
    const nested = details?.reasoning_tokens;
    if (input > 0 && (total === undefined || total === input + output) &&
        (reasoning ?? 0) <= output && (nested ?? 0) <= output &&
        (nested === undefined || reasoning === undefined || nested === reasoning)) {
      const monetaryMicros = costMicros(input, output);
      if (monetaryMicros > monetaryBounds.monetaryReservationMicros) {
        return { state: "violation", ...uncertainUsage, discrepancy: JSON.stringify({ ...fields, monetaryMicros }) };
      }
      return { state: "reconciled", operationalInputTokens: input, operationalGeneratedTokens: output,
        operationalTotalTokens: input + output, monetaryMicros };
    }
  }
  return { state: "retained", ...uncertainUsage };
}
