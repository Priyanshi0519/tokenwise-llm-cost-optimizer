import { z } from "zod";
import { getEligibleModels, getModelByKey, getModelEligibility } from "../catalogue/models";
import { getActivePricingBands } from "../catalogue/pricing-conditions";
import { qualityRequirementSchema } from "../catalogue/quality";
import { providerIdSchema, taskTypeSchema } from "../catalogue/schemas";
import { snapshot } from "../catalogue/snapshot";
import type { PortfolioWorkload } from "../optimisation";
import { geminiCachePatternSchema } from "../optimisation/types";
import {
  intakeFieldValue, intakeReviewSchema, monthlyRequestEstimate, optionalIntakeFields, reviewForWorkload, updateIntakeFields,
  type IntakeReview, type IntakeField, type WorkloadProvenance,
} from "./provenance";

export const MAX_WORKLOADS = 20;
export const STORAGE_KEY = "tokenwise.calculator";
const VERSION = 2;
const numericText = z.string().max(64);
const optionalChoice = z.enum(["", "yes", "no"]);

const currentUsageSchema = z.strictObject({
  processingMode: z.enum(["standard", "batch"]),
  readTokens: numericText,
  writeTokens: numericText,
  writeTtl: numericText,
  storedTokens: numericText,
  storageHours: numericText,
});
const legacyWorkloadSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
  name: z.string().max(100),
  providerId: z.union([providerIdSchema, z.literal("")]),
  modelKey: z.string().max(200),
  monthlyRequests: numericText,
  inputTokensPerRequest: numericText,
  outputTokensPerRequest: numericText,
  taskType: taskTypeSchema,
  qualityRequirement: qualityRequirementSchema,
  repeatedPrefixPercent: numericText,
  batchEligiblePercent: numericText,
  cacheHitRate: numericText,
  cacheWriteRate: numericText,
  cacheWriteTtl: numericText,
  cacheStoredTokens: numericText,
  cacheStorageHours: numericText,
  easyRequestPercent: numericText,
  monthlyRoutingOverhead: numericText,
  commitmentEligible: optionalChoice,
  commitmentDiscount: numericText,
  stacksWithBatch: optionalChoice,
  stacksWithCache: optionalChoice,
  scheduledAt: z.string().max(30),
  isChinesePublicHoliday: optionalChoice,
  current: currentUsageSchema,
});
const workloadDraftSchema = legacyWorkloadSchema.extend({
  current: currentUsageSchema.extend({ processingMode: z.enum(["", "standard", "batch"]) }),
  taskType: z.union([taskTypeSchema, z.literal("")]),
  qualityRequirement: z.union([qualityRequirementSchema, z.literal("")]),
  geminiCachePattern: z.union([geminiCachePatternSchema, z.literal("")]).optional(),
});
const preferenceDraftSchema = z.strictObject({
  allowCrossProvider: z.boolean(),
  includePreview: z.boolean(),
  assumePeak: z.boolean(),
});
const legacyFormSchema = z.strictObject({
  workloads: z.array(legacyWorkloadSchema).min(1).max(MAX_WORKLOADS),
  preferences: preferenceDraftSchema,
  example: z.boolean(),
});
const uniqueIds = (form: { workloads: { id: string }[] }) => new Set(form.workloads.map(line => line.id)).size === form.workloads.length;
const workloadListSchema = z.array(workloadDraftSchema).min(1).max(MAX_WORKLOADS);
const formSchema = legacyFormSchema.extend({ workloads: workloadListSchema, intake: intakeReviewSchema.optional() })
  .refine(uniqueIds).refine(consistentIntake);
const storedSchema = z.discriminatedUnion("version", [
  z.strictObject({ version: z.literal(1), form: legacyFormSchema.refine(uniqueIds) }),
  z.strictObject({ version: z.literal(VERSION), form: formSchema }),
]);
export const intakeDraftSchema = z.strictObject({ workloads: workloadListSchema, intake: intakeReviewSchema })
  .refine(uniqueIds).refine(({ workloads, intake }) => workloads.length === Object.keys(intake).length && consistentIntake({ workloads, intake }));

export type WorkloadDraft = z.infer<typeof workloadDraftSchema>;
export type PreferenceDraft = z.infer<typeof preferenceDraftSchema>;
export type CalculatorDraft = z.infer<typeof formSchema>;
export type IntakeDraft = z.infer<typeof intakeDraftSchema>;

function validProvenance(line: WorkloadDraft, review: WorkloadProvenance) {
  if (review.modelIssue && (line.modelKey || !["missing", "unresolved"].includes(review.fields.modelKey))) return false;
  if (review.approximate.some(field => review.fields[field] !== "provided" && !(field === "monthlyRequests" && review.requestBasis))) return false;
  if (review.requestBasis && (review.fields.monthlyRequests !== "inferred" || line.monthlyRequests !==
    String(monthlyRequestEstimate(review.requestBasis.count, review.requestBasis.basis)))) return false;
  return (Object.entries(review.fields) as [IntakeField, string][]).every(([field, source]) => {
    const value = intakeFieldValue(line, field);
    if (source === "missing" || source === "unresolved") return !value.trim() && (!review.reviewed || optionalIntakeFields.has(field));
    if (!value.trim()) return false;
    if (source === "defaulted") return field === "current.processingMode" ? value === "standard" :
      (field === "repeatedPrefixPercent" || field === "batchEligiblePercent") && value === "0";
    if (source === "inferred") return field === "name" || field === "taskType" || field === "providerId" ||
      (field === "monthlyRequests" && !!review.requestBasis);
    return true;
  });
}

function consistentIntake({ workloads, intake }: { workloads: WorkloadDraft[]; intake?: IntakeReview }) {
  return Object.entries(intake ?? {}).every(([id, review]) => {
    const line = workloads.find(item => item.id === id);
    return !!line && validProvenance(line, review);
  });
}

const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join("-");
const defaultCurrent = () => ({
  processingMode: "standard" as const, readTokens: "", writeTokens: "", writeTtl: "",
  storedTokens: "", storageHours: "",
});
const modelSpecific = () => ({
  current: defaultCurrent(), scheduledAt: "", isChinesePublicHoliday: "" as const,
  cacheWriteRate: "", cacheWriteTtl: "", cacheStoredTokens: "", cacheStorageHours: "",
});

export function blankWorkload(id = newId()): WorkloadDraft {
  return {
    id, name: "", providerId: "", modelKey: "", monthlyRequests: "",
    inputTokensPerRequest: "", outputTokensPerRequest: "", taskType: "chat",
    qualityRequirement: "good_enough_is_fine", repeatedPrefixPercent: "0", batchEligiblePercent: "0",
    cacheHitRate: "", easyRequestPercent: "", monthlyRoutingOverhead: "",
    commitmentEligible: "", commitmentDiscount: "", stacksWithBatch: "", stacksWithCache: "",
    ...modelSpecific(),
  };
}

export function defaultDraft(id?: string): CalculatorDraft {
  return { workloads: [blankWorkload(id)], preferences: { allowCrossProvider: false, includePreview: false, assumePeak: false }, example: false };
}

export function readDraft(raw: string | null): CalculatorDraft | null {
  const form = parseStoredDraft(raw);
  return form && draftForStorage(form);
}

function parseStoredDraft(raw: string | null): CalculatorDraft | null {
  if (raw === null) return null;
  try {
    return storedSchema.safeParse(JSON.parse(raw)).data?.form ?? null;
  } catch {
    return null;
  }
}

function draftForStorage(form: CalculatorDraft): CalculatorDraft {
  if (!form.intake) return form;
  const intake = { ...form.intake };
  let changed = false;
  const workloads = form.workloads.map(line => {
    const review = reviewForWorkload(form.intake, line.id);
    if (!review || review.reviewed) return line;
    const name = review.nameEdited ? line.name : "";
    const modelKey = getModelByKey(line.modelKey) ? line.modelKey : "";
    if (name === line.name && modelKey === line.modelKey && !review.modelIssue) return line;
    changed = true;
    intake[line.id] = {
      ...review, modelIssue: null,
      fields: { ...review.fields, name: name.trim() ? review.fields.name : "missing",
        modelKey: modelKey ? review.fields.modelKey : "missing" },
    };
    return { ...line, name, modelKey };
  });
  return changed ? { ...form, workloads, intake } : form;
}

export function serialiseDraft(form: CalculatorDraft) {
  return JSON.stringify({ version: VERSION, form: draftForStorage(form) });
}

export function isBlankDraft(form: CalculatorDraft) {
  if (form.example || form.workloads.length !== 1) return false;
  const parsed = formSchema.safeParse(form);
  if (!parsed.success) return false;
  const blank = defaultDraft(form.workloads[0].id);
  return JSON.stringify(parsed.data) === JSON.stringify(formSchema.parse(blank));
}

export function loadBrowserDraft(getStorage: () => Pick<Storage, "getItem"> = () => localStorage) {
  try {
    const raw = getStorage().getItem(STORAGE_KEY);
    const saved = readDraft(raw);
    return {
      draft: saved ?? defaultDraft(),
      notice: raw !== null && !saved ? "The saved draft could not be restored. You can enter new workloads." : "",
    };
  } catch {
    return { draft: defaultDraft(), notice: "The saved draft is unavailable. You can still enter workloads." };
  }
}

/** Scrub older stored AI text after mount, without writing during render. */
export function scrubBrowserDraft(getStorage: () => Pick<Storage, "getItem" | "setItem"> = () => localStorage) {
  try {
    const storage = getStorage();
    const stored = parseStoredDraft(storage.getItem(STORAGE_KEY));
    if (stored && draftForStorage(stored) !== stored) storage.setItem(STORAGE_KEY, serialiseDraft(stored));
  } catch {
    return "The saved draft could not be updated. You can clear it from this browser.";
  }
  return "";
}

export function saveBrowserDraft(form: CalculatorDraft | null, getStorage: () => Pick<Storage, "setItem" | "removeItem"> = () => localStorage) {
  try {
    const storage = getStorage();
    if (form === null) storage.removeItem(STORAGE_KEY);
    else storage.setItem(STORAGE_KEY, serialiseDraft(formSchema.parse(form)));
    return "";
  } catch {
    return form === null ? "The form was cleared, but its saved copy could not be removed." : "This change could not be saved in this browser.";
  }
}

export function selectableModels(providerId: WorkloadDraft["providerId"], includePreview: boolean) {
  return getEligibleModels({ includePreview }).filter(model => model.providerId === providerId);
}

export function selectModel(line: WorkloadDraft, modelKey: string): WorkloadDraft {
  return line.modelKey === modelKey ? line : { ...line, ...modelSpecific(), modelKey };
}

export function selectProvider(line: WorkloadDraft, providerId: WorkloadDraft["providerId"]): WorkloadDraft {
  return line.providerId === providerId ? line : { ...selectModel(line, ""), providerId };
}

export function updatePreferences(form: CalculatorDraft, preferences: PreferenceDraft): CalculatorDraft {
  return form.workloads.reduce((updated, line) => {
    const eligibility = getModelEligibility(line.modelKey, preferences);
    return !eligibility.eligible && eligibility.reason === "preview_excluded"
      ? editWorkload(updated, selectModel(line, ""), "modelKey") : updated;
  }, { ...form, preferences });
}

export function editWorkload(form: CalculatorDraft, line: WorkloadDraft, field: string) {
  const before = form.workloads.find(item => item.id === line.id);
  if (!before) return form;
  const review = reviewForWorkload(form.intake, line.id);
  // Keep extracted actual usage when the user resolves a previously blank model.
  if (review && !before.modelKey && (field === "providerId" || field === "modelKey")) {
    line = { ...line, current: { ...line.current, processingMode: before.current.processingMode, readTokens: before.current.readTokens } };
  }
  const next = { ...form, workloads: form.workloads.map(item => item.id === line.id ? line : item) };
  if (review) next.intake = { ...form.intake, [line.id]: updateIntakeFields(review, before, line, field) };
  return next;
}

export function replaceWithIntake(form: CalculatorDraft, extracted: IntakeDraft, confirmed = false) {
  if (!confirmed && !isBlankDraft(form)) return { kind: "confirmation_required", draft: form } as const;
  return { kind: "applied", draft: { ...form, ...extracted, example: false } } as const;
}

export function addWorkload(form: CalculatorDraft, source?: WorkloadDraft): CalculatorDraft {
  if (form.workloads.length >= MAX_WORKLOADS) return form;
  const line = source
    ? { ...source, id: newId(), name: source.name ? `${source.name.slice(0, 93)} (copy)` : "", current: { ...source.current } }
    : blankWorkload();
  const next = { ...form, workloads: [...form.workloads, line] };
  const review = source && reviewForWorkload(form.intake, source.id);
  if (source && review) next.intake = { ...form.intake, [line.id]: updateIntakeFields(review, source, line) };
  return next;
}

export function removeWorkload(form: CalculatorDraft, id: string): CalculatorDraft {
  if (form.workloads.length <= 1) return form;
  const next = { ...form, workloads: form.workloads.filter(line => line.id !== id) };
  if (reviewForWorkload(form.intake, id)) {
    const intake = { ...form.intake };
    delete intake[id];
    if (Object.keys(intake).length) next.intake = intake;
    else delete next.intake;
  }
  return next;
}

type Model = NonNullable<ReturnType<typeof getModelByKey>>;
export const activeBands = (model: Model) => getActivePricingBands(model.pricingBands, snapshot.pricing.asOf);
const canWrite = (model: Model) => model.features.cacheWrite.status === "supported";
const ttlOptions = (models: readonly Model[], mode: "standard" | "batch") => [
  ...new Set(models.filter(canWrite).flatMap(model => activeBands(model)
    .flatMap(band => band[mode].cacheWrite.filter(entry => entry.rate.status === "supported").map(entry => entry.ttlMinutes)))),
].sort((a, b) => a - b);
const hasStorage = (model: Model, mode: "standard" | "batch") => activeBands(model)
  .some(band => {
    const { status } = band[mode].cacheStorageUsdPerMillionTokenHour;
    return status === "supported" || status === "unknown";
  });

export function workloadControls(line: WorkloadDraft, preferences: PreferenceDraft) {
  const model = getModelByKey(line.modelKey);
  const candidates = preferences.allowCrossProvider
    ? getEligibleModels(preferences) : selectableModels(line.providerId, preferences.includePreview);
  const mode = line.current.processingMode || "standard";
  // Existing usage can be restored under a changed snapshot. Keep previously entered
  // controls reachable so callers can correct an unsupported mode or cache configuration.
  return {
    model,
    timed: model?.contextAndTimeConditions.timeDependent || candidates.some(entry => entry.contextAndTimeConditions.timeDependent),
    batch: model?.features.batch.status === "supported" || mode === "batch",
    reads: (model && model.features.caching.status !== "not_applicable" && model.features.caching.status !== "unsupported") || !!line.current.readTokens,
    writes: (model && canWrite(model)) || !!(line.current.writeTokens || line.current.writeTtl),
    currentTtls: model ? ttlOptions([model], mode) : [],
    currentStorage: (model && hasStorage(model, mode)) || !!(line.current.storedTokens || line.current.storageHours),
    projectedWrites: candidates.some(canWrite) || !!(line.cacheWriteRate || line.cacheWriteTtl),
    geminiCachePattern: candidates.some(entry => entry.contextAndTimeConditions.implicitCacheRecomputeTokens !== undefined),
    projectedTtls: [...new Set([...ttlOptions(candidates, "standard"), ...ttlOptions(candidates, "batch")])].sort((a, b) => a - b),
    projectedStorage: candidates.some(entry => hasStorage(entry, "standard") || hasStorage(entry, "batch")) || !!(line.cacheStoredTokens || line.cacheStorageHours),
  };
}

const choice = (value?: boolean) => value === undefined ? "" : value ? "yes" : "no";
const raw = (value?: number) => value === undefined ? "" : String(value);
const percent = (value?: number) => value === undefined ? "" : String(Number((100 * value).toPrecision(15)));
function cachePercent(value?: number) {
  if (value === undefined) return "";
  const [coefficient, exponent = "0"] = String(value).split("e");
  const exact = `${coefficient}e${Number(exponent) + 2}`;
  const display = String(Number(exact));
  const [displayCoefficient, displayExponent = "0"] = display.split("e");
  return Number(`${displayCoefficient}e${Number(displayExponent) - 2}`) === value ? display : exact;
}

/** Populate the same editable form from a validated engine workload or future intake. */
export function draftFromWorkload(input: PortfolioWorkload, name: string): WorkloadDraft {
  const { cache, schedule, assumptions: a } = input;
  const model = getModelByKey(input.modelKey);
  const existingId = workloadDraftSchema.shape.id.safeParse(input.id);
  return {
    ...blankWorkload(existingId.success ? existingId.data : undefined),
    name: name.slice(0, 100), providerId: model?.providerId ?? "", modelKey: input.modelKey,
    monthlyRequests: raw(input.monthlyRequests), inputTokensPerRequest: raw(input.inputTokensPerRequest),
    outputTokensPerRequest: raw(input.outputTokensPerRequest), taskType: input.taskType,
    qualityRequirement: input.qualityRequirement, repeatedPrefixPercent: raw(input.repeatedPrefixPercent),
    batchEligiblePercent: raw(input.batchEligiblePercent),
    current: {
      processingMode: input.processingMode ?? "standard",
      readTokens: raw(cache?.readTokensPerRequest), writeTokens: raw(cache?.writeTokensPerRequest),
      writeTtl: raw(cache?.writeTtlMinutes), storedTokens: raw(cache?.storage?.storedTokens),
      storageHours: raw(cache?.storage?.billableHours),
    },
    scheduledAt: schedule?.scheduledAt.toISOString().replace(/(?::00\.000|\.000)Z$/, "").replace(/Z$/, "") ?? "",
    isChinesePublicHoliday: choice(schedule?.isChinesePublicHoliday),
    cacheHitRate: cachePercent(a?.cacheHitRate), cacheWriteRate: cachePercent(a?.cacheWriteRate),
    geminiCachePattern: a?.geminiCachePattern,
    cacheWriteTtl: raw(a?.cacheWriteTtlMinutes), cacheStoredTokens: raw(a?.cacheStorage?.storedTokens),
    cacheStorageHours: raw(a?.cacheStorage?.billableHours), easyRequestPercent: raw(a?.easyRequestPercent),
    monthlyRoutingOverhead: raw(a?.monthlyRoutingOverhead), commitmentEligible: choice(a?.commitmentEligible),
    commitmentDiscount: percent(a?.commitmentDiscount), stacksWithBatch: choice(a?.stacksWithBatch),
    stacksWithCache: choice(a?.stacksWithCache),
  };
}

export function exampleDraft(): CalculatorDraft {
  const form = defaultDraft();
  return {
    ...form, example: true,
    workloads: [draftFromWorkload({
      id: form.workloads[0].id, modelKey: "openai:gpt-6.2-sol", monthlyRequests: 100_000,
      inputTokensPerRequest: 2000, outputTokensPerRequest: 500, taskType: "code_generation",
      qualityRequirement: "must_stay_frontier", repeatedPrefixPercent: 0, batchEligiblePercent: 50,
    }, "Code review assistant")],
  };
}
