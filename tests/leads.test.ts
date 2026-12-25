import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, describe, vi } from "vitest";
import { calculatePortfolio } from "@/calculator/calculation";
import { exampleDraft } from "@/calculator/draft";
import { validateDraft } from "@/calculator/validation";
import { classifySavings } from "@/optimisation";
import { contactSchema, intentByClassification, maxLeadBodyBytes, portfolioForSubmission, reviewedReport } from "@/leads/contract";
import { handleLead } from "@/leads/handler";
import { projectPublicReport, publicReportSchema } from "@/leads/public-report";
import { leadLimiter } from "@/leads/rate-limit";
import { turnstileVerifier } from "@/leads/turnstile";
import { supabaseLeadWriter, type LeadWrite, type SaveLead } from "@/leads/supabase";
import { LeadForm } from "@/components/calculator/lead-form";
import { Results } from "@/components/calculator/report";
import { ClosingSections } from "@/components/landing/closing-sections";
import { fakeRedis } from "./fixtures/redis";

vi.mock("server-only", () => ({}));

const draft = exampleDraft();
const submission = validateDraft(draft).submission!;
const calculation = calculatePortfolio(submission);
if (calculation.result.kind !== "success") throw new Error("Expected complete example");
const report = projectPublicReport(calculation.result);
const contact = { email: " PERSON@Example.net ", intent: "report", acknowledged: true, alertConsent: false };
const config = {
  SUPABASE_URL: "https://fixture.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_synthetic_only_fixture",
};
const saved = { status: "saved", publicId: randomUUID(), created: true, emailStatus: null } as const;
const redisConfig = {
  NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", AI_INTAKE_ENABLED: "false",
  UPSTASH_REDIS_REST_URL: "https://fixture.upstash.io", UPSTASH_REDIS_REST_TOKEN: "synthetic",
  AI_IP_HMAC_SECRET: "a".repeat(64),
} as const;

async function payload() {
  return { idempotencyId: randomUUID(), contact, reviewed: await reviewedReport(report), portfolio: portfolioForSubmission(submission) };
}

function post(body: unknown, dependencies: Pick<Parameters<typeof handleLead>[1], "limit" | "save"> &
  Partial<Pick<Parameters<typeof handleLead>[1], "origin" | "deliver" | "verifyChallenge">> = {
    limit: async () => 0, save: vi.fn<SaveLead>().mockResolvedValue(saved),
  },
  contentType = "application/json", raw = false) {
  return handleLead(new Request("http://localhost/api/leads", {
    method: "POST", headers: { "Content-Type": contentType, Host: "untrusted.example", "X-Forwarded-Host": "other.example" },
    body: raw ? String(body) : JSON.stringify(body),
  }), { origin: "http://localhost:3000", deliver: async () => "disabled",
    verifyChallenge: async () => "verified", ...dependencies });
}

describe("lead submission", () => {
  it.each(["invalid", "unavailable"] as const)("blocks challenge %s before persistence", async challenge => {
    const save = vi.fn<SaveLead>();
    const deliver = vi.fn();
    const response = await post(await payload(), { limit: async () => 0, save, deliver,
      verifyChallenge: async () => challenge });
    expect(response.status).toBe(challenge === "invalid" ? 403 : 503);
    expect(save).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });
  it("fails closed when verification is not configured", async () => {
    const save = vi.fn<SaveLead>();
    const response = await post(await payload(), { limit: async () => 0, save, verifyChallenge: null });
    expect(response.status).toBe(503);
    expect(save).not.toHaveBeenCalled();
  });
  it("recomputes relaxed routing and sends the full v2 report through the existing persistence RPC", async () => {
    const fixture = { ...submission, workloads: [{
      ...submission.workloads[0], assumptions: { easyRequestPercent: 25, easyQualityRequirement: "cheapest_that_works" as const,
        monthlyRoutingOverhead: 3 },
    }] };
    const { result } = calculatePortfolio(fixture);
    if (result.kind !== "success") throw new Error("Expected a complete report");
    const expected = projectPublicReport(result);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(saved));
    const response = await post({
      idempotencyId: randomUUID(), contact, portfolio: portfolioForSubmission(fixture),
      reviewed: await reviewedReport(expected),
    }, { limit: async () => 0, save: supabaseLeadWriter(config, fetcher) });
    expect(response.status).toBe(200);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toMatch(/\/rest\/v1\/rpc\/save_tokenwise_lead_v2$/);
    const payload = JSON.parse(String(init?.body));
    expect(payload.p_report).toEqual(expected);
    expect(payload.p_report.workloads[0]).toMatchObject({ baselineQualityCompliant: true, selectedPlan: {
      monthlyCost: 517.6875, routing: { easyQualityRequirement: "cheapest_that_works" },
    } });
  });
  it.each(["400000", "8000000"])("accepts the calculator's standard CTA at the computed boundary for %s requests", async monthlyRequests => {
    const fixture = validateDraft({ ...draft, workloads: [{
      ...draft.workloads[0], monthlyRequests, inputTokensPerRequest: "70", outputTokensPerRequest: "111",
      batchEligiblePercent: "20",
    }] }).submission!;
    const { result, classification } = calculatePortfolio(fixture);
    if (result.kind !== "success" || classification === "incomplete") throw new Error("Expected a complete report");
    expect(classification).toBe("standard_report");
    const body = {
      idempotencyId: randomUUID(),
      contact: { ...contact, intent: intentByClassification[classification] },
      reviewed: await reviewedReport(projectPublicReport(result)),
      portfolio: portfolioForSubmission(fixture),
    };
    const save = vi.fn<SaveLead>().mockResolvedValue(saved);
    expect((await post(body, { limit: async () => 0, save })).status).toBe(200);
    expect(save).toHaveBeenCalledOnce();
    expect((await post({ ...body, contact: { ...contact, intent: "price_alert", alertConsent: true } },
      { limit: async () => 0, save })).status).toBe(409);
    expect(save).toHaveBeenCalledOnce();
  });

  it.each([744.01, 745, 7440, -1])("rejects %s storage hours before persistence", async billableHours => {
    const body = await payload();
    body.portfolio.workloads[0] = {
      ...body.portfolio.workloads[0], modelKey: "google:gemini-3.5-flash-lite",
      cache: { storage: { storedTokens: 1_000_000, billableHours } },
    };
    const save = vi.fn<SaveLead>();
    expect((await post(body, { limit: async () => 0, save })).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });
  it.each([
    ["1000", "price_alert", true], ["1000000", "consultation", false],
  ] as const)("passes the validated %s-request CTA intent and consent to the persistence layer", async (monthlyRequests, intent, alertConsent) => {
    const fixture = validateDraft({ ...draft, workloads: [{ ...draft.workloads[0], monthlyRequests }] }).submission!;
    const result = calculatePortfolio(fixture).result;
    if (result.kind !== "success") throw new Error("Expected a complete report");
    const save = vi.fn<SaveLead>().mockResolvedValue(saved);
    const response = await post({
      idempotencyId: randomUUID(),
      contact: { ...contact, intent, alertConsent },
      reviewed: await reviewedReport(projectPublicReport(result)),
      portfolio: portfolioForSubmission(fixture),
    }, { limit: async () => 0, save });
    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0].contact).toMatchObject({ intent, alertConsent, acknowledged: true });
  });

  it("persists server-calculated totals and returns the actual report ID and share URL without private fields", async () => {
    const save = vi.fn<SaveLead>().mockResolvedValue(saved);
    const response = await post({ ...await payload(), contact: { ...contact, company: "Private Corp", role: "Engineer", spendBand: "from_100_to_999" } }, { limit: async () => 0, save });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ code: "saved", publicId: saved.publicId, reportUrl: `http://localhost:3000/report/${saved.publicId}`, emailStatus: "disabled" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(save.mock.calls[0][0]).toMatchObject({ report, contact: { email: "person@example.net", alertConsent: false } });
    expect(report.totals).toMatchObject({ currentMonthlyCost: 900, operationalMonthlyCost: 675, monthlySavings: 225 });
    expect(JSON.stringify(save.mock.calls[0][0].report)).not.toMatch(/Private Corp|Engineer|person@example/);
  });

  it.each(["accepted", "disabled", "unavailable", "rate_limited", "uncertain", "throws"] as const)(
    "returns the configured link when email %s", async delivery => {
      const origin = "https://reports.example.net";
      const deliver = vi.fn(async () => {
        if (delivery === "throws") throw new Error("private provider detail");
        return delivery;
      });
      const response = await post(await payload(), {
        origin, limit: async () => 0, save: async () => saved, deliver,
      });
      const reportUrl = `${origin}/report/${saved.publicId}`;
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        code: "saved", publicId: saved.publicId, reportUrl, emailStatus: delivery === "throws" ? "uncertain" : delivery,
      });
      expect(deliver).toHaveBeenCalledWith(saved, report, reportUrl);
    },
  );

  it("rejects missing canonical origin before saving or dispatch", async () => {
    const save = vi.fn<SaveLead>();
    const deliver = vi.fn();
    const response = await post(await payload(), { origin: null, limit: async () => 0, save, deliver });
    expect(response.status).toBe(503);
    expect(save).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });

  it("excludes internal identifiers, private fields, AI descriptions and nested explanations", () => {
    const { result } = calculation;
    if (result.kind !== "success" || result.workloads[0].kind !== "success") throw new Error();
    const [line] = result.workloads;
    const projected = projectPublicReport({ ...result, workloads: [{
      ...line, id: "Browser ID", warnings: ["Internal warning"], alternativesReason: "Private explanation",
      sourceUrls: ["https://example.net/private-workload"],
      selectedPlan: { ...line.selectedPlan, reason: "Raw prompt and AI description" },
      ...{ company: "Some Corp", email: "person@example.net", name: "Confidential workload" },
    }] });
    expect(projected).toEqual(report);
    expect(projected.workloads[0].label).toBe("Workload 1");
    expect(publicReportSchema.safeParse({ ...projected, company: "x" }).success).toBe(false);
    expect(publicReportSchema.safeParse({ ...projected, workloads: [{ ...projected.workloads[0], email: "x" }] }).success).toBe(false);
  });

  it.each([
    ["fabricated totals", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, totals: { monthlySavings: 1000000 } }), 400],
    ["unknown model", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, portfolio: { ...p.portfolio, workloads: [{ ...p.portfolio.workloads[0], modelKey: "openai:fake" }] } }), 400],
    ["negative requests", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, portfolio: { ...p.portfolio, workloads: [{ ...p.portfolio.workloads[0], monthlyRequests: -1 }] } }), 400],
    ["21 workloads", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, portfolio: { ...p.portfolio, workloads: Array(21).fill(p.portfolio.workloads[0]) } }), 400],
    ["catalogue mismatch", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, reviewed: { ...p.reviewed, catalogueAsOf: "2000-01-01" } }), 409],
    ["calculation version mismatch", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, reviewed: { ...p.reviewed, calculationVersion: p.reviewed.calculationVersion - 1 } }), 409],
    ["review digest mismatch", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, reviewed: { ...p.reviewed, digest: "0".repeat(64) } }), 409],
    ["intent mismatch", (p: Awaited<ReturnType<typeof payload>>) => ({ ...p, contact: { ...p.contact, intent: "consultation" } }), 409],
  ] as const)("rejects %s without persisting", async (_label, mutate, status) => {
    const save = vi.fn<SaveLead>();
    expect((await post(mutate(await payload()), { limit: async () => 0, save })).status).toBe(status);
    expect(save).not.toHaveBeenCalled();
  });

  it.each([false, true])("rejects an incomplete portfolio (partial=%s)", async partial => {
    const p = await payload();
    const unresolved = { ...p.portfolio.workloads[0], modelKey: "deepseek:deepseek-v4-pro" as const };
    p.portfolio.workloads = partial ? [...p.portfolio.workloads, unresolved] : [unresolved];
    const response = await post(p);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ code: "report_unresolved" });
  });

  it.each([["content type", "{}", "text/plain", 415], ["JSON", "{", "application/json", 400],
    ["size", "x".repeat(maxLeadBodyBytes + 1), "application/json", 413]] as const)(
    "rejects invalid request %s", async (_label, body, type, status) => {
      expect((await post(body, undefined, type, true)).status).toBe(status);
    },
  );

  it("returns a sanitized outage for Redis or database errors", async () => {
    const secret = "injected secret";
    const fail = async () => { throw new Error(secret); };
    const save = vi.fn<SaveLead>().mockRejectedValue(new Error(secret));
    expect(await (await post(await payload(), { limit: fail, save })).json()).toEqual({ code: "security_unavailable" });
    expect(save).not.toHaveBeenCalled();
    const response = await post(await payload(), { limit: async () => 0, save });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "database_unavailable" });
  });

  it("propagates the retry window without calling database or a provider", async () => {
    const save = vi.fn<SaveLead>();
    const fetch = vi.spyOn(globalThis, "fetch");
    try {
      const response = await post(await payload(), { limit: async () => 99, save });
      expect(response.status).toBe(429);
      expect(response.headers.get("retry-after")).toBe("99");
      expect(save).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it("handles retry, concurrent retry and conflict through the transactional writer contract", async () => {
    const rows = new Map<string, LeadWrite>();
    const save: SaveLead = async row => {
      const prior = rows.get(row.idempotencyId);
      if (prior) return prior.canonicalPayload === row.canonicalPayload ? { ...saved, created: false } : { status: "conflict" };
      rows.set(row.idempotencyId, row);
      return saved;
    };
    const p = await payload();
    const dependencies = { limit: async () => 0, save: vi.fn(save) };
    const replay = { ...p, contact: { ...p.contact, email: "person@example.net" } };
    const results = await Promise.all([post(p, dependencies), post(replay, dependencies)]);
    expect(results.map(response => response.status)).toEqual([200, 200]);
    expect((await post(p, dependencies)).status).toBe(200);
    const conflict = await post({ ...p, contact: { ...p.contact, email: "another@example.net" } }, dependencies);
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ code: "submission_conflict" });
    expect(rows.size).toBe(1);
  });
});

describe("Turnstile verification", () => {
  const env = { NODE_ENV: "production", TURNSTILE_SECRET_KEY: "server_secret_fixture" } as NodeJS.ProcessEnv;
  it("checks success, canonical hostname and lead action with the server-only secret", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      success: true, hostname: "reports.example.net", action: "lead_submission",
    }));
    const verify = turnstileVerifier(env, "https://reports.example.net", fetcher)!;
    expect(await verify("single-use-token")).toBe("verified");
    const [, init] = fetcher.mock.calls[0];
    expect(String(init?.body)).toContain("secret=server_secret_fixture");
    expect(String(init?.body)).toContain("response=single-use-token");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
  it.each([
    [{ success: false, hostname: "reports.example.net", action: "lead_submission" }, "invalid"],
    [{ success: true, hostname: "other.example.net", action: "lead_submission" }, "invalid"],
    [{ success: true, hostname: "reports.example.net", action: "other" }, "invalid"],
  ] as const)("rejects provider result %j", async (result, expected) => {
    const verify = turnstileVerifier(env, "https://reports.example.net", vi.fn<typeof fetch>().mockResolvedValue(Response.json(result)))!;
    expect(await verify("single-use-token")).toBe(expected);
  });
  it("rejects missing tokens and handles provider timeouts as unavailable", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new Error("timeout"));
    const verify = turnstileVerifier(env, "https://reports.example.net", fetcher)!;
    expect(await verify(undefined)).toBe("invalid");
    expect(fetcher).not.toHaveBeenCalled();
    expect(await verify("single-use-token")).toBe("unavailable");
  });
  it("permits only an explicit non-Vercel local development bypass", () => {
    expect(turnstileVerifier({ NODE_ENV: "development", TURNSTILE_DEV_BYPASS: "true" } as NodeJS.ProcessEnv,
      "http://localhost:3000")).not.toBeNull();
    expect(turnstileVerifier({ NODE_ENV: "production", TURNSTILE_DEV_BYPASS: "true" } as NodeJS.ProcessEnv,
      "https://reports.example.net")).toBeNull();
    expect(turnstileVerifier({ NODE_ENV: "development", VERCEL: "1", TURNSTILE_DEV_BYPASS: "true" } as NodeJS.ProcessEnv,
      "https://preview.example.net")).toBeNull();
  });
});

describe("validation and CTA", () => {
  it.each([[49.99, "price_alert"], [50, "report"], [1000, "report"], [1000.01, "consultation"]] as const)(
    "maps %s to %s", (monthlySavings, intent) => {
      const classification = classifySavings({ kind: "success", monthlySavings });
      expect(classification !== "incomplete" && intentByClassification[classification]).toBe(intent);
    },
  );
  it("has no incomplete report intent", () => {
    expect(intentByClassification).not.toHaveProperty(classifySavings({ kind: "invalid_input", issues: [] }));
  });
  it("accepts personal email and optional fields, with explicit consent for alerts only", () => {
    expect(contactSchema.parse(contact)).toMatchObject({ email: "person@example.net", alertConsent: false });
    expect(contactSchema.safeParse({ ...contact, intent: "price_alert", alertConsent: true }).success).toBe(true);
  });
  it.each([{ email: "bad" }, { company: "x".repeat(121) }, { role: "x".repeat(101) }, { intent: "unknown" },
    { intent: "price_alert" }, { alertConsent: true }, { acknowledged: false }, { spendBand: "x" }, { marketingConsent: true },
  ])("rejects invalid contact fields %j", fields => {
    expect(contactSchema.safeParse({ ...contact, ...fields }).success).toBe(false);
  });
});

describe("lead capture rendering", () => {
  it.each([
    ["report", "Save my report"],
    ["price_alert", "Tell me when prices drop for my stack"],
    ["consultation", "Register interest in a Meterline call"],
  ] as const)("renders labelled controls and acknowledgement for %s", (intent, label) => {
    if (calculation.result.kind !== "success") throw new Error();
    const markup = renderToStaticMarkup(createElement(LeadForm, { intent, submission, result: calculation.result }));
    expect(markup).toContain(`aria-label="${label}"`);
    expect(markup).toContain('for="lead-email"');
    expect(markup).toContain('name="acknowledged"');
    expect(markup).toContain("Anyone with the link");
    expect(markup.includes('name="alertConsent"')).toBe(intent === "price_alert");
    if (intent === "price_alert") {
      const checkbox = markup.match(/<input[^>]*name="alertConsent"[^>]*>/)?.[0];
      expect(checkbox).toContain('type="checkbox"');
      expect(checkbox).toContain('required=""');
      expect(checkbox).not.toContain('checked=');
    }
  });

  it("puts the consultation link after the totals and the email field inside its results action", () => {
    if (calculation.result.kind !== "success") throw new Error("Expected a complete report");
    const markup = renderToStaticMarkup(createElement(Results, {
      calculation: { ...calculation, classification: "meterline_consultation" },
      names: new Map(), onEdit: () => {},
      actions: { meterline_consultation: createElement(LeadForm, { intent: "consultation", submission, result: calculation.result }) },
    }));
    expect(markup.indexOf('id="portfolio-summary"')).toBeLessThan(markup.indexOf('href="#report-action"'));
    expect(markup.indexOf('id="report-action"')).toBeLessThan(markup.indexOf('id="lead-email"'));
    expect(markup).toContain("Meterline is fictional. Use this demo form to register your interest in a call.");
  });

  it("does not render a lead action for an incomplete report", () => {
    const result = { kind: "invalid_input", issues: [] } as const;
    const markup = renderToStaticMarkup(createElement(Results, {
      calculation: { result: { ...result, issues: [] }, classification: "incomplete" },
      names: new Map(), onEdit: () => {},
      actions: { standard_report: createElement("form", { "aria-label": "Save my report" }) },
    }));
    expect(markup).toContain("Complete your estimate");
    expect(markup).not.toContain("Save my report");
  });
});

it("publishes the same storage and sharing disclosures on the landing page and in both documents", () => {
  const landing = renderToStaticMarkup(createElement(ClosingSections));
  const copy = readFileSync("LANDING_COPY.md", "utf8");
  const readme = readFileSync("README.md", "utf8").replace(/\s+/g, " ");
  for (const question of ["Is my data stored?", "What happens when I save or share a report?"]) {
    const paragraph = copy.split(`### ${question}`)[1]?.trim().split(/\r?\n\r?\n/)[0];
    expect(paragraph).toBeTruthy();
    expect(landing).toContain(paragraph);
    expect(readme).toContain(paragraph);
  }
});

describe("server transport and rate limit", () => {
  it("fails closed for missing config, bad origins, or a publishable/legacy key", () => {
    expect(supabaseLeadWriter({})).toBeNull();
    expect(supabaseLeadWriter({ ...config, SUPABASE_URL: "https://fixture.supabase.co/other" })).toBeNull();
    expect(supabaseLeadWriter({ ...config, SUPABASE_SECRET_KEY: "sb_publishable_example" })).toBeNull();
    expect(supabaseLeadWriter({ SUPABASE_URL: config.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: "legacy" })).toBeNull();
    expect(readFileSync("src/leads/supabase.ts", "utf8")).toMatch(/^import "server-only"/);
  });

  it("sends only server-authorized RPCs with generated UUIDs and sanitized failures", async () => {
    const calls: Record<string, string>[] = [];
    const fetcher: typeof fetch = async (url, init) => {
      expect(String(url)).toBe("https://fixture.supabase.co/rest/v1/rpc/save_tokenwise_lead_v2");
      expect(new Headers(init?.headers).get("apikey")).toBe(config.SUPABASE_SECRET_KEY);
      expect(new Headers(init?.headers).has("authorization")).toBe(false);
      expect(init?.redirect).toBe("error");
      calls.push(JSON.parse(String(init?.body)));
      return calls.length < 3 ? Response.json(calls.length === 1 ? saved : { ...saved, created: false }) : Response.json({ message: "secret" }, { status: 500 });
    };
    const save = supabaseLeadWriter(config, fetcher)!;
    const write = { idempotencyId: randomUUID(), canonicalPayload: "normalized", report, contact: contactSchema.parse(contact) };
    expect(await save(write)).toEqual(saved);
    expect(await save(write)).toEqual({ ...saved, created: false });
    await expect(save(write)).rejects.toThrow(/^Database unavailable$/);
    expect(calls[0].p_fingerprint).toBe(calls[1].p_fingerprint);
    expect(calls[0].p_public_id).toMatch(/^[0-9a-f-]{14}4[0-9a-f-]{3}-[89ab][0-9a-f-]+$/);
    expect(calls[0].p_public_id).not.toBe(calls[1].p_public_id);
  });

  it.each([null, "saved", { status: "saved", created: true, emailStatus: null },
    { ...saved, publicId: "invalid" }, { ...saved, email: "private@example.net" }])(
    "fails closed on a malformed save result %j", async outcome => {
      const save = supabaseLeadWriter(config, async () => Response.json(outcome))!;
      await expect(save({
        idempotencyId: randomUUID(), canonicalPayload: "normalized", report, contact: contactSchema.parse(contact),
      })).rejects.toThrow(/^Database unavailable$/);
    },
  );

  it("limits each trusted IP, expires the separate namespace and never writes the AI ledger", async () => {
    const redis = await fakeRedis();
    const evaluate = vi.fn(redis.run);
    const limit = leadLimiter(redisConfig, evaluate)!;
    const headers = new Headers({ "x-vercel-forwarded-for": "192.0.2.1" });
    try {
      for (let i = 0; i < 5; i++) expect(await limit(headers)).toBe(0);
      expect(await limit(headers)).toBe(600);
      expect(await limit(new Headers({ "x-vercel-forwarded-for": "192.0.2.2" }))).toBe(0);
      await expect(limit(new Headers({ "x-forwarded-for": "192.0.2.3" }))).rejects.toThrow();
      redis.advance(600_000);
      expect(await limit(headers)).toBe(0);
      expect(redis.rows()).toEqual({});
      expect(evaluate.mock.calls.every(([, [key]]) => /^tokenwise:\{leads\}:v1:ip:[a-f0-9]{64}$/.test(key))).toBe(true);
    } finally {
      redis.close();
    }
  });
});
