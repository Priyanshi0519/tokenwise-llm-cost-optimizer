export const MAX_DESCRIPTION_LENGTH = 4_000;
// A JSON escape can use six ASCII bytes per UTF-16 code unit.
export const MAX_REQUEST_BYTES = 25_000;

export const intakeMessages = {
  invalid_input: "Enter a workload description of 1 to 4,000 characters.",
  feature_disabled: "AI extraction is disabled. You can still enter your workloads manually.",
  security_unavailable: "AI extraction safety checks are unavailable. Continue with manual entry.",
  no_workloads_found: "We couldn't find a workload. Include a model and how your application uses it, or enter the details manually.",
  invalid_extraction: "We couldn't verify the extracted details. Try describing fewer workloads at a time, or enter them manually.",
  provider_unavailable: "AI extraction is temporarily unavailable. You can still enter your workloads manually.",
  rate_limited: "Too many attempts from your network. Wait a minute or continue with manual entry.",
  request_quota: "The shared AI request limit has been reached. Try later or continue with manual entry.",
  token_quota: "The AI token allowance cannot cover this request. Continue with manual entry.",
  budget_exhausted: "The daily AI budget cannot cover this request. Continue with manual entry.",
  provider_quota: "The AI provider has limited free requests. Try later or continue with manual entry.",
  timeout: "Extraction took too long. Try a shorter description or continue with manual entry.",
  internal_error: "We couldn't complete the extraction. You can still enter your workloads manually.",
} as const;

export type IntakeErrorCode = keyof typeof intakeMessages;
