import "server-only";
import { formatReportSummary } from "./report-summary";
import type { PublicReport } from "./public-report-schema";

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, char => entities[char]);

export function reportEmail(report: PublicReport, reportUrl: string) {
  const summary = formatReportSummary(report);
  const metrics = [
    ["Projected annual savings", summary.annualSavings],
    ["Current monthly expenditure", summary.currentMonthly],
    ["Optimised monthly expenditure", summary.optimisedMonthly],
    ["Monthly savings", summary.monthlySavings],
  ];
  if (summary.savingsPercentage !== null) metrics.push(["Percentage savings", summary.savingsPercentage]);
  const note = `Pricing catalogue verified ${summary.catalogueVerifiedAt}. This is a saved estimate. Actual billed costs may vary.`;
  const privacy = "Anyone with this link can view the report.";
  const subject = "Your TokenWise AI savings report";
  const link = escapeHtml(reportUrl);

  return {
    subject,
    textContent: ["TokenWise", subject, ...metrics.map(([label, value]) => `${label}: ${value}`),
      `View my savings report: ${reportUrl}`, note, privacy].join("\n\n"),
    htmlContent: `<!doctype html><html lang="en"><body style="margin:0;background:#f1f5f9;color:#0f172a;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #cbd5e1"><tr><td style="padding:24px">
<p style="color:#047857;font-weight:bold">TokenWise</p><h1 style="font-size:24px">${subject}</h1>
<table width="100%" cellspacing="0" cellpadding="8" aria-label="Projected savings in USD">
${metrics.map(([label, value]) => `<tr><th scope="row" align="left">${escapeHtml(label)}</th><td align="right">${escapeHtml(value)}</td></tr>`).join("")}
</table>
<p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#047857;color:#fff;padding:12px 18px;border-radius:4px;font-weight:bold">View my savings report</a></p>
<p style="overflow-wrap:anywhere;word-break:break-all"><a href="${link}" style="color:#047857">${link}</a></p>
<p>${escapeHtml(note)}</p><p>${privacy}</p></td></tr></table></td></tr></table></body></html>`,
  };
}
