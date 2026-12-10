# Models, cost and usage limits

> Language: English.

中文摘要：文字和图片都用 DeepSeek 官方 API 的 `deepseek-flash`（不再走阿里云百炼，ADR 0052），thinking 关闭。每个学生每天 15 条、每周 50 条消息；全站每月花费到上限就停。用完额度可以在小红书群里领重置卡。

**Status:** DashScope setup on the host; the DeepSeek switch is in code, not yet on the host.

## What the student sees

A message beyond the limit is saved but not processed; the reply gives the limit, the reset time and 「想马上继续用，可以在小红书群里领一张重置卡」. Tasks, calendar and notifications keep working: they call no model.

## Models

| Use | Model (default) | Setting |
| --- | --- | --- |
| Text, tool calls, documents | `deepseek-flash` | `MODEL_NAME` |
| Images and scanned PDF pages | `deepseek-flash` | `MODEL_VISION_NAME` |
| Web search | DeepSeek Search | `WEB_SEARCH_BASE_URL` |

- Provider: DeepSeek's API (`https://api.deepseek.com`), OpenAI format (`MODEL_BASE_URL`). Thinking off: on DeepSeek the client adds `{"thinking":{"type":"disabled"}}` unless `MODEL_EXTRA_BODY` sets `thinking`, because with tools and thinking on DeepSeek answers 400 unless earlier `reasoning_content` is sent back ([ADR 0052](../../decisions/0052-models-direct-from-deepseek.md)).
- Price (peak, cache miss, per 1M tokens): $0.30 in, $1.20 out; half off-peak (outside weekdays 09:00 to 12:00 and 14:00 to 18:00 Beijing); cache hits $0.006.
- **Testing:** agents never call the real model with the owner's key to test code; `replay:*` runs only on the owner's word.
- Timeout 30 s (documents 120 s); output 2,500 tokens (documents 3,000). 800 cut off a five-item reply (2026-11-16).
- **Choosing `-1017` on DashScope (2026-11-16, the same Flash model as today):** on the chat regression set it scored 8, 7 and 9 of 9 in three runs, like the old model (9, 7, 8, 9), and was the fastest (about 6.3 s per case). `qwen3.8-max-0902` scored 8 and 8, failing the same case twice (needless questions), 7.9 s per case. `glm-5.3` was not tried (its quota ends 2026-11-23).

## Limits

| Limit | Value | Setting |
| --- | --- | --- |
| Messages per student per day (reset 00:00 Asia/Shanghai) | 15 | `LLM_DAILY_LIMIT` |
| Messages per student per week (reset Monday 00:00) | 50 | `LLM_WEEKLY_LIMIT` |
| Web searches per student per day | 10 | `WEB_SEARCH_DAILY_LIMIT` |
| Monthly budget for everyone | ¥300 on the host (code default ¥3,000) | `LLM_MONTHLY_BUDGET_FEN` |
| Images per message | 4 | — |

- **A message counts once**, at its first model call; retries and the extra calls of search and documents do not count again.
- **Reset card:** `pnpm admin reset-card <login>` restarts both counters for one student ([ADR 0030](../../decisions/0030-reset-cards-and-contact-line.md)).
- **Budget breaker:** when the month's estimated cost reaches the budget, new model calls stop for everyone.

## Metering and cost

- Every model call writes an `llm_usage` row: model, tokens in and out, images, estimated cost in fen. No message text. Rows stay when an account is deleted (without the account), so deleting cannot lower the month's spend.
- Price settings: `MODEL_PRICE_INPUT_FEN_PER_MTOK` (220), `MODEL_PRICE_OUTPUT_FEN_PER_MTOK` (860), `WEB_SEARCH_COST_FEN` (0.55). The estimate ignores cache hits and off-peak prices, so it reads high.
- Measured sizes (N09): about 650 tokens for a text message, 1,200 for one screenshot, 2,500 for a 2-page scanned PDF. Cost per message: about ¥0.001 to ¥0.006.

## Where the code is

| Part | File |
| --- | --- |
| Model client (tools, JSON mode, images) | `app/server/src/platform/llm.ts` |
| Counters, reset card, budget breaker | `app/server/src/platform/usage.ts`, `llm-budget.ts` |
| Settings and defaults | `app/server/src/platform/config.ts` |
| Usage per account | `pnpm admin usage`, `pnpm admin stats` |

## Open questions

- Token-based limits with a percentage bar ([ADR 0022](../../decisions/0022-token-based-usage-limits.md)) are accepted but not built; values not set.
- `deepseek-flash` has not yet run the regression set or read a real screenshot on DeepSeek's API; waits for the owner's go.

## Change log

- 2026-12-10 · Provider DashScope → DeepSeek's API; images on `deepseek-flash` instead of `qwen3.8-omni-flash`; thinking forced off in the client; prices 220 / 860 · owner: Bailian's free quota runs out fast ([ADR 0052](../../decisions/0052-models-direct-from-deepseek.md)).
