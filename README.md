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
