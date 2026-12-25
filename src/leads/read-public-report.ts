import "server-only";
import { z } from "zod";
import { publicIdSchema } from "./delivery-contract";
import { publicReportSchema, supportedReportVersions, type PublicReport } from "./public-report-schema";
import { supabaseRpc } from "./supabase-rpc";

// The RPC wraps the bounded 128 KiB JSONB report in a small metadata envelope.
export const maxPublicReportResponseBytes = 132 * 1024;
const envelope = z.strictObject({ schemaVersion: z.int().positive(), report: z.unknown() });

export type PublicReportLookup =
  | { status: "found"; report: PublicReport }
  | { status: "invalid_id" | "not_found" | "unsupported" | "invalid_report" | "unavailable" };

export async function readPublicReport(
  publicId: string, env = process.env, fetcher: typeof fetch = fetch,
): Promise<PublicReportLookup> {
  const id = publicIdSchema.safeParse(publicId);
  if (!id.success) return { status: "invalid_id" };
  const rpc = supabaseRpc(env, fetcher);
  if (!rpc) return { status: "unavailable" };
  let result: unknown;
  try {
    result = await rpc("get_tokenwise_public_report", { p_public_id: id.data }, maxPublicReportResponseBytes);
  } catch {
    return { status: "unavailable" };
  }
  if (result === null) return { status: "not_found" };
  const stored = envelope.safeParse(result);
  if (!stored.success) return { status: "invalid_report" };
  if (!supportedReportVersions.some(version => version === stored.data.schemaVersion)) return { status: "unsupported" };
  // Strict nested objects define the complete allowlist. Only their parsed output reaches the page.
  const report = publicReportSchema.safeParse(stored.data.report);
  return report.success && report.data.schemaVersion === stored.data.schemaVersion
    ? { status: "found", report: report.data } : { status: "invalid_report" };
}
