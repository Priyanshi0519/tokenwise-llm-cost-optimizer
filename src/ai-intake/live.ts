import "server-only";
import { monetaryBounds } from "../security/budget";
import { securityConfig } from "../security/config";
import { estimateOperationalTokens } from "../security/operational-tokens";
import { createIntakeHandler, readGroqConfig } from "./handler";
import { extractWithGroq, GROQ_MODEL, prepareGroqRequest } from "./providers/groq";
import { liveIntakeSecurity } from "./security";

const configuration = () => readGroqConfig(process.env);
const security = () => liveIntakeSecurity(process.env);
// One ordinary ASCII character produces the smallest valid wire description.
const minimum = estimateOperationalTokens(prepareGroqRequest(GROQ_MODEL, "a"));

export const postIntake = createIntakeHandler({ configuration, security, extract: extractWithGroq });

export function liveIntakeAvailable() {
  if (configuration().kind !== "configured") return false;
  const limits = securityConfig(process.env)?.limits;
  if (!limits || monetaryBounds.monetaryReservationMicros > limits.budget) return false;
  return minimum.estimatedOperationalTotalTokens <= Math.min(limits.tpm, limits.tpd) &&
    (!limits.input || minimum.estimatedOperationalInputTokens <= limits.input) &&
    (!limits.output || minimum.estimatedOperationalGeneratedTokens <= limits.output);
}
