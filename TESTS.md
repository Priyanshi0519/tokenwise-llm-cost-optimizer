# Verification

Run `npm run lint`, `npx next typegen`, `npm run typecheck`, `npm test`, `npm run build` and `git diff --check`. Leave `AI_INTAKE_ENABLED=false`. The ordinary test suite requires no live credentials.

## GitHub Actions

[CI](.github/workflows/ci.yml) runs on pushes to `main` and pull requests targeting `main`. It uses
Ubuntu with Node.js 24, installs from `package-lock.json` using `npm ci`, and caches npm downloads.
On a fresh local checkout, run `npm exec --offline -- next typegen` after installing dependencies
and before `npm run typecheck`. CI runs this step before TypeScript because Next.js generates
the route types locally.

The workflow sets `AI_INTAKE_ENABLED=false`, `EMAIL_ENABLED=false`, and
`TOKENWISE_FREE_REDIS_SMOKE=0`. The ordinary suite uses fixtures and mocks and should report
634 passing tests with one opt-in Upstash test skipped. The workflow needs no provider secrets
and performs no deployment. A newer run for the same Git ref cancels the superseded run.

After the workflow is pushed, open the repository’s **Actions** tab, select **CI**, and open
the run for the latest `main` commit. Match the commit SHA to the submission SHA and confirm
the **Lint, typecheck, test and build** job is green. On a pull request, the same job appears in
**Checks**. Use the `main` push run as evidence for the final submission commit.

## Verification record

| Evidence | Result |
| --- | --- |
| Offline automated tests | Prompt 15 passed 636 tests, up from 634 in Prompt 14B. The opt-in live Redis case was skipped. |
| Mocked provider tests | Groq extraction and failures, Supabase RPC responses, and Brevo delivery outcomes were tested with fixtures. Redis scripts also run against an in-memory simulator. |
| Local production build | Earlier local browser checks used a production build with mocked upstreams for report saves and sharing. Prompt 13 served and inspected five 1200 × 630 previews from local fixture data. |
| Isolated PostgreSQL | Prompt 12 applied both migrations and exercised database permissions, historical lookup, submission replay and delivery claims in PGlite. |
| Earlier live Upstash | The opt-in Prompt 09D run passed against live Upstash using isolated keys and synthetic usage. |
| User-confirmed live Supabase | The owner applied both migrations and confirmed the public report smoke test and browser retrieval. |
| User-confirmed live Brevo | The owner confirmed receipt of a report email and a Supabase delivery state of `accepted`. |
| User-confirmed local Open Graph | The owner confirmed local image verification. External social crawler previews remain unverified. |
| Live Groq | A controlled December 24, 2026 request succeeded after the switch to JSON Object Mode and the prompt update. The editable draft and human confirmation were manually verified. |
| Production deployment | Pending. Local production builds do not exercise the final public origin. |

## December 24, 2026 live Groq verification

Groq rejected the original strict structured-output request with a schema-related HTTP 400.
JSON Object Mode resolved the provider rejection. The first JSON response reached TokenWise
and failed strict application-side validation. The prompt was then updated with explicit nested
structures, source evidence requirements and a complete synthetic example.

A subsequent controlled live request returned HTTP 200 in approximately 1,359 ms. The usage
hold reconciled to 301 microdollars ($0.000301) at list-price-equivalent rates.
That figure is for application accounting. The account was on the free tier.
The draft contained OpenAI GPT-6.2 Sol, 10,000 monthly requests, 1,000 average input tokens,
200 average output tokens and a good-enough quality requirement. Manual browser verification
confirmed that the extracted fields were editable and calculation required human confirmation.
This is a historical manual check. The timing is a single observation.

## Prompt 14A Groq compatibility

The December 24 live diagnostic reported `stage=provider_http`, `category=invalid_schema`,
`providerStatus=400`, `providerErrorType=invalid_request_error`,
`rejectedParameter=response_format`, `schemaConstraint=additionalProperties`,
`dispatched=true` and `usageAvailable=false`. Redis had admitted the request and reserved
its full monetary hold. The app returned HTTP 502 with the manual fallback.

The pre-change mock fetch captured all six serialized object nodes with complete `required`
arrays and `additionalProperties: false`. The diagnostic did not identify a failing JSON
path. The nested workload-name union was inspected, and its role in the rejection remains
unconfirmed. The adapter now uses Groq JSON Object Mode, which checks JSON syntax. Strict
Zod validation and source validation still run on the server. See the
[request audit and exact response format](PROMPTS.md#prompt-14a-schema-compatibility).

The mocked adapter asserts the exact outbound body, rejects malformed JSON and incomplete or
extra-key responses, preserves reported usage on rejection and makes one fetch. The operational
test pins the 3,108-token support estimate and the separate 22,672-microdollar hold.
`npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `git diff --check`
passed. This run made no live Groq, Redis or Supabase calls.

### One controlled live verification

1. Confirm the existing Groq and Redis accounts are on the configured free plans and have
   available quota. In a fresh local PowerShell session, set the process-only flag with
   `$env:AI_INTAKE_ENABLED="true"` and run `npm.cmd run dev`. Use the existing server-side
   credentials and ledger.
2. Open **Calculator → AI-assisted** and submit this fictional workload once.
   > Code review uses Anthropic Claude Sonnet 5.5. It handles 8k weekly requests, each averaging 3500 input tokens and 700 output tokens. Must stay frontier.
3. Verify an HTTP 200 from `POST /api/ai-intake` and an editable draft with Claude Sonnet 5.5,
   34,286 estimated monthly requests converted from 8,000 weekly, and 3,500 input and 700
   output tokens per request. Confirm calculation still requires review. Match the sanitized
   `admitted` and settlement events by reservation ID. If the request fails or receives a quota
   denial, capture the sanitized status and diagnostic if available, then use manual entry.
   Keep the quota ledger intact and stop after that submission.
4. Stop the dev server and close the PowerShell session to discard the temporary flag.

## Prompt 14B output validation

The controlled JSON Object Mode request reached Groq and returned HTTP 200 with usage.
The app logged `output_validation / invalid_output`, reconciled the reservation from
22,672 to 181 microdollars, and returned HTTP 422. The previous completion was unavailable,
so the exact failed check is unknown. The updated prompt spells out nested shapes, limits,
numeric quote strings, enum mapping and nulls with a synthetic example. See
[Prompt 14B output validation](PROMPTS.md#prompt-14b-output-validation).

The mocked Groq adapter and simulated Redis ledger exercise the exact controlled description
through the production intake path. The expected draft has OpenAI GPT-6.2 Sol, 10,000 monthly
requests, 1,000 input and 200 output tokens per request, chat and good-enough quality.
Name and task are marked inferred. Cache reads, hit rate and routing share stay missing.
Prefix and batch eligibility default to 0%, processing defaults to standard, and review stays
pending. The exact serialized request estimates 1,257 input tokens plus 2,048 generation tokens.

Invalid fixtures cover malformed JSON and choices, incomplete fields, extra nested keys, wrong types,
unsupported task and quality enums, invalid numeric quotes and bounds, ungrounded evidence,
invalid provenance, invalid overflow and truncation. Tests pin server-only issue paths and codes,
verify the five-issue limit, check that private text stays out of public responses and logs,
and verify settlement of reported usage for rejected output. Lint, typecheck, the full
offline test suite, the production build and `git diff --check` passed.

### One controlled Prompt 14B verification

1. Confirm the existing free-plan configuration has quota. In a fresh local PowerShell session,
   set the process-only flag with `$env:AI_INTAKE_ENABLED="true"` and start `npm.cmd run dev`.
   Use the existing server-side credentials and quota ledger.
2. Open **Calculator → AI-assisted** and submit the same fictional description once.
   > We use OpenAI GPT-6.2 Sol for a customer support chatbot. We make 10,000 requests per month with 1,000 input tokens and 200 output tokens per request. Good enough quality is fine.
3. Verify HTTP 200 from `POST /api/ai-intake` and compare the editable draft and review status
   with the expected result above. Match the sanitized admission and settlement events by reservation
   ID. On HTTP 422, record only the sanitized diagnostic with its `validation.phase`,
   `validation.reason`, and issue paths and codes. On a denial, record its sanitized status and use
   manual entry. Stop after the one submission and leave the quota ledger intact.
4. Stop the dev server and close the PowerShell session to discard the temporary flag.

## AI provenance and private draft regressions

Offline tests send synthetic provider output through the compact wire schema and source validator.
They cover clipped numbers, signs, percentages, swapped token roles, daily and weekly conversion,
contradictory categories, and the wording of the December 24 support-chatbot extraction. The
historical live Groq verification is recorded separately above.

Draft tests exercise legacy v1 and v2 restoration, removal of unreviewed AI names and unresolved
labels, preservation of manual and reviewed values, multiple workloads, local clearing, and
confirmation after restoration and editing.

## Financial correctness regressions

- `optimisation.test.ts` verifies the 1,100-token cache reproduction, complementary decimal shares,
  floor and ceiling rounding at zero, one token and the safe integer limit, and rejection of
  overlapping shares. The cache and batch scenario also checks that attribution reconciles.
- `cost-engine.test.ts` and `calculator.test.ts` check monthly storage boundaries, fractional hours
  and invalid numeric values. Restored drafts preserve an invalid entry for correction while blocking
  calculation. `leads.test.ts` rejects over-limit storage before persistence.
- `optimisation.test.ts` exercises calculated $50 and $1,000 savings, floating-point residue, half-cent
  ties, extreme values and incomplete portfolios. `leads.test.ts` verifies that the server accepts
  the calculator's CTA intent at both calculated thresholds.

## Report schema v2 migration verification

For a fresh database, apply all three migrations in filename order. On an existing database with
the first two versions applied, record the existing report and lead counts and a known historical
report URL. Open **SQL Editor → New query** as the migration owner and execute
[20261224000100_report_schema_v2.sql](supabase/migrations/20261224000100_report_schema_v2.sql) once.
The transaction preserves existing rows and grants. In separate queries run
[smoke_public_reports.sql](supabase/smoke_public_reports.sql) and
[smoke_report_schema_v2.sql](supabase/smoke_report_schema_v2.sql) as the same owner. Expect both
success messages and unchanged persistent row counts. The v2 smoke checks both stored versions,
replay, invalid versions and rollback of a failed lead. Finally verify the historical URL and,
after an authorised save with email off, the schema version and quality details of a new report.
Database rollback by tightening the version check would fail after v2 writes exist. Keep the
expanded schema and a v2-aware reader if an application release must be rolled back.

Offline report tests exercise corrupted response handling, historical and current snapshots, signed
attribution, route request and cost reconciliation, zero and extreme amounts, and source URL restrictions.
Metadata and the real PNG renderer are tested against mocked database envelopes for both schemas.

## Pricing and quality catalogue audit

Prompt 13A regressions cover the Gemini 4 default output and unified context boundaries, the trailing
window for independent requests and follow-ups, the 2,049/2,050/2,051-token cutoff, and conservation
of input buckets in mixed standard and batch plans. Baseline tests cover unchanged provider-reported
cache reads. Calculator tests cover draft persistence, pricing freshness, the Frontier gap and the
$900 to $675 example. A mocked historical report verifies the Sonnet 5.5 public identifier and stored
amounts after reclassification as active legacy.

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

## Social preview verification

`npm.cmd test -- tests/social-sharing.test.ts` exercises the actual metadata and PNG route handlers with
isolated Supabase fixture responses. It checks canonical origins, stored operational amounts, privacy,
unavailable responses, bounded comparison bars, and PNG signatures and dimensions. The mocked fetch
allows the renderer's bundled data URLs and the fixture RPC only.

Prompt 13 passed 589 offline tests, including 19 social-sharing cases. A local production server with
mocked Supabase served all five PNGs. Visual inspection found legible amounts and no clipping or layout
overflow. The regression comparison rendered the $675 bar at 75% of the $900 bar, equal costs rendered
equal bars, and the zero baseline rendered two empty tracks without a percentage. The crawler-style
HTTP check confirmed the canonical URLs and metadata in the document head, one lookup shared by
the report page and metadata, report privacy headers, and error statuses. The shipped browser assets
were checked for privileged environment variable names and values.

To render the regression, zero-savings, large-value, unavailable-percentage and generic landing images
for local browser inspection in PowerShell, run the following. The five PNGs go to
`.next/social-previews/`. Open each file directly in your browser after the tests finish.

```powershell
$env:TOKENWISE_WRITE_SOCIAL_PREVIEWS = "1"
try { npm.cmd test -- tests/social-sharing.test.ts }
finally { Remove-Item Env:TOKENWISE_WRITE_SOCIAL_PREVIEWS }
```

To check served routes, use an existing saved report UUID and the configured local origin. These are
read-only checks. Open `http://localhost:3000/opengraph-image` for the landing PNG and
`http://localhost:3000/report/<publicId>/opengraph-image` for the report PNG. Compare the report PNG
with the report page and check that long figures fit and the shorter bar reflects the lower cost.
In DevTools **Elements**, look for the title, description, canonical link, `og:*`, `twitter:*`, robots and
referrer tags. With some browser user agents, the tags can arrive as streamed markup. To see the
crawler-facing HTML and report response headers directly, replace the placeholder UUID below.

```powershell
$origin = "http://localhost:3000"
$report = "$origin/report/<publicId>"
curl.exe -fsS -A "Twitterbot" "$origin/"
curl.exe -fsS -A "Twitterbot" $report
curl.exe -sS -D - -o NUL "$report/opengraph-image"
curl.exe -sS -D - -o NUL "$origin/report/invalid/opengraph-image"
```

Expect the configured origin in canonical, Open Graph and Twitter/X URLs, and a `summary_large_image`
card for the landing page and valid report. The report image returns `image/png` at 1200 × 630.
Both report routes should send `private, no-store`, `no-referrer`, and `noindex, nofollow`.
The invalid image URL returns 404. The directory generated by the offline tests may be removed by a
subsequent Next.js build.

In production, repeat the HTTP checks against the final public HTTPS origin with `APP_BASE_URL` set
at build and runtime. Use an existing report approved for sharing and verify that your deployment's
access controls allow its intended crawlers to fetch the page and image. If approved, inspect an
external platform's preview after deployment. Platforms can retain previews independently of
TokenWise's response headers. No external social platform preview was verified for Prompt 13.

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
