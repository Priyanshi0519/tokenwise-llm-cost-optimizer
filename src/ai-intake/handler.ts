import { intakeMessages, MAX_REQUEST_BYTES, type IntakeErrorCode } from "./contract";
import { BodyTooLarge, readBoundedJson } from "./http-body";
import { normaliseExtractionResult } from "./normalisation";
import { GROQ_MODEL, prepareGroqRequest, type GroqConfig, type PreparedGroqRequest, type ProviderResult } from "./providers/groq";
import { extractionSchema, requestSchema } from "./schema";
import type { IntakeSecurity } from "./security";
import { diagnoseSchema, type ValidationDiagnostic } from "./validation-diagnostics";
import { securityEvent, SettlementUnavailable, type Denial } from "../security/guard";

export function readGroqConfig(env: Record<string, string | undefined>) {
  if (env.AI_INTAKE_ENABLED !== "true") return { kind: "disabled" } as const;
  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey || !/^[!-~]+$/.test(apiKey) || env.GROQ_MODEL !== GROQ_MODEL) return { kind: "unconfigured" } as const;
  return { kind: "configured", config: { apiKey, model: GROQ_MODEL } } as const;
}

interface Dependencies {
  configuration: () => ReturnType<typeof readGroqConfig>;
  security: () => IntakeSecurity | null;
  extract: (config: GroqConfig, request: PreparedGroqRequest, signal: AbortSignal) => Promise<ProviderResult>;
}

const statuses = {
  invalid_input: 400, feature_disabled: 503, security_unavailable: 503, no_workloads_found: 422,
  invalid_extraction: 422, provider_unavailable: 503, provider_request_rejected: 502, rate_limited: 429, timeout: 504, internal_error: 500,
  too_many_workloads: 422, truncated_extraction: 422,
  request_quota: 429, token_quota: 429, description_too_large: 429, budget_exhausted: 429, provider_quota: 429,
} satisfies Record<IntakeErrorCode, number>;

function failure(code: IntakeErrorCode, status = statuses[code], headers?: Record<string, string>) {
  return Response.json({ ok: false, error: { code, message: intakeMessages[code] } }, {
    status, headers: { "Cache-Control": "no-store", ...headers },
  });
}

export function createIntakeHandler(deps: Dependencies) {
  return async function handle(request: Request) {
    if (request.method !== "POST") return failure("invalid_input", 405, { Allow: "POST" });
    const configuration = deps.configuration();
    if (configuration.kind === "disabled") return failure("feature_disabled");
    if (configuration.kind === "unconfigured") return failure("provider_unavailable");

    const reject = ({ kind, retryAfter }: Denial) => {
      securityEvent(kind);
      return failure(kind, statuses[kind], retryAfter ? { "Retry-After": String(retryAfter) } : undefined);
    };
    const unavailable = () => reject({ kind: "security_unavailable" });
    let security: IntakeSecurity;
    try {
      const guard = deps.security();
      if (!guard) return unavailable();
      security = guard;
      const denied = await security.ingress(request);
      if (denied) return reject(denied);
    } catch {
      return unavailable();
    }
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
      const providerRequest = prepareGroqRequest(configuration.config.model, description);
      const reservation = await security.reserve(request, providerRequest).catch(() => null);
      if (!reservation) return unavailable();
      if (reservation.kind !== "reserved") return reject(reservation);

      const reservationId = reservation.id;
      let provider: ProviderResult | undefined;
      function diagnose(stage: string, category: string, options?: { beforeDispatch?: boolean; validation?: ValidationDiagnostic }) {
        const details = provider && "failure" in provider ? provider.failure : undefined;
        console.warn(JSON.stringify({
          event: "ai_intake_diagnostic", id: reservationId, timestamp: new Date().toISOString(),
          stage, category, providerStatus: provider?.response?.providerStatus,
          providerRequestId: provider?.response?.providerRequestId,
          providerErrorCode: details?.providerErrorCode, providerErrorType: details?.providerErrorType,
          rejectedParameter: details?.rejectedParameter, schemaConstraint: details?.schemaConstraint,
          transportCode: details?.transportCode,
          validation: options?.validation,
          dispatched: options?.beforeDispatch ? false : provider?.response ? true : null,
          usageAvailable: provider?.usage != null,
        }));
      }
      if (request.signal.aborted) {
        diagnose("pre_dispatch", "request_cancelled", { beforeDispatch: true });
        try { await reservation.cancel(); } catch {
          diagnose("settlement", "redis_settlement_failure", { beforeDispatch: true });
          return unavailable();
        }
        return failure("provider_unavailable");
      }

      try {
        provider = await deps.extract(configuration.config, providerRequest, request.signal);
      } catch {
        // Dispatch may have happened even if the adapter throws.
        diagnose("transport", "adapter_failure");
      }
      if (provider && provider.kind !== "success") {
        diagnose(provider.failure?.stage ?? "provider_response", provider.failure?.category ?? provider.kind, {
          validation: provider.failure?.validation,
        });
      }
      try {
        const state = await reservation.reconcile(provider?.usage ?? null);
        if (state === "retained" && (provider?.kind === "success" || provider?.usage != null)) {
          diagnose("usage_parse", provider.usage == null ? "missing_usage" : "invalid_usage");
        }
      } catch (error) {
        if (error instanceof SettlementUnavailable) diagnose("settlement", "redis_settlement_failure");
        return unavailable();
      }
      if (!provider) return failure("internal_error");
      switch (provider.kind) {
        case "rate_limited": return failure("provider_quota", 429,
          provider.retryAfter !== undefined ? { "Retry-After": String(provider.retryAfter) } : undefined);
        case "timeout": securityEvent("timeout"); return failure("timeout");
        case "too_many_workloads": return failure("too_many_workloads");
        case "truncated": return failure("truncated_extraction");
        case "provider_error": return failure(provider.response?.providerStatus === 400 ? "provider_request_rejected" : "provider_unavailable");
        case "authentication": case "network": return failure("provider_unavailable");
        case "success": break;
        default: return failure("invalid_extraction");
      }

      const invalidOutput = (validation: ValidationDiagnostic) => {
        diagnose("output_validation", "invalid_output", { validation });
        return failure("invalid_extraction");
      };
      const extraction = extractionSchema.safeParse(provider.extraction);
      if (!extraction.success) return invalidOutput(diagnoseSchema("extraction", extraction.error, provider.extraction));
      if (!extraction.data.workloads.length) return failure("no_workloads_found");
      const draft = normaliseExtractionResult(extraction.data, description);
      if (!draft.ok) return invalidOutput(draft.validation);
      return Response.json({ ok: true, draft: draft.data }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return failure("internal_error");
    }
  };
}
