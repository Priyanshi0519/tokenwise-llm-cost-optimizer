import "server-only";
import { z } from "zod";
import { readBoundedJson } from "@/ai-intake/http-body";

const configSchema = z.object({
  SUPABASE_URL: z.string().regex(/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/),
  SUPABASE_SECRET_KEY: z.string().regex(/^sb_secret_[A-Za-z0-9_-]{16,256}$/),
});

export type SupabaseRpc = (
  name: "save_tokenwise_lead_v2" | "get_tokenwise_public_report" |
    "claim_tokenwise_report_email" | "settle_tokenwise_report_email",
  input: Record<string, unknown>, maxBytes?: number,
) => Promise<unknown>;

export function supabaseRpc(env: Record<string, string | undefined>, fetcher: typeof fetch = fetch): SupabaseRpc | null {
  const config = configSchema.safeParse(env).data;
  if (!config) return null;
  return async (name, input, maxBytes = 1024) => {
    try {
      const response = await fetcher(new URL(`/rest/v1/rpc/${name}`, config.SUPABASE_URL), {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3500),
        headers: { apikey: config.SUPABASE_SECRET_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (response.ok) return await readBoundedJson(response, maxBytes);
      void response.body?.cancel().catch(() => {});
    } catch {
      // Suppress provider payloads, parameters and transport errors.
    }
    throw new Error("Database unavailable");
  };
}
