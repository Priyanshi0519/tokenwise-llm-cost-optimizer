# Financial calculation rules

Request allocation and reusable-prefix sizing use exact decimal multiplication with integer arithmetic.
Batch and easy-route counts round down, and the remaining requests stay in their original partition.
Projected cache reads round down and separately billed writes round up. Cache hit and write shares
must be disjoint and the allocated tokens must fit the reusable prefix.

Current cache storage accepts zero through 744 billable hours per month, including fractional hours.
Projected storage requires a positive duration with the same upper limit. A restored draft keeps
its entered values so the calculator can identify and block an invalid duration until it is corrected.
The lead request schema applies the same limit before server recomputation and persistence.

CTA classification uses the operational monthly savings as displayed to the nearest USD cent.
Below $50.00 triggers the price alert, $50.00 through $1,000.00 triggers the standard report, and
above $1,000.00 triggers the consultation-interest form. The client and lead endpoint use the same
classifier. Candidate costs, strategy attribution and annual savings retain calculation precision.
Incomplete portfolios keep their incomplete classification. Conditional savings stay outside CTA
classification. Calculation version 2 requires results reviewed under earlier rules to be recalculated
before submission. Historical public reports retain their existing schema.

# AI intake security

## Scope and trust

The manual calculator, worker, catalogue and deterministic engines run independently of AI intake. They need no network authorization. The live extraction path is `POST /api/ai-intake` through the server-only composition in `src/ai-intake/live.ts`. Browser code sees a boolean and the existing draft/error contract. It replaces a draft only after a successful validated response and any required user confirmation.

The owner intends to spend **$0**. Keep Groq and Upstash on unbilled Free plans. The Free plan is the primary protection against charges. The $5 ceiling accounts for synchronous list-price-equivalent usage by this application. It does not track other clients or keys in the same organization or detect pricing and plan changes. Use a dedicated key and recheck the plan and quotas before enabling.

## Configuration

All variables are server-only. See [.env.example](.env.example) and the [safe setup instructions](README.md#safe-configuration).

| Variable | Requirement |
| --- | --- |
| `AI_INTAKE_ENABLED` | Defaults off. Only the exact value `true` opens the configuration checks. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Dedicated free key and exactly `openai/gpt-oss-20b`. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Single HTTPS database origin under `upstash.io` and a read/write REST token. Use one free database with [eviction disabled](https://upstash.com/docs/redis/features/eviction) across instances. |
| `AI_IP_HMAC_SECRET` | Generate a random 32-byte key, encoded as 64 hex digits. All instances must agree. Rotation resets ingress buckets. |
| `AI_PER_IP_REQUESTS_PER_MINUTE` | Default 5, positive integer up to 100. |
| `AI_DAILY_BUDGET_USD` | Default 5, greater than zero through 5, up to six decimal places. Parsed as whole microdollars. |
| `AI_GLOBAL_DAILY_REQUEST_LIMIT` | Default and initial limit 80. Positive integer up to 100. |
| `AI_GLOBAL_REQUESTS_PER_MINUTE` | Required positive integer up to 10. Initial limit 8. |
| `AI_GLOBAL_TOKENS_PER_MINUTE`, `AI_GLOBAL_TOKENS_PER_DAY` | Required positive integers up to 8,000 and 200,000 respectively. Initial estimated limits 8,000 and 180,000. |
| `AI_GLOBAL_INPUT_TOKENS_PER_MINUTE`, `AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE` | Optional estimated split limits. Use positive integers up to 8,000 and at or below any applicable account split limits. Omit a dimension if the account gives no separate limit. |
| `VERCEL`, `VERCEL_ENV` | Platform-provided `1` and `production` on direct Vercel production ingress. Never simulate these on untrusted hosts. |

The owner confirmed 10 RPM, 100 RPD, 8,000 TPM and 200,000 TPD for this model in Groq Console. Recheck the active plan and TPM breakdown before live use. Leave headroom for other organization usage. Availability is a boolean derived from the feature flag, server and guard configuration, a verified monetary hold that fits the configured budget, and whether the smallest request can fit the configured operational limits. It makes no Redis or Groq call. The route still requires atomic admission on each request. Leave intake disabled until the owner explicitly authorizes enabling it. [Groq rate limits](https://console.groq.com/docs/rate-limits), [account Limits](https://console.groq.com/settings/limits)

## Request path

1. Validate the flag and Groq settings. Load validated guard settings and compare the catalogue against pinned standard prices, model, context and completion settings.
2. Accept a single `x-vercel-forwarded-for` address only with the production markers above. [Vercel documents its forwarding behavior](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for). Ignore ordinary forwarding headers, user IDs and request fields. Reject missing, invalid, scoped and multi-address identities. Normalize IPv6 and IPv4-mapped IPv6 and store only HMAC-SHA256 keys. Development outside Vercel shares one bucket regardless of headers. Preview and other production hosts fail closed. Shared networks or upstream proxies may share a bucket. Distributed clients and rotating IPs can bypass per-IP limits, so global controls still apply.
3. One Lua operation uses Redis `TIME` to charge each ingress attempt in a fixed UTC minute with a 60-second TTL. Malformed POSTs count before the body is read. Admission rechecks the same IP bucket and window atomically with the global limits, with no second ingress charge. A window that closes during input processing returns 429.
4. Enforce JSON content type, 13,000 streamed bytes and the strict 2,000-code-unit description contract. Serialize and freeze the complete provider payload, then estimate operational tokens from that exact body. Dispatch uses the same serialization. If the estimate cannot fit an empty quota window, return `description_too_large` with split-or-manual guidance. [Exact request contract](PROMPTS.md)
5. Reserve quota and budget together. Only a fresh success matching the server UUID, three operational token counts and the full monetary hold permits one provider call. The adapter uses a 15-second timeout and request cancellation, rejects redirects and never retries. Groq returns JSON in Object Mode. TokenWise settles usage even if the output fails strict application-side validation. It checks the nested field structure, values and source evidence before resolving catalogue entries and returning an editable draft. The browser requires human confirmation before calculation.

The December 24, 2026 controlled live check verified the JSON Object Mode path with
the updated prompt after the previous strict-schema rejection and first application validation
failure. [Historical live verification](TESTS.md#december-24-2026-live-groq-verification)

Source validation checks numeric quotation boundaries and nearby units and role labels. A fragment
inside a decimal, signed value, grouped number, or percentage cannot establish a token count.
Daily and weekly request counts retain their original basis and are labelled as converted estimates.
Provided quality, task and processing categories require clear support. Contradictory or ambiguous
evidence fails extraction and leaves manual entry available. Task inference remains available with
source evidence and explicit review.

The calculator keeps unresolved model labels and unreviewed AI-derived names in the active form.
The v2 saved-draft format retains structured fields and stable IDs. It omits that free text and marks
cleared fields as missing. The same rule applies when restoring an older v2 draft, and the calculator
rewrites the saved record after mount when it finds text to remove. Manual and reviewed names stay
editable and can be stored. Raw descriptions, evidence objects and provider bodies are outside the
draft format. Restoring an unreviewed draft still requires human confirmation before calculation.

## Pricing and token ceiling

The validated `groq:openai/gpt-oss-20b` catalogue entry agrees with Groq's standard input rate of $0.17 and output rate of $0.36 per million tokens. Accounting charges standard rates and gross tokens even when Groq credits cached tokens toward rate limits. Reverify before changing the model, pricing, reasoner settings or schema. [Groq model card](https://console.groq.com/docs/model/openai/gpt-oss-20b), [prompt caching](https://console.groq.com/docs/prompt-caching)

Groq documents a shared 131,072-token context ceiling and a model-wide 65,536-token generation maximum. The adapter requests a lower 2,048-token generation ceiling, down from 6,144. Groq documents the Chat cap over generated tokens and the Responses cap explicitly over reasoning and final output. GPT-OSS generates reasoning at low effort and hiding it with `include_reasoning: false` only controls the returned response. The existing accounting treats reasoning as part of the shared generated-token cap and preserves the halt if reported generation or reasoning exceeds it. Optional reasoning metadata inconsistent with completion keeps the full reservation. [Groq API reference](https://console.groq.com/docs/api-reference), [GPT-OSS reasoning](https://console.groq.com/docs/reasoning)

The hosted renderer's schema serialization, message framing, default instructions and maximum additional overhead are unpublished. The verified input-only maximum and combined maximum are each 131,072 tokens. The verified generated maximum is 2,048 tokens. Applying both separate maxima simultaneously would exceed the combined bound. [Local measurements and provider evidence](PROMPTS.md#token-accounting-and-measurements)

Output costs more, so the highest cost under the joint context and generation constraints occurs with 2,048 generated tokens and 129,024 input tokens. The integer rates are 170 and 360 nanodollars per token. One USD is 1,000,000 microdollars.

```text
ceil((129024 × 170 + 2048 × 360) / 1000) = 22672 microdollars = $0.022672
```

The configured ceiling and the Lua check both enforce at most 5,000,000 microdollars. Charges use integer arithmetic and round upward once per request. Every request reserves 22,672 microdollars regardless of its operational estimate. At the initial 80-request daily limit, 80 full holds total $1.81376.

## Estimated operational tokens

Prompt 09B used the full context for the operational reservation as well as for monetary accounting. Every request failed the 8,000 TPM check. Prompt 09D introduced the separate `weighted-utf8` version 1 estimate. It weights the UTF-8 bytes of the frozen HTTP payload, including both messages, roles, JSON framing and the JSON Object Mode setting. Ordinary ASCII contributes ¼ token per byte, UTF-8 non-ASCII contributes ½ per byte, and each backslash contributes one token. Increase the weighted sum by 15%, round up, add 192 tokens for hosted formatting, then add all 2,048 generated tokens. JSON escaping and multilingual input therefore affect the estimate. The route never truncates the description.

These pads are based on offline reference measurements. The estimate is not a verified upper bound, and actual usage can exceed it. A local tokenizer would still lack Groq's hosted transformations and quota behavior. The estimation code is server-side and has no additional dependency. Groq enforces its own account quota and is authoritative even when TokenWise admits a request. [Fixture measurements](PROMPTS.md#prompt-09d-operational-estimates), [Groq rate limits](https://console.groq.com/docs/rate-limits)

## Redis and lifecycle

The bounded [Upstash REST](https://upstash.com/docs/redis/features/restapi) adapter sends one JSON POST per [EVAL](https://upstash.com/docs/redis/sdks/ts/commands/scripts/eval), with a 2.5-second timeout, no retries, no redirects and a 4 KiB response bound. No in-process fallback exists. All keys share the `{ai-intake}` hash tag. Never point different instances at independent databases. The deployment must preserve atomic writer execution, trusted Redis time and durable, non-evicted state. [Upstash documents asynchronous replication](https://upstash.com/docs/redis/features/consistency). State loss, a stale failover, clock corruption or external key mutation can invalidate the guarantee.

The admission script checks the persistent halt, ingress window, duplicate reservation IDs, rolling 60-second and 24-hour request and estimated combined token quotas, optional split minute quotas, and the hard UTC daily monetary budget. One hash field per UUID records both reservations in a single write. Missing configuration, transport failures, timeouts and malformed or uncertain replies block dispatch. A successful write followed by a lost reply leaves both holds in place.

Budget days run from 00:00 UTC to the next 00:00 UTC. Admission charges the full monetary maximum immediately. A previous day's unresolved or retained charge also counts for 24 hours from its last update. A call settled after midnight counts in the new day as well. Calls settled before midnight release that day's budget at rollover. Rolling quota windows use the latest accounting timestamp, extending coverage through normal settlement. Request slots remain counted even for cancellations. An application quota retry time indicates the next expiry, which may free only part of the required capacity.

| Transition or failure | Result |
| --- | --- |
| `reserved` | Treat as potentially dispatched immediately. A crash or ambiguous admission leaves the full monetary charge and initial operational estimate booked. |
| `cancelled_before_dispatch` | Only an observed abort before invoking the provider permits zero tokens and zero cost. |
| `reconciled` | Replace the operational hold with actual input, generated and combined counts, and charge actual standard cost within the full hold. Prompt must be positive. Completion and optional total and reasoning counts must be nonnegative safe integers. The total must equal the sum if present. Reasoning counts once within completion. If validated usage exceeds the operational estimate, increase the ledger to the reported amount and deny subsequent requests when an operational window lacks capacity. Invalid extraction output still incurs usage. |
| `retained` | Missing or inconsistent usage, provider 429 or another HTTP failure, network failure or timeout keeps the full monetary hold. Charge 131,072 operational tokens against combined quotas, 131,072 against a configured input quota, and 2,048 against a configured output quota. The split ceilings account for uncertainty separately. Successful extraction without usage can still return a validated draft. |
| Redis settlement failure | Return sanitized 503. If the write failed, the full monetary hold and initial operational estimate remain. A lost acknowledgment can also mean settlement committed. The route issues no retry or refund. |
| Verified bound violation | Keep the full monetary hold, record the reported numerical evidence without clamping, and set a persistent halt. Return 503 and block future admissions. |

Only a reserved row can settle. Repeating a settlement cannot refund twice. A missing record fails closed. The next admission prunes records at least 48 hours old, after all active windows. The hash expires after 72 hours without writes. Cleanup never releases an active charge. The single incident key has no automatic expiry.

Groq HTTP 429 returns `provider_quota`, preserves the existing draft and offers manual entry. The adapter forwards valid `Retry-After` seconds or normalizes a valid HTTP-date to seconds for delays up to one day. The adapter makes one request and retains the conservative charges on 429. [Groq rate limits](https://console.groq.com/docs/rate-limits), [HTTP Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after)

## Ledger compatibility

Prompt 09D uses the existing ledger, halt and HMAC ingress keys. The prior format stores `start:last:state:combinedTokens:microdollars`. New reservations use `v2:start:last:state:input:generated:combined:microdollars`. The reader counts existing token totals, costs, request slots and timestamps as written, including full-context reservations at either generation ceiling. Legacy input quotas conservatively count the stored total. Legacy output quotas use up to 6,144 tokens, or up to 2,048 if an unresolved row has the known 22,672-microdollar hold. Legacy settlements keep their row format. A halt written by either revision stays in effect. Unknown or invalid rows fail closed.

There is no rewrite or database reset. Roll out the new reader while intake is disabled. An old reader fails closed on v2 rows, so keep intake disabled on a rollback until compatible code can read all active rows. Let normal expiry and cleanup remove old records.

## Recovery and limitations

Check sanitized server events for admission, denial, timeout, retention, reconciliation and invariant violations. They exclude credentials, raw addresses, prompts and provider bodies. Disable intake immediately on a bound violation, uncertain Redis durability or suspected price drift. If Redis cannot persist an incident, the server error log is the remaining evidence and a distributed halt cannot be guaranteed after recovery. Inspect the incident privately, correct the assumptions and account for any excess. Keep intake disabled through the affected windows or restore verified accounting before an operator clears the halt flag. Never flush active limits to restore availability.

Provider limits, pricing, service plans, time windows and reasoning accounting can change. A timeout cannot guarantee provider cancellation. No application can recover an unseen response after a crash. Abuse can consume the free Redis operation allowance even when ingress blocks extraction. A Redis outage or exhausted allowance disables AI while manual editing and calculation remain available.
## Report persistence and leads

```mermaid
flowchart LR
  Browser[Calculator worker and results form] -->|Reviewed digest, engine inputs and contact| Route[POST /api/leads]
  Route -->|One atomic Lua rate check| Redis[Upstash lead namespace]
  Route -->|Same deterministic engine and catalogue| Report[Strict public report v1]
  Report --> RPC[Server-only Supabase RPC]
  RPC -->|Single transaction| Reports[(reports)]
  RPC -->|Single transaction| Leads[(leads)]
```

| Table | Columns and integrity rules |
| --- | --- |
| `reports` | UUID primary key, unique random v4 `public_id`, integer `schema_version`, bounded `report_data` JSONB, `catalogue_as_of` date and creation timestamp. |
| `leads` | UUID primary key, unique report foreign key with cascade deletion, unique submission UUID and request fingerprint, normalized email, optional company, role and constrained spend band, intent, explicit alert consent, nullable consent timestamp, acknowledgement and creation timestamps. |

The [initial migration](supabase/migrations/20261223000100_reports_and_leads.sql) enables RLS on both tables with
zero policies and revokes table access from `PUBLIC`, `anon`, `authenticated` and `service_role`. This overrides
default grants on the new objects without changing project-wide default privileges. The database owner retains
operator access. Only `service_role` receives permission to execute the write RPC. The function uses a fixed empty
search path, qualified relations, static SQL and table constraints. The request handler applies the full nested
validation before it invokes the database. Supabase secret keys can bypass RLS, so keep them server-only.
[Supabase access control](https://supabase.com/docs/guides/api/securing-your-api)

The server accepts JSON up to 48 KiB and a maximum of 20 validated engine workloads. It reconstructs dates,
validates catalogue membership and current usage, and calls the same engine with the reviewed preferences and
assumptions. It compares the catalogue date, calculation version and digest of the allowlisted report with the
reviewed estimate before writing. Update the calculation version when calculation semantics change. Submitted
totals and unknown fields are rejected. Partial and unresolved portfolios keep their visible estimates and require
every workload to be priced before saving. The server derives intent from operational monthly savings. Below
$50 requires a separate price-alert opt-in, $50 through $1,000 saves a report, and above $1,000 records
interest in a fictional Meterline consultation. The lead form appears after the results. Signup and call interest
use the existing lead intent and consent records. The project has no price-alert delivery or call booking.

The report stores USD portfolio and workload totals, signed operational attribution, generic workload labels,
catalogue model keys, task and quality enums, selected plan modes, conditional routing and commitment scenarios,
the top three eligible alternatives, catalogue dates and pricing references. It excludes contact information,
original names and IDs, raw descriptions and prompts, free-form explanations and internal security state. The
public contract lives in `src/leads/public-report.ts`. The browser holds contact details only in the mounted form.

The Redis gate charges up to five attempts per IP in a ten-minute window starting at the first attempt, configurable
from 1 to 20. It shares the existing trusted client identity checks and HMAC secret, with a dedicated
`tokenwise:{leads}:v1:ip:` key namespace. Each attempt uses one Lua operation. Direct Vercel production ingress
uses the platform's trusted IP header. Local development shares one bucket. Missing identity or Redis failures
return 503. Rate-limited requests return 429 with `Retry-After`. AI reservations, token quotas and the monetary
budget do not participate.

Each submission UUID serializes writes under a transaction-scoped advisory lock. The stored SHA-256 fingerprint
binds that UUID to the normalized request. The RPC returns the prior success for an equivalent retry and a conflict
for a changed payload. A failed lead insert rolls back the report insert. The unique public UUID constraint and a
bounded collision retry prevent overwrites. The client keeps its submission UUID for retries with unchanged form
values and aborts pending requests when the result is replaced. A request that already reached the database can
still complete. The form only shows success after a confirmed database response.

### Shareable reports

Apply [20261223000200_public_reports_and_email.sql](supabase/migrations/20261223000200_public_reports_and_email.sql)
after the original migration and before deploying the updated app. It adds new RPCs and a delivery table without
rewriting existing rows or replacing the original RPC. Older application instances can still save leads. Historical
v1 reports can be opened by their existing public UUIDs, and migration creates no email jobs.

The additive [report schema v2 migration](supabase/migrations/20261224000100_report_schema_v2.sql)
widens the report version check and updates the original writer to use the validated payload version.
The same RPC names, grants, RLS, locks and transaction boundaries remain in place, and existing rows
are preserved. Apply it before deploying a v2 writer. Keep a v2-aware reader available once v2 reports
exist. The lead calculation contract stays at version 2. A stale tab with a v1 projection digest
receives the existing recalculation response.

`save_tokenwise_lead_v2` holds the same submission advisory lock as the original RPC and delegates to that
function for the atomic report and lead insert, including UUID collision recovery. It then reads the actual
persisted UUID. The service receives `{status: "conflict"}` or
`{status: "saved", publicId, created, emailStatus}`. A replay returns the original UUID and any known delivery
state. The browser success response contains only `code`, `publicId`, `reportUrl`, and `emailStatus`.
The server builds the URL using `APP_BASE_URL`. An invalid origin fails the save request before writing.

`get_tokenwise_public_report(uuid)` looks up one v4 UUID using the report index and projects
`{schemaVersion, report}` or null. It reads the reports table alone. All RPCs use an empty search path, qualified
relations and service-role-only grants. The browser has no direct database table access and there is no report
listing. `readPublicReport` validates the input and response envelope, bounds the body to 132 KiB, checks the
matching envelope and payload versions, and parses the strict public report allowlist. Both versions validate
non-negative expenditure, annualisation, percentage, attribution, conditional totals and consistency across
workloads. V2 adds the baseline compliance and accounting-only flags, effective route quality, request counts,
segment costs and router overhead. The selected plan affects operational totals. Illustrative routing and
commitment scenarios remain separate. Request counts reconcile exactly with integer sums.

Financial comparisons allow 64 times Number.EPSILON multiplied by the largest magnitude in the comparison,
including relevant cost operands where subtraction could cancel. There is no fixed cent floor. Signed
marginal contributions and sub-cent estimates retain their stored precision. Historical reports keep the
recorded pricing and figures. V1 lacks request allocations, segment costs and the new quality flags, so
the reader omits these checks and the dashboard labels the missing details. Archived model identifiers use
bounded syntax and pricing links are restricted to known provider hosts. This does not establish the
historical accuracy of any ID or price. V2 reports from the current snapshot also check catalogue identities,
exact pricing references and recorded task quality. Advance the catalogue date when changing the catalogue
to keep old v2 snapshots distinct.

The canonical origin policy is shared by lead creation, Brevo and metadata. It accepts a hostname or
address with HTTPS in hosted production and rejects localhost and loopback addresses. Loopback origins are
allowed only in development or tests outside Vercel. The landing metadata and calculator availability
indicator are prerendered, so deployments set their final origin and AI configuration before building.
Runtime report reads, lead saves and provider admission use their server environment.

Report responses use `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, and noindex/nofollow
metadata and headers. Reports are unlisted bearer links. Anyone with the URL can read the estimate.
Next.js uses the report-specific not-found page for invalid and missing IDs. If the partial-prerendered shell
already started streaming, the not-found UI can arrive with HTTP 200. Other lookup failures render an explicit
unavailable page with a calculator link. Report GETs have no email side effects.

### Social preview rendering

`generateMetadata` on `/report/[publicId]` shares a React request-scoped lookup with the report
Server Component. The app uses the validated `APP_BASE_URL` and normalised persisted UUID for
the canonical link, Open Graph URL and absolute image URL. Invalid or missing origin configuration
omits outbound URLs. The metadata includes a `summary_large_image` Twitter/X card, image dimensions
and alternate text. Robots and referrer metadata continue to come from the report layout.

The App Router GET handler at `/report/[publicId]/opengraph-image` uses the same bounded,
uncached `readPublicReport` lookup once per image request. It renders a 1200 × 630 PNG with
`ImageResponse` from `next/og`. The projection passes only formatted operational amounts, the stored
percentage if available, and two cost-bar widths to the renderer. Conditional commitment figures and
workload details stay outside the preview. It uses the existing formatting, omits zero fractional digits
for whole dollars, keeps the sub-cent indicator, and uses marked scientific notation for values beyond
the layout budget. Values use the same JavaScript number precision as the saved-report dashboard.
Bar widths are proportional to the larger non-negative stored monthly cost, with
empty tracks for a zero baseline and zero optimised cost. The generic landing PNG at `/opengraph-image`
uses the same renderer and shows product copy without financial examples.

Explicit handlers give control over PNG URLs, status codes and cache headers without automatic
file-based metadata inheritance or its origin fallback. With Next.js 16.5.3 Cache Components,
the saved report page uses its existing Suspense boundary and serves metadata at request time.
Metadata can stream in browsers. The framework blocks on metadata for recognised HTML-limited
crawlers. Image handlers use the default Node.js runtime, supported flexbox styles and Next.js's bundled
font. Rendering requires no browser or external asset fetch. The landing preview can be prerendered.
[Next.js ImageResponse](https://nextjs.org/docs/app/api-reference/functions/image-response)
[Next.js metadata streaming](https://nextjs.org/docs/app/api-reference/functions/generate-metadata#streaming-metadata)

Invalid UUIDs are rejected before any database request. Missing records, unsupported schema versions
and invalid payloads get a plain report-image HTTP 404. Temporary lookup failures get HTTP 503.
These responses disclose no database details, and unavailable report metadata omits financial claims
and image URLs. Report image responses carry the same private/no-store, no-referrer and robots
headers as report pages. There is no persistent report preview cache or sitemap listing. Reports are
unlisted and available without sign-in. Social crawlers can retain fetched previews under their own
caching rules.

### Transactional delivery

The lead route awaits one bounded delivery attempt after saving. Only a newly created submission may start an
attempt. The server calls `claim_tokenwise_report_email`, which atomically inserts a `sending` row with a unique
report reference and returns the claim UUID and the private recipient from the persisted lead. That recipient is
used only server-side. Delivery can then transition once to `accepted`, `failed`, or `unknown` using
`settle_tokenwise_report_email`. The row is the single-attempt record, with the provider message ID on acceptance,
a sanitized category on failure, and creation and update timestamps. RLS is enabled and direct grants are revoked.
Disabled delivery creates no claim. Enabling email later leaves previous saves unchanged.

After claiming, one Redis Lua operation reserves both the global and recipient allowance. Limits are 100 global
and 2 per recipient per UTC day, expiring at midnight based on Redis time. Keys use a separate
`tokenwise:{report-email}:v1` namespace and a domain-separated HMAC-SHA-256 of the normalized email using the
existing server-only HMAC secret. The existing per-IP lead limit still applies. A missing or failed Redis check
blocks dispatch, and provider attempts are never refunded, including ambiguous outcomes. AI quotas and budgets
are independent.

Brevo receives a single `POST /v3/smtp/email` with verified sender, stored recipient, HTML and text, and the
database claim UUID as the documented `IdempotencyKey` in the payload's `headers` object. The API client uses a
four-second timeout and no automatic retries. The app's persistent claim continues to prevent a retry after
Brevo's short idempotency window, including after timeouts, duplicate responses, crashes, or failed settlement.
A report saved before the process can claim delivery may never send. A process that stops after claiming can
leave a row in `sending` permanently. These cases favor a single outbound attempt over guaranteed delivery.
Brevo acceptance means the provider accepted the request for sending. There are no inbox delivery webhooks.
The saved estimate and its share link remain available for every email outcome.
[Brevo send API](https://developers.brevo.com/reference/send-transac-email)
[Brevo idempotency](https://developers.brevo.com/changelog/2021/11/10)
