import { expect, it } from "vitest";
import { accountUsage, costMicros, verifiedPricing, worstCase } from "../src/security/budget";

it("pins synchronous prices, combined context and upward rounding", () => {
  expect(verifiedPricing()).toBe(true);
  expect(costMicros(1, 0)).toBe(1);
  expect(costMicros(1000, 1000)).toBe(530);
  expect(worstCase).toEqual({ micros: 23450, tokens: 131072 });
  expect(accountUsage({ prompt_tokens: 124928, completion_tokens: 6144 })).toEqual({ state: "reconciled", ...worstCase });
});
const usage = { prompt_tokens: 1000, completion_tokens: 500 };
it("accepts a consistent optional total and includes reasoning once", () => {
  const expected = { state: "reconciled", micros: 350, tokens: 1500 };
  expect(accountUsage(usage)).toEqual(expected);
  expect(accountUsage({ ...usage, total_tokens: 1500, completion_tokens_details: { reasoning_tokens: 100 } })).toEqual(expected);
});
it.each([undefined, null, {}, { ...usage, total_tokens: 1 }, { ...usage, total_tokens: -1 },
  { ...usage, prompt_tokens: 0 }, { ...usage, completion_tokens: 1.2 }, { ...usage, prompt_tokens: "1000" },
  { ...usage, completion_tokens_details: { reasoning_tokens: 501 } }, { ...usage, reasoning_tokens: -1 },
  { ...usage, completion_tokens_details: { reasoning_tokens: "private" } },
])("keeps maximum for uncertain usage %j", raw => {
  expect(accountUsage(raw)).toEqual({ state: "retained", ...worstCase });
});
it.each([{ prompt_tokens: 131073 }, { ...usage, completion_tokens: 6145, total_tokens: -1 },
  { ...usage, total_tokens: 131073 }, { ...usage, prompt_tokens: 131000 },
  { ...usage, completion_tokens_details: { reasoning_tokens: 6145 } },
  { ...usage, total_tokens: Number.MAX_SAFE_INTEGER + 1 },
])("detects out-of-bounds usage despite other metadata errors %j", raw => {
  const charge = accountUsage({ ...raw, content: "private" });
  expect(charge.state).toBe("violation");
  expect(JSON.parse(charge.discrepancy!)).toEqual(raw);
});
