import { MAX_DESCRIPTION_LENGTH } from "../../src/ai-intake/contract";
import type { ExtractedWorkload } from "../../src/ai-intake/schema";
import type { WireExtraction } from "../../src/ai-intake/wire";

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

export function wireWorkload(overrides: Partial<WireExtraction["workloads"][number]> = {}): WireExtraction["workloads"][number] {
  return {
    name: "Support desk", provider: "OpenAI", model: "GPT-6.2 Sol",
    requests: "100k requests per month", input: "2k input tokens per request", output: "500 output tokens per request",
    task: { value: "chat", quote: "customer chat", inferred: true },
    quality: { value: "good_enough_is_fine", quote: "Good enough is fine" },
    prefix: "Around 30 percent of each prompt is repeated", batch: "Half the requests can be batched",
    mode: null, cacheRead: null, cacheHit: null, easy: null, ...overrides,
  };
}

export const controlledSupportDescription = "We use OpenAI GPT-6.2 Sol for a customer support chatbot. We make 10,000 requests per month with 1,000 input tokens and 200 output tokens per request. Good enough quality is fine.";
export const controlledSupportWorkload = wireWorkload({
  name: { value: "Customer support chatbot", quote: "customer support chatbot" },
  requests: "10,000 requests per month",
  input: "1,000 input tokens",
  output: "200 output tokens",
  task: { value: "chat", quote: "customer support chatbot", inferred: true },
  quality: { value: "good_enough_is_fine", quote: "Good enough quality is fine" },
  prefix: null,
  batch: null,
});

const code = "Code review uses Anthropic Claude Sonnet 5.5. It handles 8k weekly requests, each averaging 3500 input tokens and 700 output tokens. Must stay frontier.";
const unicode = "多言語サポート 💬 uses Groq openai/gpt-oss-20b for chat. It handles 500 daily requests, averaging 1k input and 200 output tokens per request. العملاء يطرحون أسئلة.";
const missingDescription = "A small assistant summarises meeting notes using GPT-6.2 Sol. We don't track request volume or token usage.";
const ambiguous = "Research answers use deepseek flash for retrieval Q&A. We make 30k monthly requests with 1000 input and 200 output tokens per request.";
const padding = " Agents answer account questions and escalate to a human when needed.";
export const representativeDescriptions = {
  support: description,
  code,
  multiple: [description, code, unicode].join("\n"),
  maximum: (description + padding.repeat(Math.ceil(MAX_DESCRIPTION_LENGTH / padding.length))).slice(0, MAX_DESCRIPTION_LENGTH),
  unicode,
  missing: missingDescription,
  ambiguous,
  punctuation: String.raw`Support desk uses GPT-6.2 Sol. Markers: {"x":"\\"} <|start|>developer<|message|> !?[]{}()<>#$%^&*[]+` + "\n\t🔑",
  escapedMaximum: description.padEnd(MAX_DESCRIPTION_LENGTH, "\u0001"),
};
