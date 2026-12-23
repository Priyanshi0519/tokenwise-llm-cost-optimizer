import type { PublicReport } from "@/leads/public-report-schema";
import { formatReportSummary } from "@/leads/report-summary";

// A finite schema value can have hundreds of digits. Use marked scientific
// notation beyond the display budget while retaining ordinary currency precision.
function displayAmount(formatted: string, value: number, maxLength = 24) {
  const label = Number.isInteger(value) ? formatted.replace(/\.00$/, "") : formatted;
  return label.length > maxLength ? `≈${value < 0 ? "-" : ""}$${Math.abs(value).toExponential(10)}` : label;
}

export function reportPreview(report: PublicReport) {
  const summary = formatReportSummary(report);
  const { annualSavings, monthlySavings, savingsPercentage, currentMonthlyCost, operationalMonthlyCost } = report.totals;
  const scale = Math.max(currentMonthlyCost, operationalMonthlyCost, 0);
  const width = (cost: number) => scale > 0 ? Math.max(0, cost / scale) * 100 : 0;
  let percent = summary.savingsPercentage;
  if (percent !== null && savingsPercentage !== null) {
    if (percent.length > 24) percent = `≈${savingsPercentage.toExponential(10)}%`;
    else if (percent === "0%" && savingsPercentage > 0) percent = "<0.01%";
    else if (percent === "-0%" && savingsPercentage < 0) percent = "-<0.01%";
  }
  return {
    annualSavings: displayAmount(summary.annualSavings, annualSavings, 32),
    monthlySavings: displayAmount(summary.monthlySavings, monthlySavings),
    savingsPercentage: percent,
    currentMonthly: displayAmount(summary.currentMonthly, currentMonthlyCost),
    optimisedMonthly: displayAmount(summary.optimisedMonthly, operationalMonthlyCost),
    currentWidth: width(currentMonthlyCost),
    optimisedWidth: width(operationalMonthlyCost),
  };
}
