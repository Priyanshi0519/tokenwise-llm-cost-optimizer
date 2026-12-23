import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { admissionScript, ingressScript, settlementScript } from "../src/security/scripts";
import { fakeRedis } from "./fixtures/redis";

const day = 86_400_000;
const keys = ["tokenwise:{ai-intake}:ledger", "tokenwise:{ai-intake}:halt"];
const start = Date.UTC(2026, 11, 22);
const minute = start / 60000;
let redis: Awaited<ReturnType<typeof fakeRedis>>;
beforeEach(async () => { redis = await fakeRedis(); });
afterEach(() => redis.close());

const policy = { cost: 20000, budget: 30000, daily: 100, rpm: 10, tpm: 8000, tpd: 180000,
  input: 0, output: 0, estimatedInput: 90, estimatedGenerated: 10 };
function admit(id: string, ip: string, receipt: number, options: Partial<typeof policy> = {}) {
  const { cost, budget, daily, rpm, tpm, tpd, input, output, estimatedInput, estimatedGenerated } = { ...policy, ...options };
  return redis.run(admissionScript, [...keys, ip], [id, estimatedInput, estimatedGenerated, estimatedInput + estimatedGenerated,
    cost, budget, daily, rpm, tpm, tpd, input, output, receipt, 5]);
}
async function reserve(id: string, options: Partial<typeof policy> = {}) {
  const ip = "ip:" + id;
  const [, receipt] = await ingress(ip) as [string, number];
  return admit(id, ip, receipt, options);
}
const settle = (id: string, tokens = 50, cost = 10000) =>
  redis.run(settlementScript, keys, [id, "reconciled", tokens - 2, 2, tokens, cost]);
const ingress = (identity: string) => redis.run(ingressScript, [identity], [5]);
const seed = (id: string, row: string) => redis.run("return redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])", keys, [id, row]);

describe("production Lua with simulated Redis commands", () => {
  it("admits five attempts per client in a UTC minute, with rounded Retry-After", async () => {
    redis.advance(1);
    const results = await Promise.all(Array.from({ length: 7 }, () => ingress("first")));
    expect(results.slice(0, 5)).toEqual(Array(5).fill(["allowed", minute]));
    expect(results.slice(5)).toEqual(Array(2).fill(["rate_limited", 60]));
    expect(await ingress("second")).toEqual(["allowed", minute]);
    redis.advance(59998);
    expect(await ingress("first")).toEqual(["rate_limited", 1]);
    redis.advance(1);
    expect(await ingress("first")).toEqual(["allowed", minute + 1]);
    redis.advance(60000);
    expect(await ingress("first")).toEqual(["allowed", minute + 2]);
  });

  it("admits exactly one simultaneous $0.02 hold against $0.03 and leaves $0.01", async () => {
    const results = await Promise.all(["a", "b", "c"].map(id => reserve(id)));
    expect(results).toEqual([["reserved", "a", 90, 10, 100, 20000], ["budget_exhausted", 86400], ["budget_exhausted", 86400]]);
    const costs = Object.values(redis.rows()).map(row => Number(row.split(":").at(-1)));
    expect(costs).toEqual([20000]);
    expect(policy.budget - costs[0]).toBe(10000);
  });

  it("reserves 22672 microdollars for distinct 3000- and 3600-token operational estimates", async () => {
    const ip = "estimated";
    expect(await ingress(ip)).toEqual(["allowed", minute]);
    for (const [id, input] of [["short", 952], ["long", 1552]] as const) {
      expect(await redis.run(admissionScript, [...keys, ip],
        [id, input, 2048, input + 2048, 22672, 5000000, 80, 8, 8000, 180000, 0, 0, minute, 5]))
        .toEqual(["reserved", id, input, 2048, input + 2048, 22672]);
    }
    expect(Object.values(redis.rows()).map(row => row.split(":").at(-1))).toEqual(["22672", "22672"]);
  });

  it("rejects $0.02 at $4.99 of $5 without creating a second hold", async () => {
    await seed("first", `${start}:${start}:reconciled:1:4990000`);
    expect(await reserve("second", { budget: 5000000 })).toEqual(["budget_exhausted", 86400]);
    expect(Object.keys(redis.rows())).toEqual(["first"]);
  });

  it("prevents duplicate authorisations and refunds, allowing exact equality only", async () => {
    await reserve("a");
    expect(await reserve("a")).toEqual(["duplicate", 0]);
    await settle("a");
    await settle("a", 10, 1);
    expect(redis.rows().a).toMatch(/:reconciled:48:2:50:10000$/);
    expect(await reserve("b")).toEqual(["reserved", "b", 90, 10, 100, 20000]);
    expect(await reserve("c", { cost: 1 })).toEqual(["budget_exhausted", 86400]);
  });

  it.each([
    ["daily", 1, "request_quota", day, []], ["rpm", 1, "request_quota", 60000, []],
    ["tpd", 199, "token_quota", day, ["combined_daily", 100, 100, 199]],
    ["tpm", 199, "token_quota", 60000, ["combined_minute", 100, 100, 199]],
    ["input", 179, "token_quota", 60000, ["input_minute", 90, 90, 179]],
    ["output", 19, "token_quota", 60000, ["output_minute", 10, 10, 19]],
  ] as const)("shares concurrent %s reservations across instances until the exact boundary", async (key, limit, code, window, detail) => {
    const options = { [key]: limit, budget: 5000000 };
    const results = await Promise.all([reserve("one", options), reserve("two", options)]);
    expect(results).toEqual([["reserved", "one", 90, 10, 100, 20000], [code, window / 1000, ...detail]]);
    redis.advance(window - 1);
    expect(await reserve("two", options)).toEqual([code, 1, ...detail]);
    redis.advance(1);
    expect(await reserve("two", options)).toEqual(["reserved", "two", 90, 10, 100, 20000]);
  });

  it("releases verified unused tokens and cost together", async () => {
    await reserve("a", { tpm: 150 });
    expect(await reserve("b", { tpm: 150 })).toEqual(["token_quota", 60, "combined_minute", 100, 100, 150]);
    await settle("a");
    expect(await reserve("b", { tpm: 150 })).toEqual(["reserved", "b", 90, 10, 100, 20000]);
  });

  it("carries outstanding and late-settled calls across UTC midnight", async () => {
    redis.advance(day - 2);
    await reserve("before");
    redis.advance(2);
    expect(await reserve("after")).toEqual(["budget_exhausted", 86400]);
    await settle("before", 80, 15000);
    expect(await reserve("after")).toEqual(["budget_exhausted", 86400]);
    redis.advance(day);
    expect(await reserve("after")).toEqual(["reserved", "after", 90, 10, 100, 20000]);
  });

  it("resets settled cost at midnight while keeping rolling quotas", async () => {
    redis.advance(day - 1);
    await reserve("before");
    await settle("before", 80, 15000);
    redis.advance(1);
    expect(await reserve("after", { daily: 1 })).toEqual(["request_quota", 86400]);
    expect(await reserve("after")).toEqual(["reserved", "after", 90, 10, 100, 20000]);
  });

  it("retains uncertain charges, prunes old rows and never recreates an expired hold", async () => {
    await reserve("lost");
    expect(redis.expiry()).toBe(3 * day);
    redis.advance(day - 1);
    expect(await reserve("other")).toEqual(["budget_exhausted", 1]);
    redis.advance(day + 1);
    await reserve("new");
    expect(redis.rows().lost).toBeUndefined();
    expect(await settle("lost")).toEqual(["missing", "lost"]);
    redis.advance(3 * day);
    expect(await settle("new")).toEqual(["missing", "new"]);
  });

  it("rechecks the per-IP ingress window atomically before admission", async () => {
    await expect(admit("missing", "ip", minute)).rejects.toThrow();
    expect(await ingress("ip")).toEqual(["allowed", minute]);
    redis.advance(60000);
    expect(await admit("expired", "ip", minute)).toEqual(["rate_limited", 1]);
    expect(Object.keys(redis.rows())).toHaveLength(0);
  });

  it("uses reconciled split usage to free minute capacity", async () => {
    const options = { budget: 5000000, input: 138, output: 12 };
    await reserve("a", options);
    expect(await reserve("b", options)).toEqual(["token_quota", 60, "input_minute", 90, 90, 138]);
    await settle("a");
    expect(await reserve("b", options)).toEqual(["reserved", "b", 90, 10, 100, 20000]);
  });

  it.each([[23450, 6144], [22672, 2048]])("preserves a full-context legacy hold of %i with a %i generation ceiling", async (cost, generated) => {
    const row = `${start}:${start}:reserved:131072:${cost}`;
    await seed("old", row);
    expect(await reserve("next", { budget: 5000000 })).toEqual(["token_quota", 60, "combined_minute", 131072, 100, 8000]);
    expect(redis.rows().old).toBe(row);
    redis.advance(60000);
    expect(await reserve("next", { tpd: 131171 })).toEqual(["token_quota", 86340, "combined_daily", 131072, 100, 131171]);
    expect(await reserve("next")).toEqual(["budget_exhausted", 86340]);
    await expect(redis.run(settlementScript, keys, ["old", "reconciled", 1000, generated + 1, 1001 + generated, 10000]))
      .rejects.toThrow();
    expect(await redis.run(settlementScript, keys, ["old", "reconciled", 1000, generated, 1000 + generated, 10000]))
      .toEqual(["reconciled", "old"]);
    await settle("old", 10, 1);
    expect(redis.rows().old).toMatch(new RegExp(`:reconciled:${1000 + generated}:10000$`));
    expect(await reserve("next")).toEqual(["reserved", "next", 90, 10, 100, 20000]);
  });

  it.each([false, true])("replays a 3500-token follow-up with an additional retained row present: %s", async extraRow => {
    const firstStart = Date.parse("2026-12-23T07:29:54.631Z");
    const firstSettlement = Date.parse("2026-12-23T07:29:54.824Z");
    const earlierSettlement = Date.parse("2026-12-23T07:28:51.933Z");
    const attempt = Date.parse("2026-12-23T07:44:59.716Z");
    const options = { cost: 22672, budget: 5000000, daily: 80, rpm: 8, estimatedInput: 1452, estimatedGenerated: 2048 };
    redis.advance(firstSettlement - start);
    await seed("first", `v2:${firstStart}:${firstSettlement}:retained:131072:2048:131072:22672`);
    expect(await reserve("early", options)).toEqual(["token_quota", 60, "combined_minute", 131072, 3500, 8000]);
    if (extraRow) {
      await seed("earlier", `v2:${earlierSettlement - 166}:${earlierSettlement}:retained:131072:2048:131072:22672`);
    }
    const before = { ...redis.rows() };
    redis.advance(attempt - firstSettlement);
    if (extraRow) {
      const wait = earlierSettlement + day - attempt;
      expect(await reserve("follow-up", options)).toEqual(["token_quota", Math.ceil(wait / 1000), "combined_daily", 262144, 3500, 180000]);
      expect(redis.rows()).toEqual(before);
      redis.advance(wait - 1);
      expect(await reserve("follow-up", options)).toEqual(["token_quota", 1, "combined_daily", 262144, 3500, 180000]);
      redis.advance(1);
    }
    expect(await reserve("follow-up", options)).toEqual(["reserved", "follow-up", 1452, 2048, 3500, 22672]);
    expect(redis.rows()).toMatchObject(before);
    expect(redis.rows()["follow-up"]).toMatch(/:reserved:1452:2048:3500:22672$/);
  });

  it("continues honoring a legacy halt without changing existing ledger state", async () => {
    const row = `${start}:${start}:retained:131072:23450`;
    await seed("old", row);
    await redis.run("return redis.call('SET', KEYS[1], ARGV[1])", [keys[1]], ["legacy-incident"]);
    expect(await reserve("next")).toEqual(["blocked", 0]);
    expect(redis.rows()).toEqual({ old: row });
  });

  it("fails closed on an unknown ledger version without overwriting the row", async () => {
    const row = `v99:${start}:${start}:reserved:90:10:100:20000`;
    await seed("unknown", row);
    await expect(reserve("next")).rejects.toThrow("Unsupported ledger row");
    await expect(settle("unknown")).rejects.toThrow("Unsupported ledger row");
    expect(redis.rows()).toEqual({ unknown: row });
  });
});
