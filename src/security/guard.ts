import { randomUUID } from "node:crypto";
import { z } from "zod";
import { GROQ_MODEL, MAX_COMPLETION_TOKENS, type PreparedGroqRequest } from "../ai-intake/providers/groq";
import { MAX_REQUEST_BYTES } from "../ai-intake/contract";
import { accountUsage, monetaryBounds, type Settlement } from "./budget";
import { clientKey } from "./client-identity";
import type { SecurityConfig } from "./config";
import { estimateOperationalTokens } from "./operational-tokens";
import { redisTimeoutMs, type RedisEval } from "./redis";
import { admissionScript, ingressScript, settlementScript } from "./scripts";

type Limit = "rate_limited" | "request_quota" | "token_quota" | "description_too_large" | "budget_exhausted";
export type Denial = { kind: Limit | "security_unavailable"; retryAfter?: number };
export interface IntakeSecurity {
  ingress(request: Request): Promise<Denial | null>;
  reserve(request: Request, prepared: PreparedGroqRequest):
    Promise<Denial | { kind: "reserved"; id: string; reconcile(usage: unknown): Promise<Settlement["state"]>; cancel(): Promise<void> }>;
}

export class SettlementUnavailable extends Error {}

type Event = Limit | "security_unavailable" | "admitted" | "timeout" | Settlement["state"];
export function securityEvent(event: Event, id?: string, micros?: number) {
  console.info(JSON.stringify({ event, id, micros, timestamp: new Date().toISOString() }));
}

const denied = z.tuple([
  z.enum(["rate_limited", "request_quota", "budget_exhausted"]),
  z.int().min(0).max(86400),
]);
const tokenDenied = z.tuple([
  z.enum(["token_quota", "description_too_large"]), z.int().min(0).max(86400),
  z.enum(["combined_minute", "combined_daily", "input_minute", "output_minute"]),
  z.int().nonnegative(), z.int().nonnegative(), z.int().positive(),
]);
const ingress = z.union([z.tuple([z.literal("allowed"), z.int().nonnegative()]),
  z.tuple([z.literal("rate_limited"), z.int().min(1).max(60)])]);

export function createGuard(config: SecurityConfig, run: RedisEval): IntakeSecurity {
  const prefix = "tokenwise:{ai-intake}:";
  const keys = [prefix + "ledger", prefix + "halt"];
  const { budget, daily, rpm, tpm, tpd, input, output } = config.limits;
  const ingressReceipts = new WeakMap<Request, { key: string; minute: number }>();

  return {
    async ingress(request) {
      const identity = clientKey(request.headers, config);
      if (!identity) return { kind: "security_unavailable" };
      const key = prefix + "ip:" + identity;
      const [kind, value] = ingress.parse(await run(ingressScript, [key], [config.perIp]));
      if (kind === "rate_limited") return { kind, retryAfter: value };
      ingressReceipts.set(request, { key, minute: value });
      return null;
    },

    async reserve(request, prepared) {
      const receipt = ingressReceipts.get(request);
      ingressReceipts.delete(request);
      if (!receipt || request.signal.aborted || prepared.model !== GROQ_MODEL || prepared.maxCompletionTokens !== MAX_COMPLETION_TOKENS ||
          prepared.descriptionBytes < 1 || prepared.descriptionBytes > MAX_REQUEST_BYTES) return { kind: "security_unavailable" };
      const id = randomUUID();
      const { monetaryReservationMicros } = monetaryBounds;
      const { estimatedOperationalInputTokens, estimatedOperationalGeneratedTokens, estimatedOperationalTotalTokens } =
        estimateOperationalTokens(prepared);
      const started = performance.now();
      const result = await run(admissionScript, [...keys, receipt.key], [
        id, estimatedOperationalInputTokens, estimatedOperationalGeneratedTokens, estimatedOperationalTotalTokens,
        monetaryReservationMicros, budget, daily, rpm, tpm, tpd, input, output, receipt.minute, config.perIp,
      ]);
      const rejection = denied.safeParse(result).data;
      if (rejection) return { kind: rejection[0], retryAfter: rejection[1] };
      const tokenRejection = tokenDenied.safeParse(result).data;
      if (tokenRejection) {
        const [kind, retryAfter, dimension, usedTokens, estimatedTokens, limitTokens] = tokenRejection;
        console.info(JSON.stringify({
          event: "token_quota_detail", kind, dimension, usedTokens, estimatedTokens, limitTokens, retryAfter,
          timestamp: new Date().toISOString(),
        }));
        return { kind, retryAfter };
      }
      const admitted = z.tuple([z.literal("reserved"), z.literal(id), z.literal(estimatedOperationalInputTokens),
        z.literal(estimatedOperationalGeneratedTokens), z.literal(estimatedOperationalTotalTokens), z.literal(monetaryReservationMicros)]);
      if (performance.now() - started >= redisTimeoutMs || !admitted.safeParse(result).success) {
        return { kind: "security_unavailable" };
      }
      securityEvent("admitted", id, monetaryReservationMicros);

      async function settle(charge: Settlement) {
        const { state, operationalInputTokens, operationalGeneratedTokens, operationalTotalTokens, monetaryMicros, discrepancy } = charge;
        if (state === "violation") {
          // Only the allowlisted numeric counts survive accountUsage. Preserve
          // evidence in the server log even if the interlock write fails.
          console.error(JSON.stringify({ event: "reservation_invariant_violation", id, discrepancy,
            timestamp: new Date().toISOString() }));
        }
        const expected = state === "violation" ? "blocked" : state;
        try {
          const result = await run(settlementScript, keys, [
            id, state, operationalInputTokens, operationalGeneratedTokens, operationalTotalTokens, monetaryMicros, discrepancy ?? "",
          ]);
          if (!z.tuple([z.literal(expected), z.literal(id)]).safeParse(result).success) {
            throw new Error("Unexpected settlement reply");
          }
        } catch {
          throw new SettlementUnavailable("Settlement unavailable");
        }
        if (state === "violation") throw new Error("Accounting halted");
        securityEvent(state, id, monetaryMicros);
      }

      return {
        kind: "reserved",
        id,
        async reconcile(usage) {
          const charge = accountUsage(usage);
          await settle(charge);
          return charge.state;
        },
        cancel: () => settle({ state: "cancelled_before_dispatch", operationalInputTokens: 0, operationalGeneratedTokens: 0,
          operationalTotalTokens: 0, monetaryMicros: 0 }),
      };
    },
  };
}
