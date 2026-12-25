# TokenWise Build Log

This log documents my six-day development journey while building TokenWise, an LLM API cost optimisation platform for the Meterline assignment.

The working hours are approximate retrospective estimates and include development, research, debugging, testing, reviewing AI-assisted code changes, and learning unfamiliar technologies.

## Day 1 — 2026-12-21

**Hours worked:** 8 (approx.)

**Shipped today:**

- Analysed the assignment requirements and broke them down into smaller implementation milestones.
- Set up the GitHub repository and initial Next.js project with TypeScript, Tailwind CSS, ESLint and Vitest.
- Established the project structure, environment configuration, testing scripts and development guidelines.
- Built the initial landing page with an illustrative savings example.
- Researched LLM pricing across seven providers: OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq and Together AI.
- Prepared a structured pricing catalogue covering 21 model records and 290 pricing rate records.
- Researched model suitability across six workload types, resulting in 126 task-specific quality assessments.
- Prepared supporting pricing documentation, quality-tier documentation and a research workbook.

**Learned:**

- Coming from a MERN background, I wanted to understand how Next.js combines frontend and backend functionality within a single application.
- LLM pricing is considerably more complicated than simply multiplying input and output tokens by their respective rates. Providers have different caching mechanisms, batch discounts, context-dependent pricing and model availability restrictions.
- A model that performs well on one task may not necessarily be suitable for another. This made me realise why task-specific quality assessments are important.
- I also learned that unsupported pricing information should be represented explicitly instead of assuming that a missing price means zero cost.

**Stuck on:**

The biggest challenge was finding reliable and comparable pricing information across providers. Their documentation differed significantly in structure, terminology and pricing conditions. Some providers did not offer three clearly distinct model categories, while others had preview or enterprise-only models.

Instead of forcing every provider into an identical structure, I decided to document these limitations and preserve provider-specific pricing rules. This took longer than expected but was necessary because the accuracy of the entire application depends on the catalogue.

**Tomorrow:**

Implement catalogue validation, the deterministic cost calculation engine and the optimisation strategies. Start building the workload calculator and ensure that recommendations respect task-specific quality requirements.

## Day 2 — 2026-12-22

**Hours worked:** 8 (approx.)

**Shipped today:**

- Implemented Zod schemas and validation for the pricing and model-quality catalogues.
- Built a deterministic baseline cost engine supporting standard token pricing, cached tokens, batch processing and provider-specific pricing conditions.
- Implemented the five optimisation strategies: model switching, prompt caching, batch processing, request routing and committed-capacity discounts.
- Added quality-based model eligibility checks and technical compatibility checks.
- Implemented combined optimisation calculations to prevent overlapping savings from being counted multiple times.
- Built the manual workload calculator with support for multiple workload lines, task types, quality requirements and optimisation preferences.
- Added browser localStorage persistence, input validation and an explicit review step.
- Moved optimisation calculations into a Web Worker to avoid blocking the user interface.
- Implemented the initial Groq-based AI workload extraction flow with structured responses, server-side validation and editable extracted workloads.
- Set up the foundations for distributed rate limiting using Upstash Redis.

**Learned:**

- Zod provides runtime validation, which is important because TypeScript types alone cannot guarantee that external JSON data is valid.
- Different optimisation strategies cannot always be treated as independent discounts. For example, caching and batching may apply to overlapping token expenditure, so adding their individual savings can produce an incorrect result.
- Web Workers allow computationally intensive JavaScript to execute separately from the browser's main thread.
- I learned how an LLM API can be used for extracting structured information from natural language rather than generating conversational responses.
- Financial calculations should remain deterministic. I decided to use AI only for understanding workload descriptions and not for calculating costs or recommending savings.

**Stuck on:**

Preventing double-counted savings was one of the more difficult parts of implementing the optimisation engine.

Initially, it seemed straightforward to calculate the savings from each strategy separately and combine them. However, this could overestimate the actual savings when multiple strategies affected the same requests or tokens.

I addressed this by calculating costs for the combined workload configuration and attributing savings incrementally. I also kept hypothetical committed-capacity discounts separate from immediately actionable savings.

Another challenge was ensuring that an inexpensive model was not recommended simply because it was cheaper. Recommendations needed to respect the user's quality requirements, model capabilities and available pricing evidence.

**Tomorrow:**

Complete API security and distributed rate limiting, improve the results dashboard, integrate database persistence and transactional emails, and investigate any issues with live AI extraction.

## Day 3 — 2026-12-23

**Hours worked:** 9 (approx.)

**Shipped today:**

- Implemented distributed rate limiting and atomic monetary budget reservations using Upstash Redis and Lua scripts.
- Added a hard daily LLM spending cap of $5 using integer microdollar accounting.
- Separated conservative monetary reservations from estimated operational token quotas.
- Improved the AI extraction request format to reduce token consumption.
- Added sanitized diagnostic logging for provider failures and quota rejections.
- Built the responsive results dashboard with monthly and annual savings, per-workload recommendations, alternative models and savings attribution.
- Integrated Supabase PostgreSQL for report persistence and lead capture using restricted database functions and Row Level Security.
- Implemented public report URLs with UUID identifiers and public-safe report data that excludes contact information.
- Integrated Brevo for transactional report emails and successfully received a generated report by email.
- Implemented dynamic Open Graph images and social-sharing metadata for saved reports.
- Reviewed the pricing catalogue and corrected Gemini caching assumptions and model-quality documentation.
- Corrected privacy statements and implemented clearer savings-based calls to action.
- Moved the pricing and quality documentation to the repository root and removed an accidentally tracked Git output file.
- Configured GitHub Actions to run lint, type checking, automated tests and the production build.
- Reached 609 passing offline automated tests by the end of the development session.

**Learned:**

- Redis can be used for much more than caching. I learned how atomic operations and Lua scripts help enforce shared rate limits and monetary budgets across concurrent requests.
- Reserving the maximum possible request cost before calling an external API is safer than checking expenditure only after the request has completed.
- Supabase Row Level Security, restricted database functions and transactions help control access to sensitive information and maintain data consistency.
- Idempotency is important when saving reports and sending emails because repeated submissions should not create duplicate records or send multiple emails.
- Public report data should be separated from private contact information instead of exposing the complete database record.
- A successful mocked integration test does not necessarily mean that the actual external provider will accept the request.

**Stuck on:**

The most significant unresolved issue was the live Groq integration.

Although the AI extraction pipeline passed offline tests, the actual provider rejected the request. The initial diagnostic information was insufficient to identify the exact cause.

I also encountered a problem with the operational token quota. The conservative reservation policy retained the full model token allowance when provider usage information was unavailable. After two failed requests, the application correctly blocked further requests, but this prevented additional debugging until the rolling quota expired.

I investigated the Redis accounting, confirmed that the monetary budget protection was functioning correctly and added more detailed sanitized diagnostics. I decided not to reset the quota ledger or weaken the security safeguards just to continue testing.

Another decision was to use Brevo instead of the initially considered email service. This allowed me to verify transactional email delivery without purchasing a domain or adding a paid service.

**Tomorrow:**

Investigate the Groq request rejection after the retained quota reservations expire. Verify successful live AI extraction, human review and multi-workload handling. Continue the mandatory business documentation, customer research and final deployment preparation.

## Day 4 — 2026-12-24

**Hours worked:** 8 (approximate)

**Shipped today:**

- Resolved Groq API response-format incompatibilities by replacing strict JSON Schema mode with JSON Object Mode and retaining server-side validation.
- Improved extraction prompts with explicit field definitions, source evidence requirements and representative examples.
- Successfully verified live AI-assisted workload extraction, human confirmation and usage reconciliation.
- Tested multi-workload calculations, task-specific quality requirements and browser draft persistence.
- Verified GitHub Actions workflow execution.
- Improved responsive layouts, accessibility, provenance indicators, review states and report presentation.
- Prepared go-to-market strategy, unit economics, product metrics and engineering retrospective documentation.

**Learned:**

- Provider support for structured outputs does not necessarily guarantee compatibility with every JSON Schema construct.
- Successful API responses still require application-level validation before their contents can be trusted.
- Automated tests and real integration tests serve different purposes, particularly when working with nondeterministic LLM responses.
- Product development involves more than implementation. Customer acquisition, pricing, conversion metrics and usability also influence whether a product delivers meaningful value.

**Stuck on:**

Groq initially rejected the structured response format. Switching to JSON Object Mode resolved the provider-level error, but extraction validation continued to require adjustments. I investigated the request contract, improved diagnostics and eventually verified a successful live extraction.

**Tomorrow:**

Complete the final correctness and security review, address significant findings, deploy the application and verify the production integrations.

---

## Day 5 — 2026-12-25

**Hours worked:** 8 (approximate)

**Shipped today:**

- Corrected floating-point cache allocation errors, monthly storage-hour validation and savings classification around CTA thresholds.
- Strengthened extraction evidence validation and browser draft privacy.
- Improved public report integrity checks, routing transparency and historical report compatibility.
- Applied the version 2 public report database migration.
- Integrated Cloudflare Turnstile to protect public lead submissions against automated abuse.
- Deployed TokenWise to Vercel and configured production environment variables.
- Verified live report persistence, Turnstile verification, transactional email delivery, public report access and dynamic Open Graph images.
- Redesigned AI extraction validation to preserve useful fields when individual values cannot be verified.
- Verified the revised AI-assisted workflow in production, including manual correction and human confirmation.
- Completed mobile Lighthouse testing and added production screenshots to the README.
- Completed the final automated verification with 758 passing tests and one intentionally skipped opt-in Redis integration test.

**Learned:**

- Floating-point arithmetic can affect financial calculations and threshold-based product decisions even when the numerical difference appears insignificant.
- Strict all-or-nothing validation is not always appropriate for AI-assisted interfaces. Preserving verified fields and requesting clarification for uncertain values can provide a better user experience without compromising calculation correctness.
- Production deployment introduces additional concerns such as trusted origins, environment configuration, bot protection and external service connectivity.
- A large automated test suite does not guarantee reliable behaviour from an external LLM. Real integration testing remains necessary.
- Security controls should be proportionate to the risks of the feature while maintaining a usable customer experience.

**Stuck on:**

The most time-consuming issue was production AI extraction. Groq returned successful responses, but individual fields repeatedly failed our strict validation pipeline. Initially, I addressed these failures separately. This proved insufficient because the underlying architecture treated formatting, evidence validation and workload usability as a single pass-or-fail contract.

I redesigned the pipeline to retain verified fields, leave uncertain values editable and require explicit human confirmation before calculation. Production testing confirmed that the revised approach produces useful drafts, although occasional manual corrections remain necessary.

The initial Vercel deployment also failed because of an incorrect output directory override. Removing the override resolved the deployment issue.

**Tomorrow:**

Record the product demonstration, review all required documentation, complete the final build-log entry, verify submission links and prepare the assignment for submission.