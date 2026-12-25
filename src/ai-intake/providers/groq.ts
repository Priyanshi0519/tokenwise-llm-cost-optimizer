import { z } from "zod";
import { readBoundedJson } from "../http-body";
import { expandExtraction } from "../normalisation";
import { intakeSystemPrompt, intakeUserMessage } from "../prompt";
import type { Extraction } from "../schema";
import { diagnoseSchema, validationFailure, type ValidationDiagnostic } from "../validation-diagnostics";
import { normaliseProviderWire, wireSchema } from "../wire";

export const GROQ_MODEL = "openai/gpt-oss-20b";
const endpoint = "https://api.groq.com/openai/v1/chat/completions";
export const MAX_COMPLETION_TOKENS = 2_048;
export const PROVIDER_TIMEOUT_MS = 15_000;
const MAX_PROVIDER_BYTES = 256 * 1024;
const MAX_ERROR_BYTES = 8 * 1024;

export type GroqConfig = { apiKey: string; model: typeof GROQ_MODEL };

export function prepareGroqRequest(model: typeof GROQ_MODEL, description: string) {
  const payload = {
    model,
    messages: [
      { role: "system", content: intakeSystemPrompt },
      { role: "user", content: intakeUserMessage(description) },
    ],
    max_completion_tokens: MAX_COMPLETION_TOKENS,
    reasoning_effort: "low", include_reasoning: false,
    response_format: { type: "json_object" },
  };
  return Object.freeze({
    body: JSON.stringify(payload),
    model: payload.model,
    description,
    descriptionBytes: new TextEncoder().encode(description).byteLength,
    maxCompletionTokens: payload.max_completion_tokens,
  });
}

export type PreparedGroqRequest = ReturnType<typeof prepareGroqRequest>;
// Keep usage untrusted until settlement. Discarding malformed totals here could
// hide an over-bound prompt or reasoning count from the accounting interlock.
const providerId = z.string().regex(/^req_[a-zA-Z0-9]{8,64}$/);
const groqMetadata = z.object({ id: providerId.optional().catch(undefined) }).optional().catch(undefined);
const envelopeSchema = z.object({ usage: z.unknown().optional(), choices: z.unknown().optional(), x_groq: groqMetadata });
const choicesSchema = z.object({ choices: z.array(z.unknown()).min(1) });
const metadataSchema = z.object({
  finish_reason: z.string().optional(),
  message: z.object({ refusal: z.unknown().optional() }).nullish().catch(undefined),
});
const choiceSchema = z.object({
  finish_reason: z.string(),
  message: z.object({ content: z.string().trim().min(1) }),
});

type Failure = "authentication" | "rate_limited" | "network" | "timeout" | "provider_error" |
  "invalid_json" | "missing_content" | "truncated" | "refusal" | "invalid_output" | "too_many_workloads";
type ProviderResponse = { providerStatus: number; providerRequestId?: string };
type ProviderFailure = {
  stage: "transport" | "provider_http" | "response_parse" | "output_validation";
  category: Failure | "invalid_request" | "invalid_schema" | "unsupported_parameter" | "provider_server_failure" | "provider_output_validation";
  providerErrorCode?: string;
  providerErrorType?: string;
  rejectedParameter?: string;
  schemaConstraint?: string;
  transportCode?: string;
  validation?: ValidationDiagnostic;
};
export type ProviderResult = ({ usage: unknown; response?: ProviderResponse } & (
  { kind: "success"; extraction: Extraction } |
  { kind: Failure; retryAfter?: number; failure?: ProviderFailure }
));

// Provider-controlled strings can contain echoed request data. Only allow
// fixed error identifiers, and accept bounded opaque IDs from response headers.
const errorIdentifier = z.enum([
  "invalid_request_error", "invalid_api_key", "authentication_error", "permission_denied", "model_not_found",
  "invalid_json_schema", "invalid_schema", "unsupported_parameter", "unsupported_value",
  "json_validate_failed", "rate_limit_exceeded", "rate_limit_error", "server_error", "internal_server_error",
  "service_unavailable",
]);
const errorEnvelope = z.object({
  error: z.object({
    code: z.unknown().optional(), type: z.unknown().optional(),
    message: z.unknown().optional(), param: z.unknown().optional(),
  }).optional().catch(undefined),
  x_groq: groqMetadata,
});
const requestParameters = ["response_format", "reasoning_effort", "include_reasoning", "reasoning_format",
  "max_completion_tokens", "model", "messages"] as const;
const schemaConstraints = ["additionalProperties", "required", "anyOf", "type", "items"] as const;
const transportError = z.object({ cause: z.object({ code: z.enum([
  "EACCES", "EAI_AGAIN", "ENOTFOUND", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "CERT_HAS_EXPIRED",
]) }) });

async function httpFailure(response: Response, kind: Failure, received: ProviderResponse): Promise<ProviderFailure> {
  const envelope = errorEnvelope.safeParse(await readBoundedJson(response, MAX_ERROR_BYTES).catch(() => null)).data;
  received.providerRequestId ??= envelope?.x_groq?.id;
  const error = envelope?.error;
  const providerErrorCode = errorIdentifier.safeParse(error?.code).data;
  const providerErrorType = errorIdentifier.safeParse(error?.type).data;
  // Some Groq errors supply only a type and message. Use narrow signals to
  // classify rejections, without returning or logging any part of the message.
  const message = typeof error?.message === "string" ? error.message : "";
  const identifiers = [providerErrorCode, providerErrorType];
  let category: ProviderFailure["category"] = kind;
  if (response.status >= 500) category = "provider_server_failure";
  else if (kind === "provider_error" && response.status >= 400) {
    if (identifiers.includes("json_validate_failed")) {
      category = "provider_output_validation";
    } else if (identifiers.some(code => code === "invalid_json_schema" || code === "invalid_schema") ||
        /^(?:invalid (?:json )?schema\b|(?:the )?(?:provided )?(?:json )?schema is invalid\b)/i.test(message)) {
      category = "invalid_schema";
    } else if (identifiers.some(code => code === "unsupported_parameter" || code === "unsupported_value") ||
        /^(?:unsupported (?:parameter|value)\b|(?:the )?(?:parameter )?['`"]?[\w.]+['`"]? is not supported\b)/i.test(message)) {
      category = "unsupported_parameter";
    } else {
      category = "invalid_request";
    }
  }
  const rejectedParameter = z.enum(requestParameters).safeParse(error?.param).data ??
    (category === "unsupported_parameter" ? requestParameters.find(name => new RegExp(`\\b${name}\\b`).test(message)) : undefined);
  const schemaConstraint = category === "invalid_schema" ?
    schemaConstraints.find(keyword => new RegExp(`\\b${keyword}\\b`).test(message)) : undefined;
  return { stage: "provider_http", category, providerErrorCode, providerErrorType, rejectedParameter, schemaConstraint };
}

function retryAfterSeconds(value: string | null) {
  if (value === null) return undefined;
  let seconds: number;
  if (/^\d+$/.test(value)) {
    seconds = Number(value);
  } else {
    const date = new Date(value);
    if (date.toUTCString() !== value) return undefined;
    seconds = Math.max(0, Math.ceil((date.getTime() - Date.now()) / 1000));
  }
  return Number.isSafeInteger(seconds) && seconds <= 86400 ? seconds : undefined;
}

export async function extractWithGroq(config: GroqConfig, request: PreparedGroqRequest, signal: AbortSignal,
  fetcher: typeof fetch = fetch, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<ProviderResult> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const combined = AbortSignal.any([signal, timeout.signal]);
  let usage: unknown = null;
  let received: ProviderResponse | undefined;
  const fail = (kind: Failure, stage: ProviderFailure["stage"],
    details?: Pick<ProviderFailure, "transportCode" | "validation">): ProviderResult =>
    ({ kind, usage, response: received, failure: { stage, category: kind, ...details } });
  try {
    const response = await fetcher(endpoint, {
      method: "POST", cache: "no-store", redirect: "error", signal: combined,
      headers: { "Authorization": `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: request.body,
    });
    const id = [response.headers.get("x-request-id"), response.headers.get("x-groq-request-id")]
      .find(value => providerId.safeParse(value).success);
    received = { providerStatus: response.status, providerRequestId: id ?? undefined };
    if (!response.ok) {
      const kind = response.status === 429 ? "rate_limited" :
        response.status === 401 || response.status === 403 ? "authentication" : "provider_error";
      const retryAfter = kind === "rate_limited" ? retryAfterSeconds(response.headers.get("retry-after")) : undefined;
      return { kind, usage, response: received, retryAfter, failure: await httpFailure(response, kind, received) };
    }

    let body: unknown;
    try {
      body = await readBoundedJson(response, MAX_PROVIDER_BYTES);
    } catch (error) {
      if (combined.aborted) throw error;
      return fail("invalid_json", "response_parse", {
        validation: validationFailure("provider_body", error instanceof SyntaxError ? "json_parse_failure" : "other_contract_violation"),
      });
    }
    const envelope = envelopeSchema.safeParse(body);
    if (!envelope.success) return fail("missing_content", "response_parse", {
      validation: diagnoseSchema("provider_body", envelope.error, body),
    });
    received.providerRequestId ??= envelope.data.x_groq?.id;
    usage = envelope.data.usage ?? null;
    const choices = choicesSchema.safeParse(envelope.data);
    if (!choices.success) return fail("missing_content", "response_parse", {
      validation: diagnoseSchema("provider_body", choices.error, envelope.data),
    });
    const [choice] = choices.data.choices;
    const metadata = metadataSchema.safeParse(choice).data;
    if (metadata?.finish_reason === "length") return fail("truncated", "output_validation", {
      validation: validationFailure("completion", "truncated_response", ["finish_reason"]),
    });
    if (metadata?.message?.refusal || metadata?.finish_reason === "content_filter") return fail("refusal", "output_validation");
    const parsed = choiceSchema.safeParse(choice);
    if (!parsed.success) return fail("missing_content", "response_parse", {
      validation: diagnoseSchema("completion", parsed.error, choice),
    });
    if (parsed.data.finish_reason !== "stop") return fail("invalid_output", "output_validation", {
      validation: validationFailure("completion", "other_contract_violation", ["finish_reason"]),
    });
    let content: unknown;
    try {
      content = JSON.parse(parsed.data.message.content);
    } catch {
      return fail("invalid_json", "response_parse", {
        validation: validationFailure("completion", "json_parse_failure", ["message", "content"]),
      });
    }
    const wire = wireSchema.safeParse(normaliseProviderWire(content, request.description));
    if (!wire.success) {
      const oversized = wire.error.issues.some(issue => issue.code === "too_big" && issue.path[0] === "workloads" && issue.path.length === 1);
      return fail(oversized ? "too_many_workloads" : "invalid_output", "output_validation", {
        validation: diagnoseSchema("wire", wire.error, content),
      });
    }
    if (wire.data.overflow) return fail("too_many_workloads", "output_validation", {
      validation: validationFailure("wire", "other_contract_violation", ["overflow"]),
    });
    const extraction = expandExtraction(wire.data);
    return extraction.ok ? { kind: "success", extraction: extraction.data, usage, response: received } :
      fail("invalid_output", "output_validation", { validation: extraction.validation });
  } catch (error) {
    return fail(timeout.signal.aborted ? "timeout" : "network", "transport", {
      transportCode: transportError.safeParse(error).data?.cause.code,
    });
  } finally {
    clearTimeout(timer);
  }
}
