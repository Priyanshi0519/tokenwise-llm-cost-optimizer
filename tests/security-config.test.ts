import { describe, expect, it, vi } from "vitest";
import { clientKey } from "../src/security/client-identity";
import { securityConfig } from "../src/security/config";
import { redisRest } from "../src/security/redis";
import { securityEnv } from "./fixtures/security";

describe("security configuration", () => {
  it("uses safe application limits, parsing USD as decimal digits", () => {
    expect(securityConfig(securityEnv)).toMatchObject({ perIp: 5, limits: {
      daily: 80, budget: 5000000, rpm: 8, tpm: 8000, tpd: 180000, input: 0, output: 0,
    } });
    expect(securityConfig({ ...securityEnv, AI_DAILY_BUDGET_USD: "0.000001" })?.limits.budget).toBe(1);
  });
  it.each([
    "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "AI_GLOBAL_REQUESTS_PER_MINUTE",
    "AI_GLOBAL_TOKENS_PER_DAY", "AI_GLOBAL_TOKENS_PER_MINUTE", "AI_IP_HMAC_SECRET", "VERCEL", "VERCEL_ENV",
  ])("fails closed without %s", key => {
    expect(securityConfig({ ...securityEnv, [key]: undefined })).toBeNull();
  });
  it.each([
    ["AI_INTAKE_ENABLED", "false"], ["AI_GLOBAL_REQUESTS_PER_MINUTE", "3.5"],
    ["AI_GLOBAL_DAILY_REQUEST_LIMIT", "101"], ["AI_PER_IP_REQUESTS_PER_MINUTE", "0"],
    ["AI_GLOBAL_REQUESTS_PER_MINUTE", "11"], ["AI_GLOBAL_TOKENS_PER_MINUTE", "8001"],
    ["AI_GLOBAL_TOKENS_PER_DAY", "200001"], ["AI_GLOBAL_INPUT_TOKENS_PER_MINUTE", "8001"],
    ["AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE", "8001"],
    ["AI_GLOBAL_TOKENS_PER_MINUTE", "1e6"], ["AI_GLOBAL_TOKENS_PER_DAY", "-1"],
    ["AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE", "NaN"], ["AI_IP_HMAC_SECRET", "short"],
    ["AI_DAILY_BUDGET_USD", "5.000001"], ["AI_DAILY_BUDGET_USD", "10"],
    ["AI_DAILY_BUDGET_USD", "0.0000001"], ["AI_DAILY_BUDGET_USD", "0"],
    ["UPSTASH_REDIS_REST_URL", "http://fake.upstash.io"], ["UPSTASH_REDIS_REST_URL", "https://fake.upstash.io@evil.test"],
    ["UPSTASH_REDIS_REST_URL", "https://evil.test"], ["UPSTASH_REDIS_REST_URL", "https://fake.upstash.io/path"],
    ["VERCEL_ENV", "preview"],
  ])("blocks invalid %s = %s", (key, value) => {
    expect(securityConfig({ ...securityEnv, [key]: value })).toBeNull();
  });
  it("accepts verified account ceilings and configured split limits", () => {
    expect(securityConfig({ ...securityEnv, AI_GLOBAL_DAILY_REQUEST_LIMIT: "100",
      AI_GLOBAL_REQUESTS_PER_MINUTE: "10", AI_GLOBAL_TOKENS_PER_DAY: "200000",
      AI_GLOBAL_INPUT_TOKENS_PER_MINUTE: "4500", AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE: "4000",
    })?.limits).toEqual({ daily: 100, rpm: 10, tpm: 8000, tpd: 200000, input: 4500, output: 4000, budget: 5000000 });
  });
});

describe("identity", () => {
  const config = securityConfig(securityEnv)!;
  const key = (value: string) => clientKey(new Headers({ "x-vercel-forwarded-for": value, "x-forwarded-for": "192.0.2.2" }), config);
  it("normalises IPv6, mapped IPv4, and uses only the Vercel header in production", () => {
    expect(key("2001:DB8:0000:0::1")).toBe(key("2001:db8::1"));
    expect(key("::ffff:192.0.2.1")).toBe(key("192.0.2.1"));
    expect(key("192.0.2.1")).toMatch(/^[a-f0-9]{64}$/);
    expect(key("192.0.2.1")).not.toBe(key("192.0.2.2"));
    expect(clientKey(new Headers({ "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.1" }), config)).toBeNull();
  });
  it.each(["", "127.1", "192.0.2.1, 192.0.2.2", "1.2.3.4:8080", "fe80::2%eth0", "host"])("rejects %s", value => {
    expect(key(value)).toBeNull();
  });
  it("ignores all headers in local development", () => {
    const local = securityConfig({ ...securityEnv, NODE_ENV: "development", VERCEL: undefined })!;
    expect(clientKey(new Headers(), local)).toBe(clientKey(new Headers({ "x-vercel-forwarded-for": "192.0.2.2" }), local));
  });
});

describe("Redis REST", () => {
  it.each([() => new Response("secret", { status: 500 }), () => new Response("not json"),
    () => Response.json({ result: 1, error: "secret" }), () => Response.json({ error: "secret" }),
    () => { throw new Error("secret"); }])("rejects failures without retry or leaking details", async response => {
    const fetcher = vi.fn<typeof fetch>(async () => response());
    const run = redisRest(securityConfig(securityEnv)!, fetcher);
    await expect(run("script", ["key"], [2])).rejects.toThrow(/^Security service unavailable$/);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: "POST", redirect: "error", signal: expect.any(AbortSignal),
      body: JSON.stringify(["EVAL", "script", "1", "key", "2"]) });
  });
});
