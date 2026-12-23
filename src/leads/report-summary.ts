import { percentage, usd } from "@/calculator/labels";
import type { PublicReport } from "./public-report-schema";

export function formatReportSummary({ totals, catalogueVerifiedAt }: PublicReport) {
  return {
    annualSavings: usd(totals.annualSavings),
    currentMonthly: usd(totals.currentMonthlyCost),
    optimisedMonthly: usd(totals.operationalMonthlyCost),
    monthlySavings: usd(totals.monthlySavings),
    savingsPercentage: totals.savingsPercentage === null ? null : percentage(totals.savingsPercentage),
    catalogueVerifiedAt,
  };
}
