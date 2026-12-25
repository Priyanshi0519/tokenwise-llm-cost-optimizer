import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { liveIntakeAvailable, postIntake } from "../src/ai-intake/live";
import { GROQ_MODEL, prepareGroqRequest } from "../src/ai-intake/providers/groq";
import { estimateOperationalTokens } from "../src/security/operational-tokens";
import { admissionScript, ingressScript, settlementScript } from "../src/security/scripts";
import { fakeRedis } from "./fixtures/redis";
import { controlledSupportDescription, controlledSupportWorkload, description, representativeDescriptions, wireWorkload } from "./fixtures/ai-intake";
import { securityEnv } from "./fixtures/security";

vi.mock("server-only", () => ({}));

let redis: Awaited<ReturnType<typeof fakeRedis>>;
const usage = { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 };
const estimated = (input: string) => estimateOperationalTokens(prepareGroqRequest(GROQ_MODEL, input));
const retained = /:retained:131072:2048:131072:22672$/;
function output(counts: unknown, content = JSON.stringify({ overflow: false, workloads: [wireWorkload()] })) {
  return Response.json({ choices: [{ finish_reason: "stop", message: { content } }], usage: counts });
}
const groq = vi.fn<typeof fetch>();
const log = vi.fn();
const events = () => log.mock.calls.map(([entry]) => JSON.parse(entry));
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
  vi.spyOn(console, "warn").mockImplementation(log);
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
  expect(liveIntakeAvailable()).toBe(false);
  await check(await request(), 503, "feature_disabled");
  vi.stubEnv("AI_INTAKE_ENABLED", "true");
  await check(await request(undefined, ""), 503, "security_unavailable");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", undefined);
  expect(liveIntakeAvailable()).toBe(false);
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
  if (step === "admission") expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reserved:\d+:2048:\d+:22672$/)]);
});

it.each([["AI_GLOBAL_TOKENS_PER_MINUTE", "3000", "description_too_large", "combined_minute"],
  ["AI_GLOBAL_TOKENS_PER_DAY", "3000", "description_too_large", "combined_daily"],
  ["AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE", "2047", "description_too_large", "output_minute"],
  ["AI_DAILY_BUDGET_USD", "0.01", "budget_exhausted", undefined]] as const)(
  "rejects insufficient %s before dispatch", async (name, value, code, dimension) => {
    vi.stubEnv(name, value);
    await check(await request(), 429, code);
    if (dimension) expect(events()).toContainEqual(expect.objectContaining({
      event: "token_quota_detail", kind: code, dimension, usedTokens: 0, limitTokens: Number(value), retryAfter: 0,
    }));
    expect(groq).not.toHaveBeenCalled();
  });

it.each(Object.entries(representativeDescriptions))("evaluates %s on the configured Free-plan limits", async (label, input) => {
  expect(liveIntakeAvailable()).toBe(true);
  const { estimatedOperationalInputTokens, estimatedOperationalTotalTokens } = estimated(input);
  const supportsFixtureDraft = ["support", "multiple", "maximum"].includes(label);
  groq.mockImplementationOnce(async (_url, init) => {
    expect(init?.body).toBe(prepareGroqRequest(GROQ_MODEL, input).body);
    expect(Object.values(redis.rows())).toEqual([
      expect.stringMatching(new RegExp(`:reserved:${estimatedOperationalInputTokens}:2048:${estimatedOperationalTotalTokens}:22672$`)),
    ]);
    return supportsFixtureDraft ? output(usage) : output(usage, '{"overflow":false,"workloads":[]}');
  });
  const response = await request(JSON.stringify({ description: input }));
  if (label === "escapedMaximum") {
    expect(estimatedOperationalTotalTokens).toBeGreaterThan(8000);
    await check(response, 429, "description_too_large");
    expect(groq).not.toHaveBeenCalled();
    expect(Object.keys(redis.rows())).toHaveLength(0);
  } else {
    expect(estimatedOperationalTotalTokens).toBeLessThan(8000);
    if (supportsFixtureDraft) expect(response.status).toBe(200);
    else await check(response, 422, "no_workloads_found");
    expect(groq).toHaveBeenCalledOnce();
  }
});

it("does not dispatch at $4.99 of $5 with less than a single reservation left", async () => {
  const now = Date.UTC(2026, 11, 22);
  await redis.run("return redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])", ["tokenwise:{ai-intake}:ledger"],
    ["prior", `${now}:${now}:reconciled:1:4990000`]);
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
  expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reconciled:1000:500:1500:350$/)]);
});

it("cancels only a proven pre-dispatch abort", async () => {
  cancel = true;
  await check(await request(), 503, "provider_unavailable");
  expect(groq).not.toHaveBeenCalled();
  expect(Object.values(redis.rows())[0]).toMatch(/:cancelled_before_dispatch:0:0:0:0$/);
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
  expect(Object.values(redis.rows())[0]).toMatch(retained);
  expect(groq).toHaveBeenCalledOnce();
  if (status === 0) expect(events()).toContainEqual(expect.objectContaining({
    stage: "transport", category: "network", dispatched: null, usageAvailable: false,
  }));
});

it("retains the full reservation after the actual adapter timeout", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  groq.mockImplementationOnce(async (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("private timeout")));
  }));
  const pending = request();
  await vi.advanceTimersByTimeAsync(15001);
  await check(await pending, 504, "timeout");
  expect(events()).toContainEqual(expect.objectContaining({
    stage: "transport", category: "timeout", dispatched: null, usageAvailable: false,
  }));
  expect(groq).toHaveBeenCalledOnce();
  expect(Object.values(redis.rows())[0]).toMatch(retained);
});

it("settles invalid structured responses and retains missing usage on editable drafts", async () => {
  groq.mockResolvedValueOnce(output(usage, "invalid")).mockResolvedValueOnce(output(undefined));
  await check(await request(), 422, "invalid_extraction");
  expect(await (await request()).json()).toMatchObject({ ok: true, draft: { workloads: [{ name: "Support desk" }] } });
  expect(Object.values(redis.rows())).toEqual(expect.arrayContaining([
    expect.stringMatching(/:reconciled:1000:500:1500:350$/), expect.stringMatching(retained),
  ]));
  expect(groq).toHaveBeenCalledTimes(2);
});

it("keeps the hold after failed settlement and blocks more spending against it", async () => {
  vi.stubEnv("AI_DAILY_BUDGET_USD", "0.03");
  fail = settlementScript;
  await check(await request(), 503, "security_unavailable");
  expect(events()).toContainEqual(expect.objectContaining({
    event: "ai_intake_diagnostic", id: Object.keys(redis.rows())[0], stage: "settlement",
    category: "redis_settlement_failure", providerStatus: 200, dispatched: true, usageAvailable: true,
  }));
  expect(Object.values(redis.rows())[0]).toMatch(/:reserved:\d+:2048:\d+:22672$/);
  await check(await request(), 429, "budget_exhausted");
  expect(groq).toHaveBeenCalledOnce();
});

it.each([
  [400, 502, "provider_request_rejected", "invalid_request", "invalid_request_error"],
  [401, 503, "provider_unavailable", "authentication", "invalid_api_key"],
  [403, 503, "provider_unavailable", "authentication", "permission_denied"],
  [429, 429, "provider_quota", "rate_limited", "rate_limit_exceeded"],
  [500, 503, "provider_unavailable", "provider_server_failure", "server_error"],
  [503, 503, "provider_unavailable", "provider_server_failure", "service_unavailable"],
] as const)("logs upstream %i distinctly and keeps the charge with one call", async (upstream, status, code, category, type) => {
  groq.mockResolvedValueOnce(Response.json({
    error: { type, code: "mock-groq", message: description, param: "mock-redis" },
    x_groq: { id: "req_01jbd6g2qdfw2adyrt2az8hz4w" },
    usage,
  }, { status: upstream, headers: { "x-request-id": "mock-groq" } }));
  await check(await request(), status, code);
  const id = Object.keys(redis.rows())[0];
  const diagnostic = events().find(event => event.event === "ai_intake_diagnostic");
  expect(diagnostic).toMatchObject({ id, stage: "provider_http", category, providerStatus: upstream,
    providerErrorType: type, providerRequestId: "req_01jbd6g2qdfw2adyrt2az8hz4w", dispatched: true, usageAvailable: false });
  expect(diagnostic).not.toHaveProperty("providerErrorCode");
  expect(diagnostic).not.toHaveProperty("rejectedParameter");
  expect(redis.rows()[id]).toMatch(retained);
  expect(groq).toHaveBeenCalledOnce();
});

it.each([
  ["unsupported_parameter", "reasoning_effort is not supported: private", undefined, { rejectedParameter: "reasoning_effort" }],
  ["invalid_schema", "Invalid schema: missing additionalProperties. private", "invalid_json_schema", { schemaConstraint: "additionalProperties" }],
  ["provider_output_validation", "private failed generation", "json_validate_failed", {}],
] as const)("reports a bounded %s diagnostic for upstream 400", async (category, message, code, detail) => {
  groq.mockResolvedValueOnce(Response.json({ error: { type: "invalid_request_error", code, message } },
    { status: 400, headers: { "x-request-id": "req_abc123def456" } }));
  await check(await request(), 502, "provider_request_rejected");
  expect(events()).toContainEqual(expect.objectContaining({
    stage: "provider_http", category, ...(code ? { providerErrorCode: code } : {}), providerRequestId: "req_abc123def456", ...detail,
  }));
  expect(groq).toHaveBeenCalledOnce();
});

it("keeps upstream 400 classification when the error body is invalid or oversized", async () => {
  groq.mockResolvedValueOnce(new Response("private {", { status: 400, headers: { "content-length": "9000" } }));
  await check(await request(), 502, "provider_request_rejected");
  expect(events()).toContainEqual(expect.objectContaining({ stage: "provider_http", category: "invalid_request", providerStatus: 400 }));
  expect(groq).toHaveBeenCalledOnce();
});

it("distinguishes malformed completion JSON from missing or invalid usage", async () => {
  groq.mockResolvedValueOnce(new Response("private {"));
  await check(await request(), 422, "invalid_extraction");
  expect(events()).toContainEqual(expect.objectContaining({ stage: "response_parse", category: "invalid_json", dispatched: true, usageAvailable: false }));
  redis.advance(86400000);
  groq.mockResolvedValueOnce(output(undefined));
  expect((await request()).status).toBe(200);
  expect(events()).toContainEqual(expect.objectContaining({ stage: "usage_parse", category: "missing_usage", dispatched: true, usageAvailable: false }));
  redis.advance(86400000);
  groq.mockResolvedValueOnce(output({ ...usage, total_tokens: -1 }));
  expect((await request()).status).toBe(200);
  expect(events()).toContainEqual(expect.objectContaining({ stage: "usage_parse", category: "invalid_usage", dispatched: true, usageAvailable: true }));
  expect(groq).toHaveBeenCalledTimes(3);
});

it("returns an unreviewed draft for the exact controlled customer-support description", async () => {
  groq.mockResolvedValueOnce(output(usage, JSON.stringify({ overflow: false, workloads: [controlledSupportWorkload] })));
  const response = await request(JSON.stringify({ description: controlledSupportDescription }));
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({ ok: true, draft: { workloads: [{
    name: "Customer support chatbot", providerId: "openai", modelKey: "openai:gpt-6.2-sol", monthlyRequests: "10000",
    inputTokensPerRequest: "1000", outputTokensPerRequest: "200", taskType: "chat", qualityRequirement: "good_enough_is_fine",
    repeatedPrefixPercent: "0", batchEligiblePercent: "0", current: { processingMode: "standard", readTokens: "" },
    cacheHitRate: "", easyRequestPercent: "",
  }] } });
  const [workload] = body.draft.workloads;
  expect(body.draft.intake[workload.id]).toMatchObject({
    reviewed: false, requestBasis: null, modelIssue: null,
    fields: {
      name: "inferred", taskType: "inferred", qualityRequirement: "provided", providerId: "provided", modelKey: "provided",
      monthlyRequests: "provided", inputTokensPerRequest: "provided", outputTokensPerRequest: "provided",
      repeatedPrefixPercent: "defaulted", batchEligiblePercent: "defaulted", "current.processingMode": "defaulted",
      "current.readTokens": "missing", cacheHitRate: "missing", easyRequestPercent: "missing",
    },
  });
  expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reconciled:1000:500:1500:350$/)]);
  expect(groq).toHaveBeenCalledOnce();
});

it.each([
  [
    "We use OpenAI GPT-6.2 Sol for a customer support chatbot. We make 100,000 requests per month with 2,000 input tokens and 500 output tokens per request. We must stay at frontier quality. Half of our requests can be processed in batches.",
    wireWorkload({
      name: "customer support chatbot",
      requests: "100,000 requests per month", input: "2,000 input tokens", output: "500 output tokens",
      task: { value: "chat", quote: "customer support chatbot", inferred: true },
      quality: { value: "must_stay_frontier", quote: "must stay at frontier quality" },
      prefix: null, batch: undefined,
    }),
    { batchEligiblePercent: "50", repeatedPrefixPercent: "0" },
    { batchEligiblePercent: "provided", repeatedPrefixPercent: "defaulted" },
  ],
  [
    controlledSupportDescription,
    controlledSupportWorkload,
    { batchEligiblePercent: "0", repeatedPrefixPercent: "0" },
    { batchEligiblePercent: "defaulted", repeatedPrefixPercent: "defaulted" },
  ],
] as const)("accepts the TW-03 batch contract for a representative description", async (description, synthetic, values, provenance) => {
  groq.mockResolvedValueOnce(output(usage, JSON.stringify({ overflow: false, workloads: [synthetic] })));
  const response = await request(JSON.stringify({ description }));
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({ ok: true, draft: { workloads: [{ ...values }] } });
  const [line] = body.draft.workloads;
  expect(body.draft.intake[line.id]).toMatchObject({ reviewed: false, fields: provenance });
  expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reconciled:1000:500:1500:350$/)]);
  expect(groq).toHaveBeenCalledOnce();
});

const untrustedOutput = "PRIVATE_OUTPUT_MARKER";
const untrustedInput = "PRIVATE_INPUT_MARKER";
const completionContent = (workload: object = controlledSupportWorkload, overflow = false) =>
  JSON.stringify({ overflow, workloads: [workload] });

it.each([
  ["malformed completion JSON", "completion", "json_parse_failure", "$.message.content", undefined, `{${untrustedOutput}`],
  ["an omitted nullable key", "wire", "missing_required_field", "$.workloads[].cacheRead", "invalid_type",
    completionContent({ ...controlledSupportWorkload, cacheRead: undefined })],
  ["a missing nested enum", "wire", "missing_required_field", "$.workloads[].task.value", "invalid_value",
    completionContent({ ...controlledSupportWorkload, task: { quote: untrustedOutput, inferred: true } })],
  ["an unexpected key in the object name branch", "wire", "unexpected_field", "$.workloads[].name", "unrecognized_keys",
    completionContent({ ...controlledSupportWorkload, name: {
      value: "Customer support chatbot", quote: "customer support chatbot", [untrustedOutput]: true,
    } })],
  ["a bare number", "wire", "invalid_field_type", "$.workloads[].input", "invalid_type",
    completionContent({ ...controlledSupportWorkload, input: 1000 })],
  ["an invalid task enum", "wire", "invalid_enum", "$.workloads[].task.value", "invalid_value",
    completionContent({ ...controlledSupportWorkload, task: { value: untrustedOutput, quote: "customer support chatbot", inferred: true } })],
  ["an invalid quality enum", "wire", "invalid_enum", "$.workloads[].quality.value", "invalid_value",
    completionContent({ ...controlledSupportWorkload, quality: { value: untrustedOutput, quote: "Good enough quality is fine" } })],
  ["a request count without a period", "expansion", "invalid_numeric_value", "$.workloads[].requests", "custom",
    completionContent({ ...controlledSupportWorkload, requests: "10,000 requests" })],
  ["an out-of-range percentage", "expansion", "invalid_numeric_value", "$.workloads[].batchEligiblePercent.value", "too_big",
    completionContent({ ...controlledSupportWorkload, batch: "101% eligible" })],
  ["ungrounded source evidence", "source", "source_evidence_mismatch", "$.workloads[].inputTokensPerRequest", undefined,
    completionContent({ ...controlledSupportWorkload, input: `1,001 input tokens ${untrustedOutput}` })],
  ["blank evidence on an inferred name", "expansion", "provenance_validation_failure", "$.workloads[].name", "custom",
    completionContent({ ...controlledSupportWorkload, name: { value: untrustedOutput, quote: " " } })],
  ["a nonempty overflow result", "wire", "other_contract_violation", "$", "custom",
    completionContent(controlledSupportWorkload, true)],
] as const)("diagnoses %s after one dispatch without exposing content", async (_label, phase, reason, path, issueCode, content) => {
  groq.mockResolvedValueOnce(output(usage, content));
  const response = await request(JSON.stringify({ description: `${controlledSupportDescription} ${untrustedInput}` }));
  const publicBody = await response.clone().text();
  await check(response, 422, "invalid_extraction");
  expect(publicBody).not.toContain(reason);
  expect(publicBody).not.toContain(path === "$" ? '"validation"' : path);
  expect(JSON.stringify(log.mock.calls) + publicBody).not.toMatch(/PRIVATE_OUTPUT_MARKER|PRIVATE_INPUT_MARKER|Good enough quality is fine/);
  expect(events()).toContainEqual(expect.objectContaining({
    stage: phase === "completion" ? "response_parse" : "output_validation",
    providerStatus: 200, dispatched: true, usageAvailable: true,
    validation: { phase, reason, issues: [{ reason, path, ...(issueCode ? { code: issueCode } : {}),
      ...(phase === "wire" && issueCode === "invalid_type" ? { expectedType: "string|null",
        receivedType: _label === "a bare number" ? "number" : "missing" } : {}) }] },
  }));
  expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reconciled:1000:500:1500:350$/)]);
  expect(groq).toHaveBeenCalledOnce();
});

it("caps diagnostics at five allowed paths and omits untrusted keys and values", async () => {
  groq.mockResolvedValueOnce(output(usage, completionContent({ [untrustedOutput]: untrustedInput })));
  await check(await request(JSON.stringify({ description: controlledSupportDescription })), 422, "invalid_extraction");
  const diagnostic = events().find(event => event.event === "ai_intake_diagnostic");
  expect(diagnostic.validation.issues).toEqual(["name", "provider", "model", "requests", "input"].map(field => ({
    reason: "missing_required_field", path: `$.workloads[].${field}`, code: field === "name" ? "invalid_union" : "invalid_type",
    ...(field === "name" ? {} : { expectedType: "string|null", receivedType: "missing" }),
  })));
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/PRIVATE_OUTPUT_MARKER|PRIVATE_INPUT_MARKER/);
});

it("reports expected and received wire types without logging provider values", async () => {
  groq.mockResolvedValueOnce(output(usage, completionContent({ ...controlledSupportWorkload, input: 1000 })));
  await check(await request(JSON.stringify({ description: controlledSupportDescription })), 422, "invalid_extraction");
  expect(events()).toContainEqual(expect.objectContaining({
    validation: expect.objectContaining({ issues: expect.arrayContaining([expect.objectContaining({
      path: "$.workloads[].input", code: "invalid_type", expectedType: "string|null", receivedType: "number",
    })]) }),
  }));
  expect(JSON.stringify(events())).not.toContain("1000");
});

it("diagnoses an invalid choices container and settles usage", async () => {
  groq.mockResolvedValueOnce(Response.json({ choices: untrustedOutput, usage }));
  await check(await request(), 422, "invalid_extraction");
  expect(events()).toContainEqual(expect.objectContaining({
    stage: "response_parse", validation: { phase: "provider_body", reason: "invalid_field_type",
      issues: [{ reason: "invalid_field_type", code: "invalid_type", path: "$.choices" }] },
  }));
  expect(JSON.stringify(log.mock.calls)).not.toContain(untrustedOutput);
  expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reconciled:1000:500:1500:350$/)]);
});

it("diagnoses truncation even when the completion message is malformed", async () => {
  groq.mockResolvedValueOnce(Response.json({ choices: [{ finish_reason: "length", message: untrustedOutput }], usage }));
  await check(await request(), 422, "truncated_extraction");
  expect(events()).toContainEqual(expect.objectContaining({
    stage: "output_validation", category: "truncated", validation: {
      phase: "completion", reason: "truncated_response", issues: [{ reason: "truncated_response", path: "$.finish_reason" }],
    },
  }));
  expect(JSON.stringify(log.mock.calls)).not.toContain(untrustedOutput);
  expect(groq).toHaveBeenCalledOnce();
});

it("diagnoses a grounded token count beyond the resolved model limit", async () => {
  const tokenQuote = "20 million input tokens";
  groq.mockResolvedValueOnce(output(usage, completionContent({ ...controlledSupportWorkload, input: tokenQuote })));
  const source = controlledSupportDescription.replace("1,000 input tokens", tokenQuote);
  await check(await request(JSON.stringify({ description: source })), 422, "invalid_extraction");
  expect(events()).toContainEqual(expect.objectContaining({
    validation: { phase: "normalisation", reason: "invalid_numeric_value",
      issues: [{ reason: "invalid_numeric_value", path: "$.workloads[].inputTokensPerRequest" }] },
  }));
  expect(JSON.stringify(log.mock.calls)).not.toContain(tokenQuote);
});

it("admits only one concurrent full monetary hold under a $0.03 application ceiling", async () => {
  vi.stubEnv("AI_DAILY_BUDGET_USD", "0.03");
  let dispatch!: () => void;
  let finish!: (response: Response) => void;
  const dispatched = new Promise<void>(resolve => { dispatch = resolve; });
  const reply = new Promise<Response>(resolve => { finish = resolve; });
  groq.mockImplementationOnce(() => {
    dispatch();
    return reply;
  });
  const first = request();
  await dispatched;
  try {
    await check(await request(undefined, "192.0.2.2"), 429, "budget_exhausted");
    expect(Object.values(redis.rows())).toEqual([expect.stringMatching(/:reserved:\d+:2048:\d+:22672$/)]);
    expect(groq).toHaveBeenCalledOnce();
  } finally {
    finish(output(usage));
    await first;
  }
});

it.each([0, 1])("settles usage at the estimate plus %i without a halt", async delta => {
  const input = estimated(description).estimatedOperationalInputTokens + delta;
  groq.mockResolvedValueOnce(output({ prompt_tokens: input, completion_tokens: 2048 }));
  expect((await request()).status).toBe(200);
  expect(Object.values(redis.rows())[0]).toMatch(new RegExp(`:reconciled:${input}:2048:${input + 2048}:\\d+$`));
  expect((await request()).status).toBe(200);
  expect(groq).toHaveBeenCalledTimes(2);
});

it("records actual usage above the estimate and blocks further calls while the minute is exhausted", async () => {
  groq.mockResolvedValueOnce(output({ prompt_tokens: 8001, completion_tokens: 2 }));
  expect((await request()).status).toBe(200);
  expect(Object.values(redis.rows())[0]).toMatch(/:reconciled:8001:2:8003:1361$/);
  await check(await request(), 429, "token_quota");
  expect(groq).toHaveBeenCalledOnce();
  redis.advance(60000);
  expect((await request()).status).toBe(200);
});

it("charges the full operational context for invalid usage and blocks more calls during the minute", async () => {
  groq.mockResolvedValueOnce(output({ ...usage, total_tokens: 1 }));
  expect((await request()).status).toBe(200);
  expect(Object.values(redis.rows())[0]).toMatch(retained);
  await check(await request(), 429, "token_quota");
  expect(events()).toContainEqual(expect.objectContaining({
    event: "token_quota_detail", kind: "token_quota", dimension: "combined_minute",
    usedTokens: 131072, limitTokens: 8000, retryAfter: 60,
  }));
  expect(groq).toHaveBeenCalledOnce();
});

it.each([
  ["completion", { completion_tokens: 2049 }],
  ["reasoning", { completion_tokens_details: { reasoning_tokens: 2049 } }],
])("records over-bound %s and persistently stops future admissions", async (_label, counts) => {
  groq.mockResolvedValueOnce(output({ ...usage, ...counts, private: description }));
  await check(await request(), 503, "security_unavailable");
  const incident = await redis.run("return redis.call('GET', KEYS[1])", ["tokenwise:{ai-intake}:halt"], []);
  expect(incident).toContain("2049");
  expect(incident).not.toContain(description);
  redis.advance(4 * 86400000);
  await check(await request(), 503, "security_unavailable");
  expect(groq).toHaveBeenCalledOnce();
});
