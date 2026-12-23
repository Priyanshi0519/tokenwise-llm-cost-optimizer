# TokenWise: LLM API pricing sources

**Verification date:** 2026-12-21. **Currency:** USD per 1,000,000 tokens unless stated otherwise. **Scope:** 21 records across 7 providers. One Groq record is enterprise-only and quote-based; one is preview. This is a public-document snapshot, not a live API execution or invoice audit.

## December 23, 2026 audit

- Anthropic lists Sonnet 5.5 as active legacy and Sonnet 5.6 as the latest Sonnet release, launched December 21. The official model pages show the same $2 input and $10 output per million tokens for both. Sonnet 5.5 stays selectable for existing workloads. Sonnet 5.6 awaits a complete six-task evidence profile. [Sonnet 5.5 model card](https://platform.claude.com/docs/en/models/sonnet-5-5/overview) · [Sonnet 5.6 model card](https://platform.claude.com/docs/en/models/sonnet-5-6/overview)
- The Gemini 4 projection accounts for a 2,050-token trailing recomputation window. Short follow-ups can reprocess 2,050 prior tokens in addition to new input. Independent requests can reuse a common prefix subject to the current request’s trailing window. Reported cache reads already reflect provider accounting. [Google caching](https://aistudio.google.com/docs/caching#multi-turn-delta-rule)
- Carbon and Neon use the 65,536-token default synchronous output limit in normal estimates, within the shared 1,048,576-token context. Long decode is separately documented and outside calculator estimates. [Carbon](https://aistudio.google.com/docs/models/gemini-4-carbon) · [Neon](https://aistudio.google.com/models/neon) · [Long decode](https://aistudio.google.com/docs/long-decode)
- The December 21 list-price tables and 21 records are retained. The workbook is the December 21 research artefact. The catalogue JSON and these notes carry the December 23 corrections. Gemini 4’s announced January 12, 2027 non-batch write change stays separate from the snapshot. [Google pricing change](https://aistudio.google.com/docs/caching#gemini-4-caching-pricing-changes)

## Selection and status conventions

Provider category is an explicit selection judgment based on current positioning, general-purpose text generation, availability and size where known. It does not imply task-specific quality. We prioritize current recommended / GA models, and label any necessary preview or restricted model. The seven-provider selection contains 20 public standard-price records, including Groq preview, and one enterprise-only row. DeepSeek has no distinct mid-tier model. Groq has only two public-price production text models; its preview option is not equivalent to production availability.

- **supported**: Verified available and price documented or exactly derived from an official rule.
- **unsupported**: Official documentation explicitly excludes or disallows the feature.
- **unknown**: Unverified or unpublished; numeric price is null.
- **not_applicable**: Separate fee or feature is not applicable; do not treat null as a free token rate.

## Current standard and batch rates

These rows are mutually exclusive conditions within a model. DeepSeek peak and off-peak both appear; do not choose the first blindly. A null rate must remain null. The notes below explain exact rules and any derived value.

| Provider | Exact ID | Category | Band | Input | Output | Cache read | Cache writes | Batch input | Batch output | Batch cache read | Batch writes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OpenAI | gpt-6.3-astra | flagship | short | 8 | 40 | 0.4 | 30 min: 10; 720 min: 20 | 4 | 20 | 0.2 | 30 min: 5; 720 min: 10 |
| OpenAI | gpt-6.3-astra | flagship | long | 16 | 60 | 0.8 | 30 min: 20; 720 min: 40 | 8 | 30 | 0.4 | 30 min: 10; 720 min: 20 |
| OpenAI | gpt-6.2-sol | mid-tier | short | 2 | 10 | 0.1 | 30 min: 2.5; 720 min: 5 | 1 | 5 | 0.05 | 30 min: 1.25; 720 min: 2.5 |
| OpenAI | gpt-6.2-sol | mid-tier | long | 4 | 15 | 0.2 | 30 min: 5; 720 min: 10 | 2 | 7.5 | 0.1 | 30 min: 2.5; 720 min: 5 |
| OpenAI | gpt-6-luna | smallest | short | 0.1 | 0.5 | 0.01 | 30 min: 0.125; 720 min: 0.25 | 0.05 | 0.25 | 0.005 | 30 min: 0.0625; 720 min: 0.125 |
| OpenAI | gpt-6-luna | smallest | long | 0.2 | 0.75 | 0.02 | 30 min: 0.25; 720 min: 0.5 | 0.1 | 0.375 | 0.01 | 30 min: 0.125; 720 min: 0.25 |
| Anthropic | claude-fable-5-2 | flagship | base | 8 | 40 | 0.2 | 5 min: 10; 60 min: 16 | 4.0 | 20.0 | 0.1 | 5 min: 5.0; 60 min: 8.0 |
| Anthropic | claude-sonnet-5-5 | mid-tier | base | 2 | 10 | 0.1 | 5 min: 2.5; 60 min: 4 | 1.0 | 5.0 | 0.05 | 5 min: 1.25; 60 min: 2.0 |
| Anthropic | claude-haiku-5-5 | smallest | short | 0.1 | 0.5 | 0.01 | 5 min: 0.125; 60 min: 0.2 | 0.05 | 0.25 | 0.005 | 5 min: 0.0625; 60 min: 0.1 |
| Anthropic | claude-haiku-5-5 | smallest | long | 0.5 | 2.5 | 0.05 | 5 min: 0.625; 60 min: 1 | 0.25 | 1.25 | 0.025 | 5 min: 0.3125; 60 min: 0.5 |
| Google Gemini | gemini-4-carbon | flagship | base | 4 | 20 | 0.2 | None separately verified | 2 | 10 | 0.1 | None separately verified |
| Google Gemini | gemini-4-neon | mid-tier | base | 3 | 15 | 0.15 | None separately verified | 1.5 | 7.5 | 0.075 | None separately verified |
| Google Gemini | gemini-3.5-flash-lite | smallest | base | 0.3 | 2.5 | 0.03 | None separately verified | 0.15 | 1.25 | 0.015 | None separately verified |
| Mistral | mistral-large-4-0 | flagship | base | 0.7 | 2.1 | 0.07 | None separately verified | 0.35 | 1.05 | null (unknown) | None separately verified |
| Mistral | mistral-small-4-0-26-03 | mid-tier | base | 0.15 | 0.6 | null (unknown) | None separately verified | 0.075 | 0.3 | null (unknown) | None separately verified |
| Mistral | ministral-3b-2512 | smallest | base | 0.1 | 0.1 | null (unknown) | None separately verified | 0.05 | 0.05 | null (unknown) | None separately verified |
| DeepSeek | deepseek-v4-pro | flagship | peak | 1.32 | 3.96 | 0.044 | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |
| DeepSeek | deepseek-v4-pro | flagship | off_peak | 0.66 | 1.98 | 0.022 | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |
| DeepSeek | deepseek-flash | smallest | peak | 0.3 | 1.2 | 0.006 | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |
| DeepSeek | deepseek-flash | smallest | off_peak | 0.15 | 0.6 | 0.003 | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |
| Groq | openai/gpt-oss-120b | flagship | base | 0.33 | 0.71 | 0.165 | None separately verified | 0.165 | 0.355 | null (unsupported) | None separately verified |
| Groq | qwen/qwen3.8-27b | mid-tier | base | 0.8 | 4 | null (unsupported) | None separately verified | null (unsupported) | null (unsupported) | null (not_applicable) | None separately verified |
| Groq | openai/gpt-oss-20b | smallest | base | 0.17 | 0.36 | 0.085 | None separately verified | 0.085 | 0.18 | null (unsupported) | None separately verified |
| Groq | llama-3.1-8b-instant | smallest | base | null (unknown) | null (unknown) | null (unsupported) | None separately verified | null (unknown) | null (unknown) | null (unsupported) | None separately verified |
| Together AI | moonshotai/Kimi-K3.1-Pro | flagship | base | 2 | 10 | 0.2 | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |
| Together AI | deepseek-ai/DeepSeek-V4.1-Flash-1214 | mid-tier | base | 0.24 | 0.96 | 0.0048 | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |
| Together AI | Qwen/Qwen3.5-9B | smallest | base | 0.17 | 0.25 | null (unknown) | None separately verified | null (unknown) | null (unknown) | null (unknown) | None separately verified |

## GPT-6.3 Astra (`gpt-6.3-astra`)

- Provider: OpenAI; developer: OpenAI; category: flagship; availability: current. Official lead model for difficult reasoning and software tasks.
- Context window: 1,050,000 tokens; max output: 128000; minimum cacheable prefix: 1024. Exact model cards: 1,050,000 context, 128,000 output. Astra and Sol max input 922,000; output includes reasoning tokens.
- caching: **supported**. Matching token prefix; automatic caching by default. Writes replace the ordinary input rate, not an extra additive charge. 30-minute default, 12-hour minimum lifetime for supported Responses requests. For GPT-6.2+ top-level instructions are not cacheable; put reusable instructions into the first developer input message.
- cacheWrite: **supported**. Matching token prefix; automatic caching by default. Writes replace the ordinary input rate, not an extra additive charge. 30-minute default, 12-hour minimum lifetime for supported Responses requests. For GPT-6.2+ top-level instructions are not cacheable; put reusable instructions into the first developer input message.
- batch: **supported**. Batch JSONL async, 24-hour window, separate queued-token limits. Published batch table includes reads and both write TTLs. Astra and Sol do not support Flex; Luna does.
- cacheAndBatch: **supported**. Batch JSONL async, 24-hour window, separate queued-token limits. Published batch table includes reads and both write TTLs. Astra and Sol do not support Flex; Luna does.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://developers.openai.com/api/docs/pricing
- Model documentation: https://developers.openai.com/api/docs/models/gpt-6.3-astra
- Caching: https://developers.openai.com/api/docs/guides/prompt-caching
- Batch: https://developers.openai.com/api/docs/guides/batch
- Verified: 2026-12-21
- Notes: Default global text token rates. Tool charges excluded.
- Historical date: 2026-12-11 (Launch standard short-context input, output and cache read rates). https://openai.com/index/introducing-gpt-6-3-astra/
- Conditions: `{"contextThresholdTokens": 272000, "thresholdOperator": "gt", "appliesTo": "entire_request", "timeDependent": false, "otherServiceTiers": {"fastMultiplier": 2, "flexMultiplier": null, "background2hMultiplier": 0.7, "background8hMultiplier": 0.6, "ultrafastMultiplier": null}, "regionalProcessingPremium": 0.1, "fedrampPremium": 0.1, "privateInferencePremium": 0.4, "notes": "These extra service modes are outside standard/batch bands. Background eligibility applies; FedRAMP and regional stacking differs (Astra combined +10%). Private inference alpha."}`

**Band `short`:** `{"kind": "input_tokens", "operator": "lte", "thresholdTokens": 272000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 8 | published | Published numeric value. |
| standard | output | 40 | published | Published numeric value. |
| standard | cachedInput | 0.4 | published | Published numeric value. |
| standard | cacheWrite (30 min) | 10 | published | Published numeric value. |
| standard | cacheWrite (720 min) | 20 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 4 | published | Published numeric value. |
| batch | output | 20 | published | Published numeric value. |
| batch | cachedInput | 0.2 | published | Published numeric value. |
| batch | cacheWrite (30 min) | 5 | published | Published numeric value. |
| batch | cacheWrite (720 min) | 10 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

**Band `long`:** `{"kind": "input_tokens", "operator": "gt", "thresholdTokens": 272000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 16 | published | Published numeric value. |
| standard | output | 60 | published | Published numeric value. |
| standard | cachedInput | 0.8 | published | Published numeric value. |
| standard | cacheWrite (30 min) | 20 | published | Published numeric value. |
| standard | cacheWrite (720 min) | 40 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 8 | published | Published numeric value. |
| batch | output | 30 | published | Published numeric value. |
| batch | cachedInput | 0.4 | published | Published numeric value. |
| batch | cacheWrite (30 min) | 10 | published | Published numeric value. |
| batch | cacheWrite (720 min) | 20 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

## GPT-6.2 Sol (`gpt-6.2-sol`)

- Provider: OpenAI; developer: OpenAI; category: mid-tier; availability: current. Official everyday model balancing quality and expense.
- Context window: 1,050,000 tokens; max output: 128000; minimum cacheable prefix: 1024. Exact model cards: 1,050,000 context, 128,000 output. Astra and Sol max input 922,000; output includes reasoning tokens.
- caching: **supported**. Matching token prefix; automatic caching by default. Writes replace the ordinary input rate, not an extra additive charge. 30-minute default, 12-hour minimum lifetime for supported Responses requests. For GPT-6.2+ top-level instructions are not cacheable; put reusable instructions into the first developer input message.
- cacheWrite: **supported**. Matching token prefix; automatic caching by default. Writes replace the ordinary input rate, not an extra additive charge. 30-minute default, 12-hour minimum lifetime for supported Responses requests. For GPT-6.2+ top-level instructions are not cacheable; put reusable instructions into the first developer input message.
- batch: **supported**. Batch JSONL async, 24-hour window, separate queued-token limits. Published batch table includes reads and both write TTLs. Astra and Sol do not support Flex; Luna does.
- cacheAndBatch: **supported**. Batch JSONL async, 24-hour window, separate queued-token limits. Published batch table includes reads and both write TTLs. Astra and Sol do not support Flex; Luna does.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://developers.openai.com/api/docs/pricing
- Model documentation: https://developers.openai.com/api/docs/models/gpt-6.2-sol
- Caching: https://developers.openai.com/api/docs/guides/prompt-caching
- Batch: https://developers.openai.com/api/docs/guides/batch
- Verified: 2026-12-21
- Notes: Default global text token rates. Tool charges excluded.
- Historical date: 2026-11-17 (API model release date; individual current rate start dates not all separately established). https://developers.openai.com/api/docs/changelog
- Conditions: `{"contextThresholdTokens": 272000, "thresholdOperator": "gt", "appliesTo": "entire_request", "timeDependent": false, "otherServiceTiers": {"fastMultiplier": 2, "flexMultiplier": null, "background2hMultiplier": 0.7, "background8hMultiplier": 0.6, "ultrafastMultiplier": 3}, "regionalProcessingPremium": 0.1, "fedrampPremium": 0.1, "privateInferencePremium": 0.4, "notes": "These extra service modes are outside standard/batch bands. Background eligibility applies; FedRAMP and regional stacking differs (Astra combined +10%). Private inference alpha."}`

**Band `short`:** `{"kind": "input_tokens", "operator": "lte", "thresholdTokens": 272000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 2 | published | Published numeric value. |
| standard | output | 10 | published | Published numeric value. |
| standard | cachedInput | 0.1 | published | Published numeric value. |
| standard | cacheWrite (30 min) | 2.5 | published | Published numeric value. |
| standard | cacheWrite (720 min) | 5 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 1 | published | Published numeric value. |
| batch | output | 5 | published | Published numeric value. |
| batch | cachedInput | 0.05 | published | Published numeric value. |
| batch | cacheWrite (30 min) | 1.25 | published | Published numeric value. |
| batch | cacheWrite (720 min) | 2.5 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

**Band `long`:** `{"kind": "input_tokens", "operator": "gt", "thresholdTokens": 272000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 4 | published | Published numeric value. |
| standard | output | 15 | published | Published numeric value. |
| standard | cachedInput | 0.2 | published | Published numeric value. |
| standard | cacheWrite (30 min) | 5 | published | Published numeric value. |
| standard | cacheWrite (720 min) | 10 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 2 | published | Published numeric value. |
| batch | output | 7.5 | published | Published numeric value. |
| batch | cachedInput | 0.1 | published | Published numeric value. |
| batch | cacheWrite (30 min) | 2.5 | published | Published numeric value. |
| batch | cacheWrite (720 min) | 5 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

Future change (do not apply on 2026-12-21): `{"effectiveFrom": "2027-03-01", "timezone": "America/Los_Angeles", "scope": "ultrafast_only", "multiplier": 6, "currentMultiplier": 3, "applyToCurrentPrices": false, "sourceUrl": "https://developers.openai.com/api/docs/pricing"}`

## GPT-6 Luna (`gpt-6-luna`)

- Provider: OpenAI; developer: OpenAI; category: smallest; availability: current. Provider recommends Luna for focused, high-volume low-cost work.
- Context window: 1,050,000 tokens; max output: 128000; minimum cacheable prefix: 1024. Exact model cards: 1,050,000 context, 128,000 output. Astra and Sol max input 922,000; output includes reasoning tokens.
- caching: **supported**. Matching token prefix; automatic caching by default. Writes replace the ordinary input rate, not an extra additive charge. 30-minute default, 12-hour minimum lifetime for supported Responses requests. For GPT-6.2+ top-level instructions are not cacheable; put reusable instructions into the first developer input message.
- cacheWrite: **supported**. Matching token prefix; automatic caching by default. Writes replace the ordinary input rate, not an extra additive charge. 30-minute default, 12-hour minimum lifetime for supported Responses requests. For GPT-6.2+ top-level instructions are not cacheable; put reusable instructions into the first developer input message.
- batch: **supported**. Batch JSONL async, 24-hour window, separate queued-token limits. Published batch table includes reads and both write TTLs. Astra and Sol do not support Flex; Luna does.
- cacheAndBatch: **supported**. Batch JSONL async, 24-hour window, separate queued-token limits. Published batch table includes reads and both write TTLs. Astra and Sol do not support Flex; Luna does.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://developers.openai.com/api/docs/pricing
- Model documentation: https://developers.openai.com/api/docs/models/gpt-6-luna
- Caching: https://developers.openai.com/api/docs/guides/prompt-caching
- Batch: https://developers.openai.com/api/docs/guides/batch
- Verified: 2026-12-21
- Notes: Default global text token rates. Tool charges excluded.
- Historical date: 2026-09-22 (Launch standard short-context input, output and cache read rates). https://developers.openai.com/api/docs/changelog
- Historical date: 2026-10-20 (12-hour caching feature introduction; not a model-wide price date). https://developers.openai.com/api/docs/changelog
- Conditions: `{"contextThresholdTokens": 272000, "thresholdOperator": "gt", "appliesTo": "entire_request", "timeDependent": false, "otherServiceTiers": {"fastMultiplier": 2, "flexMultiplier": 0.5, "background2hMultiplier": 0.7, "background8hMultiplier": 0.6, "ultrafastMultiplier": null}, "regionalProcessingPremium": 0.1, "fedrampPremium": 0.1, "privateInferencePremium": 0.4, "notes": "These extra service modes are outside standard/batch bands. Background eligibility applies; FedRAMP and regional stacking differs (Astra combined +10%). Private inference alpha."}`

**Band `short`:** `{"kind": "input_tokens", "operator": "lte", "thresholdTokens": 272000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.1 | published | Published numeric value. |
| standard | output | 0.5 | published | Published numeric value. |
| standard | cachedInput | 0.01 | published | Published numeric value. |
| standard | cacheWrite (30 min) | 0.125 | published | Published numeric value. |
| standard | cacheWrite (720 min) | 0.25 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 0.05 | published | Published numeric value. |
| batch | output | 0.25 | published | Published numeric value. |
| batch | cachedInput | 0.005 | published | Published numeric value. |
| batch | cacheWrite (30 min) | 0.0625 | published | Published numeric value. |
| batch | cacheWrite (720 min) | 0.125 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

**Band `long`:** `{"kind": "input_tokens", "operator": "gt", "thresholdTokens": 272000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.2 | published | Published numeric value. |
| standard | output | 0.75 | published | Published numeric value. |
| standard | cachedInput | 0.02 | published | Published numeric value. |
| standard | cacheWrite (30 min) | 0.25 | published | Published numeric value. |
| standard | cacheWrite (720 min) | 0.5 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 0.1 | published | Published numeric value. |
| batch | output | 0.375 | published | Published numeric value. |
| batch | cachedInput | 0.01 | published | Published numeric value. |
| batch | cacheWrite (30 min) | 0.125 | published | Published numeric value. |
| batch | cacheWrite (720 min) | 0.25 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

## Claude Fable 5.2 (`claude-fable-5-2`)

- Provider: Anthropic; developer: Anthropic; category: flagship; availability: current. Highest general-access Claude positioned for demanding reasoning and lengthy agents.
- Context window: 1,000,000 tokens; max output: 128000; minimum cacheable prefix: 512. Source reports 1M and 128K (normalized decimal tokens). Verify account-level API Models response if limits matter.
- caching: **supported**. Exact cached prefix with cache_control or automatic breakpoint. Write/refresh retention 5 or 60 minutes; minimum 512 tokens. Up to four explicit breakpoints; read lookup limited to 20 preceding blocks. Input, write and read categories are charged separately, not twice.
- cacheWrite: **supported**. Exact cached prefix with cache_control or automatic breakpoint. Write/refresh retention 5 or 60 minutes; minimum 512 tokens. Up to four explicit breakpoints; read lookup limited to 20 preceding blocks. Input, write and read categories are charged separately, not twice.
- batch: **supported**. Message Batches are asynchronous; cache and batch discounts explicitly stack; cache hits best-effort. Match cache_control blocks across requests; longer TTL can help.
- cacheAndBatch: **supported**. Message Batches are asynchronous; cache and batch discounts explicitly stack; cache hits best-effort. Match cache_control blocks across requests; longer TTL can help.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://platform.claude.com/docs/en/about-claude/pricing
- Model documentation: https://platform.claude.com/docs/en/models/overview
- Caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- Batch: https://platform.claude.com/docs/en/build-with-claude/batch-processing
- Verified: 2026-12-21
- Notes: Opus 5.5 is also current. Fable selected above Opus as highest-capability general model, Sonnet as balance; Mythos restricted, omitted. No future prices applied.
- Historical date: 2026-11-09 (Standard launch input and output rates). https://www.anthropic.com/claude-fable-and-mythos-5-2
- Additional official sources: https://platform.claude.com/docs/en/models/overview
- Conditions: `{"contextThresholdTokens": null, "thresholdOperator": null, "appliesTo": null, "timeDependent": false, "regionalUSOnlyMultiplier": 1.1}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 8 | published | Published numeric value. |
| standard | output | 40 | published | Published numeric value. |
| standard | cachedInput | 0.2 | published | Published numeric value. |
| standard | cacheWrite (5 min) | 10 | published | Published numeric value. |
| standard | cacheWrite (60 min) | 16 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 4.0 | published | Published numeric value. |
| batch | output | 20.0 | published | Published numeric value. |
| batch | cachedInput | 0.1 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (5 min) | 5.0 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (60 min) | 8.0 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

## Claude Sonnet 5.5 (`claude-sonnet-5-5`)

- Provider: Anthropic; developer: Anthropic; category: mid-tier; availability: active legacy. Existing workloads remain eligible.
- Context window: 1,000,000 tokens; max output: 128000; minimum cacheable prefix: 512. Source reports 1M and 128K (normalized decimal tokens). Verify account-level API Models response if limits matter.
- caching: **supported**. Exact cached prefix with cache_control or automatic breakpoint. Write/refresh retention 5 or 60 minutes; minimum 512 tokens. Up to four explicit breakpoints; read lookup limited to 20 preceding blocks. Input, write and read categories are charged separately, not twice.
- cacheWrite: **supported**. Exact cached prefix with cache_control or automatic breakpoint. Write/refresh retention 5 or 60 minutes; minimum 512 tokens. Up to four explicit breakpoints; read lookup limited to 20 preceding blocks. Input, write and read categories are charged separately, not twice.
- batch: **supported**. Message Batches are asynchronous; cache and batch discounts explicitly stack; cache hits best-effort. Match cache_control blocks across requests; longer TTL can help.
- cacheAndBatch: **supported**. Message Batches are asynchronous; cache and batch discounts explicitly stack; cache hits best-effort. Match cache_control blocks across requests; longer TTL can help.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://platform.claude.com/docs/en/about-claude/pricing
- Model documentation: https://platform.claude.com/docs/en/models/overview
- Caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- Batch: https://platform.claude.com/docs/en/build-with-claude/batch-processing
- Verified: 2026-12-21
- Notes: Active legacy as verified on 2026-12-23. Retains its published rates and existing quality evidence.
- Historical date: 2026-10-07 (Cache read rate changed from $0.20 to $0.10 per million). https://www.anthropic.com/claude-haiku-5-5
- Additional official sources: https://platform.claude.com/docs/en/models/sonnet-5-5/overview
- Conditions: `{"contextThresholdTokens": null, "thresholdOperator": null, "appliesTo": null, "timeDependent": false, "regionalUSOnlyMultiplier": 1.1}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 2 | published | Published numeric value. |
| standard | output | 10 | published | Published numeric value. |
| standard | cachedInput | 0.1 | published | Published numeric value. |
| standard | cacheWrite (5 min) | 2.5 | published | Published numeric value. |
| standard | cacheWrite (60 min) | 4 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 1.0 | published | Published numeric value. |
| batch | output | 5.0 | published | Published numeric value. |
| batch | cachedInput | 0.05 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (5 min) | 1.25 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (60 min) | 2.0 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

## Claude Haiku 5.5 (`claude-haiku-5-5`)

- Provider: Anthropic; developer: Anthropic; category: smallest; availability: current. Provider small model for rapid high-volume extraction and routing.
- Context window: 1,000,000 tokens; max output: 128000; minimum cacheable prefix: 512. Source reports 1M and 128K (normalized decimal tokens). Verify account-level API Models response if limits matter.
- caching: **supported**. Exact cached prefix with cache_control or automatic breakpoint. Write/refresh retention 5 or 60 minutes; minimum 512 tokens. Up to four explicit breakpoints; read lookup limited to 20 preceding blocks. Input, write and read categories are charged separately, not twice.
- cacheWrite: **supported**. Exact cached prefix with cache_control or automatic breakpoint. Write/refresh retention 5 or 60 minutes; minimum 512 tokens. Up to four explicit breakpoints; read lookup limited to 20 preceding blocks. Input, write and read categories are charged separately, not twice.
- batch: **supported**. Message Batches are asynchronous; cache and batch discounts explicitly stack; cache hits best-effort. Match cache_control blocks across requests; longer TTL can help.
- cacheAndBatch: **supported**. Message Batches are asynchronous; cache and batch discounts explicitly stack; cache hits best-effort. Match cache_control blocks across requests; longer TTL can help.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://platform.claude.com/docs/en/about-claude/pricing
- Model documentation: https://platform.claude.com/docs/en/models/overview
- Caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- Batch: https://platform.claude.com/docs/en/build-with-claude/batch-processing
- Verified: 2026-12-21
- Notes: Opus 5.5 is also current. Fable selected above Opus as highest-capability general model, Sonnet as balance; Mythos restricted, omitted. No future prices applied.
- Historical date: 2026-10-07 (Launch standard short-context token rates). https://www.anthropic.com/claude-haiku-5-5
- Additional official sources: https://platform.claude.com/docs/en/models/overview
- Conditions: `{"contextThresholdTokens": 100000, "thresholdOperator": "gt", "appliesTo": "entire_request", "timeDependent": false, "regionalUSOnlyMultiplier": 1.1}`

**Band `short`:** `{"kind": "input_tokens", "operator": "lte", "thresholdTokens": 100000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.1 | published | Published numeric value. |
| standard | output | 0.5 | published | Published numeric value. |
| standard | cachedInput | 0.01 | published | Published numeric value. |
| standard | cacheWrite (5 min) | 0.125 | published | Published numeric value. |
| standard | cacheWrite (60 min) | 0.2 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 0.05 | published | Published numeric value. |
| batch | output | 0.25 | published | Published numeric value. |
| batch | cachedInput | 0.005 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (5 min) | 0.0625 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (60 min) | 0.1 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

**Band `long`:** `{"kind": "input_tokens", "operator": "gt", "thresholdTokens": 100000, "includesCachedAndWrites": true, "appliesTo": "entire_request"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.5 | published | Published numeric value. |
| standard | output | 2.5 | published | Published numeric value. |
| standard | cachedInput | 0.05 | published | Published numeric value. |
| standard | cacheWrite (5 min) | 0.625 | published | Published numeric value. |
| standard | cacheWrite (60 min) | 1 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | input | 0.25 | published | Published numeric value. |
| batch | output | 1.25 | published | Published numeric value. |
| batch | cachedInput | 0.025 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (5 min) | 0.3125 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheWrite (60 min) | 0.5 | derived_from_official_rule | Published Standard rate multiplied by documented batch factor 0.5; cache discounts stack. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |

## Gemini Carbon (`gemini-4-carbon`)

- Provider: Google Gemini; developer: Google Gemini; category: flagship; availability: current. Official strongest reasoning model.
- Context window: 1,048,576 tokens; default synchronous max output: 65,536; minimum cacheable prefix: 4,096. Long decode can use remaining unified context up to 1,048,576. Output pricing includes thinking.
- caching: **supported**. Implicit only, 4,096-token prefix minimum and 95% read discount. The trailing 2,050 tokens are recomputed, and short follow-ups can also reprocess the previous turn’s tail. Best-effort RAM retention up to 24 hours and durable storage up to 12 hours. The snapshot carries no storage or write fees.
- cacheWrite: **not_applicable**. Implicit only, 4096-token prefix minimum, 95% cache discount; RAM retention up to 24 hours best-effort, durable eviction storage up to 12 hours; no storage fee or current write surcharge.
- batch: **supported**. Batch API 50% of standard, asynchronous; input file or inline under 20 MB; official cached-input rate confirms combination. Batch excluded from Jan 12 write change.
- cacheAndBatch: **supported**. Batch API 50% of standard, asynchronous; input file or inline under 20 MB; official cached-input rate confirms combination. Batch excluded from Jan 12 write change.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://aistudio.google.com/docs/models/gemini-4-carbon#pricing
- Model documentation: https://aistudio.google.com/docs/models/gemini-4-carbon
- Caching: https://aistudio.google.com/docs/caching
- Batch: https://aistudio.google.com/docs/batch-api
- Verified: 2026-12-21
- Notes: Gemini Developer API paid global text, not Vertex. Grounding and tool charges excluded.
- Historical date: 2026-12-01 (Current standard input and output rates follow introductory period ending November 30; timezone not specified). https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-carbon-now-available/
- Additional official sources: https://aistudio.google.com/docs/choosing-a-model, https://aistudio.google.com/docs/deprecations
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "longDecodeMaxOutputTokens": 1048576, "implicitCacheRecomputeTokens": 2050, "contextType": "unified", "explicitCacheStorageUsdPerMillionTokenHour": null}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. Separate write price is not charged for implicit caching as of verification; Flash-Lite explicit cache storage is separately charged.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 4 | published | Published numeric value. |
| standard | output | 20 | published | Published numeric value. |
| standard | cachedInput | 0.2 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | Implicit caching only; no storage charge. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Implicit only, 4096-token prefix minimum, 95% cache discount; RAM retention up to 24 hours best-effort, durable eviction storage up to 12 hours; no storage fee or current write surcharge. |
| batch | input | 2 | published | Published numeric value. |
| batch | output | 10 | published | Published numeric value. |
| batch | cachedInput | 0.1 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | Implicit caching only; no storage charge. |
| batch | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Implicit only, 4096-token prefix minimum, 95% cache discount; RAM retention up to 24 hours best-effort, durable eviction storage up to 12 hours; no storage fee or current write surcharge. |

Future change (do not apply on 2026-12-21): `{"effectiveFrom": "2027-01-12", "scope": "Gemini 4 non-batch implicit cache writes", "writeRateMultiplier": 1.25, "defaultMinimumTtlMinutes": 5, "applyToCurrentPrices": false, "batchExcluded": true, "sourceUrl": "https://aistudio.google.com/docs/caching"}`

## Gemini Neon (`gemini-4-neon`)

- Provider: Google Gemini; developer: Google Gemini; category: mid-tier; availability: current. Recommended for faster complex work; priced below Carbon.
- Context window: 1,048,576 tokens; default synchronous max output: 65,536; minimum cacheable prefix: 4,096. Long decode can use remaining unified context up to 1,048,576. Output pricing includes thinking.
- caching: **supported**. Implicit only, 4,096-token prefix minimum and 95% read discount. The trailing 2,050 tokens are recomputed, and short follow-ups can also reprocess the previous turn’s tail. Best-effort RAM retention up to 24 hours and durable storage up to 12 hours. The snapshot carries no storage or write fees.
- cacheWrite: **not_applicable**. Implicit only, 4096-token prefix minimum, 95% cache discount; RAM retention up to 24 hours best-effort, durable eviction storage up to 12 hours; no storage fee or current write surcharge.
- batch: **supported**. Batch API 50% of standard, asynchronous; input file or inline under 20 MB; official cached-input rate confirms combination. Batch excluded from Jan 12 write change.
- cacheAndBatch: **supported**. Batch API 50% of standard, asynchronous; input file or inline under 20 MB; official cached-input rate confirms combination. Batch excluded from Jan 12 write change.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://aistudio.google.com/docs/models/gemini-4-neon#pricing
- Model documentation: https://aistudio.google.com/docs/models/gemini-4-neon
- Caching: https://aistudio.google.com/docs/caching
- Batch: https://aistudio.google.com/docs/batch-api
- Verified: 2026-12-21
- Notes: Gemini Developer API paid global text, not Vertex. Grounding and tool charges excluded.
- Historical date: 2026-11-18 (Launch standard input, output and cache-read rates). https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/
- Additional official sources: https://aistudio.google.com/docs/choosing-a-model, https://aistudio.google.com/docs/deprecations
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "longDecodeMaxOutputTokens": 1048576, "implicitCacheRecomputeTokens": 2050, "contextType": "unified", "explicitCacheStorageUsdPerMillionTokenHour": null}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. Separate write price is not charged for implicit caching as of verification; Flash-Lite explicit cache storage is separately charged.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 3 | published | Published numeric value. |
| standard | output | 15 | published | Published numeric value. |
| standard | cachedInput | 0.15 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | Implicit caching only; no storage charge. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Implicit only, 4096-token prefix minimum, 95% cache discount; RAM retention up to 24 hours best-effort, durable eviction storage up to 12 hours; no storage fee or current write surcharge. |
| batch | input | 1.5 | published | Published numeric value. |
| batch | output | 7.5 | published | Published numeric value. |
| batch | cachedInput | 0.075 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | Implicit caching only; no storage charge. |
| batch | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Implicit only, 4096-token prefix minimum, 95% cache discount; RAM retention up to 24 hours best-effort, durable eviction storage up to 12 hours; no storage fee or current write surcharge. |

Future change (do not apply on 2026-12-21): `{"effectiveFrom": "2027-01-12", "scope": "Gemini 4 non-batch implicit cache writes", "writeRateMultiplier": 1.25, "defaultMinimumTtlMinutes": 5, "applyToCurrentPrices": false, "batchExcluded": true, "sourceUrl": "https://aistudio.google.com/docs/caching"}`

## Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`)

- Provider: Google Gemini; developer: Google Gemini; category: smallest; availability: current. Fastest and lowest-priced model in the current recommended general-purpose lineup.
- Context window: 1,048,576 tokens; max output: 65536; minimum cacheable prefix: null (unknown or not applicable). 1,048,576 input limit and separately 65,536 output limit; not a unified window.
- caching: **supported**. Implicit caching enabled by default; exact shared prefix; no storage fee for implicit cache, no separate current write surcharge. Explicit cache priced $1 per million tokens per hour; model-specific minimum not located in current implicit table.
- cacheWrite: **not_applicable**. Implicit caching enabled by default; exact shared prefix; no storage fee for implicit cache, no separate current write surcharge. Explicit cache priced $1 per million tokens per hour; model-specific minimum not located in current implicit table.
- batch: **supported**. Batch API 50% of standard, asynchronous; input file or inline under 20 MB; official cached-input rate confirms combination. Batch excluded from Jan 12 write change.
- cacheAndBatch: **supported**. Batch API 50% of standard, asynchronous; input file or inline under 20 MB; official cached-input rate confirms combination. Batch excluded from Jan 12 write change.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://aistudio.google.com/docs/models/gemini-3.5-flash-lite#pricing
- Model documentation: https://aistudio.google.com/docs/models/gemini-3.5-flash-lite
- Caching: https://aistudio.google.com/docs/caching
- Batch: https://aistudio.google.com/docs/batch-api
- Verified: 2026-12-21
- Notes: Gemini Developer API paid global text, not Vertex. Free quota may exist for Flash-Lite, not treated as base rate. 3.1 Flash-Lite remains available at lower rate but scheduled shutdown May 7 2027; 2.5 Flash-Lite requires prior usage. Gemini 4 Helium is another recommended intermediate model; Neon selected to cover more capable middle tier. Retired Argon not counted.
- Additional official sources: https://aistudio.google.com/docs/choosing-a-model, https://aistudio.google.com/docs/deprecations
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "defaultMaxOutputTokens": 65536, "contextType": "separate_input_output_limits", "explicitCacheStorageUsdPerMillionTokenHour": 1}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. Separate write price is not charged for implicit caching as of verification; Flash-Lite explicit cache storage is separately charged.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.3 | published | Published numeric value. |
| standard | output | 2.5 | published | Published numeric value. |
| standard | cachedInput | 0.03 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | 1 | published | Explicit cache storage, USD per million tokens per hour; implicit cache has no storage charge. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Implicit caching enabled by default; exact shared prefix; no storage fee for implicit cache, no separate current write surcharge. Explicit cache priced $1 per million tokens per hour; model-specific minimum not located in current implicit table. |
| batch | input | 0.15 | published | Published numeric value. |
| batch | output | 1.25 | published | Published numeric value. |
| batch | cachedInput | 0.015 | published | Published numeric value. |
| batch | cacheStorageUsdPerMillionTokenHour | 1 | published | Explicit cache storage, USD per million tokens per hour; implicit cache has no storage charge. |
| batch | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Implicit caching enabled by default; exact shared prefix; no storage fee for implicit cache, no separate current write surcharge. Explicit cache priced $1 per million tokens per hour; model-specific minimum not located in current implicit table. |

## Mistral Large 4 (`mistral-large-4-0`)

- Provider: Mistral; developer: Mistral; category: flagship; availability: current. GA high-capability Large line.
- Context window: 1,000,000 tokens; max output: null (unverified); minimum cacheable prefix: 64. Context given as 1M or 256K in model card; normalized decimal notation. Separate max output limit is not published in retrieved model card; cannot substitute full context.
- caching: **supported**. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established.
- cacheWrite: **unknown**. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established.
- batch: **supported**. Model card lists Batching. Guide states async 50% discount, uses JSONL, up to 1M requests in a large batch. Batch cached price is unverified.
- cacheAndBatch: **unknown**. Model card lists Batching. Guide states async 50% discount, uses JSONL, up to 1M requests in a large batch. Batch cached price is unverified.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://docs.mistral.ai/inference/pricing
- Model documentation: https://docs.mistral.ai/models/mistral-large-4-0
- Caching: https://docs.mistral.ai/inference/conversations/advanced/prompt-caching
- Batch: https://docs.mistral.ai/inference/batch-processing
- Verified: 2026-12-21
- Notes: Mistral global USD standard; dedicated/custom rates excluded. Earlier Mistral Large 3 not chosen; Mistral 5 Flash and Nano public preview models excluded from GA selection.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "regionalInferencePremium": 0.1, "regionalEligibility": "Where supported"}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.7 | published | Published numeric value. |
| standard | output | 2.1 | published | Published numeric value. |
| standard | cachedInput | 0.07 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific storage price verified. |
| standard | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established. |
| batch | input | 0.35 | derived_from_official_rule | Batch guide explicitly documents 50% discount; model card lists Batching. |
| batch | output | 1.05 | derived_from_official_rule | Batch guide explicitly documents 50% discount; model card lists Batching. |
| batch | cachedInput | null (unknown) | not applicable | Batch plus cache stacking and model-specific batch read price not stated in retrieved docs. |
| batch | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific storage price verified. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established. |

## Mistral Small 4 (`mistral-small-4-0-26-03`)

- Provider: Mistral; developer: Mistral; category: mid-tier; availability: current. GA general-purpose hybrid instruction, coding and reasoning line; Mistral 5 Flash currently preview.
- Context window: 256,000 tokens; max output: null (unverified); minimum cacheable prefix: null (unknown or not applicable). Context given as 1M or 256K in model card; normalized decimal notation. Separate max output limit is not published in retrieved model card; cannot substitute full context.
- caching: **unknown**. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established.
- cacheWrite: **unknown**. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established.
- batch: **supported**. Model card lists Batching. Guide states async 50% discount, uses JSONL, up to 1M requests in a large batch. Batch cached price is unverified.
- cacheAndBatch: **unknown**. Model card lists Batching. Guide states async 50% discount, uses JSONL, up to 1M requests in a large batch. Batch cached price is unverified.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://docs.mistral.ai/inference/pricing
- Model documentation: https://docs.mistral.ai/models/mistral-small-4-0-26-03
- Caching: https://docs.mistral.ai/inference/conversations/advanced/prompt-caching
- Batch: https://docs.mistral.ai/inference/batch-processing
- Verified: 2026-12-21
- Notes: Mistral global USD standard; dedicated/custom rates excluded. Earlier Mistral Large 3 not chosen; Mistral 5 Flash and Nano public preview models excluded from GA selection.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "regionalInferencePremium": 0.1, "regionalEligibility": "Where supported"}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.15 | published | Published numeric value. |
| standard | output | 0.6 | published | Published numeric value. |
| standard | cachedInput | null (unknown) | not applicable | Pricing table has a dash; generic 10% caching guidance does not establish support or a numeric rate for this model. |
| standard | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific storage price verified. |
| standard | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established. |
| batch | input | 0.075 | derived_from_official_rule | Batch guide explicitly documents 50% discount; model card lists Batching. |
| batch | output | 0.3 | derived_from_official_rule | Batch guide explicitly documents 50% discount; model card lists Batching. |
| batch | cachedInput | null (unknown) | not applicable | Batch plus cache stacking and model-specific batch read price not stated in retrieved docs. |
| batch | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific storage price verified. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established. |

## Ministral 3 (3B) (`ministral-3b-2512`)

- Provider: Mistral; developer: Mistral; category: smallest; availability: current. Smallest 3B GA edge-family variant by published parameter count.
- Context window: 256,000 tokens; max output: null (unverified); minimum cacheable prefix: null (unknown or not applicable). Context given as 1M or 256K in model card; normalized decimal notation. Separate max output limit is not published in retrieved model card; cannot substitute full context.
- caching: **unknown**. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established.
- cacheWrite: **unknown**. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established.
- batch: **supported**. Model card lists Batching. Guide states async 50% discount, uses JSONL, up to 1M requests in a large batch. Batch cached price is unverified.
- cacheAndBatch: **unknown**. Model card lists Batching. Guide states async 50% discount, uses JSONL, up to 1M requests in a large batch. Batch cached price is unverified.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://docs.mistral.ai/inference/pricing
- Model documentation: https://docs.mistral.ai/models/ministral-3-3b-25-12
- Caching: https://docs.mistral.ai/inference/conversations/advanced/prompt-caching
- Batch: https://docs.mistral.ai/inference/batch-processing
- Verified: 2026-12-21
- Notes: Mistral global USD standard; dedicated/custom rates excluded. Earlier Mistral Large 3 not chosen; Mistral 5 Flash and Nano public preview models excluded from GA selection.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "regionalInferencePremium": 0.1, "regionalEligibility": "Where supported"}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.1 | published | Published numeric value. |
| standard | output | 0.1 | published | Published numeric value. |
| standard | cachedInput | null (unknown) | not applicable | Pricing table has a dash; generic 10% caching guidance does not establish support or a numeric rate for this model. |
| standard | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific storage price verified. |
| standard | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established. |
| batch | input | 0.05 | derived_from_official_rule | Batch guide explicitly documents 50% discount; model card lists Batching. |
| batch | output | 0.05 | derived_from_official_rule | Batch guide explicitly documents 50% discount; model card lists Batching. |
| batch | cachedInput | null (unknown) | not applicable | Batch plus cache stacking and model-specific batch read price not stated in retrieved docs. |
| batch | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific storage price verified. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Use prompt_cache_key and identical prefix; blocks of 64 tokens; short prompts cannot hit. No published minimum for a model with unconfirmed cache support. No separate write price or TTL established. |

## DeepSeek V4 Pro (`deepseek-v4-pro`)

- Provider: DeepSeek; developer: DeepSeek; category: flagship; availability: current. Current higher-capability Pro offering.
- Context window: 1,000,000 tokens; max output: 384000; minimum cacheable prefix: null (unknown or not applicable). 1M context and maximum 384K output as published; normalized decimal tokens. Thinking and non-thinking are modes of same model.
- caching: **supported**. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed.
- cacheWrite: **not_applicable**. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed.
- batch: **unknown**. No public batch-specific rates or eligibility located in official API pricing/docs; do not assume batch unsupported or apply generic 50% discount.
- cacheAndBatch: **unknown**. No public batch-specific rates or eligibility located in official API pricing/docs; do not assume batch unsupported or apply generic 50% discount.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://api-docs.deepseek.com/quick_start/pricing/
- Model documentation: https://api-docs.deepseek.com/quick_start/pricing/
- Caching: https://api-docs.deepseek.com/guides/kv_cache/
- Batch: not established
- Verified: 2026-12-21
- Notes: Legacy Flash and vision-exp IDs are aliases of the current Flash backend, not distinct models. Prices stayed unchanged at December 14 Flash update. Pro remains available directly even though Together retired its serverless version.
- Historical date: 2026-08-16T16:00:00Z (Introduction of peak/off-peak schedule; not proof of start of all current Pro rates). https://api-docs.deepseek.com/news/news260813/
- Additional official sources: https://api-docs.deepseek.com/updates/
- Conditions: `{"timeDependent": true, "peakTimezone": "UTC", "chineseHolidaysExcluded": true, "contextThresholdTokens": null}`

**Band `peak`:** `{"kind": "time_window", "timezone": "UTC", "weekdays": ["Mon", "Tue", "Wed", "Thu", "Fri"], "peakIntervals": [{"start": "01:00", "end": "04:00"}, {"start": "06:00", "end": "10:00"}], "intervalStartInclusive": true, "intervalEndExclusive": true, "excludeChinesePublicHolidays": true, "match": "peak", "holidayCalendarRequired": true}`. Effective start not separately published. Cache miss is ordinary input; no separate cache write category published. Chinese public holiday dates must be supplied by an authoritative calendar. Boundary convention is implementation assumption.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 1.32 | published | Published numeric value. |
| standard | output | 3.96 | published | Published numeric value. |
| standard | cachedInput | 0.044 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |
| batch | input | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | output | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cachedInput | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |

**Band `off_peak`:** `{"kind": "time_window", "timezone": "UTC", "weekdays": ["Mon", "Tue", "Wed", "Thu", "Fri"], "peakIntervals": [{"start": "01:00", "end": "04:00"}, {"start": "06:00", "end": "10:00"}], "intervalStartInclusive": true, "intervalEndExclusive": true, "excludeChinesePublicHolidays": true, "match": "complement", "holidayCalendarRequired": true}`. Effective start not separately published. Cache miss is ordinary input; no separate cache write category published. Chinese public holiday dates must be supplied by an authoritative calendar. Boundary convention is implementation assumption.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.66 | published | Published numeric value. |
| standard | output | 1.98 | published | Published numeric value. |
| standard | cachedInput | 0.022 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |
| batch | input | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | output | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cachedInput | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |

## DeepSeek V4.1 Flash (`deepseek-flash`)

- Provider: DeepSeek; developer: DeepSeek; category: smallest; availability: current. Flash is explicitly the smallest model of the current architecture. No distinct middle model.
- Context window: 1,000,000 tokens; max output: 384000; minimum cacheable prefix: null (unknown or not applicable). 1M context and maximum 384K output as published; normalized decimal tokens. Thinking and non-thinking are modes of same model.
- caching: **supported**. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed.
- cacheWrite: **not_applicable**. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed.
- batch: **unknown**. No public batch-specific rates or eligibility located in official API pricing/docs; do not assume batch unsupported or apply generic 50% discount.
- cacheAndBatch: **unknown**. No public batch-specific rates or eligibility located in official API pricing/docs; do not assume batch unsupported or apply generic 50% discount.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://api-docs.deepseek.com/quick_start/pricing/
- Model documentation: https://api-docs.deepseek.com/quick_start/pricing/
- Caching: https://api-docs.deepseek.com/guides/kv_cache/
- Batch: not established
- Verified: 2026-12-21
- Notes: Legacy Flash and vision-exp IDs are aliases of the current Flash backend, not distinct models. Prices stayed unchanged at December 14 Flash update. Pro remains available directly even though Together retired its serverless version.
- Historical date: 2026-09-10T04:00:00Z (Flash time-dependent rates updated; Dec 14 model update kept prices unchanged). https://api-docs.deepseek.com/news/news260910/
- Additional official sources: https://api-docs.deepseek.com/updates/
- Conditions: `{"timeDependent": true, "peakTimezone": "UTC", "chineseHolidaysExcluded": true, "contextThresholdTokens": null}`

**Band `peak`:** `{"kind": "time_window", "timezone": "UTC", "weekdays": ["Mon", "Tue", "Wed", "Thu", "Fri"], "peakIntervals": [{"start": "01:00", "end": "04:00"}, {"start": "06:00", "end": "10:00"}], "intervalStartInclusive": true, "intervalEndExclusive": true, "excludeChinesePublicHolidays": true, "match": "peak", "holidayCalendarRequired": true}`. Effective start not separately published. Cache miss is ordinary input; no separate cache write category published. Chinese public holiday dates must be supplied by an authoritative calendar. Boundary convention is implementation assumption.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.3 | published | Published numeric value. |
| standard | output | 1.2 | published | Published numeric value. |
| standard | cachedInput | 0.006 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |
| batch | input | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | output | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cachedInput | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |

**Band `off_peak`:** `{"kind": "time_window", "timezone": "UTC", "weekdays": ["Mon", "Tue", "Wed", "Thu", "Fri"], "peakIntervals": [{"start": "01:00", "end": "04:00"}, {"start": "06:00", "end": "10:00"}], "intervalStartInclusive": true, "intervalEndExclusive": true, "excludeChinesePublicHolidays": true, "match": "complement", "holidayCalendarRequired": true}`. Effective start not separately published. Cache miss is ordinary input; no separate cache write category published. Chinese public holiday dates must be supplied by an authoritative calendar. Boundary convention is implementation assumption.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.15 | published | Published numeric value. |
| standard | output | 0.6 | published | Published numeric value. |
| standard | cachedInput | 0.003 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |
| batch | input | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | output | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cachedInput | null (unknown) | not applicable | No eligible public batch endpoint or rate established for this model. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Automatic disk cache; a persisted exact prefix unit must match. Persistence occurs at request boundaries, common-prefix detection and fixed intervals. Best effort, cleared in hours to days when unused. No model-specific minimum published in current guide. Cache miss standard rate includes processing; separate write charge not listed. |

## GPT OSS 120B (`openai/gpt-oss-120b`)

- Provider: Groq; developer: OpenAI; category: flagship; availability: production. Featured flagship open-weight reasoning model on Groq.
- Context window: 131,072 tokens; max output: 65536; minimum cacheable prefix: null (unknown or not applicable). Catalog states context/completion limits. Llama completion max equal to context does not imply output can use full context with nonempty input.
- caching: **supported**. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified.
- cacheWrite: **not_applicable**. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified.
- batch: **supported**. Batch guide lists this model; 24h to 7d asynchronous JSONL, 50% base rates; cache discount cannot stack.
- cacheAndBatch: **unsupported**. Batch guide lists this model; 24h to 7d asynchronous JSONL, 50% base rates; cache discount cannot stack.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://console.groq.com/docs/models
- Model documentation: https://console.groq.com/docs/model/openai/gpt-oss-120b
- Caching: https://console.groq.com/docs/prompt-caching
- Batch: https://console.groq.com/docs/batch
- Verified: 2026-12-21
- Notes: Hosted inference; benchmark results from creator may not transfer to Groq quantization/harness. Preview can be removed at short notice. Enterprise row must be excluded from numeric comparison until quote verified.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "nonStackingCacheBatch": true, "minimumCacheablePrefixRangeTokens": [128, 1024]}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. No cache surcharge on supported models. No special batch cached rate; use batch input rate across all input tokens.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.33 | published | Published numeric value. |
| standard | output | 0.71 | published | Published numeric value. |
| standard | cachedInput | 0.165 | derived_from_official_rule | Prompt caching guide: 50% of synchronous input on eligible cache hits. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified. |
| batch | input | 0.165 | derived_from_official_rule | Groq batch guide: 50% of synchronous API rate. |
| batch | output | 0.355 | derived_from_official_rule | Groq batch guide: 50% of synchronous API rate. |
| batch | cachedInput | null (unsupported) | not applicable | Groq expressly disallows stacking: any batch input, even a hit, is billed at normal batch input price. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified. |

## Qwen/Qwen3.8-27B (`qwen/qwen3.8-27b`)

- Provider: Groq; developer: Alibaba Qwen; category: mid-tier; availability: preview. Intermediate 27B public-price option by size. Preview and more expensive than GPT OSS, so exclude from production-only rankings.
- Context window: 131,072 tokens; max output: 16384; minimum cacheable prefix: null (unknown or not applicable). Catalog states context/completion limits. Llama completion max equal to context does not imply output can use full context with nonempty input.
- caching: **unsupported**. Not on exhaustive supported-model cache list.
- cacheWrite: **unsupported**. Not on exhaustive supported-model cache list.
- batch: **unsupported**. Preview model not listed in batch chat model table.
- cacheAndBatch: **not_applicable**. Preview model not listed in batch chat model table.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://console.groq.com/docs/models
- Model documentation: https://console.groq.com/docs/model/qwen/qwen3.8-27b
- Caching: https://console.groq.com/docs/prompt-caching
- Batch: https://console.groq.com/docs/batch
- Verified: 2026-12-21
- Notes: Hosted inference; benchmark results from creator may not transfer to Groq quantization/harness. Preview can be removed at short notice. Enterprise row must be excluded from numeric comparison until quote verified.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "nonStackingCacheBatch": true}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. No cache surcharge on supported models. No special batch cached rate; use batch input rate across all input tokens.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.8 | published | Published numeric value. |
| standard | output | 4 | published | Published numeric value. |
| standard | cachedInput | null (unsupported) | not applicable | Not included in Groq exhaustive supported caching list. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (unsupported) | not applicable | No separately verified cache write charge in this mode. Not on exhaustive supported-model cache list. |
| batch | input | null (unsupported) | not applicable | Not listed as supported in chat batch model list. |
| batch | output | null (unsupported) | not applicable | Not listed as supported in chat batch model list. |
| batch | cachedInput | null (not_applicable) | not applicable | Batch not supported. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (unsupported) | not applicable | No separately verified cache write charge in this mode. Not on exhaustive supported-model cache list. |

## GPT OSS 20B (`openai/gpt-oss-20b`)

- Provider: Groq; developer: OpenAI; category: smallest; availability: production. Smallest publicly priced production general text model in supported catalog.
- Context window: 131,072 tokens; max output: 65536; minimum cacheable prefix: null (unknown or not applicable). Catalog states context/completion limits. Llama completion max equal to context does not imply output can use full context with nonempty input.
- caching: **supported**. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified.
- cacheWrite: **not_applicable**. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified.
- batch: **supported**. Batch guide lists this model; 24h to 7d asynchronous JSONL, 50% base rates; cache discount cannot stack.
- cacheAndBatch: **unsupported**. Batch guide lists this model; 24h to 7d asynchronous JSONL, 50% base rates; cache discount cannot stack.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://console.groq.com/docs/models
- Model documentation: https://console.groq.com/docs/model/openai/gpt-oss-20b
- Caching: https://console.groq.com/docs/prompt-caching
- Batch: https://console.groq.com/docs/batch
- Verified: 2026-12-21
- Notes: Hosted inference; benchmark results from creator may not transfer to Groq quantization/harness. Preview can be removed at short notice. Enterprise row must be excluded from numeric comparison until quote verified.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "nonStackingCacheBatch": true, "minimumCacheablePrefixRangeTokens": [128, 1024]}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. No cache surcharge on supported models. No special batch cached rate; use batch input rate across all input tokens.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.17 | published | Published numeric value. |
| standard | output | 0.36 | published | Published numeric value. |
| standard | cachedInput | 0.085 | derived_from_official_rule | Prompt caching guide: 50% of synchronous input on eligible cache hits. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified. |
| batch | input | 0.085 | derived_from_official_rule | Groq batch guide: 50% of synchronous API rate. |
| batch | output | 0.18 | derived_from_official_rule | Groq batch guide: 50% of synchronous API rate. |
| batch | cachedInput | null (unsupported) | not applicable | Groq expressly disallows stacking: any batch input, even a hit, is billed at normal batch input price. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (not_applicable) | not applicable | No separately verified cache write charge in this mode. Automatic exact-prefix matching, no additional fee, expires after two hours of inactivity; provider reports model-dependent minimum 128–1024 tokens, but exact threshold for selected model not verified. |

## Llama 3.1 8B (`llama-3.1-8b-instant`)

- Provider: Groq; developer: Meta; category: smallest; availability: enterprise_contact_sales. Actual smaller 8B production model available only to enterprise; supplementary, not public cost candidate.
- Context window: 131,072 tokens; max output: 131072; minimum cacheable prefix: null (unknown or not applicable). Catalog states context/completion limits. Llama completion max equal to context does not imply output can use full context with nonempty input.
- caching: **unsupported**. Not on exhaustive supported-model cache list.
- cacheWrite: **unsupported**. Not on exhaustive supported-model cache list.
- batch: **supported**. Batch guide lists this model; 24h to 7d asynchronous JSONL, 50% base rates; cache discount cannot stack.
- cacheAndBatch: **unsupported**. Batch guide lists this model; 24h to 7d asynchronous JSONL, 50% base rates; cache discount cannot stack.
- Pricing effective date: not established. No single start date for every current rate was established; verified snapshot applies on 2026-12-21.
- Pricing: https://console.groq.com/docs/models
- Model documentation: https://console.groq.com/docs/model/llama-3.1-8b-instant
- Caching: https://console.groq.com/docs/prompt-caching
- Batch: https://console.groq.com/docs/batch
- Verified: 2026-12-21
- Notes: Hosted inference; benchmark results from creator may not transfer to Groq quantization/harness. Preview can be removed at short notice. Enterprise row must be excluded from numeric comparison until quote verified.
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "nonStackingCacheBatch": true}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. No cache surcharge on supported models. No special batch cached rate; use batch input rate across all input tokens.

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | null (unknown) | not applicable | Enterprise Contact Sales; public input rate unavailable. |
| standard | output | null (unknown) | not applicable | Enterprise Contact Sales; public output rate unavailable. |
| standard | cachedInput | null (unsupported) | not applicable | Not included in Groq exhaustive supported caching list. |
| standard | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| standard | cacheWriteUnspecifiedRate | null (unsupported) | not applicable | No separately verified cache write charge in this mode. Not on exhaustive supported-model cache list. |
| batch | input | null (unknown) | not applicable | Supported batch model, but enterprise base price is not public. |
| batch | output | null (unknown) | not applicable | Supported batch model, but enterprise base price is not public. |
| batch | cachedInput | null (unsupported) | not applicable | Groq expressly disallows stacking: any batch input, even a hit, is billed at normal batch input price. |
| batch | cacheStorageUsdPerMillionTokenHour | null (not_applicable) | not applicable | No separate storage fee in this pricing mode, or caching is unavailable. |
| batch | cacheWriteUnspecifiedRate | null (unsupported) | not applicable | No separately verified cache write charge in this mode. Not on exhaustive supported-model cache list. |

## Kimi K3.1 Pro (`moonshotai/Kimi-K3.1-Pro`)

- Provider: Together AI; developer: Moonshot AI; category: flagship; availability: current. Highest performing open-weights release in Dec 18 Artificial Analysis snapshot; available serverless.
- Context window: 1,048,576 tokens; max output: null (unverified); minimum cacheable prefix: null (unknown or not applicable). Hosting catalog specifies context but no separate output cap; creator limits cannot be assumed to equal hosting limits.
- caching: **supported**. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules.
- cacheWrite: **unknown**. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules.
- batch: **unknown**. Batch supports most serverless text models. Only selected audio models are discounted in current guide; unlisted models use standard rates. Model-level execution and cache behavior not live-tested. 24h window, up to 50k requests, one model per job.
- cacheAndBatch: **unknown**. Batch supports most serverless text models. Only selected audio models are discounted in current guide; unlisted models use standard rates. Model-level execution and cache behavior not live-tested. 24h window, up to 50k requests, one model per job.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://docs.together.ai/docs/serverless/models
- Model documentation: https://www.together.ai/models/kimi-k3-1-pro
- Caching: https://docs.together.ai/docs/serverless/models
- Batch: https://docs.together.ai/docs/inference/batch/overview
- Verified: 2026-12-21
- Notes: Serverless model ID is case-sensitive. Quantization in catalog: Kimi NVFP4, DeepSeek FP4, Qwen FP8. Standard and batch text list prices only; model-specific batch compatibility not API-tested.
- Historical date: 2026-11-05 (Serverless launch standard token rates). https://docs.together.ai/docs/changelog
- Additional official sources: https://www.together.ai/pricing, https://docs.together.ai/docs/serverless/models, https://docs.together.ai/docs/changelog
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "conditionalBatchPricing": {"eligibilityVerified": false, "inputUsdPerMillion": 2, "outputUsdPerMillion": 10, "rule": "Official batch documentation: eligible models outside the selected discount list use standard rates. Do not activate until eligibility confirmed."}, "regionalUSOnlyMultiplier": 1.25, "regionalEligibility": "See catalog US-only table; do not infer eligibility for other models."}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 2 | published | Published numeric value. |
| standard | output | 10 | published | Published numeric value. |
| standard | cachedInput | 0.2 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific cache storage rate confirmed. |
| standard | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules. |
| batch | input | null (unknown) | not applicable | Model-specific batch eligibility not verified. Conditional rule: standard input rate if eligible. |
| batch | output | null (unknown) | not applicable | Model-specific batch eligibility not verified. Conditional rule: standard output rate if eligible. |
| batch | cachedInput | null (unknown) | not applicable | Batch documentation does not resolve whether discounted cached reads work in batch. |
| batch | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific cache storage rate confirmed. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules. |

## DeepSeek V4.1 Flash 1214 (`deepseek-ai/DeepSeek-V4.1-Flash-1214`)

- Provider: Together AI; developer: DeepSeek; category: mid-tier; availability: current. Lower-cost general agent model, intermediate choice in this hosted portfolio.
- Context window: 1,000,000 tokens; max output: null (unverified); minimum cacheable prefix: null (unknown or not applicable). Hosting catalog specifies context but no separate output cap; creator limits cannot be assumed to equal hosting limits.
- caching: **supported**. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules.
- cacheWrite: **unknown**. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules.
- batch: **unknown**. Batch supports most serverless text models. Only selected audio models are discounted in current guide; unlisted models use standard rates. Model-level execution and cache behavior not live-tested. 24h window, up to 50k requests, one model per job.
- cacheAndBatch: **unknown**. Batch supports most serverless text models. Only selected audio models are discounted in current guide; unlisted models use standard rates. Model-level execution and cache behavior not live-tested. 24h window, up to 50k requests, one model per job.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://docs.together.ai/docs/serverless/models
- Model documentation: https://www.together.ai/models/deepseek-v4-1-flash-1214
- Caching: https://docs.together.ai/docs/serverless/models
- Batch: https://docs.together.ai/docs/inference/batch/overview
- Verified: 2026-12-21
- Notes: Serverless model ID is case-sensitive. Quantization in catalog: Kimi NVFP4, DeepSeek FP4, Qwen FP8. Standard and batch text list prices only; model-specific batch compatibility not API-tested.
- Historical date: 2026-12-15 (Serverless launch standard token rates). https://docs.together.ai/docs/changelog
- Additional official sources: https://www.together.ai/pricing, https://docs.together.ai/docs/serverless/models, https://docs.together.ai/docs/changelog
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "conditionalBatchPricing": {"eligibilityVerified": false, "inputUsdPerMillion": 0.24, "outputUsdPerMillion": 0.96, "rule": "Official batch documentation: eligible models outside the selected discount list use standard rates. Do not activate until eligibility confirmed."}, "regionalUSOnlyMultiplier": 1.25, "regionalEligibility": "See catalog US-only table; do not infer eligibility for other models."}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.24 | published | Published numeric value. |
| standard | output | 0.96 | published | Published numeric value. |
| standard | cachedInput | 0.0048 | published | Published numeric value. |
| standard | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific cache storage rate confirmed. |
| standard | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules. |
| batch | input | null (unknown) | not applicable | Model-specific batch eligibility not verified. Conditional rule: standard input rate if eligible. |
| batch | output | null (unknown) | not applicable | Model-specific batch eligibility not verified. Conditional rule: standard output rate if eligible. |
| batch | cachedInput | null (unknown) | not applicable | Batch documentation does not resolve whether discounted cached reads work in batch. |
| batch | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific cache storage rate confirmed. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules. |

## Qwen3.5 9B (`Qwen/Qwen3.5-9B`)

- Provider: Together AI; developer: Alibaba Qwen; category: smallest; availability: current. Smallest practical general text option among the selected current publicly priced serverless models; 9B parameters.
- Context window: 262,144 tokens; max output: null (unverified); minimum cacheable prefix: null (unknown or not applicable). Hosting catalog specifies context but no separate output cap; creator limits cannot be assumed to equal hosting limits.
- caching: **unknown**. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules.
- cacheWrite: **unknown**. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules.
- batch: **unknown**. Batch supports most serverless text models. Only selected audio models are discounted in current guide; unlisted models use standard rates. Model-level execution and cache behavior not live-tested. 24h window, up to 50k requests, one model per job.
- cacheAndBatch: **unknown**. Batch supports most serverless text models. Only selected audio models are discounted in current guide; unlisted models use standard rates. Model-level execution and cache behavior not live-tested. 24h window, up to 50k requests, one model per job.
- Pricing effective date: not established. Scope-specific published dates recorded below; no single rate-wide effective date established.
- Pricing: https://docs.together.ai/docs/serverless/models
- Model documentation: https://www.together.ai/models/qwen3-5-9b
- Caching: https://docs.together.ai/docs/serverless/models
- Batch: https://docs.together.ai/docs/inference/batch/overview
- Verified: 2026-12-21
- Notes: Serverless model ID is case-sensitive. Quantization in catalog: Kimi NVFP4, DeepSeek FP4, Qwen FP8. Standard and batch text list prices only; model-specific batch compatibility not API-tested.
- Historical date: 2026-05-29 (Current standard token rates effective). https://docs.together.ai/docs/changelog
- Additional official sources: https://www.together.ai/pricing, https://docs.together.ai/docs/serverless/models, https://docs.together.ai/docs/changelog
- Conditions: `{"contextThresholdTokens": null, "timeDependent": false, "conditionalBatchPricing": {"eligibilityVerified": false, "inputUsdPerMillion": 0.17, "outputUsdPerMillion": 0.25, "rule": "Official batch documentation: eligible models outside the selected discount list use standard rates. Do not activate until eligibility confirmed."}, "regionalUSOnlyMultiplier": null, "regionalEligibility": "See catalog US-only table; do not infer eligibility for other models."}`

**Band `base`:** `{"kind": "unconditional"}`. Effective start not separately published. 

| Mode | Rate field | USD / 1M (storage per hour) | Origin | Explanation |
| --- | --- | --- | --- | --- |
| standard | input | 0.17 | published | Published numeric value. |
| standard | output | 0.25 | published | Published numeric value. |
| standard | cachedInput | null (unknown) | not applicable | Catalog uses dash for this model; no cached token rate or explicit support confirmed. |
| standard | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific cache storage rate confirmed. |
| standard | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules. |
| batch | input | null (unknown) | not applicable | Model-specific batch eligibility not verified. Conditional rule: standard input rate if eligible. |
| batch | output | null (unknown) | not applicable | Model-specific batch eligibility not verified. Conditional rule: standard output rate if eligible. |
| batch | cachedInput | null (unknown) | not applicable | Batch documentation does not resolve whether discounted cached reads work in batch. |
| batch | cacheStorageUsdPerMillionTokenHour | null (unknown) | not applicable | No model-specific cache storage rate confirmed. |
| batch | cacheWriteUnspecifiedRate | null (unknown) | not applicable | No separately verified cache write charge in this mode. Serverless catalog lists cached read price where available. Cache prefix threshold, write price, TTL and stackability not confirmed from public serverless docs. Do not apply dedicated endpoint cache rules. |

## Research gaps and exclusions

| Provider | Unresolved issue / decision |
| --- | --- |
| OpenAI | Pricing effective date for every current rate not independently established; active prices verified today. Additional Fast, Flex, background, residency, FedRAMP and alpha private processing are separate modes, not default rates. |
| Anthropic | Fable, Sonnet, Haiku chosen; Opus also current. Haiku uses whole-request long band. All cache write/read batch prices derived from documented stacking rule, not estimated. |
| Google Gemini | Flash-Lite 3.5 model-specific implicit/explicit minimum not found; old 3.1 is cheaper and still callable until scheduled shutdown May 7 2027 but not recommended. 2.5 Flash-Lite is access-restricted. Gemini 4 change Jan 12 2027 excluded. Separate storage charge retained for Flash-Lite. |
| Mistral | Small 4 and Ministral 3B cache price dashes conflict with broad cache guidance; status unknown rather than 0 or an inferred 10%. Batch cache stacking, separate write prices, TTLs and max output limits not verified. Mistral 5 preview excluded. |
| DeepSeek | Only two current distinct models, middle tier unavailable. Legacy aliases map to Flash. Batch availability and rate unverified; peak/off-peak Chinese public holiday schedule requires external official calendar. Token limit shorthand normalized; exact binary interpretation not established. |
| Groq | Only two publicly priced production general text models after Llama becomes enterprise-priced. Qwen 27B public price is preview; enterprise 8B supplementary, no public price. Provider reports a model-dependent cache floor of 128–1024 tokens, but exact selected model floor not verified; batch caching discount never stacks. No authentication/API availability test. |
| Together AI | Supplementary seventh provider. Serverless catalog lists context but no separate output cap. Minimum prefix, cache writes, TTL and batch cached read pricing not verified. Batch eligibility is stated generally, not verified per selected model; numeric active batch prices remain null. Conditional fallback standard rates are preserved separately; listed selected discount models are audio only. Hosted DeepSeek differs in pricing from direct API. |
| All | Public documentation snapshot, not a live authenticated request or invoice. Taxes, negotiated contracts, tool fees, multimedia rates, quotas, retry fees and non-standard service tiers are outside default token rates. A null numeric value blocks affected calculation; never coerce to zero. Category assignment uses active recommended portfolio and access, not undocumented parameter counts. |

## Implementation interpretation

1. Resolve model by provider plus exact API ID; never merge hosted prices with a developer’s direct API rates. Preserve case.
2. Select band from total input tokens (including reads and writes) and, for DeepSeek, UTC time plus China holiday calendar. Whole-request bands apply to every input/output category, not just excess tokens. Do not assume all providers use the same definition of 1M context.
3. Separate disjoint fresh input, read, cache-write and output token counts. For OpenAI and Anthropic charge write tokens at the write rate, not base input plus write rate. For implicit caches without surcharge, first request uses ordinary input. For Google explicit caching storage, charge stored token count × duration × storage rate independently of read rate.
4. Batch is a service mode, not a universal discount. Where an officially derived rate exists its provenance is explicit. Groq charges all batch input at batch input rate irrespective of cache state. Unknown stackability is a blocked estimate, not a zero.
5. If a needed rate is null, show unavailable / quote required / unsupported as appropriate. Do not coerce null to 0. A missing context or output cap should trigger validation warning, not be replaced with the other limit. Future changes are not active on verification date.
6. Use measured token counts where possible; different tokenizers produce different counts for the same text. This dataset does not cover taxes, throughput contracts, tools, media, or negotiated pricing.
