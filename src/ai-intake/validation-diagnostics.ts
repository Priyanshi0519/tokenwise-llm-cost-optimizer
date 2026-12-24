import type { z } from "zod";

type Phase = "provider_body" | "completion" | "wire" | "expansion" | "extraction" | "source" | "normalisation" | "draft";
type Reason = "json_parse_failure" | "missing_required_field" | "unexpected_field" | "invalid_field_type" |
  "invalid_enum" | "invalid_numeric_value" | "source_evidence_mismatch" | "provenance_validation_failure" |
  "truncated_response" | "other_contract_violation";

type IssueCode = "invalid_type" | "invalid_union" | "invalid_value" | "unrecognized_keys" | "too_big" | "too_small" | "custom";
type DiagnosticIssue = { reason: Reason; path?: string; code?: IssueCode };
export type ValidationDiagnostic = { phase: Phase; reason: Reason; issues?: DiagnosticIssue[] };
export type ValidationResult<T> = { ok: true; data: T } | { ok: false; validation: ValidationDiagnostic };

const wireFields = new Set([
  "name", "provider", "model", "requests", "input", "output", "task", "quality", "prefix", "batch", "mode",
  "cacheRead", "cacheHit", "easy",
]);
const numericFields = new Set([
  "requests", "inputTokensPerRequest", "outputTokensPerRequest", "repeatedPrefixPercent", "batchEligiblePercent",
  "cacheReadTokensPerRequest", "cacheHitRate", "easyRequestPercent",
]);
const expandedFields = new Set([
  ...numericFields, "name", "provider", "model", "taskType", "qualityRequirement", "processingMode",
]);
const wireObjects = new Set(["name", "task", "quality", "mode"]);
const maxLoggedIssues = 5;

function schemaPath(phase: Phase, path: readonly PropertyKey[]) {
  if (path.length === 0) return "$";
  if (phase === "provider_body") return path.length === 1 && path[0] === "choices" ? "$.choices" : undefined;
  if (phase === "completion") {
    if (path.length === 1 && path[0] === "finish_reason") return "$.finish_reason";
    if (path.length === 1 && path[0] === "message") return "$.message";
    if (path.length === 2 && path[0] === "message" && path[1] === "content") return "$.message.content";
    return;
  }
  if (path.length === 1 && phase === "wire" && path[0] === "overflow") return "$.overflow";
  if (path.length === 1 && phase === "draft" && path[0] === "intake") return "$.intake";
  if (path[0] !== "workloads") return;
  if (path.length === 1) return "$.workloads";
  const [, index, field, member, child] = path;
  if (typeof index !== "number" || !Number.isSafeInteger(index) || index < 0) return;
  const row = "$.workloads[]";
  if (path.length === 2) return row;
  if (typeof field !== "string" || phase === "draft") return;
  if (phase === "wire") {
    if (!wireFields.has(field)) return;
    if (path.length === 3) return `${row}.${field}`;
    if (path.length === 4 && ((wireObjects.has(field) && (member === "value" || member === "quote")) ||
        (field === "task" && member === "inferred"))) return `${row}.${field}.${member}`;
    return;
  }
  if (!expandedFields.has(field)) return;
  if (path.length === 3) return `${row}.${field}`;
  if (path.length === 4 && (member === "value" || member === "provenance" || member === "evidence")) {
    return `${row}.${field}.${member}`;
  }
  if (path.length === 5 && field === "requests" && member === "value" && (child === "count" || child === "basis")) {
    return `${row}.requests.value.${child}`;
  }
}

function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let value = input;
  for (const key of path) {
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key)) return undefined;
    value = (value as Record<PropertyKey, unknown>)[key];
  }
  return value;
}

function issueReason(phase: Phase, issue: z.ZodIssue, input: unknown): Reason {
  const value = valueAt(input, issue.path);
  const field = issue.path[2];
  const numeric = typeof field === "string" && numericFields.has(field);
  switch (issue.code) {
    case "unrecognized_keys": return "unexpected_field";
    case "invalid_type":
    case "invalid_union":
      if (value === undefined) return "missing_required_field";
      if (phase !== "wire" && numeric && typeof value === "number" && issue.path[3] === "value") return "invalid_numeric_value";
      return "invalid_field_type";
    case "invalid_value":
      if (value === undefined) return "missing_required_field";
      return typeof value === "string" ? "invalid_enum" : "invalid_field_type";
    case "too_big":
    case "too_small":
      return issue.origin === "number" || issue.origin === "int" ? "invalid_numeric_value" : "other_contract_violation";
    case "custom":
      if (phase === "expansion" && numeric && valueAt(value, ["value"]) === null) return "invalid_numeric_value";
      if (phase === "expansion" || phase === "extraction") return "provenance_validation_failure";
  }
  return "other_contract_violation";
}

function issueCode(code: z.ZodIssue["code"]): IssueCode | undefined {
  switch (code) {
    case "invalid_type": case "invalid_union": case "invalid_value": case "unrecognized_keys":
    case "too_big": case "too_small": case "custom":
      return code;
  }
}

export function validationFailure(phase: Phase, reason: Reason, path?: readonly PropertyKey[]): ValidationDiagnostic {
  return path ? { phase, reason, issues: [{ reason, path: schemaPath(phase, path) }] } : { phase, reason };
}

export function diagnoseSchema(phase: Phase, error: z.ZodError, input: unknown): ValidationDiagnostic {
  const issues: DiagnosticIssue[] = [];
  for (const issue of error.issues) {
    if (issues.length >= maxLoggedIssues) break;
    const value = valueAt(input, issue.path);
    // For an object-shaped wire name, report the {value, quote} branch.
    // Paths inside a Zod union are relative.
    const branch = phase === "wire" && issue.code === "invalid_union" &&
      schemaPath(phase, issue.path) === "$.workloads[].name" &&
      value !== null && typeof value === "object" && !Array.isArray(value) ? issue.errors[1] : undefined;
    const details = branch?.length ? branch.slice(0, maxLoggedIssues - issues.length).map(detail =>
      ({ ...detail, path: [...issue.path, ...detail.path] })) : [issue];
    for (const detail of details) {
      issues.push({ reason: issueReason(phase, detail, input), path: schemaPath(phase, detail.path), code: issueCode(detail.code) });
    }
  }
  return { phase, reason: issues[0]?.reason ?? "other_contract_violation", issues };
}
