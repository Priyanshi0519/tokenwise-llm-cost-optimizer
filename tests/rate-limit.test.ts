import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { admissionScript, ingressScript, settlementScript } from "../src/security/scripts";
import { fakeRedis } from "./fixtures/redis";

const day = 86_400_000;
const keys = ["tokenwise:{ai-intake}:ledger", "tokenwise:{ai-intake}:halt"];
let redis: Awaited<ReturnType<typeof fakeRedis>>;
beforeEach(async () => { redis = await fakeRedis(); });
afterEach(() => redis.close());

const policy = { tokens: 100, cost: 20000, budget: 30000, daily: 100, rpm: 10,
  tpm: 10000, tpd: 10000, input: 10000, output: 10000 };
function reserve(id: string, options: Partial<typeof policy> = {}) {
  const { tokens, cost, budget, daily, rpm, tpm, tpd, input, output } = { ...policy, ...options };
  return redis.run(admissionScript, keys, [id, tokens, cost, budget, daily, rpm, tpm, tpd, input, output, 10]);
}
const settle = (id: string, tokens = 50, cost = 10000) =>
  redis.run(settlementScript, keys, [id, "reconciled", tokens, cost]);
const ingress = (identity: string) => redis.run(ingressScript, [identity], [5]);

describe("production Lua with simulated Redis commands", () => {
  it("admits five attempts per client in a UTC minute, with rounded Retry-After", async () => {
    redis.advance(1);
    const results = await Promise.all(Array.from({ length: 7 }, () => ingress("first")));
    expect(results.slice(0, 5)).toEqual(Array(5).fill(["allowed", 0]));
    expect(results.slice(5)).toEqual(Array(2).fill(["rate_limited", 60]));
    expect(await ingress("second")).toEqual(["allowed", 0]);
    redis.advance(59998);
    expect(await ingress("first")).toEqual(["rate_limited", 1]);
    redis.advance(1);
    expect(await ingress("first")).toEqual(["allowed", 0]);
    redis.advance(60000);
    expect(await ingress("first")).toEqual(["allowed", 0]);
  });

  it("admits exactly one simultaneous $0.02 hold against $0.03 and leaves $0.01", async () => {
    const results = await Promise.all(["a", "b", "c"].map(id => reserve(id)));
    expect(results).toEqual([["reserved", "a", 100, 20000], ["budget_exhausted", 86400], ["budget_exhausted", 86400]]);
    const costs = Object.values(redis.rows()).map(row => Number(row.split(":").at(-1)));
    expect(costs).toEqual([20000]);
    expect(policy.budget - costs[0]).toBe(10000);
  });

  it("rejects $0.02 at $4.99 of $5 without creating a second hold", async () => {
    await reserve("first", { budget: 5000000, cost: 4990000 });
    expect(await reserve("second", { budget: 5000000 })).toEqual(["budget_exhausted", 86400]);
    expect(Object.keys(redis.rows())).toEqual(["first"]);
  });

  it("prevents duplicate authorisations and refunds, allowing exact equality only", async () => {
    await reserve("a");
    expect(await reserve("a")).toEqual(["duplicate", 0]);
    await settle("a");
    await settle("a", 1, 1);
    expect(redis.rows().a).toMatch(/:reconciled:50:10000$/);
    expect(await reserve("b")).toEqual(["reserved", "b", 100, 20000]);
    expect(await reserve("c", { cost: 1 })).toEqual(["budget_exhausted", 86400]);
  });

  it.each([
    ["daily", 1, "request_quota", day], ["rpm", 1, "request_quota", 60000],
    ["tpd", 199, "token_quota", day], ["tpm", 199, "token_quota", 60000],
    ["input", 199, "token_quota", 60000], ["output", 19, "token_quota", 60000],
  ] as const)("shares concurrent %s reservations across instances until the exact boundary", async (key, limit, code, window) => {
    const options = { [key]: limit, budget: 5000000 };
    const results = await Promise.all([reserve("one", options), reserve("two", options)]);
    expect(results).toEqual([["reserved", "one", 100, 20000], [code, window / 1000]]);
    redis.advance(window - 1);
    expect(await reserve("two", options)).toEqual([code, 1]);
    redis.advance(1);
    expect(await reserve("two", options)).toEqual(["reserved", "two", 100, 20000]);
  });

  it("releases verified unused tokens and cost together", async () => {
    await reserve("a", { tpm: 150 });
    expect(await reserve("b", { tpm: 150 })).toEqual(["token_quota", 60]);
    await settle("a");
    expect(await reserve("b", { tpm: 150 })).toEqual(["reserved", "b", 100, 20000]);
  });

  it("carries outstanding and late-settled calls across UTC midnight", async () => {
    redis.advance(day - 2);
    await reserve("before");
    redis.advance(2);
    expect(await reserve("after")).toEqual(["budget_exhausted", 86400]);
    await settle("before", 80, 15000);
    expect(await reserve("after")).toEqual(["budget_exhausted", 86400]);
    redis.advance(day);
    expect(await reserve("after")).toEqual(["reserved", "after", 100, 20000]);
  });

  it("resets settled cost at midnight while keeping rolling quotas", async () => {
    redis.advance(day - 1);
    await reserve("before");
    await settle("before", 80, 15000);
    redis.advance(1);
    expect(await reserve("after", { daily: 1 })).toEqual(["request_quota", 86400]);
    expect(await reserve("after")).toEqual(["reserved", "after", 100, 20000]);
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
});
