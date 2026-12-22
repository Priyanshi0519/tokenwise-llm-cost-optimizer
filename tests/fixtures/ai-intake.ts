import type { ExtractedWorkload } from "../../src/ai-intake/schema";

export const description = "Support desk uses OpenAI GPT-6.2 Sol for customer chat. We run 100k requests per month, averaging 2k input tokens per request and 500 output tokens per request. Good enough is fine. Around 30 percent of each prompt is repeated. Half the requests can be batched.";
export const provided = <T>(value: T, evidence: string) => ({ value, provenance: "provided" as const, evidence });
export const inferred = <T>(value: T, evidence: string) => ({ value, provenance: "inferred" as const, evidence });
export const missing = { value: null, provenance: "missing", evidence: null } as const;

export function workload(overrides: Partial<ExtractedWorkload> = {}): ExtractedWorkload {
  return {
    name: provided("Support desk", "Support desk"), provider: provided("OpenAI", "OpenAI"),
    model: provided("GPT-6.2 Sol", "GPT-6.2 Sol"),
    requests: provided({ count: 100_000, basis: "month" }, "100k requests per month"),
    inputTokensPerRequest: provided(2_000, "2k input tokens per request"),
    outputTokensPerRequest: provided(500, "500 output tokens per request"),
    taskType: inferred("chat", "customer chat"), qualityRequirement: provided("good_enough_is_fine", "Good enough is fine"),
    repeatedPrefixPercent: provided(30, "Around 30 percent of each prompt is repeated"),
    batchEligiblePercent: provided(50, "Half the requests can be batched"),
    processingMode: missing, cacheReadTokensPerRequest: missing, cacheHitRate: missing, easyRequestPercent: missing,
    ...overrides,
  };
}
