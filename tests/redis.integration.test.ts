import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { expect, it } from "vitest";
import { redisRest, type RedisEval } from "../src/security/redis";
import { admissionScript, ingressScript, settlementScript } from "../src/security/scripts";

// Explicit opt-in only. No Groq code or application keys. Never print the
// environment, command bodies or remote error details, including on failure.
it.skipIf(process.env.TOKENWISE_FREE_REDIS_SMOKE !== "1")("runs isolated Lua against confirmed free Upstash", async () => {
  const env = parseEnv(readFileSync(".env.local", "utf8"));
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !/^https:\/\/[a-z0-9-]+\.upstash\.io\/?$/.test(url) || env.AI_INTAKE_ENABLED !== "false") {
    throw new Error("Expected free Upstash configuration with intake disabled");
  }
  const send = redisRest({ url, token });
  let calls = 0;
  const run: RedisEval = (script, keys, args) => {
    if (++calls > 24) throw new Error("Smoke test call ceiling");
    return send(script, keys, args);
  };
  const prefix = `{tokenwise-smoke-${randomUUID()}}:`;
  const ledger = [prefix + "ledger", prefix + "halt"];
  const ip = [prefix + "ip"];
  const inspect = "return redis.call('HGET', KEYS[1], ARGV[1])";
  const args = (id: string, cost = 20000, budget = 30000) =>
    [id, 100, cost, budget, 100, 10, 10000, 10000, 10000, 10000, 10];
  const admit = (id: string) => run(admissionScript, ledger, args(id));
  try {
    expect(await run(ingressScript, ip, [1])).toEqual(["allowed", 0]);
    const next = await run(ingressScript, ip, [1]);
    // A fixed minute may end between the two network calls.
    if (Array.isArray(next) && next[0] === "allowed") {
      expect(await run(ingressScript, ip, [1])).toEqual(["rate_limited", expect.any(Number)]);
    } else expect(next).toEqual(["rate_limited", expect.any(Number)]);
    const results = await Promise.all(["a", "b", "c"].map(admit));
    const admitted = results.filter(r => Array.isArray(r) && r[0] === "reserved");
    expect(admitted).toHaveLength(1);
    expect(results.filter(r => Array.isArray(r) && r[0] === "budget_exhausted")).toHaveLength(2);
    const id = (admitted[0] as string[])[1];
    expect(await admit(id)).toEqual(["duplicate", 0]);
    expect(await run(inspect, ledger, [id])).toMatch(/:reserved:100:20000$/);
    for (let i = 0; i < 2; i++) {
      expect(await run(settlementScript, ledger, [id, "reconciled", 50, 10000])).toEqual(["reconciled", id]);
    }
    expect(await run(inspect, ledger, [id])).toMatch(/:reconciled:50:10000$/);
    expect(await admit("exact")).toEqual(["reserved", "exact", 100, 20000]);
    expect(await admit("over")).toEqual(["budget_exhausted", expect.any(Number)]);
    // Override only the test clock for a deterministic midnight crossing.
    const timed = (script: string, now: number) => script.replace(/local now = .+/, "local now = " + now);
    const midnight = 20_000 * 86400000;
    const other = [prefix + "utc", ledger[1]];
    expect(await run(timed(admissionScript, midnight - 1), other, args("first", 4990000, 5000000)))
      .toEqual(["reserved", "first", 100, 4990000]);
    expect(await run(timed(admissionScript, midnight), other, args("second", 20000, 5000000)))
      .toEqual(["budget_exhausted", 86400]);
    expect(await run(timed(settlementScript, midnight + 1), other, ["first", "reconciled", 50, 1]))
      .toEqual(["reconciled", "first"]);
    expect(await run(timed(admissionScript, midnight + 2), other, args("third")))
      .toEqual(["reserved", "third", 100, 20000]);
    expect(await run(settlementScript, ledger, ["exact", "violation", 100, 20000, "{}"]))
      .toEqual(["blocked", "exact"]);
    expect(await admit("after")).toEqual(["blocked", 0]);
  } finally {
    await send("return redis.call('DEL', unpack(KEYS))", [...ledger, ...ip, prefix + "utc"], []);
  }
}, 65_000);
