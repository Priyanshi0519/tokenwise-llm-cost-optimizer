import { calculatePortfolio } from "@/calculator/calculation";
import { snapshot } from "@/catalogue/snapshot";
import { BodyTooLarge, readBoundedJson } from "@/ai-intake/http-body";
import {
  calculationVersion, intentByClassification, leadSubmissionSchema, maxLeadBodyBytes,
  portfolioFromWire, reviewedReport,
} from "./contract";
import { projectPublicReport } from "./public-report";
import type { SaveLead } from "./supabase";

function reply(status: number, code: string, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return Response.json({ code }, { status, headers });
}

export async function handleLead(request: Request, dependencies: {
  limit: ((headers: Headers) => Promise<number>) | null;
  save: SaveLead | null;
}) {
  if (!dependencies.limit) return reply(503, "security_unavailable");
  if (!dependencies.save) return reply(503, "database_unavailable");

  try {
    const wait = await dependencies.limit(request.headers);
    if (wait) return reply(429, "rate_limited", wait);
  } catch {
    return reply(503, "security_unavailable");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply(415, "invalid_input");
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request, maxLeadBodyBytes);
  } catch (error) {
    return reply(error instanceof BodyTooLarge ? 413 : 400, "invalid_input");
  }
  const parsed = leadSubmissionSchema.safeParse(body);
  if (!parsed.success) return reply(400, "invalid_input");
  const { reviewed, portfolio, contact, idempotencyId } = parsed.data;
  if (reviewed.calculationVersion !== calculationVersion || reviewed.catalogueAsOf !== snapshot.pricing.asOf) {
    return reply(409, "report_version_mismatch");
  }
  const submission = portfolioFromWire(portfolio);
  if (!submission) return reply(400, "invalid_input");

  const { result, classification } = calculatePortfolio(submission);
  if (result.kind !== "success" || classification === "incomplete") return reply(422, "report_unresolved");
  const report = projectPublicReport(result);
  if ((await reviewedReport(report)).digest !== reviewed.digest || intentByClassification[classification] !== contact.intent) {
    return reply(409, "report_version_mismatch");
  }

  try {
    // Zod emits fields in schema order and normalizes contact input before comparison.
    const canonicalPayload = JSON.stringify({ reviewed, portfolio, contact });
    const outcome = await dependencies.save({ idempotencyId, canonicalPayload, report, contact });
    return outcome === "saved" ? reply(200, "saved") : reply(409, "submission_conflict");
  } catch {
    return reply(503, "database_unavailable");
  }
}
