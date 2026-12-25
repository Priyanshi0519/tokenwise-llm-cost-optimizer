import { getModelByKey, getModelEligibility } from "../catalogue/models";
import { calculateBaselineCost, type BaselineCost, type BaselineCostResult, type Workload } from "../cost-engine";
import {
  assumptionsSchema, optimisationWorkloadSchema, preferencesSchema,
  type OptimisationPreferences,
} from "../optimisation/types";
import type { PortfolioWorkload } from "../optimisation";
import { MAX_WORKLOADS, workloadControls, type CalculatorDraft, type PreferenceDraft, type WorkloadDraft } from "./draft";
import { MAX_MONTHLY_CACHE_STORAGE_HOURS, workloadSchema } from "../cost-engine/workload";
import { hasUnreviewedIntake, reviewForWorkload } from "./provenance";

type CurrentField = `current.${keyof WorkloadDraft["current"]}`;
export type Field = keyof WorkloadDraft | CurrentField;
export type FieldErrors = Partial<Record<Field, string>>;
export type Unpriced = Exclude<BaselineCostResult, BaselineCost | { kind: "invalid_input" }>;

const issueFields: Record<string, Field> = {
  cache: "current.readTokens",
  "cache.writeTtlMinutes": "current.writeTtl",
  inputCost: "inputTokensPerRequest", outputCost: "outputTokensPerRequest",
  cacheReadCost: "current.readTokens", cacheWriteCost: "current.writeTokens", cacheStorageCost: "current.storageHours",
  "cacheStorage.storedTokens": "cacheStoredTokens", "cacheStorage.billableHours": "cacheStorageHours",
  cacheWriteTtlMinutes: "cacheWriteTtl",
};
const countMessages = {
  monthlyRequests: "Enter a valid monthly request count.",
  inputTokensPerRequest: "Enter a valid average input token count.",
  outputTokensPerRequest: "Enter a valid average output token count.",
};
const integerText = /^\d+$/;
export const decimalInputPattern = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

// Check the original text at an integer upper bound, where rounding can hide an excess.
function exceedsRoundedLimit(text: string, limit: number) {
  const [coefficient, exponent = "0"] = text.toLowerCase().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const digits = whole + fraction;
  const endOfWhole = whole.length + Number(exponent);
  return Number(digits.slice(0, endOfWhole).padEnd(endOfWhole, "0")) === limit &&
    /[1-9]/.test(digits.slice(endOfWhole));
}

function numericFields(errors: FieldErrors) {
  return (field: Field, raw: string, options: {
    required?: boolean; count?: boolean; min?: number; max?: number; message: string;
  }) => {
    const value = raw.trim();
    if (!value && !options.required) return undefined;
    const parsed = Number(value);
    const max = options.max ?? Number.MAX_SAFE_INTEGER;
    if (!(options.count ? integerText : decimalInputPattern).test(value) ||
        (options.count && !Number.isSafeInteger(parsed)) ||
        !Number.isFinite(parsed) || parsed < (options.min ?? 0) || parsed > max ||
        (parsed === 0 && /[1-9]/.test(value.split(/[eE]/)[0])) ||
        (parsed === max && exceedsRoundedLimit(value, max))) {
      errors[field] ??= options.message;
      return undefined;
    }
    return parsed;
  };
}

function choice(value: "" | "yes" | "no") {
  return value === "" ? undefined : value === "yes";
}

export function pricingMessage(failure: Unpriced): string {
  switch (failure.reason) {
    case "missing_schedule": return "This model requires scheduling information. Enter a representative UTC date and time, or allow conservative peak pricing.";
    case "missing_holiday_status": return "Confirm Chinese public holiday status for this UTC time, or allow conservative peak pricing.";
    case "preview_excluded": return "Enable preview models in portfolio settings or select another model.";
    case "no_public_standard_pricing":
    case "missing_standard_prices":
    case "enterprise_contact_sales": return "This model has no eligible public standard price. Select another model.";
    case "missing_cache_write_ttl": return "Select the TTL for separately billed cache writes.";
    case "missing_storage_usage": return "Enter both stored tokens and billable hours for current cache storage.";
    case "unavailable_mode":
    case "inputCost":
    case "outputCost": return "The snapshot cannot price this processing mode for the selected model. Check the current processing mode or choose a model with verified rates.";
    case "no_matching_band":
    case "ambiguous_bands": return "The snapshot cannot identify a single rate for these inputs. Check the token counts and schedule, or choose another model.";
    case "cache_and_batch": return "The snapshot cannot price batch and cache usage together for this model. Check how the workload is billed, or select a model with combined pricing.";
    case "cacheStorageCost": return "The snapshot has no verified cache storage rate for this usage. Check the current storage inputs.";
    case "cacheReadCost": return "The snapshot has no verified cache read rate for this usage. Check the current cache read inputs.";
    case "cacheWriteCost": return "The snapshot has no verified cache write rate for this usage. Check the current cache write inputs and duration.";
    default: return "message" in failure ? failure.message : "Select a model from the current pricing snapshot.";
  }
}

function mapAssumptions(line: WorkloadDraft, errors: FieldErrors, controls: ReturnType<typeof workloadControls>) {
  const number = numericFields(errors);
  const rate = (field: "cacheHitRate" | "cacheWriteRate" | "commitmentDiscount") => {
    const value = number(field, line[field], { max: 100, message: "Enter a percentage between 0 and 100." });
    if (value === undefined) return undefined;
    // Shift the decimal before converting to a number so cache allocation sees
    // the entered share (for example, 33.3% becomes 0.333).
    const [coefficient, exponent = "0"] = line[field].trim().toLowerCase().split("e");
    const ratio = field === "commitmentDiscount" || value === 0
      ? value / 100 : Number(`${coefficient}e${Number(exponent) - 2}`);
    if (value > 0 && ratio === 0) errors[field] = "Enter a percentage large enough to represent above zero.";
    return ratio;
  };
  const stores = !!(line.cacheStoredTokens.trim() || line.cacheStorageHours.trim());
  const storedTokens = number("cacheStoredTokens", line.cacheStoredTokens, {
    required: stores, count: true, min: 1, message: "Enter a positive whole number of stored tokens.",
  });
  const billableHours = number("cacheStorageHours", line.cacheStorageHours, {
    required: stores, max: MAX_MONTHLY_CACHE_STORAGE_HOURS, message: projectedStorageHoursMessage,
  });
  const cacheWriteTtlMinutes = number("cacheWriteTtl", line.cacheWriteTtl, { count: true, message: "Select a documented cache-write TTL." });
  if (cacheWriteTtlMinutes !== undefined && !controls.projectedTtls.some(ttl => ttl === cacheWriteTtlMinutes)) {
    errors.cacheWriteTtl = "Select a TTL available for an eligible provider model.";
  }
  const parsed = assumptionsSchema.safeParse({
    cacheHitRate: rate("cacheHitRate"),
    geminiCachePattern: line.geminiCachePattern || undefined,
    cacheWriteRate: rate("cacheWriteRate"),
    cacheWriteTtlMinutes,
    cacheStorage: stores && storedTokens !== undefined && billableHours !== undefined ? { storedTokens, billableHours } : undefined,
    easyRequestPercent: number("easyRequestPercent", line.easyRequestPercent, { max: 100, message: "Enter a percentage between 0 and 100." }),
    monthlyRoutingOverhead: number("monthlyRoutingOverhead", line.monthlyRoutingOverhead, { message: "Enter a valid non-negative monthly cost in USD." }),
    commitmentEligible: choice(line.commitmentEligible),
    commitmentDiscount: rate("commitmentDiscount"),
    stacksWithBatch: choice(line.stacksWithBatch),
    stacksWithCache: choice(line.stacksWithCache),
  });
  for (const issue of parsed.error?.issues ?? []) {
    const path = issue.path.join(".");
    const field = issueFields[path] ?? path as Field;
    errors[field] ??= field === "cacheStorageHours" ? projectedStorageHoursMessage : issue.message;
  }
  return parsed.data;
}

const projectedStorageHoursMessage = `Enter a cache storage duration greater than 0 and up to ${MAX_MONTHLY_CACHE_STORAGE_HOURS} hours.`;

function mapCurrent(line: WorkloadDraft, errors: FieldErrors): Workload["cache"] {
  const number = numericFields(errors);
  const current = line.current;
  const readTokensPerRequest = number("current.readTokens", current.readTokens, { count: true, message: "Enter a valid whole number of cached read tokens." });
  const writeTokensPerRequest = number("current.writeTokens", current.writeTokens, { count: true, message: "Enter a valid whole number of cache-write tokens." });
  const writeTtlMinutes = number("current.writeTtl", current.writeTtl, { count: true, message: "Select a documented TTL." });
  const stores = !!(current.storedTokens.trim() || current.storageHours.trim());
  const storedTokens = number("current.storedTokens", current.storedTokens, {
    required: stores, count: true, message: "Enter the current number of stored tokens.",
  });
  const billableHours = number("current.storageHours", current.storageHours, {
    required: stores, max: MAX_MONTHLY_CACHE_STORAGE_HOURS,
    message: `Enter the current cache storage duration from 0 to ${MAX_MONTHLY_CACHE_STORAGE_HOURS} billable hours.`,
  });
  if ([readTokensPerRequest, writeTokensPerRequest, writeTtlMinutes].some(value => value !== undefined) || stores) {
    // The baseline schema validates the TTL union and all token/category constraints.
    return {
      readTokensPerRequest, writeTokensPerRequest, writeTtlMinutes: writeTtlMinutes as NonNullable<Workload["cache"]>["writeTtlMinutes"],
      storage: stores ? { storedTokens, billableHours } : undefined,
    };
  }
}

function evaluateLine(line: WorkloadDraft, prefs: PreferenceDraft, pricingOptions: Pick<OptimisationPreferences, "includePreview" | "missingSchedulePolicy">, allowPricing: boolean) {
  const errors: FieldErrors = {};
  const number = numericFields(errors);
  const name = line.name.trim();
  const model = getModelByKey(line.modelKey);
  const controls = workloadControls(line, prefs);
  if (!line.providerId) errors.providerId = "Select a provider.";
  if (!line.modelKey) errors.modelKey = "Select a model before calculating.";
  else if (!model || model.providerId !== line.providerId) errors.modelKey = "Select a model from this provider in the current snapshot.";
  else if (!getModelEligibility(model.key, pricingOptions).eligible) {
    errors.modelKey = "Select a publicly priced model. Preview models require opt-in.";
  }
  if (!line.taskType) errors.taskType = "Select the workload's task type.";
  if (!line.qualityRequirement) errors.qualityRequirement = "Select a quality requirement before calculating.";
  if (!line.current.processingMode) errors["current.processingMode"] = "Select your current request processing mode.";
  const monthlyRequests = number("monthlyRequests", line.monthlyRequests, { required: true, count: true, message: countMessages.monthlyRequests });
  const inputTokensPerRequest = number("inputTokensPerRequest", line.inputTokensPerRequest, { required: true, count: true, message: countMessages.inputTokensPerRequest });
  const outputTokensPerRequest = number("outputTokensPerRequest", line.outputTokensPerRequest, { required: true, count: true, message: countMessages.outputTokensPerRequest });
  const cache = mapCurrent(line, errors);
  let schedule: Workload["schedule"];
  if (line.scheduledAt) {
    const timestamp = new Date(`${line.scheduledAt}Z`);
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?$/.test(line.scheduledAt) ||
        !Number.isFinite(timestamp.valueOf()) || !timestamp.toISOString().startsWith(line.scheduledAt)) {
      errors.scheduledAt = "Enter a valid date and time in UTC.";
    } else schedule = { scheduledAt: timestamp, isChinesePublicHoliday: choice(line.isChinesePublicHoliday) };
  } else if (line.isChinesePublicHoliday) errors.scheduledAt = "Enter the representative UTC date and time for this holiday status.";

  const current = {
    modelKey: model?.key, monthlyRequests, inputTokensPerRequest, outputTokensPerRequest,
    taskType: line.taskType, qualityRequirement: line.qualityRequirement,
    processingMode: line.current.processingMode, cache, schedule,
  };
  const baseline = allowPricing && Object.keys(errors).length === 0 ? calculateBaselineCost(current, pricingOptions) : null;
  const issues = baseline?.kind === "invalid_input" ? baseline.issues :
    !allowPricing && Object.keys(errors).length === 0 ? workloadSchema.safeParse(current).error?.issues : undefined;
  if (issues) {
    for (const issue of issues) {
      const path = issue.path.join(".");
      errors[issueFields[path] ?? path as Field] ??= issue.message;
    }
  } else if (baseline?.kind === "unsupported_feature") {
    const field = ["batch", "cache_and_batch", "inputCost", "outputCost"].includes(baseline.reason) ? "current.processingMode"
      : baseline.reason === "cacheStorageCost" ? "current.storageHours"
      : baseline.reason.startsWith("cache_write") || baseline.reason === "cacheWriteCost" || !controls.reads && controls.writes
        ? "current.writeTokens" : "current.readTokens";
    errors[field] ??= pricingMessage(baseline);
  } else if (baseline?.kind === "unresolved_pricing" && baseline.reason === "missing_cache_write_ttl") {
    errors["current.writeTtl"] = pricingMessage(baseline);
  }

  if (!name) errors.name = "Enter a workload name.";
  const percentage = (field: "repeatedPrefixPercent" | "batchEligiblePercent") => number(field, line[field], {
    required: true, max: 100, message: "Enter a percentage between 0 and 100.",
  });
  const input = {
    ...current, id: line.id,
    // Leave standard implicit so the engine reports its default.
    processingMode: current.processingMode === "standard" ? undefined : current.processingMode,
    repeatedPrefixPercent: percentage("repeatedPrefixPercent"),
    batchEligiblePercent: percentage("batchEligiblePercent"),
  };
  const assumptions = mapAssumptions(line, errors, controls);
  let engineInput: PortfolioWorkload | null = null;
  if (Object.keys(errors).length === 0) {
    const parsed = optimisationWorkloadSchema.safeParse(input);
    if (parsed.success) engineInput = { ...parsed.data, assumptions };
    else for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      errors[issueFields[path] ?? path as Field] ??= issue.message;
    }
  }
  return { line, name, monthlyRequests, baseline, errors, engineInput };
}

export function validateDraft(form: CalculatorDraft) {
  const { allowCrossProvider, includePreview, assumePeak } = form.preferences;
  const pricingOptions = {
    includePreview: includePreview || undefined,
    missingSchedulePolicy: assumePeak ? "assume_peak" as const : undefined,
  };
  const preferences = preferencesSchema.parse({ ...pricingOptions, allowCrossProvider: allowCrossProvider || undefined });
  const seen = new Set<string>();
  const lines = form.workloads.map(line => {
    const review = reviewForWorkload(form.intake, line.id);
    const evaluated = evaluateLine(line, form.preferences, pricingOptions, !review || review.reviewed);
    if (!line.id || seen.has(line.id.trim())) {
      evaluated.errors.id = "Workload identifiers must be unique. Remove or recreate this workload.";
      evaluated.engineInput = null;
    }
    seen.add(line.id.trim());
    return evaluated;
  });
  const formError = lines.length < 1 || lines.length > MAX_WORKLOADS
    ? `Enter between 1 and ${MAX_WORKLOADS} workloads.` : null;
  const ready = !formError && lines.every(line => line.engineInput !== null);
  const needsConfirmation = hasUnreviewedIntake(form.intake);
  return {
    lines, formError, canReview: ready, needsConfirmation,
    submission: ready && !needsConfirmation ? { workloads: lines.flatMap(line => line.engineInput ? [line.engineInput] : []), preferences } : null,
  };
}

export type EvaluatedLine = ReturnType<typeof evaluateLine>;
export type CalculatorEvaluation = ReturnType<typeof validateDraft>;
export type CalculatorSubmission = NonNullable<CalculatorEvaluation["submission"]>;

export function spendingPreview(lines: readonly EvaluatedLine[]) {
  let monthly = 0;
  let requests = BigInt(0);
  let priced = 0;
  let knownRequests = 0;
  for (const line of lines) {
    if (line.monthlyRequests !== undefined) {
      requests += BigInt(line.monthlyRequests);
      knownRequests++;
    }
    if (line.baseline?.kind === "success") {
      monthly += line.baseline.monthlyTotal;
      priced++;
    }
  }
  const hasUnresolved = lines.some(line => line.baseline?.kind === "unresolved_pricing");
  return { monthly: priced ? monthly : null, priced, requests, knownRequests, hasUnresolved, complete: priced === lines.length };
}

export function spendingStatus({ canReview, needsConfirmation, lines }: CalculatorEvaluation, working: boolean) {
  if (working) return "Calculating savings…";
  if (!canReview) return "Check missing or invalid inputs";
  if (needsConfirmation) return "Awaiting human confirmation";
  if (lines.some(line => line.baseline?.kind === "unresolved_pricing")) return "Pricing unresolved";
  return "Ready to calculate";
}
