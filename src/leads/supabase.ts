import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { LeadContact } from "./contract";
import type { PublicReport } from "./public-report-schema";
import { emailStatusSchema, publicIdSchema } from "./delivery-contract";
import { supabaseRpc } from "./supabase-rpc";

const saveOutcome = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("conflict") }),
  z.strictObject({
    status: z.literal("saved"), publicId: publicIdSchema, created: z.boolean(),
    emailStatus: emailStatusSchema.exclude(["disabled"]).nullable(),
  }),
]);
export type LeadWrite = { idempotencyId: string; canonicalPayload: string; report: PublicReport; contact: LeadContact };
export type SaveLead = (write: LeadWrite) => Promise<z.infer<typeof saveOutcome>>;
export type SavedLead = Extract<Awaited<ReturnType<SaveLead>>, { status: "saved" }>;

export function supabaseLeadWriter(env: Record<string, string | undefined>, fetcher: typeof fetch = fetch): SaveLead | null {
  const rpc = supabaseRpc(env, fetcher);
  if (!rpc) return null;
  return async ({ idempotencyId, canonicalPayload, report, contact }) => {
    const fingerprint = createHash("sha256").update(idempotencyId).update(canonicalPayload).digest("hex");
    const result = saveOutcome.safeParse(await rpc("save_tokenwise_lead_v2", {
      p_submission_id: idempotencyId, p_fingerprint: fingerprint, p_public_id: randomUUID(),
      p_report: report, p_email: contact.email, p_company: contact.company ?? null,
      p_role: contact.role ?? null, p_spend_band: contact.spendBand ?? null,
      p_intent: contact.intent, p_alert_consent: contact.alertConsent, p_acknowledged: contact.acknowledged,
    }));
    if (result.success) return result.data;
    throw new Error("Database unavailable");
  };
}
