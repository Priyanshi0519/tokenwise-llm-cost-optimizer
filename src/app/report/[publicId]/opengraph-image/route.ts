import { readPublicReport } from "@/leads/read-public-report";
import { renderReportImage } from "@/social/images";
import { reportPreview } from "@/social/report-preview";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(_request: Request, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const result = await readPublicReport(publicId);
  if (result.status === "found") return renderReportImage(reportPreview(result.report), headers);
  if (result.status === "unavailable") {
    return new Response("Report temporarily unavailable", { status: 503, headers });
  }
  return new Response("Report not found", { status: 404, headers });
}
