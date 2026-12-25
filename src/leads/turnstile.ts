import "server-only";
import { z } from "zod";

const environment = z.object({
  TURNSTILE_SECRET_KEY: z.string().min(1).max(2048),
});
const responseSchema = z.object({
  success: z.boolean(), hostname: z.string().optional(), action: z.string().optional(),
});
export type ChallengeResult = "verified" | "invalid" | "unavailable";
export type VerifyChallenge = (token: string | undefined) => Promise<ChallengeResult>;

export function turnstileVerifier(
  env: NodeJS.ProcessEnv,
  origin: string | null,
  fetcher: typeof fetch = fetch,
): VerifyChallenge | null {
  if (env.NODE_ENV === "development" && !env.VERCEL && env.TURNSTILE_DEV_BYPASS === "true") {
    return async () => "verified";
  }
  const secret = environment.safeParse(env).data?.TURNSTILE_SECRET_KEY;
  if (!secret || !origin || (env.VERCEL === "1" && env.VERCEL_ENV !== "production")) return null;
  const hostname = new URL(origin).hostname;

  return async token => {
    if (!token || token.length > 2048) return "invalid";
    try {
      const response = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret, response: token }),
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      if (!response.ok) return "unavailable";
      const result = responseSchema.safeParse(await response.json());
      if (!result.success) return "unavailable";
      return result.data.success && result.data.hostname === hostname && result.data.action === "lead_submission"
        ? "verified" : "invalid";
    } catch {
      return "unavailable";
    }
  };
}
