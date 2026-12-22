import { readBoundedJson } from "../ai-intake/http-body";
import type { SecurityConfig } from "./config";

export type RedisEval = (script: string, keys: string[], args: (string | number)[]) => Promise<unknown>;
export const redisTimeoutMs = 2500;

// https://upstash.com/docs/redis/features/restapi — a single JSON command per POST.
// Never replay a write after an ambiguous response. Validate each script's result at its caller.
export function redisRest(config: Pick<SecurityConfig, "url" | "token">, fetcher: typeof fetch = fetch): RedisEval {
  return async (script, keys, args) => {
    try {
      const response = await fetcher(config.url, {
        method: "POST", signal: AbortSignal.timeout(redisTimeoutMs), cache: "no-store", redirect: "error",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(["EVAL", script, String(keys.length), ...keys, ...args.map(String)]),
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new Error();
      }
      const body = await readBoundedJson(response, 4096);
      if (body && typeof body === "object" && "result" in body && Object.keys(body).length === 1) return body.result;
    } catch {
      // Suppress transport details, command text, headers and the response body.
    }
    throw new Error("Security service unavailable");
  };
}
