import "server-only";
import { z } from "zod";
import { readBoundedJson } from "@/ai-intake/http-body";
import { appOrigin } from "./app-origin";
import { reportEmail } from "./email-template";

const configSchema = z.object({
  BREVO_API_KEY: z.string().regex(/^[!-~]{16,512}$/),
  EMAIL_FROM_NAME: z.string().trim().min(1).max(100).regex(/^[^\p{Cc}\p{Cf}]+$/u),
  EMAIL_FROM_ADDRESS: z.email().max(254),
});

export const recipientSchema = z.email().max(254);
const messageId = z.string().min(1).max(512).regex(/^[!-~]+$/);
const acceptance = z.object({ messageId });
const providerError = z.object({ code: z.string() });
export type DeliveryResult =
  | { status: "accepted"; messageId: string }
  | { status: "failed"; category: "rate_limited" | "security_unavailable" | "rejected" }
  | { status: "unknown"; category: "ambiguous" };

export function brevoClient(env: NodeJS.ProcessEnv, fetcher: typeof fetch = fetch) {
  if (env.EMAIL_ENABLED === undefined || env.EMAIL_ENABLED === "false") return { state: "disabled" } as const;
  const { data } = configSchema.safeParse(env);
  const origin = appOrigin(env.APP_BASE_URL);
  const localOrigin = origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);
  if (env.EMAIL_ENABLED !== "true" || !data || !origin ||
    (env.NODE_ENV !== "development" && (!origin.startsWith("https://") || localOrigin))) {
    return { state: "unavailable" } as const;
  }

  return {
    state: "ready",
    async send(recipient: string, deliveryId: string, report: Parameters<typeof reportEmail>[0], reportUrl: string): Promise<DeliveryResult> {
      try {
        const response = await fetcher("https://api.brevo.com/v3/smtp/email", {
          method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4000),
          headers: { "api-key": data.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            sender: { name: data.EMAIL_FROM_NAME, email: data.EMAIL_FROM_ADDRESS },
            to: [{ email: recipient }],
            headers: { IdempotencyKey: deliveryId },
            ...reportEmail(report, reportUrl),
          }),
        });
        if (response.status === 201) {
          const parsed = acceptance.safeParse(await readBoundedJson(response, 4096));
          if (parsed.success) return { status: "accepted", messageId: parsed.data.messageId };
        } else if (response.status === 400) {
          const error = providerError.safeParse(await readBoundedJson(response, 4096));
          if (error.success && ["invalid_parameter", "missing_parameter", "out_of_range",
            "unauthorized", "permission_denied", "account_under_validation"].includes(error.data.code)) {
            return { status: "failed", category: "rejected" };
          }
        } else {
          void response.body?.cancel().catch(() => {});
          if (response.status === 429) return { status: "failed", category: "rate_limited" };
          if ([401, 402, 403, 404, 422].includes(response.status)) return { status: "failed", category: "rejected" };
        }
      } catch {
        // Provider responses and transport errors can contain private information.
      }
      return { status: "unknown", category: "ambiguous" };
    },
  } as const;
}
