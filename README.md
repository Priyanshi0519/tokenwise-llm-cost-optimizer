# TokenWise

TokenWise is an early-stage LLM Cost Optimizer project. The planned product will help developers, engineering teams, and founders analyse LLM workloads and explore ways to reduce API expenditure. Features are being built incrementally; workload analysis and optimisation are not implemented yet.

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
