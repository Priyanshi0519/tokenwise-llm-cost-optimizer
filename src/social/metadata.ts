import "server-only";
import type { Metadata } from "next";
import { appOrigin, publicReportUrl } from "@/leads/app-origin";
import type { PublicReport } from "@/leads/public-report-schema";
import { reportPreview } from "./report-preview";

export const socialImageSize = { width: 1200, height: 630 };
export const socialImageSegment = "opengraph-image";
export const productTitle = "TokenWise | LLM Cost Optimizer";
export const productDescription = "Estimate your LLM API costs and explore ways to reduce spending with model comparisons, prompt caching, batching and more.";
export const productImageAlt = "TokenWise. Smarter model choices. Lower AI costs.";

function socialMetadata(title: string, description: string, url: string | null, alt: string): Metadata {
  const image = url ? {
    url: new URL(socialImageSegment, url.endsWith("/") ? url : url + "/").href,
    alt,
  } : null;
  return {
    title: { absolute: title },
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: "website", siteName: "TokenWise", title, description,
      url: url ?? undefined,
      images: image ? [{ ...image, ...socialImageSize, type: "image/png" }] : [],
    },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : [] },
  };
}

export function landingMetadata(baseUrl = process.env.APP_BASE_URL): Metadata {
  const origin = appOrigin(baseUrl);
  return socialMetadata(productTitle, productDescription, origin && origin + "/", productImageAlt);
}

export function savedReportMetadata(publicId: string, report: PublicReport, baseUrl = process.env.APP_BASE_URL): Metadata {
  const origin = appOrigin(baseUrl);
  const url = origin && publicReportUrl(origin, publicId);
  const { annualSavings, monthlySavings, savingsPercentage } = reportPreview(report);
  const annual = report.totals.annualSavings;
  const headline = annual > 0 ? `${annualSavings} in projected annual AI savings`
    : annual < 0 ? "Projected annual AI cost increase" : "No projected annual AI savings";
  const description = annual >= 0
    ? "Explore projected AI cost savings, model recommendations and optimisation strategies with TokenWise."
    : "Explore projected AI costs, model recommendations and optimisation strategies with TokenWise.";
  const percentage = savingsPercentage === null ? "" : ` (${savingsPercentage})`;
  const alt = annual < 0 ? "TokenWise saved AI cost projection."
    : `TokenWise estimate: ${annualSavings} projected annual savings and ${monthlySavings} projected monthly savings${percentage}.`;
  return socialMetadata(`${headline} | TokenWise`, description, url, alt);
}
