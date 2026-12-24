import { z } from "zod";
import { monthlyCacheStorageHours } from "../cost-engine/workload";
import { disjointCacheShares } from "./decimal-allocation";
import { qualityRequirementSchema } from "../catalogue/quality";
import { cacheWriteTtlSchema, type ModelKey, type QualityAssessment, type ReadonlyData } from "../catalogue/schemas";
import {
  pricingOptionsSchema, workloadSchema, type BaselineCost, type BaselineCostResult, type Workload,
} from "../cost-engine";

export const ILLUSTRATIVE_EASY_PERCENT = 30;
export const DEFAULT_COMMITMENT_DISCOUNT = 0.20;

const percent = z.number().min(0).max(100);
const fraction = z.number().min(0).max(1);
export const idSchema = z.string().trim().min(1);

// Baseline validation, including cross-field and model limits, runs in calculateBaselineCost.
export const optimisationWorkloadSchema = z.strictObject({
  ...workloadSchema.shape,
  id: idSchema,
  processingMode: workloadSchema.shape.processingMode.optional(),
  repeatedPrefixPercent: percent,
  batchEligiblePercent: percent,
});

export const preferencesSchema = pricingOptionsSchema.extend({
  allowCrossProvider: z.boolean().optional(),
  allowModelSwitch: z.boolean().optional(),
  requiredCapabilities: z.array(z.enum(["caching", "cacheWrite", "batch", "cacheAndBatch"])).optional(),
});

export const geminiCachePatternSchema = z.enum(["follow_up", "independent"]);

export const assumptionsSchema = z.strictObject({
  cacheHitRate: fraction.optional(),
  geminiCachePattern: geminiCachePatternSchema.optional(),
  cacheWriteRate: fraction.optional(),
  cacheWriteTtlMinutes: cacheWriteTtlSchema.optional(),
  cacheStorage: z.strictObject({
    storedTokens: z.int().positive(),
    billableHours: monthlyCacheStorageHours.positive(),
  }).optional(),
  easyRequestPercent: percent.optional(),
  easyQualityRequirement: qualityRequirementSchema.optional(),
  monthlyRoutingOverhead: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  commitmentEligible: z.boolean().optional(),
  commitmentDiscount: fraction.optional(),
  stacksWithBatch: z.boolean().optional(),
  stacksWithCache: z.boolean().optional(),
}).refine(a => disjointCacheShares(a.cacheHitRate ?? 0, a.cacheWriteRate ?? 0), {
  path: ["cacheWriteRate"], message: "Hits and separately billed writes must be disjoint shares of requests.",
});

export type OptimisationWorkload = z.infer<typeof optimisationWorkloadSchema>;
export type OptimisationPreferences = z.infer<typeof preferencesSchema>;
export type OptimisationAssumptions = z.infer<typeof assumptionsSchema>;
export type Evidence = ReadonlyData<QualityAssessment>;
export type RecommendationConfidence = "estimated" | "conditional" | "unavailable";
export type OperationalStrategy = "modelSwitch" | "routing" | "caching" | "batching";
export type StrategyIdentifier = OperationalStrategy | "commitment";
export type StrategyEligibility = "eligible" | "ineligible" | "needs_information";
export type SavingsAttribution = Record<OperationalStrategy, number>;

export interface CostSegment {
  role: "single" | "complex" | "easy";
  cost: BaselineCost;
  cache?: Workload["cache"];
  cacheBasis: "none" | "existing" | "projected";
  routingOverhead: number;
  monthlyCost: number;
}

export interface RoutingAllocation {
  complexModelKey: ModelKey;
  complexRequests: number;
  easyModelKey: ModelKey;
  easyRequests: number;
  easyRequestPercent: number;
  illustrative: boolean;
  monthlyOverhead: number;
}

export interface ModelAlternative {
  modelKey: ModelKey;
  provider: string;
  modelName: string;
  standardMonthlyCost: number;
  standardAnnualCost: number;
  monthlySavings: number;
  savingsPercentage: number | null;
  quality: Evidence;
  sourceUrls: string[];
  limitations: string[];
  assumptions: readonly string[];
  suitability: string;
}

export interface OptimisationRecommendation {
  segments: CostSegment[];
  routing: RoutingAllocation | null;
  strategies: OperationalStrategy[];
  monthlyCost: number;
  annualCost: number;
  attribution: SavingsAttribution;
  reason: string;
}

export interface StrategyEvaluation {
  strategy: StrategyIdentifier;
  eligibility: StrategyEligibility;
  confidence: RecommendationConfidence;
  selected: boolean;
  reason: string;
  /** A separate comparison, never summed with attribution. */
  standalone?: { monthlyCost: number; monthlySavings: number; segments: CostSegment[] };
}

export interface CommitmentScenario {
  status: "conditional" | "ineligible";
  discount: number;
  eligibleMonthlySpend: number;
  excludedMonthlySpend: number;
  monthlySavings: number;
  finalMonthlyCost: number;
  totalMonthlySavings: number;
  reason: string;
}

export interface OperationalTotals {
  currentMonthlyCost: number;
  currentAnnualCost: number;
  operationalMonthlyCost: number;
  operationalAnnualCost: number;
  monthlySavings: number;
  annualSavings: number;
  savingsPercentage: number | null;
  attribution: SavingsAttribution;
}

export interface OptimisedWorkload extends OperationalTotals {
  kind: "success";
  id: string;
  workload: OptimisationWorkload;
  preferences: OptimisationPreferences;
  suppliedAssumptions: OptimisationAssumptions;
  defaults: Record<string, number | boolean | string>;
  baseline: BaselineCost;
  baselineQualityCompliant: boolean;
  selectedPlan: OptimisationRecommendation;
  conditionalRouting: OptimisationRecommendation | null;
  commitment: CommitmentScenario;
  alternatives: ModelAlternative[];
  alternativesReason: string;
  exclusions: { modelKey: ModelKey; reason: string }[];
  evaluations: StrategyEvaluation[];
  qualityEvidence: Partial<Record<ModelKey, Evidence>>;
  sourceUrls: string[];
  warnings: string[];
  pricingSnapshotDate: string;
}

export type InvalidInput = Extract<BaselineCostResult, { kind: "invalid_input" }>;
export type WorkloadOptimisationResult = OptimisedWorkload |
  (InvalidInput & { id: string | null; pricingSnapshotDate: string }) |
  {
    kind: "unresolved";
    id: string;
    workload: OptimisationWorkload;
    baseline: Exclude<BaselineCostResult, BaselineCost | InvalidInput>;
    reason: string;
    pricingSnapshotDate: string;
    sourceUrls: string[];
  };

export interface PortfolioTotals extends OperationalTotals {
  conditionalCommitmentSavings: number;
  conditionalFinalMonthlyCost: number;
}

export type PortfolioOptimisationResult = InvalidInput | (
  { workloads: WorkloadOptimisationResult[]; pricingSnapshotDate: string } & (
    { kind: "success"; totals: PortfolioTotals } |
    { kind: "partial" | "unresolved"; knownTotals: PortfolioTotals | null; unresolvedIds: string[] }
  )
);
