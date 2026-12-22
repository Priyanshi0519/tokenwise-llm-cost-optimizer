import type { GROQ_MODEL, ProviderUsage } from "./providers/groq";

export interface IntakeSecurity {
  /** Enforce per-IP and global quotas and atomically reserve the worst-case spend before granting access. */
  reserve(request: Request, limits: { model: typeof GROQ_MODEL; descriptionBytes: number; maxCompletionTokens: number }): Promise<
    { kind: "rate_limited" | "security_unavailable" } |
    { kind: "reserved"; reconcile: (usage: ProviderUsage | null) => Promise<void> }
  >;
}

// Prompt 09 must provide a distributed implementation. Missing usage must not release a reservation.
export function liveIntakeSecurity(): IntakeSecurity | null {
  return null;
}
