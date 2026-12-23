import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { readBoundedJson } from "@/ai-intake/http-body";
import type { LeadContact } from "./contract";
import type { PublicReport } from "./public-report";

const configSchema = z.object({
  SUPABASE_URL: z.string().regex(/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/),
  SUPABASE_SECRET_KEY: z.string().regex(/^sb_secret_[A-Za-z0-9_-]{16,256}$/),
});

export type LeadWrite = { idempotencyId: string; canonicalPayload: string; report: PublicReport; contact: LeadContact };
export type SaveLead = (write: LeadWrite) => Promise<"saved" | "conflict">;

export function supabaseLeadWriter(env: Record<string, string | undefined>, fetcher: typeof fetch = fetch): SaveLead | null {
  const config = configSchema.safeParse(env).data;
  if (!config) return null;
  const url = new URL("/rest/v1/rpc/save_tokenwise_lead", config.SUPABASE_URL);

  return async ({ idempotencyId, canonicalPayload, report, contact }) => {
    const fingerprint = createHash("sha256").update(idempotencyId).update(canonicalPayload).digest("hex");
    try {
      const response = await fetcher(url, {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
        headers: { apikey: config.SUPABASE_SECRET_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          p_submission_id: idempotencyId, p_fingerprint: fingerprint, p_public_id: randomUUID(),
          p_report: report, p_email: contact.email, p_company: contact.company ?? null,
          p_role: contact.role ?? null, p_spend_band: contact.spendBand ?? null,
          p_intent: contact.intent, p_alert_consent: contact.alertConsent, p_acknowledged: contact.acknowledged,
        }),
      });
      if (response.ok) {
        const result = await readBoundedJson(response, 1024);
        if (result === "saved" || result === "conflict") return result;
      } else {
        void response.body?.cancel().catch(() => {});
      }
    } catch {
      // Suppress provider payloads, parameters and transport errors.
    }
    throw new Error("Database unavailable");
  };
}
