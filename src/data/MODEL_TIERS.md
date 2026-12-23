# TokenWise: task-specific model quality tiers

**Research date:** 2026-12-21. Tiers are engineering recommendations using public benchmarks and model documentation, not objective provider-issued rankings. No TokenWise workload has been run.

## Rubric

- **Frontier:** Current leading evidence on task or close proxy, with comparable strong measured results; not inferred from price.
- **Standard:** Defensible routine or moderately complex task fit, using model-specific benchmark or explicit capabilities; not a claim of measured task accuracy.
- **Basic:** Evidence supports simple or supervised work only, or measured relative weakness on relevant proxy.
- **Unverified:** Insufficient task-specific evidence; excluded from automatic quality routing until confirmed.

- Quality tier is an engineering judgment, not a published benchmark tier.
- Benchmarks are labeled separately from documentation-based engineering assessment. All evidence is tied to the indicated release and, when available, effort and benchmark version.
- Do not combine scores across benchmark versions or treat different harnesses as equivalent. No live application evaluations conducted.
- Classification and extraction use structured output and instruction following as proxies; semantic accuracy must be verified. Summarisation uses context reasoning or explicit documentation as proxies, not proof of faithful compression. RAG combines retrieval and generation; evidence here concerns generation or context use only.
- For model choice, use cost only after quality, availability, and context requirements are satisfied; do not auto-downgrade missing tiers. An active legacy model can be evaluated for workloads already on that model.
- Hosted model quality depends on runtime, quantization, model snapshot and settings.

## Quality matrix

The December 23, 2026 audit retained the December 21 assessment rows and benchmark context. Claude
Sonnet 5.5 is active legacy. Independent Sonnet 5.6 results cover coding and agent proxies at specified
efforts, including FrontierCode-AA 2.0 and Terminal-Bench 4.1. The reviewed sources did not establish
six defensible task assessments, particularly for chat, classification and extraction accuracy,
faithful summarisation, and retrieval-grounded QA. Sonnet 5.6 remains outside automatic recommendations.
The provider documents different default effort settings for the two releases. [Sonnet 5.5 model card](https://platform.claude.com/docs/en/models/sonnet-5-5/overview) · [Sonnet 5.6 model card](https://platform.claude.com/docs/en/models/sonnet-5-6/overview) · [Artificial Analysis evaluation](https://artificialanalysis.ai/models/claude-sonnet-5-6)

| Provider | Exact model ID | Chat | Classification / extraction | Summarisation | Code generation | RAG / QA | Agentic multi-step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenAI | gpt-6.3-astra | Frontier | Standard | Standard | Frontier | Standard | Frontier |
| OpenAI | gpt-6.2-sol | Standard | Standard | Standard | Frontier | Standard | Frontier |
| OpenAI | gpt-6-luna | Standard | Standard | Standard | Basic | Standard | Standard |
| Anthropic | claude-fable-5-2 | Frontier | Standard | Standard | Frontier | Standard | Frontier |
| Anthropic | claude-sonnet-5-5 | Standard | Standard | Standard | Frontier | Standard | Standard |
| Anthropic | claude-haiku-5-5 | Standard | Standard | Standard | Basic | Standard | Basic |
| Google Gemini | gemini-4-carbon | Frontier | Standard | Standard | Frontier | Standard | Frontier |
| Google Gemini | gemini-4-neon | Frontier | Standard | Standard | Frontier | Standard | Frontier |
| Google Gemini | gemini-3.5-flash-lite | Standard | Standard | Standard | Standard | Standard | Standard |
| Mistral | mistral-large-4-0 | Standard | Standard | Standard | Standard | Standard | Standard |
| Mistral | mistral-small-4-0-26-03 | Standard | Standard | Unverified | Standard | Basic | Basic |
| Mistral | ministral-3b-2512 | Basic | Standard | Basic | Unverified | Basic | Basic |
| DeepSeek | deepseek-v4-pro | Standard | Standard | Unverified | Standard | Standard | Standard |
| DeepSeek | deepseek-flash | Standard | Standard | Unverified | Standard | Standard | Standard |
| Groq | openai/gpt-oss-120b | Standard | Standard | Unverified | Standard | Standard | Basic |
| Groq | qwen/qwen3.8-27b | Standard | Standard | Unverified | Standard | Standard | Standard |
| Groq | openai/gpt-oss-20b | Standard | Standard | Unverified | Standard | Basic | Basic |
| Groq | llama-3.1-8b-instant | Basic | Standard | Unverified | Basic | Basic | Basic |
| Together AI | moonshotai/Kimi-K3.1-Pro | Standard | Standard | Standard | Standard | Standard | Standard |
| Together AI | deepseek-ai/DeepSeek-V4.1-Flash-1214 | Standard | Standard | Unverified | Standard | Standard | Standard |
| Together AI | Qwen/Qwen3.5-9B | Standard | Standard | Standard | Standard | Standard | Basic |

## GPT-6.3 Astra (`gpt-6.3-astra`)

Provider: OpenAI. Category: flagship. Availability: current.

### Chat : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Text Arena overall
- Evidence: Rank 1 at max effort, rating approximately 1550.
- Placement: Direct head-to-head user preference places Astra at the top of current chat snapshot.
- Limitations: Preference leaderboard snapshot Dec 17, 2026; effort-specific, not factuality or financial performance.
- Source: https://arena.ai/leaderboard/chat/text
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Model supports structured output and function calls.
- Placement: Suitable for complex schema-constrained extraction; no evidence it beats cheap specialist models on labels.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://developers.openai.com/api/docs/models/gpt-6.3-astra
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: AA-Briefcase
- Evidence: Elo 1755 in knowledge work reported Dec 11.
- Placement: Strong document reasoning supports high-quality synthesis, but direct summarisation leaderboard absent.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://artificialanalysis.ai/zh/articles/gpt-6-3-astra-new-number-two-intelligence
- Verified: 2026-12-21

### Code Generation : Frontier

- Evidence type: benchmark
- Benchmark / documentation: FrontierCode-AA 2.0
- Evidence: 48% at max effort, near Fable 5.2.
- Placement: Near-leading repo-level coding evidence warrants Frontier.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://artificialanalysis.ai/zh/articles/gpt-6-3-astra-new-number-two-intelligence
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Tools and context
- Evidence: 1.05M context and search tools, with reasoning support.
- Placement: Supports retrieval-augmented answer workflow; no direct comparative grounded QA test confirmed.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://developers.openai.com/api/docs/models/gpt-6.3-astra
- Verified: 2026-12-21

### Agentic Multi Step : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Intelligence Index v5.1
- Evidence: 61 at max effort, second in dated snapshot; index includes terminal, automation and code tasks.
- Placement: Very strong across multi-step benchmarks; Frontier at high effort.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/es/articles/artificial-analysis-intelligence-index-v5-1
- Verified: 2026-12-21


## GPT-6.2 Sol (`gpt-6.2-sol`)

Provider: OpenAI. Category: mid-tier. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Everyday work
- Evidence: Provider positions Sol as versatile everyday model.
- Placement: Good broad chat choice, but no matching chat preference rank collected.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://openai.com/index/introducing-gpt-6-2-astra-sol/
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Model documentation supports structured outputs.
- Placement: Well suited to extraction with schema validation, not necessarily better than Luna.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://developers.openai.com/api/docs/models/gpt-6.2-sol
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Professional outputs
- Evidence: Provider reports improvements in document outputs and adherence to templates.
- Placement: Strong evidence for document handling, not specific factual summarisation scores.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://openai.com/index/introducing-gpt-6-2-astra-sol/
- Verified: 2026-12-21

### Code Generation : Frontier

- Evidence type: benchmark
- Benchmark / documentation: FrontierCode 2.0
- Evidence: 43.8% in DeepMind comparative table; OpenAI also reports near Astra 6.2 on FrontierCode.
- Placement: Competitive with frontier coding models even though mid-tier.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: GraphWalks
- Evidence: 80.1% F1 on 256K to 1M BFS in comparative table.
- Placement: Retrieves relationships in long context; good candidate but not direct RAG.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Agentic Multi Step : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Intelligence Index v5.1
- Evidence: 54 at max; comparable to Carbon high (55).
- Placement: Scores close to higher-priced frontier systems on multi-task index; high effort required.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/es/articles/artificial-analysis-intelligence-index-v5-1
- Verified: 2026-12-21


## GPT-6 Luna (`gpt-6-luna`)

Provider: OpenAI. Category: smallest. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Focused high-volume tasks
- Evidence: Provider recommends Luna for efficient focused tasks.
- Placement: Suitable for simple chat and routine support; not evidence of frontier conversation.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://developers.openai.com/api/docs/models/gpt-6-luna
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Decisions API, Oct 22
- Evidence: Provider documents Luna for structured high-volume decision tasks.
- Placement: Simple classification and extraction can be Standard despite low provider tier.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://developers.openai.com/api/docs/changelog
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR v1.1
- Evidence: 83.3% at max effort.
- Placement: Strong context reasoning supports routine document synthesis, not direct summary benchmark.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://artificialanalysis.ai/models/gpt-6-luna
- Verified: 2026-12-21

### Code Generation : Basic

- Evidence type: benchmark
- Benchmark / documentation: FrontierCode-AA 2.0
- Evidence: 25.2% at max.
- Placement: Lower complex code score than frontier; useful for bounded snippets and simple code.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://artificialanalysis.ai/models/gpt-6-luna
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR v1.1
- Evidence: 83.3% at max; AA-Omniscience accuracy 39.63%.
- Placement: Good context use but factual accuracy warns against frontier designation.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://artificialanalysis.ai/models/gpt-6-luna
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench-AA v1.5
- Evidence: 45.9% max; calendar benchmark 0%.
- Placement: Can execute constrained automation tasks, but unreliable on some workflows.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/models/gpt-6-luna
- Verified: 2026-12-21


## Claude Fable 5.2 (`claude-fable-5-2`)

Provider: Anthropic. Category: flagship. Availability: current.

### Chat : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Text Arena
- Evidence: Rank 6 at max effort on Dec 17.
- Placement: Top group on broad conversation preference.
- Limitations: Preference leaderboard snapshot Dec 17, 2026; effort-specific, not factuality or financial performance.
- Source: https://arena.ai/leaderboard/chat/text
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Messages API capabilities
- Evidence: Claude family supports structured outputs and long context.
- Placement: Reasoning can help ambiguous extraction, but no direct superiority on label or field tests.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://platform.claude.com/docs/en/models/overview
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: AA-Briefcase
- Evidence: 66.1% and 1785 Elo in provider-reported knowledge-work evaluation.
- Placement: Supports document synthesis; no direct summary-specific metric.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://www.anthropic.com/claude-fable-and-mythos-5-2?trk=public_post_comment-text
- Verified: 2026-12-21

### Code Generation : Frontier

- Evidence type: benchmark
- Benchmark / documentation: FrontierCode 2.0 and FrontierSWE v2
- Evidence: 49.1% xhigh and 69.9% respectively.
- Placement: High agentic coding results support Frontier.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://www.anthropic.com/claude-fable-and-mythos-5-2?trk=public_post_comment-text
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: WANDR
- Evidence: 82.1% in provider evaluation.
- Placement: Strong evidence for multi-step web information seeking; not a direct grounded RAG evaluation.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://www.anthropic.com/claude-fable-and-mythos-5-2?trk=public_post_comment-text
- Verified: 2026-12-21

### Agentic Multi Step : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Intelligence Index v5.1
- Evidence: 62 max, leading the Dec 18 composite.
- Placement: Leading general multi-step results plus provider long-horizon positioning.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/es/articles/artificial-analysis-intelligence-index-v5-1
- Verified: 2026-12-21


## Claude Sonnet 5.5 (`claude-sonnet-5-5`)

Provider: Anthropic. Category: mid-tier. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Everyday tasks
- Evidence: Provider highlights well-scoped daily work and polished outputs.
- Placement: Strong default for routine conversations without directly measured leading chat rank.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://www.anthropic.com/claude-sonnet-5-5?trk=article-ssr-frontend-pulse_x-social-details_comments-action-comment-text
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Balanced text model supports structured workflows.
- Placement: Expected dependable schema-constrained extraction after application validation.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://platform.claude.com/docs/en/models/overview
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Polished documents
- Evidence: Provider describes document and slide creation as a strength.
- Placement: Reasonable everyday synthesis model; no direct summary accuracy score.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://www.anthropic.com/claude-sonnet-5-5?trk=article-ssr-frontend-pulse_x-social-details_comments-action-comment-text
- Verified: 2026-12-21

### Code Generation : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Terminal-Bench 4.0
- Evidence: 70.6% compared with 10.3% for predecessor Sonnet 5.
- Placement: Strong agentic coding evidence, despite mid-tier position.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://www.anthropic.com/claude-sonnet-5-5?trk=article-ssr-frontend-pulse_x-social-details_comments-action-comment-text
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: GraphWalks
- Evidence: 77.9% F1 in published comparison over 256K–1M context.
- Placement: Supports document QA, but graph retrieval is not evidence of correct citations.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench v1.5
- Evidence: 35.0% in Helium comparative table.
- Placement: Useful for scoped automation, but notably below Helium in this workflow benchmark.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21


## Claude Haiku 5.5 (`claude-haiku-5-5`)

Provider: Anthropic. Category: smallest. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Live customer support
- Evidence: Provider recommends fast customer support.
- Placement: Routine chat can be Standard regardless of small category.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://www.anthropic.com/claude-haiku-5-5?lid=1gUAjK2KSYNpOMc2m
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Classification and routing
- Evidence: Provider explicitly recommends repetitive classification workloads.
- Placement: Strong task fit for high-volume classification; no independent direct extraction accuracy available.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://www.anthropic.com/claude-haiku-5-5?lid=1gUAjK2KSYNpOMc2m
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Summaries and compaction
- Evidence: Provider explicitly names summary and compaction tasks.
- Placement: Standard for routine bounded summaries; verify fidelity in domain.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://www.anthropic.com/claude-haiku-5-5?lid=1gUAjK2KSYNpOMc2m
- Verified: 2026-12-21

### Code Generation : Basic

- Evidence type: benchmark
- Benchmark / documentation: FrontierCode 2.0
- Evidence: 20% at max in v5 launch article.
- Placement: Not a strong complex repo coding model; suitable for small edits or helper tasks.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://artificialanalysis.ai/articles/artificial-analysis-intelligence-index-v5?utm%3Cem%3Esource=alphasignal
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Database queries
- Evidence: Provider identifies database query workloads as a fit.
- Placement: Suitable for narrowly scoped retrieval tasks; no grounded QA benchmark collected.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://www.anthropic.com/claude-haiku-5-5?lid=1gUAjK2KSYNpOMc2m
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Coding subagents
- Evidence: Recommended as a worker alongside Sonnet and Opus.
- Placement: Basic as an independent orchestrator; potentially effective as supervised worker.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://www.anthropic.com/claude-haiku-5-5?lid=1gUAjK2KSYNpOMc2m
- Verified: 2026-12-21


## Gemini Carbon (`gemini-4-carbon`)

Provider: Google Gemini. Category: flagship. Availability: current.

### Chat : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Text Arena
- Evidence: Rank 2 high effort in Dec 17 snapshot.
- Placement: Direct high preference for chat.
- Limitations: Preference leaderboard snapshot Dec 17, 2026; effort-specific, not factuality or financial performance.
- Source: https://arena.ai/leaderboard/chat/text
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Gemini 4 models offer structured output and tools.
- Placement: Useful for complex extraction, but no label accuracy metric proves Frontier.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://aistudio.google.com/docs/choosing-a-model
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: GraphWalks 256K–1M
- Evidence: 96.2% BFS F1.
- Placement: Strong long-context understanding supports synthesis; no direct summary faithfulness score.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Code Generation : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Terminal-Bench 4.0
- Evidence: 65.2% in published provider comparison.
- Placement: Strong coding automation in frontier group.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: GraphWalks
- Evidence: 96.2% BFS F1 in 256K–1M range.
- Placement: Very strong retrieval-style context reasoning; Standard for RAG pending citation evaluation.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Agentic Multi Step : Frontier

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench
- Evidence: 53.9% in Carbon table.
- Placement: High among comparison models for multi-step business workflows.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21


## Gemini Neon (`gemini-4-neon`)

Provider: Google Gemini. Category: mid-tier. Availability: current.

### Chat : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Text Arena
- Evidence: Rank 4 xhigh, Dec 17.
- Placement: Top-group chat preference despite being middle-priced.
- Limitations: Preference leaderboard snapshot Dec 17, 2026; effort-specific, not factuality or financial performance.
- Source: https://arena.ai/leaderboard/chat/text
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured output
- Evidence: Neon supports schema-based output and multimodal inputs.
- Placement: Good complex extraction candidate, no direct label score.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://aistudio.google.com/docs/choosing-a-model
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: GraphWalks
- Evidence: 95.2% F1 over 256K to 1M context.
- Placement: Strong context synthesis proxy; cannot infer summary completeness.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Code Generation : Frontier

- Evidence type: benchmark
- Benchmark / documentation: FrontierCode 2.0
- Evidence: 46.2%; Terminal-Bench 4.1 cheating-adjusted 65.2%.
- Placement: Current high-quality software engineering model.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: GraphWalks
- Evidence: 95.2% F1 in long-context BFS.
- Placement: Strong source-navigation proxy; retrieval engine and citation evaluation still required.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21

### Agentic Multi Step : Frontier

- Evidence type: benchmark
- Benchmark / documentation: Agents’ Last Exam v1.1
- Evidence: 75.8%, above Opus 5.5 71.6% and Sol 73.0% in table.
- Placement: Strong comparative multi-step performance, despite mid-tier.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://deepmind.google/models/gemini/
- Verified: 2026-12-21


## Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`)

Provider: Google Gemini. Category: smallest. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Low-latency model
- Evidence: Stable, efficient general-purpose multimodal model.
- Placement: Good for routine chat, no direct Arena placement verified.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://aistudio.google.com/docs/models/gemini-3.5-flash-lite
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Model card supports structured outputs.
- Placement: Appropriate high-throughput extraction with schema checks.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://aistudio.google.com/docs/models/gemini-3.5-flash-lite
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: CharXiv reasoning
- Evidence: 74.5% on complex chart synthesis, no tools.
- Placement: Information synthesis capability is useful for summaries of structured content; direct text summaries untested.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://deepmind.google/models/model-cards/gemini-3-5-flash-lite/
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: SWE-Bench Pro public
- Evidence: 54.2% (above previous Flash-Lite 38.3%).
- Placement: Solid code benchmark, older evaluation version than latest frontier systems.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://deepmind.google/models/model-cards/gemini-3-5-flash-lite/
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Context and search
- Evidence: 1M input limit and URL/search support.
- Placement: Reasonable low-cost RAG candidate when grounding checked.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://aistudio.google.com/docs/models/gemini-3.5-flash-lite
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: OSWorld-Verified
- Evidence: 74.0%; Terminal-bench 2.1 54.0%.
- Placement: Can do meaningful bounded agent tasks; benchmarking older than current frontier.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://deepmind.google/models/model-cards/gemini-3-5-flash-lite/
- Verified: 2026-12-21


## Mistral Large 4 (`mistral-large-4-0`)

Provider: Mistral. Category: flagship. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Hybrid instruct/reasoning model
- Evidence: GA general assistant with multilingual fluency.
- Placement: Capable general chat; no directly verified arena ranking.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://docs.mistral.ai/models/mistral-large-4-0
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Model card lists structured output.
- Placement: Supports extraction; no accuracy metric.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://docs.mistral.ai/models/mistral-large-4-0
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Document QnA and context
- Evidence: Document QnA with 1M context.
- Placement: Supports source synthesis, not independent faithfulness validation.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://docs.mistral.ai/models/mistral-large-4-0
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: Intelligence Index v5.1
- Evidence: 24 at high effort; includes coding tasks.
- Placement: General capability proxy suggests mid-level complex coding, no specific current GA coding score.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://artificialanalysis.ai/models/comparisons/mistral-large-4-vs-mistral-small-4
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Document QnA
- Evidence: QnA and function calls listed.
- Placement: Directly relevant capability, not quantitative grounded accuracy.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://docs.mistral.ai/models/mistral-large-4-0
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: Intelligence Index v5.1
- Evidence: 24 high effort; index includes terminal and business automation.
- Placement: Moderate compared with leading models; use supervised tool loops.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/models/comparisons/mistral-large-4-vs-mistral-small-4
- Verified: 2026-12-21


## Mistral Small 4 (`mistral-small-4-0-26-03`)

Provider: Mistral. Category: mid-tier. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Hybrid instruct model
- Evidence: GA chat and reasoning model.
- Placement: Routine assistance supported; complex chat preference unverified.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://docs.mistral.ai/models/mistral-small-4-0-26-03
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Model supports structured outputs.
- Placement: Useful for bounded extraction with schema validation.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://docs.mistral.ai/models/mistral-small-4-0-26-03
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: AA-LCR v1.1
- Evidence: 50% long-context reasoning in prior comparison.
- Placement: No direct enough summary evidence or task-specific evaluation.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://artificialanalysis.ai/models/comparisons/mistral-small-4-vs-qwen3-max-thinking
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Devstral integration
- Evidence: Provider reports hybrid instruction, reasoning and coding model.
- Placement: Good candidate for bounded code tasks, not independently validated as frontier.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://docs.mistral.ai/models/mistral-small-4-0-26-03
- Verified: 2026-12-21

### Rag Qa : Basic

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR v1.1
- Evidence: 50% in Reasoning setting.
- Placement: Some context reasoning but notable limitations for difficult source QA.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://artificialanalysis.ai/models/comparisons/mistral-small-4-vs-qwen3-max-thinking
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench-AA
- Evidence: 1% in comparison snapshot.
- Placement: Low automation score supports Basic for simple supervised tool steps only.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/models/comparisons/mistral-small-4-vs-qwen3-max-thinking
- Verified: 2026-12-21


## Ministral 3 (3B) (`ministral-3b-2512`)

Provider: Mistral. Category: smallest. Availability: current.

### Chat : Basic

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Compact edge model
- Evidence: 3B model intended for efficient deployments.
- Placement: Basic chat for narrow prompts; no current preference benchmark.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://docs.mistral.ai/models/ministral-3-3b-25-12
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: API supports structured output.
- Placement: Potential Standard for simple field extraction, contingent on validation.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://docs.mistral.ai/models/ministral-3-3b-25-12
- Verified: 2026-12-21

### Summarisation : Basic

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR v1.1
- Evidence: 17% long-context reasoning.
- Placement: Limited long-context handling; restrict to short, simple summaries.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details.
- Source: https://artificialanalysis.ai/models/comparisons/minimax-m2-7-vs-ministral-3-3b
- Verified: 2026-12-21

### Code Generation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: Intelligence Index
- Evidence: Composite 5 in an older comparison, not a separate coding score.
- Placement: Not enough direct coding evidence for a defensible tier.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://artificialanalysis.ai/models/comparisons/minimax-m2-7-vs-ministral-3-3b
- Verified: 2026-12-21

### Rag Qa : Basic

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR v1.1
- Evidence: 17% long-context reasoning.
- Placement: Basic RAG for short, single-source questions only.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://artificialanalysis.ai/models/comparisons/minimax-m2-7-vs-ministral-3-3b
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench-AA
- Evidence: 1% in prior comparison.
- Placement: Not suitable for complex autonomous agents; basic supervised steps.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://artificialanalysis.ai/models/comparisons/minimax-m2-7-vs-ministral-3-3b
- Verified: 2026-12-21


## DeepSeek V4 Pro (`deepseek-v4-pro`)

Provider: DeepSeek. Category: flagship. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Current Pro API
- Evidence: General text and reasoning modes offered.
- Placement: Broad chat support, no direct preference benchmark verified for 0813.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://api-docs.deepseek.com/quick_start/pricing/
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: JSON Output
- Evidence: API supports JSON output and tool calls.
- Placement: Structured extraction is feasible; semantic correctness requires tests.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://api-docs.deepseek.com/quick_start/pricing/
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: V4 Pro release
- Evidence: Agent-focused 0813 update and reasoning results; no summary-specific metric.
- Placement: Do not infer summarisation capability solely from reasoning or context size.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: DeepSWE / NL2Repo
- Evidence: 62.7 / 61.5 in Aug 13 GA release.
- Placement: Strong coding but older benchmark and harness than current frontier snapshot.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: HLE without / with tools
- Evidence: 42.7 / 60.0 in Aug 13 release.
- Placement: General knowledge/reasoning and retrieval tools support QA; not grounded RAG accuracy.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: Toolathlon-Verified and AutomationBench public
- Evidence: 74.1 and 31.8 in Aug 13 release.
- Placement: Good tool use, but lower business-workflow results; Standard for general orchestration.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21


## DeepSeek V4.1 Flash (`deepseek-flash`)

Provider: DeepSeek. Category: smallest. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Current Flash API
- Evidence: General non-thinking and reasoning text generation available.
- Placement: Routine conversational response supported, not a measured top chat preference.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://api-docs.deepseek.com/quick_start/pricing/
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Current model offers structured output or JSON support.
- Placement: Good extraction candidate with validation; no comparative classification score.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://api-docs.deepseek.com/quick_start/pricing/
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: December Flash update
- Evidence: Update documents agentic capabilities, not summary faithfulness.
- Placement: Insufficient task-specific evidence.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: Terminal Bench 4.1
- Evidence: 61.1 in Dec 14 release; SWE-sweep 13.1.
- Placement: Strong open-model coding but not independently frontier overall.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Long context and tools
- Evidence: 1M context; parallel tool use; text output.
- Placement: Good RAG candidate for evidence-grounded answers, no citation test.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://api-docs.deepseek.com/quick_start/pricing/
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: OSWorld V2.1 / Terminal Bench 4.1
- Evidence: 83.3 offline subset; 61.1 Terminal Bench.
- Placement: Strong multi-step ability with harness; provider reports gap to leading proprietary models.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results.
- Source: https://api-docs.deepseek.com/updates/
- Verified: 2026-12-21


## GPT OSS 120B (`openai/gpt-oss-120b`)

Provider: Groq. Category: flagship. Availability: production.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Open-weight general reasoning
- Evidence: Near-parity with o4-mini (120B) or o3-mini (20B) on common reasoning evaluations.
- Placement: Useful everyday text chat despite age; direct modern preference not verified.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://openai.com/index/introducing-gpt-oss/
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: benchmark
- Benchmark / documentation: IFEval
- Evidence: 88.9% in Qwen creator comparison.
- Placement: Strong instruction compliance proxy for extraction; semantic accuracy needs tests.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: Context and text generation
- Evidence: Model can produce text over long context but no direct summary evaluation found.
- Placement: Do not infer summary faithfulness.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://console.groq.com/docs/model/openai/gpt-oss-120b
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: LiveCodeBench v6
- Evidence: 82.7% in published Qwen model-card comparison.
- Placement: Solid coding ability; benchmark is not a modern full-repository test.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR
- Evidence: 50.7% in Qwen model-card comparison.
- Placement: Context reasoning supports bounded QA; lower 20B result warrants Basic.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench-AA
- Evidence: 0% in older independent comparison snapshot.
- Placement: Tool capability exists, but poor benchmark suggests supervised simple steps rather than autonomous complex work.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://artificialanalysis.ai/models/comparisons/gemini-3-pro-low-vs-gpt-oss-120b
- Verified: 2026-12-21


## Qwen/Qwen3.8-27B (`qwen/qwen3.8-27b`)

Provider: Groq. Category: mid-tier. Availability: preview.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Instruct mode
- Evidence: Provider describes instruct mode for general dialogue.
- Placement: Suitable for routine chat; preview not approved for production.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: benchmark
- Benchmark / documentation: IFBench
- Evidence: 79.5% provider-reported.
- Placement: Strong instruction following proxy; validate classification/extraction.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: Model overview
- Evidence: Multimodal and long context support; no summary-specific evaluation.
- Placement: No direct evidence of accurate summaries.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: LiveCodeBench v6 / SWE-bench Pro
- Evidence: 90.3% / 61.7% reported by host.
- Placement: High code capability; older benchmarks and preview deployment warrant conservative Standard.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: GPQA Diamond
- Evidence: 89.2% provider-reported.
- Placement: Strong reasoning proxy for QA; not grounded RAG accuracy.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: Terminal-Bench 2.1
- Evidence: 73.0% provider-reported.
- Placement: Strong agent capability, but preview, old harness and no current direct comparison.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Verified: 2026-12-21


## GPT OSS 20B (`openai/gpt-oss-20b`)

Provider: Groq. Category: smallest. Availability: production.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Open-weight general reasoning
- Evidence: Near-parity with o4-mini (120B) or o3-mini (20B) on common reasoning evaluations.
- Placement: Useful everyday text chat despite age; direct modern preference not verified.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://openai.com/index/introducing-gpt-oss/
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: benchmark
- Benchmark / documentation: IFEval
- Evidence: 88.2% in Qwen creator comparison.
- Placement: Strong instruction compliance proxy for extraction; semantic accuracy needs tests.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: Context and text generation
- Evidence: Model can produce text over long context but no direct summary evaluation found.
- Placement: Do not infer summary faithfulness.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://console.groq.com/docs/model/openai/gpt-oss-20b
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: LiveCodeBench v6
- Evidence: 74.6% in published Qwen model-card comparison.
- Placement: Solid coding ability; benchmark is not a modern full-repository test.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Rag Qa : Basic

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR
- Evidence: 30.7% in Qwen model-card comparison.
- Placement: Context reasoning supports bounded QA; lower 20B result warrants Basic.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench-AA
- Evidence: 0% in older independent comparison snapshot.
- Placement: Tool capability exists, but poor benchmark suggests supervised simple steps rather than autonomous complex work.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://artificialanalysis.ai/models/comparisons/gpt-oss-20b-vs-claude-35-sonnet
- Verified: 2026-12-21


## Llama 3.1 8B (`llama-3.1-8b-instant`)

Provider: Groq. Category: smallest. Availability: enterprise_contact_sales.

### Chat : Basic

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Conversational interfaces
- Evidence: Host lists conversational applications.
- Placement: Basic low-latency chat; older small model and enterprise-only today.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/llama-3.1-8b-instant
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: benchmark
- Benchmark / documentation: IFEval
- Evidence: 80.4% for instruction-tuned Llama 3.1 8B.
- Placement: Supports instruction compliance for simple extraction; test semantic labels.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct?inference_provider=all
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: Model card
- Evidence: No direct summary quality result recovered.
- Placement: Insufficient task evidence.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct?inference_provider=all
- Verified: 2026-12-21

### Code Generation : Basic

- Evidence type: benchmark
- Benchmark / documentation: HumanEval
- Evidence: 72.6% pass@1 zero-shot.
- Placement: Capable short code snippets, not evidence of repository-level coding.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct?inference_provider=all
- Verified: 2026-12-21

### Rag Qa : Basic

- Evidence type: benchmark
- Benchmark / documentation: MMLU
- Evidence: 69.4% for instructed 8B in 5-shot test.
- Placement: Basic factual QA; does not verify long-context grounding.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct?inference_provider=all
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Native function calling
- Evidence: Host supports native calls and JSON mode.
- Placement: Basic single or supervised calls only; multi-step benchmark absent.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://console.groq.com/docs/model/llama-3.1-8b-instant
- Verified: 2026-12-21


## Kimi K3.1 Pro (`moonshotai/Kimi-K3.1-Pro`)

Provider: Together AI. Category: flagship. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: General reasoning/chat API
- Evidence: Hosted multimodal reasoning and text generation model.
- Placement: Strong general model; no exact contemporary chat ranking verified.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/kimi-k3-1-pro
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Catalog confirms structured outputs.
- Placement: Suitable for constrained extraction but no classification benchmark.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://docs.together.ai/docs/serverless/models
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Long financial documents
- Evidence: Model page discusses long-document financial analysis.
- Placement: Reasonable document synthesis; check all claims and summaries.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/kimi-k3-1-pro
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: Terminal-Bench 4.0
- Evidence: 67% in v5 launch article; model positioned for full-project builds.
- Placement: Leading open coding model but current broader frontier comparison not directly matched.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://artificialanalysis.ai/es/articles/artificial-analysis-intelligence-index-v5
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Financial research
- Evidence: Provider describes source-grounded financial research.
- Placement: Relevant to retrieval-style QA with audit checks; no direct RAG benchmark.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/kimi-k3-1-pro
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: Intelligence Index v5.1
- Evidence: 43, leading open-weights model, 19 below overall leader.
- Placement: Strong open-model agent proxy, below current overall Frontier group.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://artificialanalysis.ai/es/articles/artificial-analysis-intelligence-index-v5-1
- Verified: 2026-12-21


## DeepSeek V4.1 Flash 1214 (`deepseek-ai/DeepSeek-V4.1-Flash-1214`)

Provider: Together AI. Category: mid-tier. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Current Flash API
- Evidence: General non-thinking and reasoning text generation available.
- Placement: Routine conversational response supported, not a measured top chat preference.
- Limitations: Proxy benchmark does not directly measure the target task; tier is a subjective engineering assessment, not a measured accuracy guarantee.
- Source: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Structured outputs
- Evidence: Current model offers structured output or JSON support.
- Placement: Good extraction candidate with validation; no comparative classification score.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels.
- Source: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Verified: 2026-12-21

### Summarisation : Unverified

- Evidence type: insufficient_task_specific_evidence
- Benchmark / documentation: December Flash update
- Evidence: Update documents agentic capabilities, not summary faithfulness.
- Placement: Insufficient task-specific evidence.
- Limitations: No sufficiently specific validation for this placement; do not silently map Unverified to Basic.
- Source: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: Terminal Bench 4.1
- Evidence: 61.1 in Dec 14 release; SWE-sweep 13.1.
- Placement: Strong open-model coding but not independently frontier overall.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Long context and tools
- Evidence: 1M context; parallel tool use; text output.
- Placement: Good RAG candidate for evidence-grounded answers, no citation test.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Verified: 2026-12-21

### Agentic Multi Step : Standard

- Evidence type: benchmark
- Benchmark / documentation: OSWorld V2.1 / Terminal Bench 4.1
- Evidence: 83.3 offline subset; 61.1 Terminal Bench.
- Placement: Strong multi-step ability with harness; provider reports gap to leading proprietary models.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Verified: 2026-12-21


## Qwen3.5 9B (`Qwen/Qwen3.5-9B`)

Provider: Together AI. Category: smallest. Availability: current.

### Chat : Standard

- Evidence type: official_documentation_and_engineering_judgment
- Benchmark / documentation: Serverless chat/vision
- Evidence: Hosted lightweight general assistant.
- Placement: Routine chat; direct preference ranking not verified.
- Limitations: Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://www.together.ai/models/qwen3-5-9b
- Verified: 2026-12-21

### Classification Extraction : Standard

- Evidence type: benchmark
- Benchmark / documentation: IFEval
- Evidence: 91.5% in model card comparison.
- Placement: Instruction following is strong for a small model; promising structured extraction.
- Limitations: Structured output support is a format guarantee or capability, not semantic field accuracy; validate schemas and labels. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Summarisation : Standard

- Evidence type: benchmark
- Benchmark / documentation: LongBench v2
- Evidence: 55.2% and AA-LCR 63.0% in creator comparison.
- Placement: Good contextual synthesis proxy, no direct summary accuracy.
- Limitations: Long-context/knowledge work is a proxy, not direct summarisation faithfulness; validate omissions and invented details. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Code Generation : Standard

- Evidence type: benchmark
- Benchmark / documentation: LiveCodeBench v6
- Evidence: 65.6% in model card comparison.
- Placement: Useful bounded coding; not modern repository frontier.
- Limitations: Agentic repository or coding benchmark proxy; harness, effort and benchmark version matter; not project-specific code accuracy. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Rag Qa : Standard

- Evidence type: benchmark
- Benchmark / documentation: AA-LCR and MMLU-Pro
- Evidence: 63.0% and 82.5% in creator comparison.
- Placement: Solid reasoning over context; actual grounded QA depends on retrieval and hosting.
- Limitations: Context or general QA evidence does not measure retrieval quality, citation accuracy or grounded answer faithfulness. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://huggingface.co/Qwen/Qwen3.5-9B?local-app=sglang
- Verified: 2026-12-21

### Agentic Multi Step : Basic

- Evidence type: benchmark
- Benchmark / documentation: AutomationBench-AA
- Evidence: 1% in independent comparison snapshot.
- Placement: Recommend simple supervised steps rather than long-horizon autonomous work.
- Limitations: Benchmark is harness-specific and task-specific; tool reliability, permissions, and latency affect actual results. Creator/reported benchmark, not independently re-run on the hosting provider; quantization, prompts, effort and harness may change results.
- Source: https://artificialanalysis.ai/models/comparisons/kimi-k2-6-vs-qwen3-5-9b
- Verified: 2026-12-21

## Quality research gaps

No common benchmark tests every listed model on the six exact tasks. Direct chat comparison is available for some high-end models. Instruction following and structured output support are proxies for extraction, not semantic accuracy. Direct comparable summarisation and RAG groundedness scores are sparse; some entries are Unverified, while Standard denotes a documented use-case fit rather than a direct measurement. Coding and agent benchmarks differ by date, effort, harness and task definition. Hosted open-weight benchmark results may not transfer to a host’s particular quantization or version. Before claiming guaranteed quality, evaluate a labelled representative TokenWise workload for each task, including exact-label accuracy, schema/field accuracy, factual summary checks, unit tests, grounded QA and tool-task success.
