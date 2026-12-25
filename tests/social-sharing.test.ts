import { mkdir, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as landingImage } from "@/app/opengraph-image/route";
import { GET as reportImage } from "@/app/report/[publicId]/opengraph-image/route";
import { generateMetadata } from "@/app/report/[publicId]/page";
import { metadata as reportLayoutMetadata } from "@/app/report/[publicId]/layout";
import { publicReportSchema, type PublicReport } from "@/leads/public-report-schema";
import { landingMetadata } from "@/social/metadata";
import { reportPreview } from "@/social/report-preview";
import { optimisePortfolio } from "@/optimisation";
import { projectPublicReport } from "@/leads/public-report";
import fixture from "./fixtures/social-report.json";

vi.mock("server-only", () => ({}));

const origin = "https://reports.example.net";
const nativeFetch = globalThis.fetch;
const id = "a1234567-1234-4234-8234-123456789abc";
const reportUrl = `${origin}/report/${id}`;
const imageUrl = `${reportUrl}/opengraph-image`;
const report = publicReportSchema.parse(fixture.report);
const params = (publicId = id) => ({ params: Promise.resolve({ publicId }) });
const request = new Request("http://untrusted.example/irrelevant", {
  headers: { host: "untrusted.example", "x-forwarded-host": "forwarded.example" },
});

const zero = {
  ...report.totals, operationalMonthlyCost: 900, operationalAnnualCost: 10800,
  monthlySavings: 0, annualSavings: 0, savingsPercentage: 0,
};
const baseless = {
  ...zero, currentMonthlyCost: 0, currentAnnualCost: 0,
  operationalMonthlyCost: 0, operationalAnnualCost: 0, savingsPercentage: null,
};
const large = {
  ...report.totals, currentMonthlyCost: 987654321098765.43, operationalMonthlyCost: 876543210987654.32,
  monthlySavings: 111111110111111.11, annualSavings: 1333333321333333.32, savingsPercentage: 11.25,
};

function historicalWithTotals(currentMonthlyCost: number, operationalMonthlyCost: number) {
  const monthlySavings = currentMonthlyCost - operationalMonthlyCost;
  const totals = {
    currentMonthlyCost, currentAnnualCost: currentMonthlyCost * 12,
    operationalMonthlyCost, operationalAnnualCost: operationalMonthlyCost * 12,
    monthlySavings, annualSavings: monthlySavings * 12,
    savingsPercentage: currentMonthlyCost === 0 ? null : monthlySavings / currentMonthlyCost * 100,
    attribution: { modelSwitch: 0, routing: 0, caching: 0, batching: monthlySavings },
  };
  const [line] = fixture.report.workloads;
  return { ...fixture, report: {
    ...fixture.report, totals: { ...totals, conditionalCommitmentSavings: 0, conditionalFinalMonthlyCost: operationalMonthlyCost },
    workloads: [{ ...line, totals, selectedPlan: { ...line.selectedPlan, monthlyCost: operationalMonthlyCost },
      commitment: { ...line.commitment, monthlySavings: 0, finalMonthlyCost: operationalMonthlyCost } }],
  } };
}

function database(payload: unknown = fixture, status = 200) {
  const mock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(payload, { status }));
  const fetcher: typeof fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("data:")) return nativeFetch(input, init); // Bundled renderer WASM.
    if (url === "https://fixture.supabase.co/rest/v1/rpc/get_tokenwise_public_report") return mock(input, init);
    throw new Error("Unexpected network request during offline social preview test");
  };
  vi.stubGlobal("fetch", fetcher);
  return mock;
}

async function checkPng(response: Response, name: string) {
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("image/png");
  const png = Buffer.from(await response.arrayBuffer());
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  if (process.env.TOKENWISE_WRITE_SOCIAL_PREVIEWS === "1") {
    await mkdir(".next/social-previews", { recursive: true });
    await writeFile(`.next/social-previews/${name}.png`, png);
  }
}

beforeEach(() => {
  vi.stubEnv("APP_BASE_URL", origin);
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_offline_fixture_only");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("social metadata", () => {
  it("describes the stored estimate and links to its canonical UUID and PNG", async () => {
    const fetcher = database();
    const metadata = await generateMetadata(params(id.toUpperCase()));
    expect(metadata).toMatchObject({
      title: { absolute: "$2,700 in projected annual AI savings | TokenWise" },
      description: "Explore projected AI cost savings, model recommendations and optimisation strategies with TokenWise.",
      alternates: { canonical: reportUrl },
      openGraph: { url: reportUrl, images: [{ url: imageUrl, width: 1200, height: 630, alt: expect.stringContaining("$225") }] },
      twitter: { card: "summary_large_image", images: [{ url: imageUrl }] },
    });
    expect(reportLayoutMetadata).toMatchObject({ robots: { index: false, follow: false }, referrer: "no-referrer" });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({ p_public_id: id });
    expect(JSON.stringify(metadata)).not.toMatch(/fixture_only|conditional|Workload 1|@/);
  });

  it("describes a saved zero-savings result without implying a positive saving", async () => {
    database(historicalWithTotals(900, 900));
    expect(await generateMetadata(params())).toMatchObject({
      title: { absolute: "No projected annual AI savings | TokenWise" },
      alternates: { canonical: reportUrl },
    });
  });

  it.each(["http://untrusted.example", "https://reports.example.net/other", "https://user@reports.example.net"])(
    "omits absolute URLs when APP_BASE_URL is unsafe (%s)", async (unsafe) => {
      vi.stubEnv("APP_BASE_URL", unsafe);
      database();
      const metadata = await generateMetadata(params());
      expect(metadata.alternates).toBeUndefined();
      expect(metadata.openGraph?.images).toEqual([]);
      expect(metadata.twitter?.images).toEqual([]);
      expect(JSON.stringify(metadata)).not.toContain(unsafe);
      expect(landingMetadata().openGraph?.images).toEqual([]);
    },
  );

  it("provides distinct product metadata without financial claims", () => {
    expect(landingMetadata()).toMatchObject({
      title: { absolute: "TokenWise | LLM Cost Optimizer" },
      alternates: { canonical: origin + "/" },
      openGraph: { images: [{ url: origin + "/opengraph-image", width: 1200, height: 630, alt: expect.stringContaining("TokenWise") }] },
      twitter: { card: "summary_large_image" },
    });
    expect(JSON.stringify(landingMetadata())).not.toContain("$");
  });
});

describe("financial preview", () => {
  it("projects only operational financial inputs from the historical payload", () => {
    expect(reportPreview(report)).toEqual({
      annualSavings: "$2,700", monthlySavings: "$225", savingsPercentage: "25%",
      currentMonthly: "$900", optimisedMonthly: "$675", currentWidth: 100, optimisedWidth: 75,
    });
    const historical = { ...report, totals: {
      ...report.totals, annualSavings: 1172.42, monthlySavings: 97.71, savingsPercentage: 19.43,
      currentMonthlyCost: 502.89, operationalMonthlyCost: 405.18,
    } };
    expect(reportPreview(historical)).toMatchObject({
      annualSavings: "$1,172.42", monthlySavings: "$97.71", savingsPercentage: "19.43%",
      currentMonthly: "$502.89", optimisedMonthly: "$405.18",
    });
  });

  it("handles tiny, long, negative and extreme amounts without invalid chart widths", () => {
    const preview = (totals: Partial<PublicReport["totals"]>) =>
      reportPreview({ ...report, totals: { ...report.totals, ...totals } });
    expect(preview({ monthlySavings: 0.001, annualSavings: 0.002, savingsPercentage: 0.001 })).toMatchObject({
      monthlySavings: "<$0.01", annualSavings: "<$0.01", savingsPercentage: "<0.01%",
    });
    expect(preview(large).currentMonthly).toBe("$987,654,321,098,765.40");
    expect(preview(baseless)).toMatchObject({ savingsPercentage: null, currentWidth: 0, optimisedWidth: 0 });
    expect(preview({ currentMonthlyCost: -1, operationalMonthlyCost: 1 })).toMatchObject({ currentWidth: 0, optimisedWidth: 100 });
    expect(preview({ currentMonthlyCost: Number.MAX_VALUE, annualSavings: Number.MAX_VALUE }))
      .toMatchObject({ annualSavings: "≈$1.7976931349e+308", currentWidth: 100 });
  });

  it.each([
    ["regression", fixture], ["zero-savings", historicalWithTotals(900, 900)],
    ["large", historicalWithTotals(large.currentMonthlyCost, large.operationalMonthlyCost)],
    ["unavailable-percentage", historicalWithTotals(0, 0)],
  ] as const)("renders the %s report through the real PNG handler", async (name, payload) => {
    const fetcher = database(payload);
    const response = await reportImage(request, params());
    expect(response.headers.get("Cache-Control")).toBe("private, no-store, max-age=0");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    await checkPng(response, name);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("renders the generic landing PNG without a database request", async () => {
    const fetcher = database();
    await checkPng(landingImage(), "landing");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("renders version 2 routed metadata and PNG without publishing the routing assumptions in previews", async () => {
    const result = optimisePortfolio([{
      id: "private", modelKey: "openai:gpt-6.2-sol", monthlyRequests: 100_000, inputTokensPerRequest: 2000,
      outputTokensPerRequest: 500, taskType: "code_generation", qualityRequirement: "must_stay_frontier",
      repeatedPrefixPercent: 0, batchEligiblePercent: 50,
      assumptions: { easyRequestPercent: 25, easyQualityRequirement: "cheapest_that_works", monthlyRoutingOverhead: 3 },
    }]);
    if (result.kind !== "success") throw new Error("Expected report fixture");
    const routed = projectPublicReport(result);
    database({ schemaVersion: routed.schemaVersion, report: routed });
    expect(await generateMetadata(params())).toMatchObject({
      openGraph: { images: [{ url: imageUrl }] },
      title: { absolute: "$4,587.75 in projected annual AI savings | TokenWise" },
    });
    await checkPng(await reportImage(request, params()), "routed-v2");
  });
});

describe("unavailable social previews", () => {
  it("rejects a malformed UUID without a database request", async () => {
    const fetcher = database();
    expect((await reportImage(request, params("broken"))).status).toBe(404);
    expect(await generateMetadata(params("broken"))).toMatchObject({ title: "Report not found" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", null, 200, 404],
    ["unsupported", { ...fixture, schemaVersion: 3 }, 200, 404],
    ["malformed", { ...fixture, report: { ...report, totals: {} } }, 200, 404],
    ["private", { ...fixture, report: { ...report, email: "private@example.net", company: "Private Company" } }, 200, 404],
    ["temporary failure", { message: "internal upstream detail" }, 503, 503],
  ] as const)("suppresses financial previews for a %s report", async (_name, payload, upstream, status) => {
    database(payload, upstream);
    const response = await reportImage(request, params());
    expect(response.status).toBe(status);
    expect(response.headers.get("Content-Type")).toMatch(/^text\/plain/);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.text()).toMatch(/^Report (not found|temporarily unavailable)$/);
    const metadata = await generateMetadata(params());
    expect(metadata).toMatchObject({ openGraph: { images: [] }, twitter: { images: [] } });
    expect(JSON.stringify(metadata)).not.toMatch(/private@example|Private Company|upstream detail|\$/);
  });
});
