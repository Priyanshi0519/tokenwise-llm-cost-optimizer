import { z } from "zod";
import { modelKeySchema, taskTypeSchema } from "@/catalogue/schemas";
import { qualityRequirementSchema } from "@/catalogue/quality";
import { MAX_WORKLOADS } from "@/calculator/draft";

export const reportSchemaVersion = 1;
const amount = z.number();
export const reportTotalFields = {
  currentMonthlyCost: amount, currentAnnualCost: amount,
  operationalMonthlyCost: amount, operationalAnnualCost: amount,
  monthlySavings: amount, annualSavings: amount, savingsPercentage: amount.nullable(),
  attribution: z.strictObject({ modelSwitch: amount, routing: amount, caching: amount, batching: amount }),
};
const plan = z.strictObject({
  monthlyCost: amount,
  strategies: z.array(z.enum(["modelSwitch", "routing", "caching", "batching"])).max(4),
  segments: z.array(z.strictObject({
    modelKey: modelKeySchema, role: z.enum(["single", "complex", "easy"]),
    mode: z.enum(["standard", "batch"]), cacheBasis: z.enum(["none", "existing", "projected"]),
  })).min(1).max(4),
});
const workload = z.strictObject({
  label: z.string().regex(/^Workload (?:[1-9]|1[0-9]|20)$/),
  modelKey: modelKeySchema, taskType: taskTypeSchema, qualityRequirement: qualityRequirementSchema,
  totals: z.strictObject(reportTotalFields),
  selectedPlan: plan,
  conditionalRouting: plan.nullable(),
  commitment: z.strictObject({
    status: z.enum(["conditional", "ineligible"]),
    discount: z.number().min(0).max(1), monthlySavings: amount, finalMonthlyCost: amount,
  }),
  alternatives: z.array(z.strictObject({
    modelKey: modelKeySchema, standardMonthlyCost: amount, monthlySavings: amount,
  })).max(3),
  pricingSources: z.array(z.url({ protocol: /^https$/ })).max(30),
});

export const publicReportSchema = z.strictObject({
  schemaVersion: z.literal(reportSchemaVersion),
  catalogueAsOf: z.iso.date(),
  catalogueVerifiedAt: z.iso.date(),
  currency: z.literal("USD"),
  totals: z.strictObject({ ...reportTotalFields, conditionalCommitmentSavings: amount, conditionalFinalMonthlyCost: amount }),
  workloads: z.array(workload).min(1).max(MAX_WORKLOADS),
});

export type PublicReport = z.infer<typeof publicReportSchema>;
