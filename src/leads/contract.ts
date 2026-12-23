import { z } from "zod";
import { MAX_WORKLOADS } from "@/calculator/draft";
import type { Calculation } from "@/calculator/calculation";
import type { CalculatorSubmission } from "@/calculator/validation";
import { assumptionsSchema, optimisationWorkloadSchema } from "@/optimisation/types";
import { workloadSchema } from "@/cost-engine/workload";
import type { PortfolioWorkload } from "@/optimisation";
import type { PublicReport } from "./public-report";

// Bump when calculation semantics or the reviewed report contract change.
export const calculationVersion = 1;
export const maxLeadBodyBytes = 48 * 1024;
export const intentSchema = z.enum(["report", "price_alert", "consultation"]);
export type LeadIntent = z.infer<typeof intentSchema>;

export const intentByClassification = {
  standard_report: "report",
  low_savings_price_alert: "price_alert",
  meterline_consultation: "consultation",
} as const satisfies Record<Exclude<Calculation["classification"], "incomplete">, LeadIntent>;

export const spendBands = {
  under_100: "Under $100", from_100_to_999: "$100 to $999",
  from_1000_to_9999: "$1,000 to $9,999", from_10000: "$10,000 or more",
} as const;

const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`)
  .refine(value => [...value].every(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127), "Use plain text.")
  .transform(value => value || undefined).optional();

export const contactFields = {
  email: z.string().trim().max(254, "Use 254 characters or fewer.")
    .pipe(z.email("Enter a valid email address.")).transform(value => value.toLowerCase()),
  company: optionalText(120),
  role: optionalText(100),
  spendBand: z.enum(["under_100", "from_100_to_999", "from_1000_to_9999", "from_10000"]).optional(),
  acknowledged: z.boolean().refine(value => value, "Acknowledge what the saved report will contain."),
  alertConsent: z.boolean(),
};

export const contactSchema = z.strictObject({ ...contactFields, intent: intentSchema }).superRefine((value, ctx) => {
  if (value.alertConsent !== (value.intent === "price_alert")) {
    ctx.addIssue({ code: "custom", path: ["alertConsent"], message: "Opt in to receive future price-drop alerts." });
  }
});
export type LeadContact = z.output<typeof contactSchema>;

const { schedule, cache } = optimisationWorkloadSchema.shape;
const cacheStorage = cache.unwrap().shape.storage.unwrap();
const wireWorkload = z.strictObject({
  ...optimisationWorkloadSchema.omit({ id: true, schedule: true }).shape,
  cache: cache.unwrap().extend({
    storage: cacheStorage.extend({
      billableHours: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
    }).optional(),
  }).optional(),
  schedule: z.strictObject({
    ...schedule.unwrap().shape, scheduledAt: z.iso.datetime({ precision: 3 }),
  }).optional(),
  assumptions: assumptionsSchema.optional(),
});
const wirePreferences = z.strictObject({
  allowCrossProvider: z.boolean().optional(), includePreview: z.boolean().optional(),
  missingSchedulePolicy: z.literal("assume_peak").optional(),
});

export const leadSubmissionSchema = z.strictObject({
  idempotencyId: z.uuidv4(),
  reviewed: z.strictObject({
    calculationVersion: z.int().positive(),
    catalogueAsOf: z.iso.date(),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  portfolio: z.strictObject({
    workloads: z.array(wireWorkload).min(1).max(MAX_WORKLOADS), preferences: wirePreferences,
  }),
  contact: contactSchema,
});

export function portfolioForSubmission(submission: CalculatorSubmission) {
  return {
    preferences: submission.preferences,
    workloads: submission.workloads.map(({ schedule, ...workload }) => {
      const { id, ...input } = workload;
      void id;
      return { ...input, schedule: schedule && { ...schedule, scheduledAt: schedule.scheduledAt.toISOString() } };
    }),
  };
}

export function portfolioFromWire(portfolio: z.output<typeof leadSubmissionSchema>["portfolio"]): CalculatorSubmission | null {
  const workloads: PortfolioWorkload[] = [];
  for (const [index, { assumptions, schedule, ...fields }] of portfolio.workloads.entries()) {
    const { repeatedPrefixPercent, batchEligiblePercent, ...baseline } = fields;
    const parsed = workloadSchema.safeParse({
      ...baseline, processingMode: baseline.processingMode ?? "standard",
      schedule: schedule && { ...schedule, scheduledAt: new Date(schedule.scheduledAt) },
    });
    if (!parsed.success) return null;
    workloads.push({ ...parsed.data, id: `workload-${index + 1}`, processingMode: baseline.processingMode,
      repeatedPrefixPercent, batchEligiblePercent, assumptions });
  }
  return { workloads, preferences: portfolio.preferences };
}

export async function reviewedReport(report: PublicReport) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(report)));
  return {
    calculationVersion, catalogueAsOf: report.catalogueAsOf,
    digest: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join(""),
  };
}
