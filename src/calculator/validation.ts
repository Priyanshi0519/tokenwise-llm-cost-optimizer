import { getModelByKey, getModelEligibility } from "../catalogue/models";
import { calculateBaselineCost, type BaselineCost, type BaselineCostResult, type Workload } from "../cost-engine";
import {
  assumptionsSchema, optimisationWorkloadSchema, preferencesSchema,
  type OptimisationPreferences,
} from "../optimisation/types";
import type { PortfolioWorkload } from "../optimisation";
import { MAX_WORKLOADS, workloadControls, type CalculatorDraft, type PreferenceDraft, type WorkloadDraft } from "./draft";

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
const decimalText = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

function numericFields(errors: FieldErrors) {
  return (field: Field, raw: string, options: {
    required?: boolean; count?: boolean; min?: number; max?: number; message: string;
  }) => {
    const value = raw.trim();
    if (!value && !options.required) return undefined;
    const parsed = Number(value);
    if (!(options.count ? integerText : decimalText).test(value) ||
        (options.count && !Number.isSafeInteger(parsed)) ||
        !Number.isFinite(parsed) || parsed < (options.min ?? 0) || parsed > (options.max ?? Number.MAX_SAFE_INTEGER)) {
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
    default: return "message" in failure ? failure.message : "Select a model from the current pricing snapshot.";
  }
}

function mapAssumptions(line: WorkloadDraft, errors: FieldErrors, controls: ReturnType<typeof workloadControls>) {
  const number = numericFields(errors);
  const rate = (field: "cacheHitRate" | "cacheWriteRate" | "commitmentDiscount") => {
    const value = number(field, line[field], { max: 100, message: "Enter a percentage between 0 and 100." });
    return value === undefined ? undefined : value / 100;
  };
  const stores = !!(line.cacheStoredTokens.trim() || line.cacheStorageHours.trim());
  const storedTokens = number("cacheStoredTokens", line.cacheStoredTokens, {
    required: stores, count: true, min: 1, message: "Enter a positive whole number of stored tokens.",
  });
  const billableHours = number("cacheStorageHours", line.cacheStorageHours, {
    required: stores, max: 744, message: "Enter a cache storage duration greater than 0 and up to 744 hours.",
  });
  const cacheWriteTtlMinutes = number("cacheWriteTtl", line.cacheWriteTtl, { count: true, message: "Select a documented cache-write TTL." });
  if (cacheWriteTtlMinutes !== undefined && !controls.projectedTtls.some(ttl => ttl === cacheWriteTtlMinutes)) {
    errors.cacheWriteTtl = "Select a TTL available for an eligible provider model.";
  }
  const parsed = assumptionsSchema.safeParse({
    cacheHitRate: rate("cacheHitRate"),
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
    errors[field] ??= field === "cacheStorageHours" ? "Enter a cache storage duration greater than 0 and up to 744 hours." : issue.message;
  }
  return parsed.data;
}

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
    required: stores, message: "Enter the current cache storage duration in billable hours.",
  });
  if ([readTokensPerRequest, writeTokensPerRequest, writeTtlMinutes].some(value => value !== undefined) || stores) {
    // The baseline schema validates the TTL union and all token/category constraints.
    return {
      readTokensPerRequest, writeTokensPerRequest, writeTtlMinutes: writeTtlMinutes as NonNullable<Workload["cache"]>["writeTtlMinutes"],
      storage: stores ? { storedTokens, billableHours } : undefined,
    };
  }
}

function evaluateLine(line: WorkloadDraft, prefs: PreferenceDraft, pricingOptions: Pick<OptimisationPreferences, "includePreview" | "missingSchedulePolicy">) {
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
  const baseline = Object.keys(errors).length === 0 ? calculateBaselineCost(current, pricingOptions) : null;
  if (baseline?.kind === "invalid_input") {
    for (const issue of baseline.issues) {
      const path = issue.path.join(".");
      errors[issueFields[path] ?? path as Field] ??= issue.message;
    }
  } else if (baseline?.kind === "unsupported_feature") {
    const field = baseline.reason === "batch" || baseline.reason === "cache_and_batch" ? "current.processingMode"
      : baseline.reason.startsWith("cache_write") ? "current.writeTokens" : "current.readTokens";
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
    const evaluated = evaluateLine(line, form.preferences, pricingOptions);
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
  return {
    lines, formError,
    submission: ready ? { workloads: lines.flatMap(line => line.engineInput ? [line.engineInput] : []), preferences } : null,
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
  return { monthly: priced ? monthly : null, priced, requests, knownRequests, complete: priced === lines.length };
}
