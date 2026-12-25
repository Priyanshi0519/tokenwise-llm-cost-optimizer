import { describe, expect, it, vi } from "vitest";
import { MAX_DESCRIPTION_LENGTH, MAX_REQUEST_BYTES } from "../src/ai-intake/contract";
import { createIntakeHandler, readGroqConfig } from "../src/ai-intake/handler";
import { GROQ_MODEL, MAX_COMPLETION_TOKENS, type GroqConfig, type PreparedGroqRequest, type ProviderResult } from "../src/ai-intake/providers/groq";
import { liveIntakeSecurity, type IntakeSecurity } from "../src/ai-intake/security";
import { description, provided, representativeDescriptions, workload } from "./fixtures/ai-intake";

const url = "http://localhost/api/ai-intake";
const env = { AI_INTAKE_ENABLED: "true", GROQ_API_KEY: "mock-credential", GROQ_MODEL };
const usage = { prompt_tokens: 625, completion_tokens: 470, total_tokens: 1095 };
const request = (body: string, contentType = "application/json") => new Request(url, {
  method: "POST", headers: { "Content-Type": contentType }, body,
});
const validRequest = () => request(JSON.stringify({ description }));

function fixture(environment: Record<string, string | undefined> = env, securityEnabled = true) {
  const extract = vi.fn<(config: GroqConfig, request: PreparedGroqRequest, signal: AbortSignal) => Promise<ProviderResult>>()
    .mockResolvedValue({ kind: "success", extraction: { workloads: [workload()] }, usage });
  const reconcile = vi.fn(async () => "reconciled" as const);
  const reserve = vi.fn<IntakeSecurity["reserve"]>().mockResolvedValue({ kind: "reserved", id: "test-id", reconcile, cancel: vi.fn() });
  const handle = createIntakeHandler({ configuration: () => readGroqConfig(environment),
    security: securityEnabled ? () => ({ reserve, ingress: async () => null }) : () => liveIntakeSecurity(environment), extract });
  return { handle, extract, reserve, reconcile };
}

describe("POST /api/ai-intake", () => {
  it.each([
    ["empty", JSON.stringify({ description: " \n\t " })],
    ["oversized description", JSON.stringify({ description: "a".repeat(MAX_DESCRIPTION_LENGTH + 1) })],
    ["invalid JSON", "{malformed"],
    ["wrong shape", JSON.stringify({ description: 12 })],
    ["client override", JSON.stringify({ description, model: "different-model" })],
  ])("rejects %s before reserving quota or calling extraction", async (_label, body) => {
    const { handle, extract, reserve } = fixture();
    const response = await handle(request(body));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "invalid_input", message: expect.stringMatching(/split.*manual/i) } });
    expect(reserve).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
  });

  it("bounds streamed bytes without trusting Content-Length", async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      controller.enqueue(new Uint8Array(MAX_REQUEST_BYTES));
      controller.enqueue(new Uint8Array(10));
    }, cancel });
    const streamed = new Request(url, { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": "1" },
      body: stream, ...{ duplex: "half" } });
    const { handle, extract } = fixture();
    expect((await handle(streamed)).status).toBe(413);
    expect(cancel).toHaveBeenCalledOnce();
    expect(extract).not.toHaveBeenCalled();
  });

  it("validates content type and method", async () => {
    const { handle, extract } = fixture();
    expect((await handle(request(JSON.stringify({ description }), "text/plain"))).status).toBe(415);
    const wrongMethod = await handle(new Request(url));
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.get("allow")).toBe("POST");
    expect(extract).not.toHaveBeenCalled();
  });

  it.each([
    ["disabled", { ...env, AI_INTAKE_ENABLED: "false" }, true, "feature_disabled"],
    ["missing API key", { ...env, GROQ_API_KEY: "" }, true, "provider_unavailable"],
    ["unapproved model", { ...env, GROQ_MODEL: "other" }, true, "provider_unavailable"],
    ["production security gate", env, false, "security_unavailable"],
  ] as const)("blocks extraction with %s", async (_label, configuration, secure, code) => {
    const { handle, extract, reserve } = fixture(configuration, secure);
    const response = await handle(validRequest());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, error: { code } });
    expect(reserve).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
  });

  it("blocks extraction when security rejects the reservation or its backend fails", async () => {
    const { handle, extract, reserve } = fixture();
    reserve.mockResolvedValueOnce({ kind: "rate_limited" }).mockRejectedValueOnce(new Error("private backend detail"));
    expect((await handle(validRequest())).status).toBe(429);
    expect(await (await handle(validRequest())).json()).toMatchObject({ error: { code: "security_unavailable" } });
    expect(extract).not.toHaveBeenCalled();
  });

  it("reserves first, reconciles usage and sends only an editable draft and review metadata", async () => {
    const { handle, extract, reserve, reconcile } = fixture();
    const response = await handle(validRequest());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(reserve).toHaveBeenCalledWith(expect.any(Request), {
      body: expect.any(String), model: GROQ_MODEL, description, descriptionBytes: Buffer.byteLength(description),
      maxCompletionTokens: MAX_COMPLETION_TOKENS,
    });
    expect(extract.mock.calls[0][1]).toBe(reserve.mock.calls[0][1]);
    expect(reserve.mock.invocationCallOrder[0]).toBeLessThan(extract.mock.invocationCallOrder[0]);
    expect(reconcile).toHaveBeenCalledWith(usage);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, draft: { workloads: [{ modelKey: "openai:gpt-6.2-sol", monthlyRequests: "100000" }] } });
    expect(body.draft.intake[body.draft.workloads[0].id].reviewed).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/evidence|mock-credential|customer chat|total_tokens/);
  });

  it.each(Object.entries(representativeDescriptions))("prepares and admits the unchanged %s request body", async (_label, input) => {
    const { handle, extract, reserve, reconcile } = fixture();
    reserve.mockImplementationOnce(async (_request, providerRequest) => {
      expect(Object.isFrozen(providerRequest)).toBe(true);
      expect(Reflect.set(providerRequest, "body", "{}")).toBe(false);
      expect(providerRequest.descriptionBytes).toBe(Buffer.byteLength(input.trim(), "utf8"));
      return { kind: "reserved", id: "test-id", reconcile, cancel: vi.fn() };
    });
    extract.mockResolvedValueOnce({ kind: "success", extraction: { workloads: [] }, usage });
    expect(await (await handle(request(JSON.stringify({ description: input })))).json())
      .toMatchObject({ error: { code: "no_workloads_found" } });
    const prepared = reserve.mock.calls[0][1];
    expect(extract.mock.calls[0][1]).toBe(prepared);
    const body = JSON.parse(prepared.body);
    expect(JSON.parse(body.messages[1].content)).toEqual({ description: input.trim() });
  });

  it.each(["too_many_workloads", "truncated"] as const)("returns an actionable fallback for %s after accounting", async kind => {
    const { handle, extract, reconcile } = fixture();
    extract.mockResolvedValueOnce({ kind, usage });
    const response = await handle(validRequest());
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: {
      code: kind === "truncated" ? "truncated_extraction" : kind,
      message: expect.stringMatching(/manual/i),
    } });
    expect(reconcile).toHaveBeenCalledWith(usage);
  });

  it("distinguishes empty and ungrounded extractions after usage reconciliation", async () => {
    const { handle, extract, reconcile } = fixture();
    extract.mockResolvedValueOnce({ kind: "success", extraction: { workloads: [] }, usage })
      .mockResolvedValueOnce({ kind: "success", extraction: { workloads: [workload({ name: provided("fabricated", "fabricated") })] }, usage });
    const noWorkloads = await handle(validRequest());
    const invalid = await handle(new Request("http://localhost/api/ai-intake", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: "No matching facts." }),
    }));
    expect(noWorkloads.status).toBe(422);
    expect(await noWorkloads.json()).toMatchObject({ error: { code: "no_workloads_found" } });
    expect(invalid.status).toBe(422);
    expect(await invalid.json()).toMatchObject({ error: { code: "invalid_extraction" } });
    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  it("sanitises thrown errors and reconciles unknown usage conservatively", async () => {
    const { handle, extract, reconcile } = fixture();
    extract.mockRejectedValueOnce(new Error("private stack trace and mock-credential"));
    const response = await handle(validRequest());
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, error: { code: "internal_error" } });
    expect(JSON.stringify(body)).not.toMatch(/stack|mock-credential/);
    expect(reconcile).toHaveBeenCalledWith(null);
  });
});
