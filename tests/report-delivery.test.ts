import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { calculatePortfolio } from "@/calculator/calculation";
import { exampleDraft } from "@/calculator/draft";
import { validateDraft } from "@/calculator/validation";
import { SavedReportDashboard } from "@/components/calculator/saved-report";
import { SavedReportActions } from "@/components/calculator/saved-report-actions";
import ReportNotFound from "@/app/report/[publicId]/not-found";
import { appOrigin, publicReportUrl } from "@/leads/app-origin";
import { brevoClient } from "@/leads/brevo";
import { reportDelivery } from "@/leads/deliver-report";
import { savedReportSchema } from "@/leads/delivery-contract";
import { dailyEmailLimit, reportEmailLimiter } from "@/leads/email-limit";
import { reportEmail } from "@/leads/email-template";
import { maxPublicReportResponseBytes, readPublicReport } from "@/leads/read-public-report";
import { projectPublicReport } from "@/leads/public-report";
import type { SavedLead } from "@/leads/supabase";
import { fakeRedis } from "./fixtures/redis";

vi.mock("server-only", () => ({}));

const env: NodeJS.ProcessEnv = {
  NODE_ENV: "production",
  SUPABASE_URL: "https://fixture.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_offline_fixture_only",
  UPSTASH_REDIS_REST_URL: "https://fixture.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "offline-redis-fixture",
  AI_IP_HMAC_SECRET: "ab".repeat(32),
  EMAIL_ENABLED: "true",
  BREVO_API_KEY: "offline-brevo-fixture",
  EMAIL_FROM_NAME: "TokenWise",
  EMAIL_FROM_ADDRESS: "sender@example.net",
  APP_BASE_URL: "https://reports.example.net",
};
const publicId = randomUUID();
const reportUrl = publicReportUrl(env.APP_BASE_URL!, publicId);
const deliveryId = randomUUID();
const recipient = "recipient@example.net";
const { result } = calculatePortfolio(validateDraft(exampleDraft()).submission!);
if (result.kind !== "success") throw new Error("Expected a complete report fixture");
const report = { ...projectPublicReport(result), catalogueAsOf: "2024-01-10", catalogueVerifiedAt: "2024-02-01" };
const envelope = { schemaVersion: 1, report };
const saved: SavedLead = { status: "saved", publicId, created: true, emailStatus: null };
const mockJson = (value: unknown, status = 200) => vi.fn<typeof fetch>().mockImplementation(
  async () => Response.json(value, { status }),
);

describe("public report retrieval and privacy", () => {
  it("uses a bounded server-only lookup and keeps the stored catalogue dates and amounts", async () => {
    const database = mockJson(envelope);
    expect(await readPublicReport(publicId.toUpperCase(), env, database)).toEqual({ status: "found", report });
    const [url, init] = database.mock.calls[0];
    expect(String(url)).toBe("https://fixture.supabase.co/rest/v1/rpc/get_tokenwise_public_report");
    expect(JSON.parse(String(init?.body))).toEqual({ p_public_id: publicId });
    expect(init).toMatchObject({ cache: "no-store", method: "POST", redirect: "error" });
    expect(new Headers(init?.headers).get("apikey")).toBe(env.SUPABASE_SECRET_KEY);
  });

  it("keeps archived Sonnet 5.5 estimates readable after the active legacy correction", async () => {
    const modelKey = "anthropic:claude-sonnet-5-5";
    const [line] = report.workloads;
    const archived = { ...report, workloads: [{
      ...line, modelKey, selectedPlan: { ...line.selectedPlan,
        segments: line.selectedPlan.segments.map(segment => ({ ...segment, modelKey })),
      },
    }] };
    const result = await readPublicReport(publicId, env, mockJson({ ...envelope, report: archived }));
    expect(result).toEqual({ status: "found", report: archived });
    if (result.status !== "found") throw new Error("Expected archived report");
    const markup = renderToStaticMarkup(createElement(SavedReportDashboard, { report: result.report }));
    expect(markup).toContain(modelKey);
    expect(markup).toContain("$2,700");
    expect(markup).toContain("2024-02-01");
  });

  it.each(["invalid", "00000000-0000-0000-0000-000000000000", publicId + "/extra"])(
    "rejects invalid public UUID %s before reaching the database", async invalid => {
      const database = mockJson(null);
      expect(await readPublicReport(invalid, env, database)).toEqual({ status: "invalid_id" });
      expect(database).not.toHaveBeenCalled();
    },
  );

  it("distinguishes a missing report from database failure and unsupported versions", async () => {
    expect(await readPublicReport(publicId, env, mockJson(null))).toEqual({ status: "not_found" });
    expect(await readPublicReport(publicId, env, mockJson(null, 503))).toEqual({ status: "unavailable" });
    expect(await readPublicReport(publicId, env, mockJson({ ...envelope, schemaVersion: 2 }))).toEqual({ status: "unsupported" });
    const oversized = mockJson({ ...envelope, padding: "x".repeat(maxPublicReportResponseBytes) });
    expect(await readPublicReport(publicId, env, oversized)).toEqual({ status: "unavailable" });
  });

  it.each(["email", "company", "name", "rawDescription", "internalId", "submissionFingerprint"])(
    "rejects stored payloads with a private %s field", async field => {
      const malformed = { ...report, workloads: [{ ...report.workloads[0], [field]: "private string" }] };
      expect(await readPublicReport(publicId, env, mockJson({ ...envelope, report: malformed }))).toEqual({ status: "invalid_report" });
    },
  );

  it("rejects malformed envelopes, unsafe pricing links and unsupported nested shapes", async () => {
    for (const value of [
      { ...envelope, submissionId: randomUUID() },
      { ...envelope, report: { ...report, schemaVersion: 2 } },
      { ...envelope, report: { ...report, totals: { ...report.totals, monthlySavings: "225" } } },
      { ...envelope, report: { ...report, workloads: [{ ...report.workloads[0], pricingSources: ["javascript:alert(1)"] }] } },
    ]) {
      expect(await readPublicReport(publicId, env, mockJson(value))).toEqual({ status: "invalid_report" });
    }
  });

  it("renders public-only report content, accessible chart text and a useful not-found action", () => {
    const markup = renderToStaticMarkup(createElement(SavedReportDashboard, { report }));
    for (const content of [
      "Projected annual savings", "$2,700", "$900", "$675", "$225", "Savings by strategy",
      "Workload 1", "Recommended plan", "Conditional savings opportunities", "2024-02-01", "Official pricing references",
    ]) expect(markup).toContain(content);
    expect(markup).not.toMatch(/<form|lead-email|private string|submissionId/);
    expect(renderToStaticMarkup(createElement(ReportNotFound))).toContain('href="/calculator"');
    expect(readFileSync("src/app/report/[publicId]/page.tsx", "utf8")).not.toMatch(/deliver-report|brevo|LeadForm/);
    expect(readFileSync("src/app/api/leads/route.ts", "utf8")).toMatch(/export async function POST/);
  });
});

describe("canonical links and success states", () => {
  it.each([
    "https://user@example.net", "https://example.net/path", "https://example.net/?x=1",
    "https://example.net/#x", "https://example.net\\evil", "http://example.net", "//example.net",
  ])("rejects noncanonical APP_BASE_URL %s", value => expect(appOrigin(value)).toBeNull());

  it("normalizes the configured origin and accepts only matching share URLs", () => {
    expect(appOrigin("http://localhost:3000/")).toBe("http://localhost:3000");
    expect(appOrigin("https://REPORTS.EXAMPLE.NET:443/")).toBe(env.APP_BASE_URL);
    const receipt = { code: "saved", publicId, reportUrl, emailStatus: "accepted" };
    expect(savedReportSchema.parse(receipt)).toEqual(receipt);
    expect(savedReportSchema.safeParse({ ...receipt, reportUrl: "not a URL" }).success).toBe(false);
    expect(savedReportSchema.safeParse({ ...receipt, publicId: randomUUID() }).success).toBe(false);
  });

  it.each([
    ["accepted", "Brevo accepted the email for sending. Inbox delivery is unconfirmed."],
    ["disabled", "Email sending is disabled."],
    ["unavailable", "The email could not be sent."],
    ["rate_limited", "Email sending is temporarily rate limited."],
    ["uncertain", "Email delivery status could not be confirmed."],
  ] as const)("renders the same confirmed share link for %s email", (emailStatus, message) => {
    const markup = renderToStaticMarkup(createElement(SavedReportActions, {
      saved: { code: "saved", publicId, reportUrl, emailStatus }, message: "",
    }));
    expect(markup).toContain(message);
    expect(markup).toContain("Report saved. Your shareable link is ready.");
    expect(markup).toContain("Copy link");
    expect(markup).toContain(`href="${reportUrl}"`);
    expect(markup).toContain("readOnly");
  });
});

describe("Brevo transactional email", () => {
  it.each([
    [{ EMAIL_ENABLED: "false" }, "disabled"],
    [{ EMAIL_ENABLED: undefined }, "disabled"],
    [{ EMAIL_ENABLED: "yes" }, "unavailable"],
    [{ BREVO_API_KEY: undefined }, "unavailable"],
    [{ EMAIL_FROM_ADDRESS: "not-a-mailbox" }, "unavailable"],
    [{ EMAIL_FROM_NAME: "TokenWise\r\nBCC" }, "unavailable"],
    [{ APP_BASE_URL: "http://localhost:3000" }, "unavailable"],
  ])("performs no network request with %j configuration", (override, state) => {
    const provider = mockJson(null);
    expect(brevoClient({ ...env, ...override }, provider).state).toBe(state);
    expect(provider).not.toHaveBeenCalled();
  });

  it("allows the local origin only for development sends and builds the documented single-recipient request", async () => {
    const provider = mockJson({ messageId: "<fixture-message>" }, 201);
    const localUrl = publicReportUrl("http://localhost:3000", publicId);
    const client = brevoClient({ ...env, NODE_ENV: "development", APP_BASE_URL: "http://localhost:3000" }, provider);
    if (client.state !== "ready") throw new Error("Expected ready Brevo client");
    expect(await client.send(recipient, deliveryId, report, localUrl)).toEqual({ status: "accepted", messageId: "<fixture-message>" });
    const [url, init] = provider.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
    expect(new Headers(init?.headers).get("api-key")).toBe(env.BREVO_API_KEY);
    expect(JSON.parse(String(init?.body))).toEqual({
      sender: { name: "TokenWise", email: env.EMAIL_FROM_ADDRESS }, to: [{ email: recipient }],
      headers: { IdempotencyKey: deliveryId }, ...reportEmail(report, localUrl),
    });
  });

  it("renders both formats and escapes dynamic HTML", () => {
    const email = reportEmail({ ...report, catalogueVerifiedAt: '<script>"&</script>' }, reportUrl + '?x="&y=1');
    expect(email.subject).toBe("Your TokenWise AI savings report");
    expect(email.textContent).toContain(reportUrl);
    expect(email.textContent).toContain("Percentage savings: 25%");
    expect(email.htmlContent).toContain("&lt;script&gt;&quot;&amp;&lt;/script&gt;");
    expect(email.htmlContent).toContain('?x=&quot;&amp;y=1');
    expect(email.htmlContent).not.toContain("<script>");
    const zero = reportEmail({ ...report, totals: { ...report.totals, savingsPercentage: null } }, reportUrl);
    expect(zero.textContent).not.toContain("Percentage savings");
    expect(zero.htmlContent).not.toContain("Percentage savings");
  });

  it.each([
    [400, { code: "invalid_parameter" }, { status: "failed", category: "rejected" }],
    [400, { code: "duplicate_parameter" }, { status: "unknown", category: "ambiguous" }],
    [403, "private provider message", { status: "failed", category: "rejected" }],
    [429, {}, { status: "failed", category: "rate_limited" }],
    [503, {}, { status: "unknown", category: "ambiguous" }],
    [201, {}, { status: "unknown", category: "ambiguous" }],
  ])("classifies HTTP %s with payload %j without retry", async (status, value, expected) => {
    const provider = mockJson(value, status);
    const client = brevoClient(env, provider);
    if (client.state !== "ready") throw new Error("Expected ready Brevo client");
    expect(await client.send(recipient, deliveryId, report, reportUrl)).toEqual(expected);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("uses a bounded abort signal and treats a timeout as ambiguous", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(AbortSignal.abort(new DOMException("timeout", "TimeoutError")));
    const provider = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => {
      options?.signal?.throwIfAborted();
      throw new Error("Expected timeout signal");
    });
    try {
      const client = brevoClient(env, provider);
      if (client.state !== "ready") throw new Error("Expected ready Brevo client");
      expect(await client.send(recipient, deliveryId, report, reportUrl)).toEqual({ status: "unknown", category: "ambiguous" });
      expect(timeout).toHaveBeenCalledWith(4000);
      expect(provider).toHaveBeenCalledTimes(1);
    } finally {
      timeout.mockRestore();
    }
  });
});

describe("email quota and dispatch", () => {
  it("caps the recipient and global counters atomically until UTC midnight using only HMAC identifiers", async () => {
    const redis = await fakeRedis();
    const evaluate = vi.fn(redis.run);
    const limit = reportEmailLimiter(env, evaluate)!;
    try {
      expect(await limit(recipient)).toBe(true);
      expect(await limit(recipient.toUpperCase())).toBe(true);
      expect(await limit(recipient)).toBe(false);
      for (let i = 2; i < dailyEmailLimit; i++) expect(await limit(`person${i}@example.net`)).toBe(true);
      expect(await limit("another@example.net")).toBe(false);
      redis.advance(86_399_999);
      expect(await limit("another@example.net")).toBe(false);
      redis.advance(1);
      expect(await limit(recipient)).toBe(true);
      expect(evaluate.mock.calls.every(([, [global, key]]) =>
        global === "tokenwise:{report-email}:v1:global" && /^tokenwise:\{report-email\}:v1:recipient:[a-f0-9]{64}$/.test(key),
      )).toBe(true);
      expect(evaluate.mock.calls[0][1][1]).toBe(evaluate.mock.calls[1][1][1]);
      expect(redis.rows()).toEqual({});
    } finally {
      redis.close();
    }
  });

  function mockDeliveryDatabase(settle: boolean, storedRecipient = recipient) {
    let claimed = false;
    return vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname;
      const payload = JSON.parse(String(init?.body));
      if (path.endsWith("/claim_tokenwise_report_email")) {
        expect(payload).toEqual({ p_public_id: publicId });
        if (claimed) return Response.json(null);
        claimed = true;
        return Response.json({ deliveryId, recipient: storedRecipient });
      }
      expect(path).toBe("/rest/v1/rpc/settle_tokenwise_report_email");
      expect(payload.p_delivery_id).toBe(deliveryId);
      return Response.json(settle);
    });
  }

  it("allows at most one dispatch during competing claims and uses the persisted recipient", async () => {
    const databaseFetch = mockDeliveryDatabase(true);
    const brevoFetch = mockJson({ messageId: "<fixture-message>" }, 201);
    const deliver = reportDelivery(env, { databaseFetch, brevoFetch, redisEval: async () => 1 });
    expect((await Promise.all([deliver(saved, report, reportUrl), deliver(saved, report, reportUrl)])).sort()).toEqual(["accepted", "uncertain"]);
    expect(await deliver({ ...saved, created: false, emailStatus: "accepted" }, report, reportUrl)).toBe("accepted");
    expect(brevoFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(brevoFetch.mock.calls[0][1]?.body)).to).toEqual([{ email: recipient }]);
  });

  it.each([
    [true, 503, "uncertain", "unknown"],
    [false, 201, "uncertain", "accepted"],
    [true, 403, "unavailable", "failed"],
    [true, 429, "rate_limited", "failed"],
  ] as const)("preserves the claim after settlement=%s and provider status %s", async (settle, status, expected, storedStatus) => {
    const databaseFetch = mockDeliveryDatabase(settle);
    const brevoFetch = mockJson({ messageId: "<fixture-message>" }, status);
    const deliver = reportDelivery(env, { databaseFetch, brevoFetch, redisEval: async () => 1 });
    expect(await deliver(saved, report, reportUrl)).toBe(expected);
    expect(JSON.parse(String(databaseFetch.mock.calls[1][1]?.body)).p_status).toBe(storedStatus);
    expect(await deliver({ ...saved, created: false, emailStatus: expected }, report, reportUrl)).toBe(expected);
    expect(await deliver(saved, report, reportUrl)).toBe("uncertain");
    expect(brevoFetch).toHaveBeenCalledTimes(1);
  });

  it.each([0, -1, "1", null])("fails closed when quota returns %j", async value => {
    const databaseFetch = mockDeliveryDatabase(true);
    const brevoFetch = mockJson({}, 201);
    const deliver = reportDelivery(env, { databaseFetch, brevoFetch, redisEval: async () => value });
    expect(await deliver(saved, report, reportUrl)).toBe(value === 0 ? "rate_limited" : "unavailable");
    expect(brevoFetch).not.toHaveBeenCalled();
  });

  it("fails closed when Redis throws, replay is ineligible, or a fictional address is persisted", async () => {
    const databaseFetch = mockDeliveryDatabase(true);
    const brevoFetch = mockJson({}, 201);
    const deliver = reportDelivery(env, { databaseFetch, brevoFetch, redisEval: async () => { throw new Error("Redis down"); } });
    expect(await deliver({ ...saved, created: false }, report, reportUrl)).toBe("unavailable");
    expect(databaseFetch).not.toHaveBeenCalled();
    expect(await deliver(saved, report, reportUrl)).toBe("unavailable");
    const fictional = reportDelivery(env, { databaseFetch: mockDeliveryDatabase(true, "smoke@example.invalid"), brevoFetch, redisEval: async () => 1 });
    expect(await fictional(saved, report, reportUrl)).toBe("unavailable");
    expect(brevoFetch).not.toHaveBeenCalled();
  });
});
