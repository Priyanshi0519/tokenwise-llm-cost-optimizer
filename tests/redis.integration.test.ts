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
  const rollover = [prefix + "utc", ledger[1], prefix + "utc-ip"];
  const inspect = "return redis.call('HGET', KEYS[1], ARGV[1])";
  const timed = (script: string, now: number) => script.replace(/local now = .+/, "local now = " + now);
  const midnight = 20_000 * 86400000;
  const fixed = midnight + 60_000;
  const args = (id: string, now: number, cost = 20000, budget = 30000) =>
    [id, 90, 10, 100, cost, budget, 100, 10, 8000, 180000, 0, 0, Math.floor(now / 60000), 1];
  const admit = (id: string) => run(timed(admissionScript, fixed), [...ledger, ...ip], args(id, fixed));
  try {
    expect(await run(timed(ingressScript, fixed), ip, [1])).toEqual(["allowed", fixed / 60_000]);
    expect(await run(timed(ingressScript, fixed), ip, [1])).toEqual(["rate_limited", 60]);
    const results = await Promise.all(["a", "b", "c"].map(admit));
    const admitted = results.filter(r => Array.isArray(r) && r[0] === "reserved");
    expect(admitted).toHaveLength(1);
    expect(results.filter(r => Array.isArray(r) && r[0] === "budget_exhausted")).toHaveLength(2);
    const id = (admitted[0] as string[])[1];
    expect(await admit(id)).toEqual(["duplicate", 0]);
    expect(await run(inspect, ledger, [id])).toMatch(/:reserved:90:10:100:20000$/);
    for (let i = 0; i < 2; i++) {
      expect(await run(timed(settlementScript, fixed), ledger, [id, "reconciled", 140, 10, 150, 10000])).toEqual(["reconciled", id]);
    }
    expect(await run(inspect, ledger, [id])).toMatch(/:reconciled:140:10:150:10000$/);
    expect(await admit("exact")).toEqual(["reserved", "exact", 90, 10, 100, 20000]);
    expect(await admit("over")).toEqual(["budget_exhausted", expect.any(Number)]);
    // A synthetic prior hold makes the UTC crossing deterministic.
    expect(await run(timed(ingressScript, midnight - 1), [rollover[2]], [1])).toEqual(["allowed", midnight / 60_000 - 1]);
    expect(await run(timed(admissionScript, midnight - 1), rollover, args("first", midnight - 1, 4990000, 5000000)))
      .toEqual(["reserved", "first", 90, 10, 100, 4990000]);
    expect(await run(timed(ingressScript, midnight), [rollover[2]], [1])).toEqual(["allowed", midnight / 60_000]);
    expect(await run(timed(admissionScript, midnight), rollover, args("second", midnight, 20000, 5000000)))
      .toEqual(["budget_exhausted", 86400]);
    expect(await run(timed(settlementScript, midnight + 1), rollover.slice(0, 2), ["first", "reconciled", 48, 2, 50, 1]))
      .toEqual(["reconciled", "first"]);
    expect(await run(timed(admissionScript, midnight + 2), rollover, args("third", midnight + 2)))
      .toEqual(["reserved", "third", 90, 10, 100, 20000]);
    expect(await run(settlementScript, ledger, ["exact", "violation", 0, 0, 0, 20000, "{}"]))
      .toEqual(["blocked", "exact"]);
    expect(await admit("after")).toEqual(["blocked", 0]);
  } finally {
    await send("return redis.call('DEL', unpack(KEYS))", [...ledger, ...ip, rollover[0], rollover[2]], []);
  }
}, 65_000);
