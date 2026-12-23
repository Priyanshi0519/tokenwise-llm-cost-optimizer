import { z } from "zod";
import { clientKey } from "@/security/client-identity";
import { redisRest, type RedisEval } from "@/security/redis";

const environment = z.object({
  UPSTASH_REDIS_REST_URL: z.string().regex(/^https:\/\/[a-z0-9][a-z0-9-]*\.upstash\.io\/?$/),
  UPSTASH_REDIS_REST_TOKEN: z.string().regex(/^[!-~]+$/),
  AI_IP_HMAC_SECRET: z.string().regex(/^[a-fA-F0-9]{64}$/),
  LEADS_PER_IP_PER_10_MINUTES: z.string().regex(/^[1-9]\d?$/).prefault("5").transform(Number).pipe(z.int().max(20)),
});

export const leadLimitScript = `
local ttl = redis.call('PTTL', KEYS[1])
if ttl == -2 then
  redis.call('SET', KEYS[1], '1', 'PX', 600000)
  return 0
end
if ttl < 0 or ttl > 600000 then return -1 end
local count = tonumber(redis.call('GET', KEYS[1]))
if not count or count < 1 or count % 1 ~= 0 then return -1 end
if count >= tonumber(ARGV[1]) then return math.max(1, math.ceil(ttl / 1000)) end
redis.call('INCR', KEYS[1])
return 0
`;

export function leadLimiter(env: NodeJS.ProcessEnv, evaluate?: RedisEval) {
  const data = environment.safeParse(env).data;
  const local = env.NODE_ENV === "development" && !env.VERCEL;
  if (!data || (!local && (env.VERCEL !== "1" || env.VERCEL_ENV !== "production"))) return null;
  const run = evaluate ?? redisRest({ url: data.UPSTASH_REDIS_REST_URL, token: data.UPSTASH_REDIS_REST_TOKEN });
  return async (headers: Headers) => {
    const key = clientKey(headers, { local, secret: data.AI_IP_HMAC_SECRET });
    if (!key) throw new Error("Client identity unavailable");
    const result = await run(leadLimitScript, [`tokenwise:{leads}:v1:ip:${key}`], [data.LEADS_PER_IP_PER_10_MINUTES]);
    return z.int().min(0).max(600).parse(result);
  };
}
