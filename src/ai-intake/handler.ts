import { intakeMessages, MAX_REQUEST_BYTES, type IntakeErrorCode } from "./contract";
import { BodyTooLarge, readBoundedJson } from "./http-body";
import { normaliseExtraction } from "./normalisation";
import { GROQ_MODEL, MAX_COMPLETION_TOKENS, type GroqConfig, type ProviderResult } from "./providers/groq";
import { extractionSchema, requestSchema } from "./schema";
import type { IntakeSecurity } from "./security";

export function readGroqConfig(env: Record<string, string | undefined>) {
  if (env.AI_INTAKE_ENABLED !== "true") return { kind: "disabled" } as const;
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey || env.GROQ_MODEL !== GROQ_MODEL) return { kind: "unconfigured" } as const;
  return { kind: "configured", config: { apiKey, model: GROQ_MODEL } } as const;
}

interface Dependencies {
  configuration: () => ReturnType<typeof readGroqConfig>;
  security: () => IntakeSecurity | null;
  extract: (config: GroqConfig, description: string, signal: AbortSignal) => Promise<ProviderResult>;
}

const statuses = {
  invalid_input: 400, feature_disabled: 503, security_unavailable: 503, no_workloads_found: 422,
  invalid_extraction: 422, provider_unavailable: 503, rate_limited: 429, timeout: 504, internal_error: 500,
} satisfies Record<IntakeErrorCode, number>;

function failure(code: IntakeErrorCode, status = statuses[code], headers?: Record<string, string>) {
  return Response.json({ ok: false, error: { code, message: intakeMessages[code] } }, {
    status, headers: { "Cache-Control": "no-store", ...headers },
  });
}

export function createIntakeHandler(deps: Dependencies) {
  return async function handle(request: Request) {
    if (request.method !== "POST") return failure("invalid_input", 405, { Allow: "POST" });
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return failure("invalid_input", 415);
    }
    let input: unknown;
    try {
      input = await readBoundedJson(request, MAX_REQUEST_BYTES);
    } catch (error) {
      return failure("invalid_input", error instanceof BodyTooLarge ? 413 : 400);
    }
    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) return failure("invalid_input");
    const { description } = parsed.data;

    try {
      const configuration = deps.configuration();
      if (configuration.kind === "disabled") return failure("feature_disabled");
      if (configuration.kind === "unconfigured") return failure("provider_unavailable");
      const security = deps.security();
      if (!security) return failure("security_unavailable");
      const reservation = await security.reserve(request, {
        model: configuration.config.model, descriptionBytes: new TextEncoder().encode(description).byteLength,
        maxCompletionTokens: MAX_COMPLETION_TOKENS,
      }).catch(() => null);
      if (!reservation) return failure("security_unavailable");
      if (reservation.kind !== "reserved") return failure(reservation.kind);

      let provider: ProviderResult | undefined;
      try {
        if (!request.signal.aborted) provider = await deps.extract(configuration.config, description, request.signal);
      } finally {
        await reservation.reconcile(provider?.usage ?? null);
      }
      if (!provider) return failure("provider_unavailable");
      switch (provider.kind) {
        case "rate_limited": case "timeout": return failure(provider.kind);
        case "authentication": case "network": case "provider_error": return failure("provider_unavailable");
        case "success": break;
        default: return failure("invalid_extraction");
      }

      const extraction = extractionSchema.safeParse(provider.extraction).data;
      if (!extraction) return failure("invalid_extraction");
      if (!extraction.workloads.length) return failure("no_workloads_found");
      const draft = normaliseExtraction(extraction, description);
      if (!draft) return failure("invalid_extraction");
      return Response.json({ ok: true, draft }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return failure("internal_error");
    }
  };
}
