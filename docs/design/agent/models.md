# Models, cost and usage limits

> Language: English.

中文摘要：文字用 DeepSeek Flash（2026-11-16 起是 `-1017` 版，原版额度用完），图片用 Qwen Omni，都走阿里云百炼。每个学生每天 15 条、每周 50 条消息；全站每月花费到上限就停。用完额度可以在小红书群里领重置卡。

**Status:** on the host.

## What the student sees

A message beyond the limit is saved but not processed; the reply gives the limit, the reset time and 「想马上继续用，可以在小红书群里领一张重置卡」. Tasks, calendar and notifications keep working: they call no model.

## Models

| Use | Model (default) | Setting |
| --- | --- | --- |
| Text, tool calls, documents | `deepseek-v4.1-flash-1017` (from 2026-11-16; before, `deepseek-v4.1-flash`, whose free quota ran out) | `MODEL_NAME` |
| Images and scanned PDF pages | `qwen3.8-omni-flash` | `MODEL_VISION_NAME` |
| Web search | DeepSeek Search | `WEB_SEARCH_BASE_URL` |

- Provider: DashScope (阿里云百炼), OpenAI-compatible API (`MODEL_BASE_URL`). Thinking off.
- Timeout 30 s (documents 120 s); output 2,500 tokens (documents 3,000). 800 cut off a five-item reply (2026-11-16).
- **Choosing `-1017` (2026-11-16):** on the chat regression set it scored 8, 7 and 9 of 9 in three runs, like the old model (9, 7, 8, 9), and was the fastest (about 6.3 s per case). `qwen3.8-max-0902` scored 8 and 8, failing the same case twice (needless questions), 7.9 s per case. `glm-5.3` was not tried (its quota ends 2026-11-23).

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
- Price settings: `MODEL_PRICE_INPUT_FEN_PER_MTOK` (600), `MODEL_PRICE_OUTPUT_FEN_PER_MTOK` (2000), `WEB_SEARCH_COST_FEN` (0.55).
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
