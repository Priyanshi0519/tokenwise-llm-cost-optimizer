# TokenWise

TokenWise is an early-stage LLM Cost Optimizer project. It includes a validated pricing and quality catalogue and a deterministic engine for estimating text workload costs. The planned product will help developers, engineering teams, and founders explore ways to reduce API expenditure.

## Local setup

Requirements: Node.js 20.9 or newer and npm.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` if you want to prepare local service configuration. Do not put real credentials in `.env.example`.
3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

## Project checks

```bash
npm run lint
npm run typecheck
npm test
```

Use `npm run test:watch` to run Vitest in watch mode.

## Pricing and quality catalogue

The 2026-12-21 research snapshot covers 21 models across seven providers. The raw pricing and quality datasets live in `src/data/`. Zod schemas and cross-dataset checks in `src/catalogue/` validate the records before the model and quality lookup modules expose them. Records use the case-sensitive composite key `providerId:modelId` so direct and hosted models keep their own prices and evidence. The source references, methodology and workbook live alongside the JSON. [Pricing sources](src/data/PRICING_SOURCES.md) · [Quality tiers](src/data/MODEL_TIERS.md) · [Research workbook](src/data/model_pricing_research.xlsx)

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
