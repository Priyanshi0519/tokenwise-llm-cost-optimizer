# Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `git diff --check`. Leave `AI_INTAKE_ENABLED=false`. The ordinary test suite requires no live credentials.

## Offline security coverage

- `security-config.test.ts` and `budget.test.ts` exercise strict configuration, IP normalization and privacy, sanitized REST failures, catalogue checks, integer rounding, usage and over-bound detection.
- `rate-limit.test.ts` runs the application Lua in Wasmoon with simulated Redis commands and a deterministic clock. It checks fixed ingress windows and their admission recheck, rolling limits, exact equality, duplicate IDs and settlements, expiry and rollover. Three $0.02 holds competing for $0.03 must leave $0.01. A $0.02 hold at $4.99 of $5 must be rejected.
- `ai-intake-security.test.ts` calls the production POST handler with mocked fetch, the same offline script harness and synthetic credentials. Tests cover pre-dispatch rejection, simultaneous requests, one provider invocation, failure retention, cancellation, missing usage, invalid extraction, timeouts, failed settlement and the persistent halt.
- Existing provider, route, draft, catalogue, worker and deterministic calculation tests still run. Draft tests check that cancelling replacement preserves manual input. No simulated test establishes Redis server atomicity or live Groq behavior.

## Prompt 09B coverage

- The provider tests mock compact responses for single and multiple workloads, missing fields, unknown and ambiguous models, malformed fields, overflow and truncation. They verify the exact documented prompt and schema and check that a mixed-language three-workload response maps to unconfirmed calculator drafts.
- Route tests cover the raw description and byte ceilings, Unicode, JSON escaping and prompt-like punctuation. They check that admission and dispatch see the same frozen request and that malformed input never reaches admission. The 09B admission assertions originally rejected every fixture at 8,000 TPM.
- The maximum monetary hold fell from 23,450 to 22,672 microdollars when the combined generation cap fell from 6,144 to 2,048. A completion or reasoning count of 2,049 exercises the persistent over-bound halt.
- [The token measurements](PROMPTS.md#token-accounting-and-measurements) used OpenAI's Harmony renderer with fictional inputs. The project has no tokenizer dependency. Neither the mocked responses nor the measured token counts establish live provider accuracy or compatibility.

## Prompt 09D coverage

The offline run passed 435 tests, including all 404 baseline cases. The opt-in Upstash test was skipped during that run and passed separately.

- The fixture admission assertions now accept eight of nine descriptions for mocked dispatch under the recommended 8,000 TPM policy. The escape-heavy 2,000-unit description receives split-or-manual guidance before dispatch. The insufficient-limit tests use values below the request estimate or the generation quota. Configuration tests use the recommended Free-plan limits and verify that larger-than-account settings are rejected.
- `operational-tokens.test.ts` verifies request-sensitive estimation, the complete schema, both messages and their framing, multibyte text and emoji, and the untruncated escape-heavy fixture. Lua tests assert the identical 22,672-microdollar hold at different estimates. The route concurrency test verifies that only one of two requests can reserve at a $0.03 daily budget.
- Settlement tests cover valid usage below, equal to, and above the estimate, exhausting the rolling quota, and the persistent halt on a verified bound violation. Missing or invalid usage, timeouts and provider 429 charge the full operational context and monetary hold. Failed settlement retains the outstanding reservation. The provider tests pass mocked `Retry-After` values through validation and assert a single call.
- Seeded legacy rows cover 131,072-token holds with 6,144- and 2,048-token generation ceilings, existing daily spending and the old halt key. Unknown versions block admission and settlement. Rollover and repeated settlement tests verify preserved charges.

## Opt-in Upstash test

Only run against a confirmed free database with room for at most 25 REST calls. Use Node with `node:util.parseEnv` support (20.12+). Leave intake disabled and set only the private Redis REST credentials in the ignored local environment file for this test. In PowerShell run

```powershell
$env:TOKENWISE_FREE_REDIS_SMOKE = "1"
try { npm test -- tests/redis.integration.test.ts }
finally { Remove-Item Env:TOKENWISE_FREE_REDIS_SMOKE }
```

The Prompt 09D Upstash run passed with 21 REST calls including cleanup. It used a random isolated hash tag, synthetic amounts and an injected clock. It exercised ingress, concurrent admission, duplicate IDs, repeated reconciliation above the estimates, exact remaining budget, midnight carryover, late settlement and the persistent halt. Cleanup deletes only test keys. An interrupted test may leave isolated keys, including a non-expiring test halt. This check covers real Redis execution. Failover, billing plan, browser behavior and live Groq extraction remain outside its scope.
