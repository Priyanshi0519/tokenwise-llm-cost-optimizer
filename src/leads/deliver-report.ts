import "server-only";
import { z } from "zod";
import { brevoClient, recipientSchema, type DeliveryResult } from "./brevo";
import { publicIdSchema, type EmailStatus } from "./delivery-contract";
import { reportEmailLimiter } from "./email-limit";
import type { PublicReport } from "./public-report-schema";
import { supabaseRpc } from "./supabase-rpc";
import type { SavedLead } from "./supabase";
import type { RedisEval } from "@/security/redis";

const claimSchema = z.strictObject({ deliveryId: publicIdSchema, recipient: recipientSchema });
export type DeliverReport = (saved: SavedLead, report: PublicReport, reportUrl: string) => Promise<EmailStatus>;

export function reportDelivery(
  env: NodeJS.ProcessEnv,
  dependencies: { databaseFetch?: typeof fetch; brevoFetch?: typeof fetch; redisEval?: RedisEval } = {},
): DeliverReport {
  const client = brevoClient(env, dependencies.brevoFetch);
  const rpc = supabaseRpc(env, dependencies.databaseFetch);
  const limit = reportEmailLimiter(env, dependencies.redisEval);

  return async (saved, report, reportUrl) => {
    if (saved.emailStatus) return saved.emailStatus;
    if (client.state !== "ready") return client.state;
    if (!saved.created || !rpc || !limit) return "unavailable";

    let claim: z.infer<typeof claimSchema>;
    try {
      const result = await rpc("claim_tokenwise_report_email", { p_public_id: saved.publicId });
      if (result === null) return "uncertain";
      claim = claimSchema.parse(result);
    } catch {
      return "unavailable";
    }

    let delivery: DeliveryResult;
    try {
      if (claim.recipient.toLowerCase().endsWith(".invalid")) {
        delivery = { status: "failed", category: "rejected" };
      } else {
        delivery = await limit(claim.recipient)
          ? await client.send(claim.recipient, claim.deliveryId, report, reportUrl)
          : { status: "failed", category: "rate_limited" };
      }
    } catch {
      delivery = { status: "failed", category: "security_unavailable" };
    }
    try {
      const settled = await rpc("settle_tokenwise_report_email", {
        p_delivery_id: claim.deliveryId,
        p_status: delivery.status,
        p_message_id: delivery.status === "accepted" ? delivery.messageId : null,
        p_error_category: delivery.status === "accepted" ? null : delivery.category,
      });
      if (settled !== true) return "uncertain";
    } catch {
      // A committed claim continues to block dispatch even if settlement failed.
      return "uncertain";
    }
    if (delivery.status === "accepted") return "accepted";
    if (delivery.status === "unknown") return "uncertain";
    return delivery.category === "rate_limited" ? "rate_limited" : "unavailable";
  };
}
