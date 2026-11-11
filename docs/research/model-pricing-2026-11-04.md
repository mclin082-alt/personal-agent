# Model pricing for the pilot (DeepSeek Flash) · 2026-11-04

> Language: English.

Question: what does one student message cost with the model chosen in N09 (`deepseek-v4.1-flash` for text, `qwen3.8-omni-flash` for images)? Used by [architecture §15](../design/stage1-architecture.md#15-cost-model-and-usage-limits) and [ADR 0014](../decisions/0014-model-usage-limits.md).

## Evidence boundary

| Fact | Source | Status |
| --- | --- | --- |
| DeepSeek's own API price list (below) | The owner pasted the text of DeepSeek's "Models & Pricing" page into the chat on 2026-11-04. The agent could not open `api-docs.deepseek.com` (host not allowed in its network) | Pasted by the owner, not independently fetched |
| The price we actually pay | Alibaba Bailian (DashScope) console for `deepseek-v4.1-flash` and `qwen3.8-omni-flash` | **Not seen.** We call DeepSeek through Bailian, so DeepSeek's own price may not apply |
| Price of `qwen3.8-omni-flash` | — | **Unknown**; estimated below |
| Tokens per call | N09 eval result files (owner's Codespace), total of input plus output | Measured totals; the split is estimated |
| USD to CNY | — | **Assumed ¥7.2 per US$1**; replace with the real rate |

## DeepSeek's own price list (as pasted)

Per 1M tokens, USD. Model `deepseek-flash` (version DeepSeek-V4.1-Flash-1017), base URL `https://api.deepseek.com`. The page lists JSON output and vision as supported for Flash; Pro has no vision.

| | Off-peak | Peak |
| --- | --- | --- |
| Input, cache hit | $0.003 | $0.006 |
| Input, cache miss | $0.15 | $0.30 |
| Output | $0.60 | $1.20 |

Peak hours are 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday, except Chinese public holidays (the page's wording); everything else is off-peak. In Beijing time that is 09:00–12:00 and 14:00–18:00 on weekdays. Fees come from the topped-up or granted balance, granted first. The page says prices can change.

The page also says: thinking mode is **on by default**, with the way to switch it in a separate "Thinking Mode" guide that the agent has not read. N09's `enable_thinking:false` was verified on Bailian only, not on DeepSeek's own endpoint.

## Estimate

Assumptions: ¥7.2 per US$1; every input token billed at cache miss (the fixed prompt would partly hit the cache, so this is conservative); output about 130 tokens for a JSON reply (estimated); input is the measured total minus that. Peak price, the worst case.

| Message | Measured total tokens | Input / output (estimated) | Cost at peak | Cost off-peak |
| --- | --- | --- | --- | --- |
| Text | 600–700 | 520 / 130 | 0.23 fen | 0.11 fen |
| One screenshot | about 1,150–1,200 | 1,055 / 130 | 0.34 fen | 0.17 fen |
| Scanned PDF, 2 pages | about 2,475 | 2,345 / 130 | 0.62 fen | 0.31 fen |

(1 fen = ¥0.01.) The image and scanned-PDF rows use the **DeepSeek Flash price** because the real vision price is unknown; they are a floor estimate. As a ceiling, at the old config guess (600 fen per M input, 2,000 fen per M output) the same messages cost 0.57 / 0.89 / 1.67 fen.

Per student per month at the cap (50 per week, about 215 per month), all at peak:

| If every message is | DeepSeek price | Old config guess |
| --- | --- | --- |
| text | ¥0.48 | ¥1.23 |
| one screenshot | ¥0.73 | ¥1.92 |
| a 2-page scanned PDF | ¥1.33 | ¥3.58 |

Typical use, 1,000 registered users: 45 messages per user per month (3 a day, 50% daily active), 80% text and 20% screenshots, at peak: about ¥0.11 per registered user, about ¥110 per month for 1,000 users, about ¥170 with the +50% allowance for follow-ups and replies. These usage numbers are guesses; the pilot measures them.

## What this changes

- The earlier assumption (3,500 input and 500 output tokens per message, ¥0.01–0.05 per message) was about 5× too high on tokens; measured text calls are about 650 tokens.
- The ¥3,000 global breaker and the 15 per day / 50 per week caps are far above expected spending. Keep them: they guard against abuse and price changes, not normal use.

## Not decided here

- **Which route to call DeepSeek.** Bailian (current setup: one key, one bill in CNY, free quotas listed in the console) or DeepSeek's own API (separate account, balance in USD, model name `deepseek-flash`, thinking on by default). The price above applies only to the second.
- **Who sees student text.** The privacy notice (S7b / N05) currently names Alibaba Cloud as the provider; calling DeepSeek's own API would make DeepSeek the provider.
- **Whether DeepSeek Flash could also read images** and replace the Qwen vision model (the pasted page says vision is supported). Not tested; N09 used `qwen3.8-omni-flash` for images.
- **The `MODEL_PRICE_*` defaults** in `config.ts` stay at the high-end guess (600 / 2000 fen per M) until the route and price are known; they feed the breaker, so a safe guess is better than a low one.

## Addendum 2026-11-11: images on DeepSeek Flash, and what Bailian charges

Fetched by the agent on 2026-11-11 (pages read through a summarizing fetch tool, so wording is not verbatim).

| Fact | Source | Status |
| --- | --- | --- |
| On Bailian, `deepseek-v4.1-flash` and `deepseek-v4.1-flash-1017` take text and image input | Bailian help page "DeepSeek API": https://help.aliyun.com/zh/model-studio/deepseek-api | Read 2026-11-11. **Not tested on our samples** |
| On DeepSeek's own API, `deepseek-flash` supports vision; `deepseek-v4-pro` does not. Prices match the table pasted on 11-04 | https://api-docs.deepseek.com/quick_start/pricing | Read 2026-11-11 (the agent could not open it on 11-04) |
| Bailian's help page gives **no price** for the DeepSeek models; it points to the console (model detail page). After the free quota, calls are billed per input and output token from the account balance; the account must not be in arrears | same Bailian page | Read 2026-11-11 |
| Free quotas on Bailian last 30 to 90 days; when used up or expired, further calls are billed | https://help.aliyun.com/zh/model-studio/new-free-quota (via search summary) | Search summary, not read in full |
| "Price on Bailian is the same as DeepSeek's site" | Alibaba developer-community article about DeepSeek-V4: https://developer.aliyun.com/article/1731160 | Marketing text about an earlier model; **not confirmed for v4.1-flash** |

Still open: the real Bailian price for `deepseek-v4.1-flash` and `qwen3.8-omni-flash` (read it on the model detail page in the console), and whether DeepSeek Flash reads our screenshots and scanned PDFs as well as the Qwen vision model (run `pnpm eval` with `MODEL_VISION_NAME=deepseek-v4.1-flash`).
