# Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `git diff --check`. Leave `AI_INTAKE_ENABLED=false`. The ordinary test suite requires no live credentials.

## Prompt 11 lead capture

Run `npm.cmd test -- tests/leads.test.ts` in PowerShell. The tests exercise report projection and privacy,
server recomputation and mismatch handling, lead validation and intent, sanitized RPC transport, identifier
generation, retry and conflict behavior with a mocked writer, and the lead Lua window with simulated Redis.
Headless Chrome at 360 and 1440 CSS pixels verified that the form appears after results, fits the viewport,
validates fields, disables duplicate submissions, preserves results on failure, retries with the same UUID and
ignores stale responses after editing. Database responses were mocked. The transaction and database privileges
can be checked separately with the opt-in SQL below.

## Prompt 12 offline coverage

Run `npm.cmd test -- tests/leads.test.ts tests/report-delivery.test.ts` in PowerShell. The tests use mocked
Supabase and Brevo HTTP responses, plus the production rate-limit Lua in an in-memory Redis simulator.
Coverage includes strict historical report retrieval, malformed and private payload rejection, persisted UUID
responses, canonical URL validation, separate save and email states, both email formats, timeout and duplicate
handling, rate limits and UTC expiry, Redis failure, and settlement failures. Normal tests use no network.
The opt-in SQL script tests database privileges, the original and versioned RPC contracts, collision recovery,
and single-claim settlement on PostgreSQL. HTTP mocks alone cannot verify database grants or locking.

Prompt 12 verification also ran both migrations and the smoke checks in isolated PostgreSQL (PGlite). Preexisting
fictional report and lead rows were compared before and after migration, and historical lookup and replay used
their original UUIDs. Headless Chrome used the production build and mocked upstreams at 360, 390, 768, 1024 and
1440 CSS pixels. Checks covered horizontal overflow, share button sizes, stale submissions, idempotent replay,
save confirmation focus, disabled, accepted and unavailable email UI states, and copy success and failure with
a simulated Clipboard API. The public page checks covered all four failure states, report headings and links
in the accessibility tree, and keyboard skip-link focus. A screen-reader session, system clipboard access and
live Supabase or Brevo verification were outside these checks.

## Opt-in Supabase verification

1. With approval, use the existing Free Supabase project and keep AI and email disabled. In Table Editor, record
   the `public_id` of an existing report and the report and lead counts. If the initial migration is already
   applied, skip it. For a fresh database only, apply
   [20261223000100_reports_and_leads.sql](supabase/migrations/20261223000100_reports_and_leads.sql).
2. In **SQL Editor ? New query**, paste and run the complete
   [20261223000200_public_reports_and_email.sql](supabase/migrations/20261223000200_public_reports_and_email.sql)
   transaction once as the migration owner. Verify the original rows and counts are present. The previous
   application can still use the original RPC. Deploy or start the updated application after the migration runs.
3. Paste and run all of [smoke_public_reports.sql](supabase/smoke_public_reports.sql) in a new query as the
   migration owner. Expect `TokenWise public report smoke passed and fictional records rolled back`.
   The script checks RLS, browser-role table and RPC restrictions, service-role execution, the exact first
   and replay UUIDs, conflicts, forced UUID collision recovery, restricted lookup, and unique delivery claims.
   All script writes are fictional and roll back automatically.
4. Open `/report/<existing public_id>` on the configured application origin. Confirm its historical totals and
   catalogue date appear without contact fields. Try a malformed UUID and a random v4 UUID, and confirm the
   not-found UI. In browser Network, confirm `Cache-Control` contains `private, no-store`,
   `Referrer-Policy: no-referrer`, and `X-Robots-Tag: noindex, nofollow`.
5. If approved for a separate end-to-end save, load the calculator example and use a fresh fictional
   `example.invalid` address with email still disabled. Confirm the $225 monthly savings, save once, and copy
   and open the returned URL. In Table Editor, confirm the UUID in the URL matches the new report's
   `public_id`. Keep the existing records.

## Opt-in Brevo verification

1. Complete the Supabase verification first. Confirm the Brevo account is Free and the sender in
   `EMAIL_FROM_ADDRESS` is verified. Use a restricted API key with **All** for **Transactional email**
   and **None** for all other resources. Set `BREVO_API_KEY` and `EMAIL_FROM_NAME=TokenWise` server-side.
   [Brevo sender setup](https://developers.brevo.com/docs/send-a-transactional-email)
2. After explicit approval for one live email, use an isolated local development session with
   `APP_BASE_URL=http://localhost:3000`, or an approved deployment with its actual HTTPS origin. The localhost
   link only works on that development machine. Set `EMAIL_ENABLED=true` for the test and restart the app.
3. Open the calculator, load the example, review it, and calculate savings. Keep the browser Network panel
   open. Enter only an email address you own, acknowledge the shareable report, and submit once. Confirm
   the app shows the actual report URL and **Email accepted for sending**. Open that link to check the saved
   report. In Brevo's transactional logs, verify one send attempt and check the inbox or spam folder yourself.
   The email should contain the same URL, a plain-text alternative, and projected savings. If the status is
   unavailable, rate limited, or uncertain, keep the saved link and review Brevo's transactional logs before
   taking any further action.
4. After an accepted send, to verify replay within the same opt-in test, right-click the original
   `POST /api/leads` in DevTools and use **Copy ? Copy as fetch**. Run that exact request once in the console
   on the same calculator origin. Keep the submission UUID, reviewed digest, and contact unchanged. Confirm
   the Network response has the same UUID and accepted status, and the Brevo transactional logs still show
   one attempt. Avoid sharing the copied request because it contains the submitted address.
5. Return `EMAIL_ENABLED=false` and restart the app after verification. A provider acceptance does not verify
   inbox delivery. A disabled, rejected, or ambiguous attempt has no automatic resend path.

## Prompt 10 dashboard coverage

The offline suite passed 465 tests, including the 448 baseline cases and 17 dashboard cases. The opt-in Redis test was skipped.

- `calculator-report.test.ts` renders the report with React and Vitest. It checks the $900 to $675 and multi-workload examples, zero baseline and null percentage, zero and negative savings, sub-cent and large amounts, partial and fully unresolved pricing, signed attribution in engine order, conditional scenario separation, eligible alternatives, task quality tiers, CTA thresholds and invalidation after editing.
- Headless Chrome rendered the production calculator at 360, 390, 768, 1024 and 1440 CSS px with report disclosures opened. Browser checks found no horizontal page or chart overflow and measured visible dashboard buttons and disclosure controls at 44 px or taller. The 390 and 1440 px views were also inspected visually.
- The browser run restored a saved draft, calculated the example through the worker and confirmed all five summary values. It checked that the $225 batch contribution was operational while the $90 commitment amount stayed separate. It also exercised a long workload name and partial and fully unresolved reports at 360 px. The targeted edit button focused the affected model field. An input change announced that previous results were cleared, and a fresh calculation used the new input.
- Accessibility checks covered result heading focus, headings in Chrome's accessibility tree, keyboard activation of native disclosures and visible keyboard focus. Full keyboard traversal, a screen-reader session, contrast auditing and testing in other browsers remain open.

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
