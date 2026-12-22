# Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `git diff --check`. Leave `AI_INTAKE_ENABLED=false`. The ordinary test suite requires no live credentials.

## Offline security coverage

- `security-config.test.ts` and `budget.test.ts` exercise strict configuration, IP normalization and privacy, sanitized REST failures, catalogue checks, integer rounding, usage and over-bound detection.
- `rate-limit.test.ts` runs the application Lua in Wasmoon with simulated Redis commands and a deterministic clock. It checks fixed ingress windows, global rolling windows, exact equality, duplicate IDs and settlements, expiry and rollover. Three $0.02 holds competing for $0.03 must leave $0.01. A $0.02 hold at $4.99 of $5 must be rejected.
- `ai-intake-security.test.ts` calls the production POST handler with mocked fetch, the same offline script harness and synthetic credentials. Tests cover pre-dispatch rejection, simultaneous requests, one provider invocation, failure retention, cancellation, missing usage, invalid extraction, timeouts, failed settlement and the incident interlock.
- Existing provider, route, draft, catalogue, worker and deterministic calculation tests still run. Draft tests check that cancelling replacement preserves manual input. No simulated test establishes Redis server atomicity or live Groq behavior.

## Opt-in Upstash test

Only run against a confirmed free database with room for at most 25 REST calls. Use Node with `node:util.parseEnv` support (20.12+). Leave intake disabled and set only the private Redis REST credentials in the ignored local environment file for this test. In PowerShell run

```powershell
$env:TOKENWISE_FREE_REDIS_SMOKE = "1"
try { npm test -- tests/redis.integration.test.ts }
finally { Remove-Item Env:TOKENWISE_FREE_REDIS_SMOKE }
```

The test uses a random isolated hash tag, synthetic amounts and no Groq endpoint. It checks ingress, concurrent admission, duplicate IDs, idempotent reconciliation, exact remaining budget, midnight carryover with an injected test clock, late settlement and the persistent halt. It deletes only its own keys in a final cleanup call. An interrupted test may leave isolated keys including a non-expiring test halt. The test exercises a real Redis service under a bounded workload. It cannot establish correctness under every failover or network fault. It makes no assertion about the account's billing plan, Groq extraction accuracy, or browser behavior.
