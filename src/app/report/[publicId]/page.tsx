import { cache, Suspense } from "react";
import { notFound } from "next/navigation";
import { SavedReportDashboard } from "@/components/calculator/saved-report";
import { readPublicReport } from "@/leads/read-public-report";
import { savedReportMetadata } from "@/social/metadata";

type ReportPageProps = { params: Promise<{ publicId: string }> };

// React shares this lookup between metadata and the dashboard within one render.
const readReportForPage = cache((publicId: string) => readPublicReport(publicId));

export async function generateMetadata({ params }: ReportPageProps) {
  const { publicId } = await params;
  const result = await readReportForPage(publicId);
  if (result.status === "found") return savedReportMetadata(publicId, result.report);
  return {
    title: result.status === "invalid_id" || result.status === "not_found" ? "Report not found" : "Report unavailable",
    description: "This saved TokenWise estimate is unavailable.",
    openGraph: { images: [] },
    twitter: { images: [] },
  };
}

export default function PublicReportPage({ params }: ReportPageProps) {
  return (
    <Suspense fallback={<p role="status">Loading saved report…</p>}>
      <ReportContent params={params} />
    </Suspense>
  );
}

async function ReportContent({ params }: ReportPageProps) {
  const { publicId } = await params;
  const result = await readReportForPage(publicId);
  if (result.status === "invalid_id" || result.status === "not_found") notFound();
  if (result.status !== "found") {
    const message = result.status === "unsupported"
      ? "This saved report uses a version TokenWise cannot display. You can create a fresh estimate in the calculator."
      : result.status === "invalid_report"
        ? "This saved estimate could not be read. You can create a fresh estimate in the calculator."
        : "The saved report is temporarily unavailable. Reload this page in a moment or return to the calculator.";
    return (
      <div className="calc-intro space-y-3">
        <h1 className="section-title">Report unavailable</h1>
        <p className="section-intro">{message}</p>
        <a className="action action-primary" href="/calculator">Back to calculator</a>
      </div>
    );
  }

  return (
    <>
      <div className="calc-intro space-y-3">
        <h1 className="section-title">Saved AI savings report</h1>
        <p className="section-intro">This is a saved estimate based on the pricing catalogue and assumptions available when the report was created.</p>
        <p className="text-sm text-slate-700">Anyone with the link can view this report.</p>
        <a className="action action-secondary" href="/calculator">Back to calculator</a>
      </div>
      <SavedReportDashboard report={result.report} />
    </>
  );
}
