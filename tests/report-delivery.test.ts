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
import { projectPublicReport, publicReportSchema, type PublicReport } from "@/leads/public-report";
import { optimisePortfolio, type OptimisationPreferences, type PortfolioWorkload } from "@/optimisation";
import { landingMetadata, savedReportMetadata } from "@/social/metadata";
import type { SavedLead } from "@/leads/supabase";
import { fakeRedis } from "./fixtures/redis";
import historicalFixture from "./fixtures/social-report.json";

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
const envelope = { schemaVersion: report.schemaVersion, report };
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
    const [line] = historicalFixture.report.workloads;
    const archived = { ...historicalFixture.report, workloads: [{
      ...line, modelKey, selectedPlan: { ...line.selectedPlan,
        segments: line.selectedPlan.segments.map(segment => ({ ...segment, modelKey })),
      },
    }] };
    const result = await readPublicReport(publicId, env, mockJson({ schemaVersion: 1, report: archived }));
    expect(result).toEqual({ status: "found", report: archived });
    if (result.status !== "found") throw new Error("Expected archived report");
    const markup = renderToStaticMarkup(createElement(SavedReportDashboard, { report: result.report }));
    expect(markup).toContain(modelKey);
    expect(markup).toContain("$2,700");
    expect(markup).toContain("2024-02-01");
  });

  it("keeps a removed model readable from a historical catalogue and flags missing routing details", async () => {
    const old = historicalFixture.report;
    const [original] = old.workloads;
    const archived = { ...old, workloads: [{
      ...original, modelKey: "openai:gpt-4o", alternatives: [],
      pricingSources: ["https://openai.com/api/pricing/"],
      selectedPlan: { monthlyCost: 675, strategies: ["routing"], segments: [
        { modelKey: "openai:gpt-4o", role: "complex", mode: "standard", cacheBasis: "none" },
        { modelKey: "openai:gpt-4o-mini", role: "easy", mode: "standard", cacheBasis: "none" },
      ] },
    }] };
    const stored = await readPublicReport(publicId, env, mockJson({ schemaVersion: 1, report: archived }));
    if (stored.status !== "found") throw new Error("Expected historical report");
    const markup = renderToStaticMarkup(createElement(SavedReportDashboard, { report: stored.report }));
    expect(markup).toContain("openai:gpt-4o-mini");
    expect(markup).toContain("does not record easy-route quality or request allocations");
    expect(markup).toContain("does not record baseline quality compliance");
    expect(stored.report).toEqual(archived);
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
    expect(await readPublicReport(publicId, env, mockJson({ ...envelope, schemaVersion: 3 }))).toEqual({ status: "unsupported" });
    expect(await readPublicReport(publicId, env, mockJson({ ...envelope, schemaVersion: 1 }))).toEqual({ status: "invalid_report" });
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
      { ...envelope, report: { ...report, schemaVersion: 3 } },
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

const baseWorkload = validateDraft(exampleDraft()).submission!.workloads[0];
function projected(patch: Partial<PortfolioWorkload> = {}, preferences?: OptimisationPreferences) {
  const result = optimisePortfolio([{ ...baseWorkload, ...patch }], preferences);
  if (result.kind !== "success") throw new Error("Expected a priced report");
  return projectPublicReport(result);
}
const savedMarkup = (report: PublicReport) => renderToStaticMarkup(createElement(SavedReportDashboard, { report }));
const relaxed = () => projected({
  id: "private workload identifier",
  assumptions: { easyRequestPercent: 25, easyQualityRequirement: "cheapest_that_works", monthlyRoutingOverhead: 3 },
});

describe("version 2 quality and financial integrity", () => {
  it("publishes the relaxed Sol and Luna routing assumptions and excludes private identifiers", () => {
    const report = relaxed();
    expect(report.schemaVersion).toBe(2);
    expect(report.workloads[0]).toMatchObject({
      qualityRequirement: "must_stay_frontier", baselineQualityCompliant: true, accountingOnlyBaseline: false,
      monthlyRequests: 100_000, conditionalRouting: null,
      selectedPlan: { monthlyCost: 517.6875, routing: {
        easyRequests: 25_000, complexRequests: 75_000, easyQualityRequirement: "cheapest_that_works",
        easyModelKey: "openai:gpt-6-luna", complexModelKey: "openai:gpt-6.2-sol", monthlyOverhead: 3,
      } },
    });
    expect(JSON.stringify(report)).not.toContain("private workload identifier");
    expect(savedMarkup(report)).toContain("Relaxed easy-route quality requirement: Cheapest that works");
    expect(savedMarkup(report)).toContain("25,000 easy requests and 75,000 complex requests per month");
  });

  it("separates an illustrative routing scenario and retains the primary minimum when it applies", () => {
    const report = projected();
    const [line] = report.workloads;
    expect(line.baselineQualityCompliant).toBe(true);
    expect(line.selectedPlan.routing).toBeNull();
    expect(line.conditionalRouting?.routing).toMatchObject({
      easyQualityRequirement: "must_stay_frontier", easyRequests: 30_000, complexRequests: 70_000,
    });
    expect(report.totals.operationalMonthlyCost).toBe(675);
    expect(savedMarkup(report)).toContain("Hypothetical routing");
    expect(savedMarkup(report)).not.toContain("Relaxed easy-route quality");
    const operational = projected({ modelKey: "openai:gpt-6.3-astra", assumptions: { easyRequestPercent: 25 },
      qualityRequirement: "good_enough_is_fine", taskType: "chat" }, { allowModelSwitch: false });
    expect(operational.workloads[0].selectedPlan.routing).toMatchObject({ easyQualityRequirement: "good_enough_is_fine" });
  });

  it("marks Luna retained under a Frontier coding requirement as accounting only", () => {
    const report = projected({ modelKey: "openai:gpt-6-luna" });
    expect(report.workloads[0]).toMatchObject({ baselineQualityCompliant: false, accountingOnlyBaseline: true });
    expect(savedMarkup(report)).toContain("The retained baseline is for accounting only");
  });

  it.each([
    ["negative expenditure", (p: ReturnType<typeof relaxed>) => { p.totals.currentMonthlyCost = -1; }],
    ["monthly savings", p => { p.workloads[0].totals.monthlySavings += 1; }],
    ["annual savings", p => { p.totals.annualSavings += 1; }],
    ["savings percentage", p => { p.workloads[0].totals.savingsPercentage = 99; }],
    ["portfolio and workload mismatch", p => { p.workloads.push({ ...p.workloads[0], label: "Workload 2" }); }],
    ["request allocation", p => { p.workloads[0].selectedPlan.segments[0].monthlyRequests++; }],
    ["unsafe allocation", p => { p.workloads[0].selectedPlan.segments[0].monthlyRequests = 0.5; }],
    ["segment cost", p => { p.workloads[0].selectedPlan.segments[0].monthlyCost++; }],
    ["routing overhead", p => { p.workloads[0].selectedPlan.routing!.monthlyOverhead = 4; }],
    ["duplicate segment", p => { p.workloads[0].selectedPlan.segments[1].mode = p.workloads[0].selectedPlan.segments[0].mode; }],
    ["attribution", p => { p.totals.attribution.routing += 1; }],
    ["conditional commitment", p => { p.workloads[0].commitment.finalMonthlyCost = 0; }],
    ["invented current model", p => { p.workloads[0].alternatives.push({ modelKey: "openai:unlisted", standardMonthlyCost: 0, monthlySavings: 900 }); }],
    ["unrelated HTTPS source", p => { p.workloads[0].pricingSources = ["https://unrelated.example/pricing"]; }],
  ] satisfies [string, (report: ReturnType<typeof relaxed>) => void][])("rejects corrupted %s during stored lookup", async (_label, alter) => {
    const report = relaxed();
    alter(report);
    expect(await readPublicReport(publicId, env, mockJson({ schemaVersion: 2, report }))).toEqual({ status: "invalid_report" });
  });

  it("keeps negative marginal attribution and reconciles commitment savings independently", () => {
    const report = projected({
      modelKey: "groq:openai/gpt-oss-20b", taskType: "chat", qualityRequirement: "good_enough_is_fine",
      cache: { readTokensPerRequest: 1000 }, assumptions: { easyRequestPercent: 0 },
    });
    expect(report.totals).toMatchObject({ monthlySavings: 8.75, attribution: { caching: -4.25, batching: 13 } });
    expect(projected().totals).toMatchObject({ monthlySavings: 225, conditionalCommitmentSavings: 90, conditionalFinalMonthlyCost: 585 });
  });

  it.each([0, 1, Number.MAX_SAFE_INTEGER])("accepts real reports for %s zero, tiny or large-volume requests", monthlyRequests => {
    const report = projected({ monthlyRequests, inputTokensPerRequest: 1, outputTokensPerRequest: 0, batchEligiblePercent: 100 });
    expect(publicReportSchema.safeParse(report).success).toBe(true);
    expect(report.totals.currentMonthlyCost).toBeCloseTo(monthlyRequests / 1e6 * 2);
  });
});

describe("canonical links and success states", () => {
  it.each([
    "https://user@example.net", "https://example.net/path", "https://example.net/?x=1",
    "https://example.net/#x", "https://example.net\\evil", "http://example.net", "//example.net",
  ])("rejects noncanonical APP_BASE_URL %s", value => expect(appOrigin(value)).toBeNull());

  it.each([undefined, "http://reports.example.net", "http://localhost:3000", "https://localhost.",
    "https://127.1", "https://[::1]", "https://[::ffff:127.0.0.1]", "https://.", "ftp://reports.example.net",
  ])("uses the same production origin policy for shares, social metadata and email (%s)", value => {
    const actual = { ...env, APP_BASE_URL: value };
    expect(appOrigin(value, actual)).toBeNull();
    expect(brevoClient(actual).state).toBe("unavailable");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_BASE_URL", value);
    try {
      expect(landingMetadata().openGraph?.images).toEqual([]);
      expect(savedReportMetadata(publicId, report).alternates).toBeUndefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("permits a local test origin and rejects localhost on Vercel even with a development NODE_ENV", () => {
    expect(appOrigin("http://[::1]:3000", { NODE_ENV: "test" })).toBe("http://[::1]:3000");
    expect(appOrigin("http://localhost:3000", { NODE_ENV: "development", VERCEL_ENV: "preview" })).toBeNull();
    expect(appOrigin(env.APP_BASE_URL, env)).toBe(env.APP_BASE_URL);
    expect(brevoClient(env).state).toBe("ready");
  });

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
