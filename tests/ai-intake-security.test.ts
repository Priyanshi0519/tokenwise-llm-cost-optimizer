import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { postIntake } from "../src/ai-intake/live";
import { admissionScript, ingressScript, settlementScript } from "../src/security/scripts";
import { fakeRedis } from "./fixtures/redis";
import { description, workload } from "./fixtures/ai-intake";
import { securityEnv } from "./fixtures/security";

vi.mock("server-only", () => ({}));

let redis: Awaited<ReturnType<typeof fakeRedis>>;
const usage = { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 };
function output(counts: unknown, content = JSON.stringify({ workloads: [workload()] })) {
  return Response.json({ choices: [{ finish_reason: "stop", message: { content } }], usage: counts });
}
const groq = vi.fn<typeof fetch>();
const log = vi.fn();
const controller = () => new AbortController();
let abort: AbortController;
let fail: string | undefined;
let badReply: string | undefined;
let cancel = false;
const network = vi.fn<typeof fetch>(async (url, init) => {
  if (url === "https://api.groq.com/openai/v1/chat/completions") return groq(url, init);
  if (url !== securityEnv.UPSTASH_REDIS_REST_URL) throw new Error("Unexpected URL");
  const [command, script, count, ...fields]: string[] = JSON.parse(String(init?.body));
  if (command !== "EVAL" || script === fail) throw new Error("private transport details");
  const result = await redis.run(script, fields.slice(0, Number(count)), fields.slice(Number(count)));
  if (script === admissionScript && cancel) abort.abort();
  return Response.json({ result: script === badReply ? ["reserved", "wrong-id"] : result });
});

function request(body = JSON.stringify({ description }), ip = "192.0.2.1") {
  return postIntake(new Request("https://example.test/api/ai-intake", {
    method: "POST", signal: abort.signal, body,
    headers: { "Content-Type": "application/json", "x-vercel-forwarded-for": ip, "x-forwarded-for": "1.2.3.4" },
  }));
}

async function check(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  const text = await response.text();
  expect(JSON.parse(text)).toMatchObject({ ok: false, error: { code, message: expect.stringMatching(/manual/i) } });
  expect(text + JSON.stringify(log.mock.calls)).not.toMatch(/mock-groq|mock-redis|192\.0\.2|tokenwise:|private|Support desk|customer chat/);
}

beforeEach(async () => {
  redis = await fakeRedis();
  abort = controller();
  fail = badReply = undefined;
  cancel = false;
  groq.mockReset().mockImplementation(async () => output(usage));
  network.mockClear();
  log.mockClear();
  vi.spyOn(console, "info").mockImplementation(log);
  vi.spyOn(console, "error").mockImplementation(log);
  vi.stubGlobal("fetch", network);
  for (const [key, value] of Object.entries(securityEnv)) vi.stubEnv(key, value);
  for (const name of ["AI_GLOBAL_INPUT_TOKENS_PER_MINUTE", "AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE",
    "AI_DAILY_BUDGET_USD", "AI_GLOBAL_DAILY_REQUEST_LIMIT", "AI_PER_IP_REQUESTS_PER_MINUTE"]) vi.stubEnv(name, undefined);
});
afterEach(() => {
  redis.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("blocks disabled, misconfigured and unidentified calls without either service", async () => {
  vi.stubEnv("AI_INTAKE_ENABLED", "false");
  await check(await request(), 503, "feature_disabled");
  vi.stubEnv("AI_INTAKE_ENABLED", "true");
  await check(await request(undefined, ""), 503, "security_unavailable");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", undefined);
  await check(await request(), 503, "security_unavailable");
  expect(network).not.toHaveBeenCalled();
});

it("counts even malformed POSTs before parsing and never charges them", async () => {
  for (let i = 0; i < 5; i++) expect((await request("{")).status).toBe(400);
  const limited = await request();
  await check(limited, 429, "rate_limited");
  expect(limited.headers.get("Retry-After")).toBe("60");
  expect(groq).not.toHaveBeenCalled();
  expect(Object.keys(redis.rows())).toHaveLength(0);
  expect((await request(undefined, "192.0.2.2")).status).toBe(200);
});

it.each(["ingress", "admission"])("fails closed on unavailable or malformed %s replies", async step => {
  fail = step === "ingress" ? ingressScript : admissionScript;
  await check(await request(), 503, "security_unavailable");
  badReply = fail;
  fail = undefined;
  await check(await request(), 503, "security_unavailable");
  expect(groq).not.toHaveBeenCalled();
  if (step === "admission") expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reserved:131072:23450$/)]);
});

it.each([["AI_GLOBAL_TOKENS_PER_MINUTE", "8000", "token_quota"],
  ["AI_GLOBAL_TOKENS_PER_DAY", "10000", "token_quota"], ["AI_DAILY_BUDGET_USD", "0.01", "budget_exhausted"]])(
  "rejects insufficient %s before dispatch", async (name, value, code) => {
    vi.stubEnv(name, value);
    await check(await request(), 429, code);
    expect(groq).not.toHaveBeenCalled();
  });

it("does not dispatch at $4.99 of $5 with less than a single reservation left", async () => {
  await redis.run(admissionScript, ["tokenwise:{ai-intake}:ledger", "tokenwise:{ai-intake}:halt"],
    ["prior", 1, 4990000, 5000000, 100, 10, 500000, 1000000, 500000, 500000, 1]);
  await check(await request(), 429, "budget_exhausted");
  expect(groq).not.toHaveBeenCalled();
  expect(Object.keys(redis.rows())).toEqual(["prior"]);
});

it("shares one last request between concurrent handler instances", async () => {
  vi.stubEnv("AI_GLOBAL_DAILY_REQUEST_LIMIT", "1");
  const results = await Promise.all([request(), request(undefined, "192.0.2.2")]);
  expect(results.map(r => r.status).sort()).toEqual([200, 429]);
  await check(results.find(r => r.status === 429)!, 429, "request_quota");
  expect(groq).toHaveBeenCalledOnce();
  expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reconciled:1500:350$/)]);
});

it("cancels only a proven pre-dispatch abort", async () => {
  cancel = true;
  await check(await request(), 503, "provider_unavailable");
  expect(groq).not.toHaveBeenCalled();
  expect(Object.values(redis.rows())[0]).toMatch(/:cancelled_before_dispatch:0:0$/);
});

it.each([401, 403, 429, 500, 0])("retains full charge without retry on provider failure %i", async status => {
  groq.mockImplementationOnce(async () => {
    if (!status) throw new Error("private network error");
    return new Response("private provider error", { status, headers: { "Retry-After": "15" } });
  });
  const response = await request();
  if (status === 429) {
    await check(response, 429, "provider_quota");
    expect(response.headers.get("Retry-After")).toBe("15");
  } else await check(response, 503, "provider_unavailable");
  expect(Object.values(redis.rows())[0]).toMatch(/:retained:131072:23450$/);
  expect(groq).toHaveBeenCalledOnce();
});

it("retains the full reservation after the actual adapter timeout", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  groq.mockImplementationOnce(async (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("private timeout")));
  }));
  const pending = request();
  await vi.advanceTimersByTimeAsync(15001);
  await check(await pending, 504, "timeout");
  expect(groq).toHaveBeenCalledOnce();
  expect(Object.values(redis.rows())[0]).toMatch(/:retained:131072:23450$/);
});

it("settles invalid structured responses and retains missing usage on editable drafts", async () => {
  groq.mockResolvedValueOnce(output(usage, "invalid")).mockResolvedValueOnce(output(undefined));
  await check(await request(), 422, "invalid_extraction");
  expect(await (await request()).json()).toMatchObject({ ok: true, draft: { workloads: [{ name: "Support desk" }] } });
  expect(Object.values(redis.rows())).toEqual(expect.arrayContaining([
    expect.stringMatching(/:reconciled:1500:350$/), expect.stringMatching(/:retained:131072:23450$/),
  ]));
  expect(groq).toHaveBeenCalledTimes(2);
});

it("keeps the hold after failed settlement and blocks more spending against it", async () => {
  vi.stubEnv("AI_DAILY_BUDGET_USD", "0.03");
  fail = settlementScript;
  await check(await request(), 503, "security_unavailable");
  expect(Object.values(redis.rows())[0]).toMatch(/:reserved:131072:23450$/);
  await check(await request(), 429, "budget_exhausted");
  expect(groq).toHaveBeenCalledOnce();
});

it("records over-bound numbers and persistently stops future admissions", async () => {
  groq.mockResolvedValueOnce(output({ ...usage, completion_tokens: 6200, private: description }));
  await check(await request(), 503, "security_unavailable");
  const incident = await redis.run("return redis.call('GET', KEYS[1])", ["tokenwise:{ai-intake}:halt"], []);
  expect(incident).toContain("6200");
  expect(incident).not.toContain(description);
  redis.advance(4 * 86400000);
  await check(await request(), 503, "security_unavailable");
  expect(groq).toHaveBeenCalledOnce();
});
