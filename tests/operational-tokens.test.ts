import { expect, it } from "vitest";
import { GROQ_MODEL, prepareGroqRequest } from "../src/ai-intake/providers/groq";
import { monetaryBounds } from "../src/security/budget";
import { estimateOperationalTokens } from "../src/security/operational-tokens";
import { controlledSupportDescription, representativeDescriptions } from "./fixtures/ai-intake";

const prepare = (description: string) => prepareGroqRequest(GROQ_MODEL, description);
const estimate = (description: string) => estimateOperationalTokens(prepare(description));

it("estimates typical requests around 3000 tokens and keeps a separate 22672-microdollar bound", () => {
  const support = estimate(representativeDescriptions.support);
  expect(support).toEqual(estimate(representativeDescriptions.support));
  expect(support).toEqual({
    estimatedOperationalInputTokens: 1442, estimatedOperationalGeneratedTokens: 2048,
    estimatedOperationalTotalTokens: 3490, estimationMethod: "weighted-utf8", estimationVersion: 1,
  });
  expect(estimate(representativeDescriptions.maximum).estimatedOperationalTotalTokens).toBeGreaterThan(support.estimatedOperationalTotalTokens);
  expect(monetaryBounds.monetaryReservationMicros).toBe(22672);
});

it("recalculates the operational estimate for the exact controlled customer-support request", () => {
  const request = prepare(controlledSupportDescription);
  expect(Buffer.byteLength(request.body, "utf8")).toBe(3987);
  expect(estimateOperationalTokens(request)).toMatchObject({
    estimatedOperationalInputTokens: 1418, estimatedOperationalGeneratedTokens: 2048, estimatedOperationalTotalTokens: 3466,
  });
});

it("counts the response format, system prompt, roles, and user message from the serialized body", () => {
  const request = prepare(representativeDescriptions.multiple);
  const payload = JSON.parse(request.body);
  const without = (change: object) =>
    estimateOperationalTokens({ ...request, body: JSON.stringify({ ...payload, ...change }) }).estimatedOperationalInputTokens;
  const original = estimateOperationalTokens(request).estimatedOperationalInputTokens;
  expect(original - without({ response_format: undefined })).toBeGreaterThan(0);
  expect(original - without({ messages: [payload.messages[1]] })).toBeGreaterThan(400);
  expect(original - without({ messages: [payload.messages[0]] })).toBeGreaterThan(100);
  expect(original - without({ messages: payload.messages.map(({ content }: { content: string }) => ({ content })) })).toBeGreaterThan(0);
});

it("accounts for multilingual UTF-8, emoji, and escaping without truncating the description", () => {
  const ascii = estimate("x".repeat(12)).estimatedOperationalInputTokens;
  expect(estimate("日本語 العربية").estimatedOperationalInputTokens).toBeGreaterThan(ascii);
  expect(estimate("💬".repeat(6)).estimatedOperationalInputTokens).toBeGreaterThan(ascii);
  expect(estimate('\"\\'.repeat(6)).estimatedOperationalInputTokens).toBeGreaterThan(ascii);
  const escaped = representativeDescriptions.escapedMaximum;
  const request = prepare(escaped);
  expect(JSON.parse(JSON.parse(request.body).messages[1].content)).toEqual({ description: escaped });
  expect(escaped).toHaveLength(2000);
  expect(estimateOperationalTokens(request).estimatedOperationalTotalTokens).toBeGreaterThan(8000);
});
