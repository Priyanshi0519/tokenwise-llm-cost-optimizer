# AI intake security

## Scope and trust

The manual calculator, worker, catalogue and deterministic engines run independently of AI intake. They need no network authorization. The only live path is `POST /api/ai-intake` through the server-only composition in `src/ai-intake/live.ts`. Browser code sees a boolean and the existing draft/error contract. It replaces a draft only after a successful validated response and any required user confirmation.

The owner intends to spend **$0**. Keep Groq and Upstash on free plans. The $5 ceiling measures conservative, synchronous list-price-equivalent usage. It cannot guarantee a zero invoice, prevent unrelated use of a key or organization, or detect provider policy changes. Use a dedicated key, isolate the organization allowance where possible and recheck all assumptions before enabling. No retry, automatic upgrade or fallback provider is configured.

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
| `AI_GLOBAL_DAILY_REQUEST_LIMIT` | Application ceiling of 100 by default. Lower to the organization's available free RPD or below. Maximum 100 bounds the ledger scan. |
| `AI_GLOBAL_REQUESTS_PER_MINUTE` | Required positive integer at or below available RPM, maximum 100. |
| `AI_GLOBAL_TOKENS_PER_MINUTE`, `AI_GLOBAL_TOKENS_PER_DAY` | Required positive integers at or below available TPM and TPD. |
| `AI_GLOBAL_INPUT_TOKENS_PER_MINUTE`, `AI_GLOBAL_OUTPUT_TOKENS_PER_MINUTE` | Set each applicable separate ITPM or OTPM limit. Leave absent only if the organization has no such constraint. Token settings have an implementation maximum of one billion. |
| `VERCEL`, `VERCEL_ENV` | Platform-provided `1` and `production` on direct Vercel production ingress. Never simulate these on untrusted hosts. |

[Groq's summary](https://console.groq.com/docs/rate-limits) listed 10 RPM, 100 RPD, 8,000 TPM and 200,000 TPD for this model on 2026-12-22. These are **not verified account limits**. Confirm the free plan and every dimension at [Limits](https://console.groq.com/settings/limits), including the TPM hover breakdown. Subtract other usage and leave headroom. The service cannot read account limits from these credentials without making provider calls. A missing mandatory value, malformed value or unsupported deployment closes the guard. A valid but insufficient quota denies the reservation. The published TPM cannot fit even one request under this bound. Keep intake off in that case. Never use the synthetic test quotas for a real account.

## Request path

1. Validate the flag and Groq settings. Load validated guard settings and compare the catalogue against pinned standard prices, model, context and completion settings.
2. Accept a single `x-vercel-forwarded-for` address only with the production markers above. [Vercel documents its forwarding behavior](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for). Ignore ordinary forwarding headers, user IDs and request fields. Reject missing, invalid, scoped and multi-address identities. Normalize IPv6 and IPv4-mapped IPv6 and store only HMAC-SHA256 keys. Development outside Vercel shares one bucket regardless of headers. Preview and other production hosts fail closed. Shared networks or upstream proxies may share a bucket. Distributed clients and rotating IPs can bypass per-IP limits, so global controls still apply.
3. One Lua operation uses Redis `TIME` to check a fixed UTC minute and update the per-client counter with a 60-second TTL. The window number prevents stale counts at a boundary. Adjacent minutes permit a burst of up to twice the limit. Malformed POST attempts count before reading the body. Denials return HTTP 429 with rounded-up `Retry-After` seconds.
4. Enforce JSON content type, 25,000 streamed bytes and the strict 4,000-code-unit description contract. No global charge applies to a rejection here. The fixed provider format in [PROMPTS.md](PROMPTS.md) has a model-wide reservation independent of message length. The adapter serializes it only after admission.
5. Reserve quota and budget together. Only a fresh success matching the server UUID, tokens and cost permits one provider call. The adapter uses the existing 15-second timeout and request cancellation, rejects redirects and never retries. Validate usage even for invalid structured output. Then apply extraction, evidence and provenance checks before returning an editable draft.

## Pricing and token ceiling

Checked 2026-12-22 against [Groq's model table](https://console.groq.com/docs/models), [chat API](https://console.groq.com/docs/api-reference) and [reasoning guide](https://console.groq.com/docs/reasoning). The validated `groq:openai/gpt-oss-20b` catalogue entry agrees with the standard input rate of $0.17 and output rate of $0.36 per million tokens. No cache, batch or contract discounts apply to this accounting. Reverify before changing the model, pricing, reasoner settings or schema.

Groq constrains the combined input and generated sequence to 131,072 tokens. This covers the system prompt, escaped description, schema, message framing, overhead and completion. We use that entire context for combined quotas. Reasoning forms part of generated output even with `include_reasoning: false`. The adapter caps all generation at 6,144 tokens. For separate minute limits reserve up to 131,072 input and 6,144 output independently for each request throughout the minute. This overestimates typical traffic and sacrifices capacity to avoid assuming a tokenizer or an average.

Output costs more, so the highest cost under both constraints occurs with 6,144 generated tokens and 124,928 input tokens. The integer rates are 170 and 360 nanodollars per token. One USD is 1,000,000 microdollars.

```text
ceil((124928 × 170 + 6144 × 360) / 1000) = 23450 microdollars = $0.023450
```

The configured ceiling and the Lua check both enforce at most 5,000,000 microdollars. All accounting uses safe integers, rounding upward once per request. The default 100-request ceiling alone limits 100 worst-case holds to $2.345. Lower budgets and token quotas can bind earlier.

## Redis and lifecycle

The bounded [Upstash REST](https://upstash.com/docs/redis/features/restapi) adapter sends one JSON POST per [EVAL](https://upstash.com/docs/redis/sdks/ts/commands/scripts/eval), with a 2.5-second timeout, no retries, no redirects and a 4 KiB response bound. No in-process fallback exists. All keys share the `{ai-intake}` hash tag. Never point different instances at independent databases. The deployment must preserve atomic writer execution, trusted Redis time and durable, non-evicted state. [Upstash documents asynchronous replication](https://upstash.com/docs/redis/features/consistency). State loss, a stale failover, clock corruption or external key mutation can invalidate the guarantee.

The admission script checks a persistent halt flag and rejects duplicate reservation IDs. It sums the bounded ledger on the writer, tests rolling 60-second and 24-hour request and token limits and allows only `accounted + proposed <= budget`. One hash field per UUID contains admission time, last accounting time, state, tokens and integer cost. One write records all charges together. No separate read-modify-write counters can diverge. A failed check creates no charge. Unknown or lost admission replies never lead to dispatch or replay.

Budget days run from 00:00 UTC to the next 00:00 UTC. Admission charges the full maximum immediately. A previous day's unresolved or retained charge also counts for 24 hours from its last update. A call settled after midnight counts in the new day as well. Calls settled before midnight release that day's budget at rollover. Rolling quota windows use the latest accounting timestamp, extending coverage through normal settlement. Request slots remain counted even for cancellations. Separate split-token limits continue reserving the maximum per counted request. A quota retry time indicates the next expiry, which may free only part of the required capacity.

| Transition or failure | Result |
| --- | --- |
| `reserved` | Treat as potentially dispatched immediately. Loss of the reply, a crash or an unknown dispatch outcome leaves the full charge. |
| `cancelled_before_dispatch` | Only an observed abort before invoking the provider permits zero tokens and zero cost. |
| `reconciled` | Replace the maximum with validated usage in one operation. Prompt must be positive for this nonempty request. Completion and optional total and reasoning counts must be nonnegative safe integers. Total must equal the sum if present. Reasoning must fit within completion and is counted once. Invalid output still incurs usage. |
| `retained` | Missing or inconsistent usage, 401/403, provider 429, 5xx, network failure, timeout or ambiguous dispatch keeps the maximum. Successful extraction without usage can still return a draft. |
| Redis settlement failure | Return sanitized 503. A failed write leaves the hold intact. A lost acknowledgment can also mean a valid settlement already committed. Never retry Groq or issue a compensating refund. |
| Bound violation | Keep the full hold, record allowlisted numerical evidence and set a persistent halt flag in Redis. Return 503. The assumption needs correction before resuming. |

Only a reserved row can settle. Repeating a settlement cannot refund twice. A missing record fails closed. The next admission prunes records at least 48 hours old, after all active windows. The hash expires after 72 hours without writes. Cleanup never releases an active charge. The single incident key has no automatic expiry.

## Recovery and limitations

Check sanitized server events for admission, denial, timeout, retention, reconciliation and invariant violations. They exclude credentials, raw addresses, prompts and provider bodies. Disable intake immediately on a bound violation, uncertain Redis durability or suspected price drift. If Redis cannot persist an incident, the server error log is the remaining evidence and a distributed halt cannot be guaranteed after recovery. Inspect the incident privately, correct the assumptions and account for any excess. Keep intake disabled through the affected windows or restore verified accounting before an operator clears the halt flag. Never flush active limits to restore availability.

Provider limits, pricing, service plans, time windows and reasoning accounting can change. A timeout cannot guarantee provider cancellation. No application can recover an unseen response after a crash. Abuse can consume the free Redis operation allowance even when ingress blocks extraction. A Redis outage or exhausted allowance disables AI while manual editing and calculation remain available.
