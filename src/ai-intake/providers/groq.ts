import { z } from "zod";
import { readBoundedJson } from "../http-body";
import { intakeSystemPrompt, intakeUserMessage } from "../prompt";
import { extractionJsonSchema, extractionSchema, type Extraction } from "../schema";

export const GROQ_MODEL = "openai/gpt-oss-20b";
const endpoint = "https://api.groq.com/openai/v1/chat/completions";
export const MAX_COMPLETION_TOKENS = 6_144;
export const PROVIDER_TIMEOUT_MS = 15_000;
const MAX_PROVIDER_BYTES = 256 * 1024;

export type GroqConfig = { apiKey: string; model: typeof GROQ_MODEL };
// Keep usage untrusted until settlement. Discarding malformed totals here could
// hide an over-bound prompt or reasoning count from the accounting interlock.
const envelopeSchema = z.object({ usage: z.unknown().optional(), choices: z.unknown().optional() });
const metadataSchema = z.object({ finish_reason: z.string().optional(), message: z.object({ refusal: z.unknown().optional() }).nullish() });
const choiceSchema = z.object({
  finish_reason: z.string(),
  message: z.object({ content: z.string().trim().min(1) }),
});

type Failure = "authentication" | "rate_limited" | "network" | "timeout" | "provider_error" |
  "invalid_json" | "missing_content" | "truncated" | "refusal" | "invalid_output";
export type ProviderResult = { kind: "success"; extraction: Extraction; usage: unknown } |
  { kind: Failure; usage: unknown; retryAfter?: number };

export async function extractWithGroq(config: GroqConfig, description: string, signal: AbortSignal,
  fetcher: typeof fetch = fetch, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<ProviderResult> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const combined = AbortSignal.any([signal, timeout.signal]);
  let usage: unknown = null;
  try {
    const response = await fetcher(endpoint, {
      method: "POST", cache: "no-store", redirect: "error", signal: combined,
      headers: { "Authorization": `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: intakeSystemPrompt },
          { role: "user", content: intakeUserMessage(description) },
        ],
        max_completion_tokens: MAX_COMPLETION_TOKENS,
        reasoning_effort: "low", include_reasoning: false,
        response_format: { type: "json_schema", json_schema: { name: "tokenwise_workload_intake", strict: true, schema: extractionJsonSchema } },
      }),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 429) {
        const seconds = Number(response.headers.get("retry-after"));
        return { kind: "rate_limited", usage,
          retryAfter: Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86400 ? seconds : undefined };
      }
      if (response.status === 401 || response.status === 403) return { kind: "authentication", usage };
      return { kind: "provider_error", usage };
    }

    let body: unknown;
    try {
      body = await readBoundedJson(response, MAX_PROVIDER_BYTES);
    } catch (error) {
      if (combined.aborted) throw error;
      return { kind: "invalid_json", usage };
    }
    const envelope = envelopeSchema.safeParse(body).data;
    usage = envelope?.usage ?? null;
    const choice: unknown = Array.isArray(envelope?.choices) ? envelope.choices[0] : null;
    const metadata = metadataSchema.safeParse(choice).data;
    if (metadata?.finish_reason === "length") return { kind: "truncated", usage };
    if (metadata?.message?.refusal || metadata?.finish_reason === "content_filter") return { kind: "refusal", usage };
    const parsed = choiceSchema.safeParse(choice).data;
    if (!parsed) return { kind: "missing_content", usage };
    if (parsed.finish_reason !== "stop") return { kind: "invalid_output", usage };
    let content: unknown;
    try {
      content = JSON.parse(parsed.message.content);
    } catch {
      return { kind: "invalid_json", usage };
    }
    const extraction = extractionSchema.safeParse(content).data;
    return extraction ? { kind: "success", extraction, usage } : { kind: "invalid_output", usage };
  } catch {
    return { kind: timeout.signal.aborted ? "timeout" : "network", usage };
  } finally {
    clearTimeout(timer);
  }
}
