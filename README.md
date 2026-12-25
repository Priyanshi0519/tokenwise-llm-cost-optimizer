# TokenWise

TokenWise estimates LLM API spending and compares practical ways to reduce it. The calculator is
free and requires no account.

## What TokenWise stores

If you use AI intake, our server sends your description to Groq. Editable drafts are saved in this browser. Unreviewed AI names and unresolved model labels stay in the active form. Names and other text you enter or confirm can be saved locally. Avoid sensitive information and use Clear form to remove the saved draft.

If you choose to save a report, Supabase stores your email and any optional contact details
separately from the report. Anyone with the link can view its shareable workload estimates and
recommendations. Contact details stay out of the report. When enabled, Brevo sends the report
email. Social platforms may retain previews they fetch.

## Enable report saving and lead capture

1. Keep the Data API enabled in the Supabase project. Apply the three migrations in filename order for a
   fresh database. If the first two are already applied, run only
   [20261224000100_report_schema_v2.sql](supabase/migrations/20261224000100_report_schema_v2.sql)
   as the migration owner in **SQL Editor → New query** before releasing the new application.
   Run the [rollback-only smoke tests](TESTS.md#report-schema-v2-migration-verification) before enabling public saves.
2. In the server environment, set `SUPABASE_URL` to the HTTPS project URL and `SUPABASE_SECRET_KEY` to the
   **Secret key** from **Settings → API Keys**. Keep both values server-only. Use the existing
   `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and `AI_IP_HMAC_SECRET`. Set
   `LEADS_PER_IP_PER_10_MINUTES` only to override the default of 5. Keep `AI_INTAKE_ENABLED=false` and
   `EMAIL_ENABLED=false` during database verification. Set `APP_BASE_URL=http://localhost:3000` for local
   use or the actual HTTPS deployment origin in production. Use an origin without a path, query, or fragment.
   [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
3. Start local development with `npm.cmd run dev` in Windows PowerShell, or deploy using direct Vercel
   production ingress. Open `/calculator`, choose **Load example → Review workloads → Calculate savings**.
   Confirm the results are visible and show $225 in projected monthly savings.
4. For an approved live submission, enter a unique fictional address such as
   `tokenwise-p11-20261223-01@example.invalid`, leave optional fields empty, acknowledge the shareable report
   and click **Save my report** once. Expect a confirmed share URL and disabled email status. Copy or open the
   URL to view the stored estimate. See the [database verification steps](TESTS.md#opt-in-supabase-verification).

### Protect public lead submissions

Create a Cloudflare Turnstile widget for the exact production hostname. Set
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` to its site key and `TURNSTILE_SECRET_KEY` to its secret in the server
environment. The lead form loads Cloudflare's official script only when the public site key is present.
The API verifies each single-use token before saving a report, and requires a successful result for the
configured `APP_BASE_URL` hostname and the `lead_submission` action. Missing configuration or a verification
service timeout blocks the submission. Keep the secret server-only. Hosted Vercel previews remain closed to
lead submissions because their rate limiter is already disabled.

For local development without live verification, set `TURNSTILE_DEV_BYPASS=true` only in `.env.local` while
`NODE_ENV=development` and outside Vercel. The bypass is ignored in production and hosted environments.
Offline tests inject a verifier and do not call Cloudflare. Unset the local bypass when testing the real widget.

Saved report schema v2 includes the baseline quality status, effective routing requirements, and request
allocations. Historical v1 reports retain their recorded amounts and show where quality or routing
detail was unavailable. Saving requires a complete estimate and acknowledgement that anyone with the link can view its financial
estimates and recommendations. The server recalculates the estimate from the submitted workload inputs before
saving the shareable projection. Share reports only with intended readers. Reports are unlisted and available
without an account. Search indexing directives do not control access. The saved report excludes contact fields,
original workload names, descriptions, and editable drafts. Contact fields and any alert or consultation interest
are stored separately. See [database architecture](ARCHITECTURE.md#report-persistence-and-leads).

## Social previews

The landing page uses a generic TokenWise preview at `/opengraph-image`. A saved report at
`/report/<publicId>` has its own 1200 × 630 PNG at `/report/<publicId>/opengraph-image`. The report
preview uses the saved operational estimate and its historical pricing assumptions. The page provides
Open Graph and Twitter/X metadata for that same saved report.

Use the validated `APP_BASE_URL` origin for canonical and image URLs. For production, set the final
HTTPS origin before building so the prerendered landing page uses it. Locally, open
`http://localhost:3000/opengraph-image` or add `/opengraph-image` to an existing saved report link.
You can also render offline fixtures for browser inspection. [Local and production verification](TESTS.md#social-preview-verification)

Anyone with a report link can retrieve its estimates and image. TokenWise marks both as
`private, no-store` and `noindex, nofollow`. Social platforms can still retain copies after fetching
a link. Share links only with readers who should see the estimate.

## Transactional report email on Brevo Free

TokenWise uses Brevo instead of the assignment’s listed email providers because the project
required a zero-expenditure route and implemented transactional delivery using a restricted
key on Brevo’s Free plan. The owner confirmed receipt of a report email from this integration.
This is a provider substitution. [Verification record](TESTS.md#verification-record)

Add and verify the sender address in Brevo. Use a restricted API key with **Transactional email → All** and
**None** for every other resource. TokenWise only calls the transactional send endpoint. Brevo documents
300 sends per day on Free. Sending remains subject to account approval, sender verification, and provider limits.
[Brevo API key permissions](https://help.brevo.com/hc/en-us/articles/40158277171474-About-API-key-permissions)
[Brevo Free plan](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)

Set the server-only `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, and `EMAIL_FROM_NAME` (use `TokenWise`).
Delivery stays off until `EMAIL_ENABLED=true` is explicitly configured. Production email requires an HTTPS
deployment origin in `APP_BASE_URL`. A localhost link is reachable only on the development machine.
Follow the [one-email verification procedure](TESTS.md#opt-in-brevo-verification) before enabling wider use.
The email status reports Brevo acceptance for sending. Verify inbox receipt manually during that procedure.
If another request is already sending the same report, the atomic database claim prevents a second send and
the concurrent request reports `uncertain`; the first request may still finish successfully. The concurrent
response is not refreshed after that first send completes, so its status can remain uncertain.

## Local setup

Use Node.js 24 and npm for development and deployment, matching CI and the repository's .nvmrc.
Switch to Node.js 24 before installing dependencies. Node.js 23.1.0 is outside the declared ESLint
engine range and can produce engine or module interoperability warnings.

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Copy `.env.example` to `.env.local` if you want to prepare local service configuration. Do not put real credentials in `.env.example`.
3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

## Production configuration

| Setting | Configuration |
| --- | --- |
| Framework and directory | Next.js preset, repository root |
| Runtime and commands | Select Node.js 24, use npm ci and npm run build |
| Build-time origin | APP_BASE_URL must be the final public HTTPS origin with no credentials, path, query or fragment. Vercel preview and production need their own intended HTTPS origins. |
| Build-time Turnstile widget | Set NEXT_PUBLIC_TURNSTILE_SITE_KEY for the production hostname before the Vercel build. Changing it requires a redeploy. |
| Build-time AI availability | Set AI_INTAKE_ENABLED and the complete AI configuration for the intended calculator availability badge. Changes to the badge require a rebuild or redeploy. |
| Runtime saving and sharing | APP_BASE_URL, SUPABASE_URL, SUPABASE_SECRET_KEY, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, AI_IP_HMAC_SECRET, TURNSTILE_SECRET_KEY. LEADS_PER_IP_PER_10_MINUTES is optional. |
| Runtime AI | AI_INTAKE_ENABLED, GROQ_API_KEY, GROQ_MODEL, AI_GLOBAL_REQUESTS_PER_MINUTE, AI_GLOBAL_TOKENS_PER_MINUTE and AI_GLOBAL_TOKENS_PER_DAY. Review AI_DAILY_BUDGET_USD, AI_GLOBAL_DAILY_REQUEST_LIMIT, AI_PER_IP_REQUESTS_PER_MINUTE and optional split token limits in [.env.example](.env.example). |
| Runtime email | EMAIL_ENABLED, BREVO_API_KEY, EMAIL_FROM_NAME and EMAIL_FROM_ADDRESS. Keep email and AI disabled during unrelated verification. |
| Database | Apply pending Supabase migrations and verify rollback-only smoke tests before enabling saves. |

The prerendered landing metadata and calculator AI indicator capture build-time configuration. Report metadata,
lead creation, email configuration and API admission also validate runtime settings. Invalid or missing origins
omit absolute social URLs and prevent saving or enabled email delivery. An offline production build can omit
the origin. Loopback origins work in local development or tests outside Vercel.

Direct Vercel production ingress is required for live lead and AI rate limiting. Hosted previews leave those
guards closed. Before release, verify that the trusted client IP header is set by the platform, Redis uses durable
non-evicting storage for quota and budget keys, and function limits cover the full sequence of provider timeouts
plus request processing and cold starts. Nominal sequential waits can reach roughly 22.5 seconds for intake
and 19.5 seconds for saving with email. Verify runtime selection, ingress, timeouts, existing report links,
cache headers and OG images on the target deployment.

## Project checks

GitHub Actions runs lint, type-checking, the offline tests, and a production build on pushes to
`main` and pull requests targeting `main`. The workflow uses Ubuntu, Node.js 24, and a lockfile-keyed
npm cache with `npm ci`. It generates Next.js route types before type-checking a fresh checkout.
Provider credentials are unnecessary. AI intake, email delivery, and the opt-in live Upstash test
are disabled. See the [CI verification steps](TESTS.md#github-actions).

```bash
npm run lint
npx next typegen
npm run typecheck
npm test
npm run build
```

Use `npm run test:watch` to run Vitest in watch mode.

## Manual workload calculator

Run `npm run dev` and open [the calculator](http://localhost:3000/calculator). Enter one workload per model, service mode and pricing band, or choose **Load example** to start with an editable code review workload. Each workload includes its provider, model, monthly requests, average input and billable output tokens, task, quality requirement, reusable-prefix share and batch-eligible share. Add, duplicate or remove workloads independently, up to 20. Replacing existing inputs with the example or clearing the calculator requires confirmation.

- **Current spending** uses standard uncached usage by default. Open **Current usage** on a workload to enter existing batch or realised cache usage where the catalogue supports it. Represent mixed current standard and batch traffic as separate workloads.
- **Advanced assumptions** cover expected cache hits, writes, TTL and storage, eligible easy-request share and routing overhead, and a hypothetical capacity contract. Time-dependent models can use a representative UTC schedule and verified Chinese public holiday status. **Advanced portfolio settings** enable cross-provider comparisons, previews and conservative peak pricing where relevant.
- **Review workloads** checks counts, model limits and assumptions before calculation. The spending preview and results label known subtotals and explain unresolved prices. Results use the engine’s operational savings, per-workload plans and alternatives, with conditional routing and commitment shown separately.
- Each submission starts a dedicated browser worker. Rapid repeats are ignored while it runs. Editing, clearing or leaving the calculator cancels the worker. Replies are accepted only from the active worker, and each result belongs to its submitted draft. Worker errors and a 30-second response timeout release the worker and allow a retry.
- After hydration, the calculator restores editable inputs, advanced assumptions, preferences and stable workload IDs from versioned browser storage. It saves only changes to the validated draft shape. A corrupt or unsupported save opens a blank form with a notice, and blocked storage still allows in-page calculation. Clearing removes the saved draft when storage is available. Results and step position are kept in memory, so reloads return to entry.

Run `npm test -- tests/calculator.test.ts tests/calculator-worker.test.ts tests/calculator-report.test.ts` for form, worker and results coverage.

## Optimisation dashboard

Load the example, select **Review workloads**, and calculate. With the 2026-12-21 snapshot, the report shows $900 current and $675 optimised monthly costs, with $225 monthly and $2,700 annual savings (25%). Complete portfolios with positive savings lead with the annual projection. Zero baselines have an unavailable percentage. A partial report labels its monthly figures as subtotals for priced workloads and offers an edit action for each affected workload. A fully unresolved report shows pricing guidance in place of the summary figures and charts.

The calculator uses the December 21, 2026 pricing snapshot with catalogue corrections audited on
December 23. Pricing notes flag snapshots at least 90 days old and show announced Gemini 4 non-batch
cache-write changes for relevant models. Under **Advanced assumptions**, use **Gemini 4 cache traffic**
to distinguish independent requests from follow-ups. If the pattern is unknown, projection assumes a
short follow-up can reprocess the prior turn’s tail. Enter provider-reported cache reads under
**Current usage**. Long decode is outside the calculator’s default token limits.
[Pricing audit](PRICING_SOURCES.md#december-23-2026-audit)

The report uses horizontal CSS bars with visible labels and USD values. The attribution chart presents the engine's marginal changes in order: model switching, routing, caching and batching. Negative contributions extend left of zero. Conditional routing and capacity scenarios sit in a separate section. Workload recommendations identify the models and task quality tiers, with expandable standard uncached alternatives, assumptions and evidence. Pricing notes give the verification date and official pricing links for models in the report. Native disclosures support keyboard operation, with visible focus indicators and text for each chart value.

Email is requested after results, when the user chooses to submit the lead form. Below $50 in
projected monthly operational savings, including zero, users can select **Tell me when prices drop
for my stack** and separately opt into future notifications. The signup is saved. Notification
delivery is unavailable. From $50 through $1,000 inclusive, users get the standard report action.
Above $1,000, **Register interest in a Meterline call** records consultation interest. Meterline is fictional
and the demo only records interest. Incomplete reports guide users back to the editor.

The production dashboard was checked in headless Chrome at 360, 390, 768, 1024 and 1440 CSS px. See [dashboard verification](TESTS.md#prompt-10-dashboard-coverage) for the checks and remaining coverage.

## AI-assisted workload intake

The **AI-assisted** tab offers manual entry even when extraction is disabled. The server checks client identity and distributed limits in Upstash Redis before calling Groq. Missing configuration, Redis failures and ambiguous admission results block dispatch. See [security architecture and recovery](ARCHITECTURE.md) and [offline and opt-in tests](TESTS.md).

Groq JSON Object Mode handles JSON syntax. TokenWise validates the structure, field values and quoted
evidence on the server before offering an editable draft for human review. A December 24, 2026 controlled
live request verified the updated prompt and browser review flow. [Live verification record](TESTS.md#december-24-2026-live-groq-verification)

When a provider response has missing, malformed or inconsistent usage, accounting retains the full maximum
monetary reservation and separate token ceilings. This can temporarily or permanently reduce availability
after a provider error because the service cannot reliably determine actual usage. The conservative charge
preserves the configured spending cap; do not release it without trustworthy usage evidence.

**Keep `AI_INTAKE_ENABLED=false` until you explicitly enable it after verification.** Keep Groq and Upstash on unbilled Free plans for $0 actual expenditure. The old guard applied the 131,072-token model ceiling to the 8,000 TPM quota, blocking every extraction. Prompt 09D uses an estimate from each serialized request for operational admission and independently reserves $0.022672 against the hard $5 daily list-price-equivalent ceiling. Actual usage may exceed the estimate. Groq enforces its own account limits. [Groq free-plan limits](https://console.groq.com/docs/rate-limits)

### Safe configuration

1. Keep `AI_INTAKE_ENABLED=false`. Confirm both accounts are free with no paid fallback. Use a dedicated Groq key and an isolated free Upstash Redis database with eviction disabled. Copy its HTTPS REST URL and read/write REST token into the server environment. Keep credentials out of source control, public environment variables and client components.
2. Use [.env.example](.env.example) and the [configuration table](ARCHITECTURE.md#configuration). Generate 32 random bytes in a trusted password manager and store their 64 hexadecimal digits as `AI_IP_HMAC_SECRET`. Use identical settings and the same database across instances.
3. Recheck the organization and model limits, including the TPM breakdown for separate input/output limits. Start with `AI_GLOBAL_REQUESTS_PER_MINUTE=8`, `AI_GLOBAL_DAILY_REQUEST_LIMIT=80`, `AI_GLOBAL_TOKENS_PER_MINUTE=8000`, `AI_GLOBAL_TOKENS_PER_DAY=180000`, `AI_PER_IP_REQUESTS_PER_MINUTE=5` and `AI_DAILY_BUDGET_USD=5`. Lower the limits for other account usage and set applicable split caps. [Groq Console Limits](https://console.groq.com/settings/limits)

### First controlled extraction

1. With intake disabled, run the checks in [TESTS.md](TESTS.md). Confirm the accounts remain unbilled, the model and prices still match, and the configured Redis writer has its ledger and halt key intact. Use local development for the first check. Production requires direct Vercel production ingress.
2. If you choose to authorize one live request, set `AI_INTAKE_ENABLED=true` in your local server environment, restart `npm run dev`, and open the calculator's **AI-assisted** tab. Submit one short fictional workload, for example “Our code review assistant uses Anthropic Claude Sonnet 5.5 for 8,000 requests per week, averaging 3,500 input and 700 output tokens per request.”
3. Check that either an editable draft appears for human confirmation or the panel offers manual entry. Inspect sanitized server events for one admission and its settlement. On HTTP 429, preserve the draft and follow the returned `Retry-After` if present. Use manual entry for this one-request test.
4. Restore `AI_INTAKE_ENABLED=false` and restart local development. A production change to the flag requires a rebuild or redeploy to refresh the calculator's availability indicator.

For a provider rejection, find the server's `ai_intake_diagnostic` line with the same ID as `admitted`. A Groq HTTP 400 produces a sanitized application HTTP 502 with `provider_request_rejected`. The server log may identify an unsupported parameter, invalid schema, or provider output validation failure. Use the logged provider request ID, if available, to correlate the rejection in Groq Console. Keep existing Redis entries. A retained request uses 131,072 tokens in the rolling 60-second and 24-hour windows, measured from settlement, and holds $0.022672. At the initial 180,000 daily token limit, one retained row leaves 48,928 tokens before other usage. Wait out the minute window and any applicable provider limit before a single authorized follow-up. [Accounting and recovery](ARCHITECTURE.md#redis-and-lifecycle)

For a pre-dispatch token denial, `token_quota_detail` identifies the combined minute, combined daily, or split input/output minute limit. It records the used tokens, request estimate and configured limit for that dimension. `description_too_large` means the request estimate exceeds the limit of an empty window. Two retained rows exceed the initial daily token limit and can block a follow-up even after both minute windows expire.

`POST /api/ai-intake` accepts `application/json` with only a `description` field. The route caps the body at 13,000 bytes and the description at 2,000 UTF-16 code units. Extraction supports up to three workloads with a shared 2,048-token generation ceiling. The app asks users to split longer descriptions or use manual entry, which supports 20 workloads. Zod checks the closed schema, quotes, field origins, categories and numeric bounds. The catalogue resolves exact identifiers, display names and declared aliases. Unresolved models retain their extracted label for manual selection. See [PROMPTS.md](PROMPTS.md) for the exact contract and offline token measurements.

The normaliser uses `draftFromWorkload` for complete records and `blankWorkload` for partial records. Missing usage, task and quality stay blank. Suggested prefix and batch percentages are 0%, and missing current processing uses standard mode. The editor identifies provided fields, AI inferences, conversions, defaults and required inputs. Importing over existing inputs requires confirmation. A successful import opens the same editable workload cards and **Review workloads** flow as manual entry. Explicit review confirmation and ordinary calculator validation must both pass before the existing browser worker can calculate. Editing an extracted workload marks the changed fields as user-provided where populated and reopens review for that workload.

The server checks that numeric quotes capture the complete quantity and that explicit input and output labels agree with the extracted field. Daily and weekly request counts are converted and marked for review. A supplied quality or processing mode needs clear supporting text. Tasks may be inferred when source evidence supports the inference and gives no clear contradiction. Rejected evidence leaves manual entry available.

Browser storage v2 reads v1 manual drafts and retains stable IDs, structured usage, field origins, preferences and confirmation state. The raw description, evidence objects and provider response bodies are outside the draft format. Unreviewed AI names and unresolved model labels stay in the active form. On reload, supply a name or model again where those fields are blank. The app also removes this text from older unreviewed v2 records when reopening the calculator. Manual names and reviewed drafts are preserved, and text you enter or confirm may be saved. Avoid confidential details and clear the local draft from the calculator when finished. Closing or cancelling intake or encountering an extraction error leaves the current draft available through manual entry.

Run the mocked provider, route and calculator intake tests with `npm test -- tests/ai-intake.test.ts tests/groq-intake.test.ts tests/ai-intake-route.test.ts`. These tests use fixture descriptions and synthetic credentials. Run `npm test` for the complete suite.

The calculator uses the local research snapshot and assumes representative token averages, usage and schedules. Validate quality, latency and provider terms on real traffic.

## Pricing and quality catalogue

The 2026-12-21 research snapshot contains 21 model records across seven providers, including
one Groq preview and one Groq enterprise quote-only entry. Groq has two public-price production
entries. DeepSeek has no distinct mid-tier entry. Claude Sonnet 5.5 is active legacy and Sonnet 5.6
awaits a complete evidence profile across all six tasks. Hosted entries retain their own pricing,
limits and evidence. The validated JSON and December 21 workbook live in `src/data/`. The root
pricing and quality references include the December 23 audit corrections. [Pricing sources](PRICING_SOURCES.md) · [Quality tiers](MODEL_TIERS.md) · [Research workbook](src/data/model_pricing_research.xlsx)

Default cost eligibility requires a current or production model with supported numeric standard input and output rates across its active bands. The 19 eligible models include two from DeepSeek, which has no distinct mid-tier model in this snapshot. Groq's publicly priced mid-tier model is a preview available through explicit opt-in. Another Groq model requires an enterprise quote. Together AI is included as an additional provider.

Pricing resolution uses the recorded input threshold and retains whole-request scope. DeepSeek uses its UTC weekday and peak-hour windows. The caller supplies verified Chinese public holiday status when it affects the result. An explicit conservative peak option covers missing scheduling information. DeepSeek's exact interval boundaries follow the convention recorded in the research. Cache reads, writes, TTLs, storage fees and batch rates retain their published or derived statuses. Some rates and limits remain unverified. A numeric zero and an unknown rate remain distinct.

Quality tiers are engineering judgments based on measured public benchmarks or documented capabilities. Requirements filter by minimum tier and reject Unverified assessments. Benchmark results can depend on harness, provider, model version, and high or maximum reasoning effort. A tier gives no guarantee of equivalent workload accuracy or token usage. TokenWise has conducted no live workload evaluations or billing audit. Source claims still require independent review before final submission.

To update the catalogue, review the provider sources, update both JSON datasets and their research documentation together, and align the research and verification dates. Preserve the distinction between snapshot rates and announced changes. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Review validation failures for malformed rates, pricing conditions, keys, dates or missing assessments. Update snapshot count tests when the researched coverage changes.

## Deterministic cost engine

Import `calculateBaselineCost`, `compareCosts`, and `calculateRateCharge` from `src/cost-engine`. The engine validates workloads with Zod, resolves a band against the validated pricing snapshot, and applies TypeScript arithmetic. It uses the dated research catalogue with no network or clock dependency.

- **Input.** A case-sensitive `providerId:modelId` key, monthly requests, average total input and billable output tokens per request, task type, quality requirement, and `standard` or `batch` mode. Counts are non-negative safe integers. Include reasoning or thinking tokens when the provider bills them as output. Optional `cache` fields describe average realized reads and separately billed writes, a write TTL, and explicit storage. `cache.storage` declares separately billed storage and requires `storedTokens` and monthly `billableHours` to complete the estimate. Fractional hours are allowed. Optional `schedule` supplies a representative `Date` and caller-verified Chinese public holiday status. A separate options argument controls preview eligibility and opt-in conservative peak pricing.
- **Output.** `success` returns monthly token and charge breakdowns, monthly and annual totals, per-request cost, the selected band, snapshot date, source URLs, assumptions, and warnings. Average cost per request is `null` at zero requests. `invalid_input` includes field paths and messages. `ineligible_model`, `unsupported_feature`, and `unresolved_pricing` include a reason and return no partial totals.
- **Token and storage formulas.** Ordinary input is total input minus cache reads and writes. Multiply each per-request category by monthly requests, then divide by the catalogue's `tokensPerRateUnit` and multiply by its selected rate. Separately billed writes replace ordinary input charges on OpenAI and Anthropic. Treat implicit cache misses with no separate write charge as ordinary input. Storage is stored tokens × monthly billable hours ÷ rate unit × storage rate, independent of requests and write TTL. Omit storage for usage with no separate storage charge. Positive usage requires a verified rate. A numeric zero rate is valid. Batch and cache stacking uses the selected catalogue rates, including documented derived rates where present.
- **Bands and limits.** Context thresholds use per-request input and apply to the whole request. Time-based pricing uses the stated schedule or an explicitly allowed conservative peak assumption. When needed, missing holiday status leaves pricing unresolved unless that assumption is enabled. The engine enforces the known context and input/output caps, including separate input and output limits where published. Unverified limits are surfaced in warnings. Provider-specific defaults, prefix rules, and batch operational limits still apply.
- **Totals and precision.** Monthly total is the sum of all charges. Annual total is monthly total × 12 at the same usage and rates. Per-request cost includes any storage charges. TypeScript numbers retain full binary floating-point precision with no currency rounding inside the engine. Token totals must stay in the safe integer range and calculated amounts must be finite. Round for display and use approximate assertions for nonexact decimals.
- **Comparison.** `compareCosts` requires successful estimates with the same snapshot, currency, request volume, input/output averages, task type, and quality requirement. Savings are baseline minus alternative, with a `null` percentage for a zero baseline. The signed monthly cost difference is alternative minus baseline. Cost comparison does not establish model quality equivalence.

Each call estimates a homogeneous workload in one pricing band. Use separate estimates for segments that cross token thresholds or pricing schedules. A realized cache average is an accounting input and does not establish reusable-prefix eligibility. Actual invoices may include taxes, tools, regional premiums, and other charges outside the snapshot scope. Model quality assessments do not guarantee workload accuracy. No live billing audit has been performed.

Run `npm test` for the full suite or `npm test -- tests/cost-engine.test.ts` for the engine regressions.

## Deterministic optimisation

The [optimisation module](src/optimisation/index.ts) evaluates five strategies using the local research snapshot. It has no network, clock, LLM or UI dependency. All money is in USD. Results are estimates. Research sources still require independent review.

### Public API

```ts
import {
  optimiseWorkload, optimisePortfolio, classifySavings, type OptimisationWorkload,
} from "@/optimisation";

const code = {
  id: "code",
  modelKey: "openai:gpt-6.2-sol",
  monthlyRequests: 100_000,
  inputTokensPerRequest: 2000,
  outputTokensPerRequest: 500,
  taskType: "code_generation",
  qualityRequirement: "must_stay_frontier",
  repeatedPrefixPercent: 0,
  batchEligiblePercent: 50,
} satisfies OptimisationWorkload;

const line = optimiseWorkload(code);
const portfolio = optimisePortfolio([
  { ...code, assumptions: { stacksWithBatch: true } },
  { ...code, id: "chat", taskType: "chat", qualityRequirement: "good_enough_is_fine",
    monthlyRequests: 50_000, batchEligiblePercent: 0 },
]);
const cta = classifySavings(portfolio);
```

- `optimiseWorkload(workload, preferences?, assumptions?)` returns `success`, `invalid_input` with field issues, or `unresolved` with the baseline failure. Only success includes totals. Check `baselineQualityCompliant` separately from pricing success. The actual baseline remains visible even if it fails the quality requirement.
- A successful line includes `baseline`, `selectedPlan`, `operationalMonthlyCost`, `operationalAnnualCost`, savings, `attribution`, `evaluations`, `alternatives`, `exclusions`, `qualityEvidence`, `conditionalRouting` and `commitment`. Each segment carries the full baseline-engine result, including the resolved band, mode, token categories, source URLs, assumptions, warnings and snapshot date. Use `cost.pricingBand[cost.processingMode]` for its rates. `monthlyCost` includes any router overhead assigned to that segment.
- `optimisePortfolio(workloads, preferences?, assumptions?)` requires a nonempty list with unique, nonblank IDs after trimming. Each line can override shared assumptions with its own `assumptions` object. A complete result has `kind: "success"` and `totals`. A mixed result has `kind: "partial"`, `knownTotals` over successful lines only and `unresolvedIds`. If every line fails, `kind` is `unresolved` and `knownTotals` is null. Invalid portfolio structure or shared settings produce `invalid_input`. See `workloads` for individual line results.
- `classifySavings(result)` uses operational monthly savings only. Above $1,000 yields `meterline_consultation`. Below $50 yields `low_savings_price_alert`. Both endpoints belong to `standard_report`. Unpriced and partial results yield `incomplete`.

In this snapshot the code example has $900 current monthly spend. Its 50,000 synchronous requests cost $450 and 50,000 batch requests cost $225. The $675 plan saves $225 monthly (25%) and $2,700 annually. The chat line can switch to Luna for $22.50 monthly. Together the lines go from $1,350 to $697.50, saving $652.50 monthly (48.33%) and $7,830 annually. The illustrative compatible contract adds $139.50 in separate monthly savings.

### Inputs and provenance

[Domain types and Zod schemas](src/optimisation/types.ts) reuse the cost engine's workload fields. [Workload evaluation](src/optimisation/workload.ts) validates the original cost with `calculateBaselineCost` before searching. A missing `processingMode` means standard, and omitting `cache` means uncached. Supply existing realised cache usage, explicit storage, batch mode and `schedule` using the baseline contract. For a partially batched current workload, pass separate homogeneous lines with distinct IDs. All percentages ending in `Percent` range from 0 to 100. Rates and contractual discounts range from 0 to 1.

The result separates the supplied `workload` and `preferences`, caller scenarios in `suppliedAssumptions`, and engine `defaults`. The engine makes no claim that a supplied scenario is measured. `allowModelSwitch` defaults to true for the primary model. Set it to false to keep that model fixed while still testing routing. Set `easyRequestPercent: 0` to disable routing. Cross-provider migration and previews each require opt-in through `allowCrossProvider` and `includePreview`. The default `missingSchedulePolicy` leaves schedule-dependent prices unresolved. Explicit `assume_peak` uses the baseline engine's conservative policy. `requiredCapabilities` can require catalogue support for `caching`, `cacheWrite`, `batch` or `cacheAndBatch`.

### Strategy rules

1. **Model switching.** [Candidate selection](src/optimisation/models.ts) requires public standard rates, eligible availability, applicable pricing, required capabilities and task evidence. `must_stay_frontier` accepts Frontier, `good_enough_is_fine` also accepts Standard and `cheapest_that_works` also accepts Basic. Unverified evidence never qualifies. The baseline engine checks known input, output and context limits. Missing context or an unknown output limit for positive output blocks automatic selection. Unverified separate input caps remain warnings when a context limit is available. The comparison list ranks up to three other qualifying models by full standard uncached monthly cost, then case-sensitive composite key. Its savings are signed against the real baseline. A comparison can cost more than current usage.
2. **Prompt caching.** [Segment pricing](src/optimisation/segments.ts) floors input tokens times `repeatedPrefixPercent / 100`. Only count potentially reusable, exactly matching, cacheable content. Follow the provider conditions included with each estimate, including instruction placement, breakpoints and any whole-block rules. An unknown minimum blocks a new projection. Mistral's documented blocks use its minimum size, but unknown write pricing blocks a new estimate. Repeated prefixes do not guarantee hits. Provide `cacheHitRate` for expected reads. Separately billed writes also require a positive `cacheWriteRate` (share of all requests writing the prefix) and a valid `cacheWriteTtlMinutes`. Read and write shares must be disjoint. Average reads round down and writes round up to whole tokens. All remaining input is ordinary. Implicit misses without a separate charge use ordinary input.

   For projected explicit storage supply `cacheStorage: { storedTokens, billableHours }` per model, with positive hours up to 744 per billing month. TTL never determines storage time. A shared cache incurs storage once across the model's standard and batch partitions. The current snapshot has a storage price for Gemini Flash-Lite but lacks its cache minimum, so new projections remain blocked. Existing realised usage with explicit storage can still be priced. Omitting hit rate, required write details or applicable pricing prevents a projected saving.
3. **Batch processing.** For each model allocation, floor requests times `batchEligiblePercent / 100` and give the exact remainder to standard processing. Only asynchronous traffic should qualify. Check completion windows and queue limits in segment warnings. The engine requires supported batch pricing and uses the actual batch table, including any documented derived rates. It checks combined support on cached batch traffic. If stacking fails, it can retain caching on synchronous requests and price batch traffic uncached. Existing batch service carries through a migration when available. Existing cache usage stays with its original model.
4. **Routing.** Floor the easy share, send the remainder to the complex model and require both counts to be positive. The easy model must have a lower full-volume standard cost and a task tier no higher than the complex model. Both meet the same minimum unless `easyQualityRequirement` explicitly changes the easy route. Absent `easyRequestPercent`, the named 30% illustration appears only as a conditional scenario. `monthlyRoutingOverhead` is charged once on the first easy segment or explicitly excluded if omitted. Validate the split, classifier errors, latency, per-route cache lifecycle and token counts on real traffic. No classifier accuracy is assumed.
5. **Committed capacity.** [Reporting](src/optimisation/report.ts) applies `commitmentDiscount` (default 0.20) only to eligible residual token spend. `commitmentEligible: false` disables the opportunity. Unknown eligibility yields a hypothetical scenario. Batch and cached segments require explicit `stacksWithBatch` and `stacksWithCache` respectively, including both flags for a combined segment. Storage, router overhead and out-of-scope fees such as taxes receive no discount. A compatible $450 residual after $900 baseline spend saves another $90, for $360 conditional final cost and $540 total savings. All contract savings remain separate from operational totals, attribution and CTAs. Negotiate provider-specific terms and check minimum spend, duration, underutilisation and vendor lock-in.

### Search, reconciliation and limitations

[Search](src/optimisation/search.ts) starts with the observed baseline, visits eligible single models in standard cost and key order, then distinct ordered routing pairs. It prices each model at the full, complex and easy volumes as applicable. Each allocation tests its reference usage and any valid projected cache, each without new batch, with the eligible batch share, and where applicable with uncached batch alongside synchronous caching. Each route chooses independently from these configurations. The search pairs prepriced legs and selects the lowest operational cost within this bounded set. It retains the first plan on relative ties within `1e-12`, preserving the baseline when no material reduction exists. Illustrative routes never compete with operational plans.

For M catalogue models and at most K configurations per allocation (K ≤ 6), pricing takes O(MK) baseline calls, sorting takes O(M log M) and pair evaluation takes O(M²K²) time per workload. The search retains O(MK) working space. Portfolio work scales linearly with line count. There is no global optimality claim across arbitrary traffic splits, cache lifetimes, schedules or contracts.

Monthly plan cost is the sum of mutually exclusive segments. Monthly savings equal baseline minus that sum. Annual figures multiply monthly values by 12. Percentage is 100 times savings divided by baseline, or null at zero spend. [Portfolio aggregation](src/optimisation/portfolio.ts) uses the aggregate monetary values for this ratio.

Attribution follows the selected path in order of primary model change, routing including overhead, cache changes and batching. Each amount is the previous cost minus the next cost. The engine reprices the same partitions before new batching. Removing an incompatible existing cache can therefore have a negative contribution. Marginal amounts telescope to operational savings within floating-point tolerance. Never sum the separate `evaluations[].standalone` comparisons or add conditional scenarios to these contributions.

All segments use the supplied token averages and representative schedule. Actual token usage can change across models, especially with different tokenizers or high reasoning effort. Quality tiers do not guarantee equivalent accuracy. Review API compatibility, migration effort, regional processing and data handling. Batch eligibility and cache rates are assumed representative within each route. Independent floors can leave a fractional allocation's last request synchronous. No taxes, setup expenses, classifier reliability, cross-workload cache sharing or pooled commitment thresholds are modelled. Run `npm test -- tests/optimisation.test.ts` for the optimiser regressions.
