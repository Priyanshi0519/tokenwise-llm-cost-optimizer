import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { redisRest, type RedisEval } from "@/security/redis";

const config = z.object({
  UPSTASH_REDIS_REST_URL: z.string().regex(/^https:\/\/[a-z0-9][a-z0-9-]*\.upstash\.io\/?$/),
  UPSTASH_REDIS_REST_TOKEN: z.string().regex(/^[!-~]+$/),
  AI_IP_HMAC_SECRET: z.string().regex(/^[a-fA-F0-9]{64}$/),
});

export const dailyEmailLimit = 100;
export const dailyRecipientLimit = 2;

export const emailLimitScript = `
local counters = {}
for i = 1, 2 do
  local value = redis.call('GET', KEYS[i])
  local count = tonumber(value or '0')
  local ttl = redis.call('PTTL', KEYS[i])
  if not count or count < 0 or count % 1 ~= 0 or (value and (ttl < 0 or ttl > 86400000)) then
    return -1
  end
  counters[i] = count
end
if counters[1] >= tonumber(ARGV[1]) or counters[2] >= tonumber(ARGV[2]) then return 0 end
local time = redis.call('TIME')
local now = tonumber(time[1])
local ttl = (86400 - now % 86400) * 1000 - math.floor(tonumber(time[2]) / 1000)
for i = 1, 2 do
  redis.call('SET', KEYS[i], counters[i] + 1, 'PX', ttl)
end
return 1
`;

export function reportEmailLimiter(env: NodeJS.ProcessEnv, evaluate?: RedisEval) {
  const { data } = config.safeParse(env);
  if (!data) return null;
  const run = evaluate ?? redisRest({ url: data.UPSTASH_REDIS_REST_URL, token: data.UPSTASH_REDIS_REST_TOKEN });
  return async (recipient: string) => {
    const recipientKey = createHmac("sha256", Buffer.from(data.AI_IP_HMAC_SECRET, "hex"))
      .update("tokenwise-report-email\0").update(recipient.toLowerCase()).digest("hex");
    const prefix = "tokenwise:{report-email}:v1";
    const allowed = await run(emailLimitScript, [`${prefix}:global`, `${prefix}:recipient:${recipientKey}`],
      [dailyEmailLimit, dailyRecipientLimit]);
    if (allowed !== 0 && allowed !== 1) throw new Error("Email security unavailable");
    return allowed === 1;
  };
}
