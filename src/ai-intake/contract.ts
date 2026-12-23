export const MAX_DESCRIPTION_LENGTH = 2_000;
export const MAX_AI_WORKLOADS = 3;
// A JSON escape can use six ASCII bytes per UTF-16 code unit.
export const MAX_REQUEST_BYTES = 13_000;

export const intakeMessages = {
  invalid_input: "Enter a workload description of 1 to 2,000 characters. Split longer descriptions or use manual entry.",
  feature_disabled: "AI extraction is disabled. You can still enter your workloads manually.",
  security_unavailable: "AI extraction safety checks are unavailable. Continue with manual entry.",
  no_workloads_found: "We couldn't find a workload. Include a model and how your application uses it, or enter the details manually.",
  invalid_extraction: "We couldn't verify the extracted details. Try describing fewer workloads at a time, or enter them manually.",
  too_many_workloads: "Describe up to three workloads at a time, or use manual entry for up to 20.",
  truncated_extraction: "The description produced more detail than extraction can return. Split it into smaller descriptions or use manual entry.",
  provider_unavailable: "AI extraction is temporarily unavailable. You can still enter your workloads manually.",
  provider_request_rejected: "The AI provider rejected the extraction request. You can still enter your workloads manually.",
  rate_limited: "Too many attempts from your network. Wait a minute or continue with manual entry.",
  request_quota: "The shared AI request limit has been reached. Try later or continue with manual entry.",
  token_quota: "The shared estimated token limit has been reached. Try later or continue with manual entry.",
  description_too_large: "This description exceeds the estimated token limit for one extraction. Split it into smaller descriptions or use manual entry.",
  budget_exhausted: "The daily AI budget cannot cover this request. Continue with manual entry.",
  provider_quota: "The AI provider's quota has been reached. Try later or continue with manual entry.",
  timeout: "Extraction took too long. Try a shorter description or continue with manual entry.",
  internal_error: "We couldn't complete the extraction. You can still enter your workloads manually.",
} as const;

export type IntakeErrorCode = keyof typeof intakeMessages;
