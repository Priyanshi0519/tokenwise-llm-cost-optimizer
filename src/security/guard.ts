import { randomUUID } from "node:crypto";
import { z } from "zod";
import { GROQ_MODEL, MAX_COMPLETION_TOKENS } from "../ai-intake/providers/groq";
import { MAX_REQUEST_BYTES } from "../ai-intake/contract";
import { accountUsage, worstCase, type Settlement } from "./budget";
import { clientKey } from "./client-identity";
import type { SecurityConfig } from "./config";
import { redisTimeoutMs, type RedisEval } from "./redis";
import { admissionScript, ingressScript, settlementScript } from "./scripts";

type Limit = "rate_limited" | "request_quota" | "token_quota" | "budget_exhausted";
export type Denial = { kind: Limit | "security_unavailable"; retryAfter?: number };
export interface IntakeSecurity {
  ingress(request: Request): Promise<Denial | null>;
  reserve(request: Request, limits: { model: typeof GROQ_MODEL; descriptionBytes: number; maxCompletionTokens: number }):
    Promise<Denial | { kind: "reserved"; reconcile(usage: unknown): Promise<void>; cancel(): Promise<void> }>;
}

type Event = Limit | "security_unavailable" | "admitted" | "timeout" | Settlement["state"];
export function securityEvent(event: Event, id?: string, micros?: number) {
  console.info(JSON.stringify({ event, id, micros, timestamp: new Date().toISOString() }));
}

const denied = z.tuple([z.enum(["request_quota", "token_quota", "budget_exhausted"]), z.int().min(0).max(86400)]);
const ingress = z.union([z.tuple([z.literal("allowed"), z.literal(0)]),
  z.tuple([z.literal("rate_limited"), z.int().min(1).max(60)])]);

export function createGuard(config: SecurityConfig, run: RedisEval): IntakeSecurity {
  const prefix = "tokenwise:{ai-intake}:";
  const keys = [prefix + "ledger", prefix + "halt"];
  const { budget, daily, rpm, tpm, tpd, input, output } = config.limits;

  return {
    async ingress(request) {
      const key = clientKey(request.headers, config);
      if (!key) return { kind: "security_unavailable" };
      const [kind, retryAfter] = ingress.parse(await run(ingressScript, [prefix + "ip:" + key], [config.perIp]));
      return kind === "allowed" ? null : { kind, retryAfter };
    },

    async reserve(request, limits) {
      if (request.signal.aborted || limits.model !== GROQ_MODEL || limits.maxCompletionTokens !== MAX_COMPLETION_TOKENS ||
          limits.descriptionBytes < 1 || limits.descriptionBytes > MAX_REQUEST_BYTES) return { kind: "security_unavailable" };
      const id = randomUUID();
      const { tokens, micros } = worstCase;
      const started = performance.now();
      const result = await run(admissionScript, keys, [
        id, tokens, micros, budget, daily, rpm, tpm, tpd, input, output, MAX_COMPLETION_TOKENS,
      ]);
      const rejection = denied.safeParse(result).data;
      if (rejection) return { kind: rejection[0], retryAfter: rejection[1] };
      if (performance.now() - started >= redisTimeoutMs ||
          !z.tuple([z.literal("reserved"), z.literal(id), z.literal(tokens), z.literal(micros)]).safeParse(result).success) {
        return { kind: "security_unavailable" };
      }
      securityEvent("admitted", id, micros);

      async function settle(charge: Settlement) {
        const { state, tokens, micros, discrepancy } = charge;
        if (state === "violation") {
          // Only the allowlisted numeric counts survive accountUsage. Preserve
          // evidence in the server log even if the interlock write fails.
          console.error(JSON.stringify({ event: "reservation_invariant_violation", id, discrepancy,
            timestamp: new Date().toISOString() }));
        }
        const result = await run(settlementScript, keys, [id, state, tokens, micros, discrepancy ?? ""]);
        const expected = state === "violation" ? "blocked" : state;
        if (!z.tuple([z.literal(expected), z.literal(id)]).safeParse(result).success) {
          throw new Error("Settlement unavailable");
        }
        if (state === "violation") throw new Error("Accounting halted");
        securityEvent(state, id, micros);
      }

      return {
        kind: "reserved",
        reconcile: usage => settle(accountUsage(usage)),
        cancel: () => settle({ state: "cancelled_before_dispatch", tokens: 0, micros: 0 }),
      };
    },
  };
}
