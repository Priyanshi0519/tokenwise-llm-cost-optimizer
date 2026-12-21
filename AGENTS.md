<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## TokenWise project

TokenWise is an LLM Cost Optimizer for developers, engineering teams, and founders. It analyses workloads and recommends ways to reduce LLM API expenditure.

### Planned capabilities

- Multi-workload manual input with persistent form state.
- Plain-English workload extraction through an LLM API with structured JSON output, Zod validation, inferred-field indicators, and graceful manual fallback.
- Deterministic cost calculations for model downgrades, prompt caching, batch pricing, request routing, and an assumed 20% committed-capacity discount.
- A professional results dashboard with monthly and annual savings, per-workload recommendations, top-three model comparisons, and savings charts.
- Lead capture, real database storage, transactional emails, per-IP rate limiting, and a hard $5 daily LLM spending cap.
- Unique public report URLs with dynamic Open Graph images and no personal information.

### Development rules

- Build incrementally; do not implement the entire application in one task.
- Use strict TypeScript and avoid unnecessary `any` types.
- Keep business logic separate from UI components and pricing data separate from the cost calculation engine.
- Never invent real model prices or benchmark results.
- Never use an LLM for cost calculations or model recommendations.
- Never expose API keys in client-side code; validate external inputs.
- Ensure accessibility and responsive design, and avoid double-counting optimisation savings.
- Prefer simple, maintainable solutions over overengineering.
- Never fabricate customer interviews, build logs, or retrospective experiences.
- Do not automatically commit or push changes.
- Preserve existing valid project instructions and explain significant technical decisions.
