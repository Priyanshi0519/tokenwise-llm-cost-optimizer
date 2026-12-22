import { z } from "zod";
import { verifiedPricing } from "./budget";

const positive = (max: number) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().max(max));
const schema = z.object({
  UPSTASH_REDIS_REST_URL: z.string().regex(/^https:\/\/[a-z0-9][a-z0-9-]*\.upstash\.io\/?$/),
  UPSTASH_REDIS_REST_TOKEN: z.string().regex(/^[!-~]+$/),
  AI_IP_HMAC_SECRET: z.string().regex(/^[a-fA-F0-9]{64}$/),
  AI_DAILY_BUDGET_USD: z.string().regex(/^[0-5](?:\.\d{1,6})?$/).transform(value => {
    const [whole, fraction = ""] = value.split(".");
    return Number(whole) * 1_000_000 + Number(fraction.padEnd(6, "0"));
  }).pipe(z.int().positive().max(5_000_000)).prefault("5"),
  AI_GLOBAL_DAILY_REQUEST_LIMIT: positive(100).prefault("100"),
  AI_PER_IP_REQUESTS_PER_MINUTE: positive(100).prefault("5"),
  AI_GLOBAL_REQUESTS_PER_MINUTE: positive(100),
  AI_GLOBAL_TOKENS_PER_MINUTE: positive(1_000_000_000),
  AI_GLOBAL_TOKENS_PER_DAY: positive(1_000_000_000),
  AI_GLOBAL_INPUT_TOKENS_PER_MINUTE: positive(1_000_000_000).optional(),
  AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE: positive(1_000_000_000).optional(),
});

export function securityConfig(env: Record<string, string | undefined>) {
  if (env.AI_INTAKE_ENABLED !== "true" || !verifiedPricing()) return null;
  const data = schema.safeParse(env).data;
  if (!data) return null;
  const local = env.NODE_ENV === "development" && !env.VERCEL;
  if (!local && (env.VERCEL !== "1" || env.VERCEL_ENV !== "production")) return null;
  return {
    url: data.UPSTASH_REDIS_REST_URL, token: data.UPSTASH_REDIS_REST_TOKEN,
    local, secret: data.AI_IP_HMAC_SECRET, perIp: data.AI_PER_IP_REQUESTS_PER_MINUTE,
    limits: {
      budget: data.AI_DAILY_BUDGET_USD, daily: data.AI_GLOBAL_DAILY_REQUEST_LIMIT,
      rpm: data.AI_GLOBAL_REQUESTS_PER_MINUTE, tpm: data.AI_GLOBAL_TOKENS_PER_MINUTE,
      tpd: data.AI_GLOBAL_TOKENS_PER_DAY,
      input: data.AI_GLOBAL_INPUT_TOKENS_PER_MINUTE ?? 1_000_000_000,
      output: data.AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE ?? 1_000_000_000,
    },
  };
}
export type SecurityConfig = NonNullable<ReturnType<typeof securityConfig>>;
