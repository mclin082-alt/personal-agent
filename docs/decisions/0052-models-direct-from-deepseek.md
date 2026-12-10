# ADR 0052 · Models straight from DeepSeek's API, one model for text and images

> Language: English. 中文摘要：**模型不再走阿里云百炼，改为直连 DeepSeek 官方 API；文字、工具调用、图片和扫描 PDF 都用 `deepseek-flash`。** 原因是百炼的免费额度只有几个模型各 1M，很快用完。DeepSeek 默认开 thinking，带 tools 的请求必须回传 `reasoning_content`，否则 400；我们的 client 不回传，所以发往 DeepSeek 的请求会自动关闭 thinking。**你要做的：**在服务器 `deploy/.env` 里把 `MODEL_API_KEY` 换成 DeepSeek 的 key（联网搜索那把也可以），价格改为 220 / 860，然后重启；再决定什么时候跑一次 `replay:chat`（会花 token，需要你批准）。

Date: 2026-12-10. Status: **Accepted** (owner decision in chat, 2026-12-10). Not yet on the host.
Relates to: [models](../design/agent/models.md), [ADR 0017](0017-s3-upload-file-types.md) (images and scanned PDFs), experiment [MV01](../experiments/MV01-one-model-for-text-and-images.md) (one model for text and images, planned, not run), [ADR 0025](0025-web-search-via-deepseek.md) (DeepSeek Search, already in use).

## Context

The chat model was already DeepSeek Flash (`deepseek-v4.1-flash-1017`), bought through Alibaba Bailian (DashScope); images went to `qwen3.8-omni-flash` there. Bailian's free quota is 1M tokens on a handful of models and runs out within days; on 2026-12-03 the account answered "Arrearage" to every call. The owner asked to leave Bailian for DeepSeek's own API.

## Decision

1. **Provider: DeepSeek's API** (`https://api.deepseek.com`, OpenAI format). Same client; only settings change.
2. **One model, `deepseek-flash`, for text, tool calls, documents and images** (`MODEL_NAME` and `MODEL_VISION_NAME`). It takes `image_url` parts with base64 data URLs, which is what the client sends.
3. **Thinking off, enforced in the client.** When the base URL host is `api.deepseek.com` and `MODEL_EXTRA_BODY` does not set `thinking`, the client adds `{"thinking":{"type":"disabled"}}`. So a leftover `{"enable_thinking":false}` from Bailian on the host cannot break the service.
4. **Cost estimate** at peak, cache-miss prices: 220 fen in, 860 fen out per 1M tokens.
5. **Testing rule (owner, 2026-12-10):** agents do not call the real API with the owner's key to test code. Tests use fakes; `replay:*` and any other real call run only after the owner says so, or the owner runs them.

## Alternatives

- **Stay on Bailian and pay.** Rejected by the owner: the same model, plus a second vendor to keep funded.
- **`deepseek-v4-pro`.** About four times the price ($1.32 in, $3.96 out at peak); nothing in the regression set needs it. Can be set per deployment with `MODEL_NAME`.
- **Keep Qwen Omni for images only.** Would keep the Bailian account alive for one feature; rejected to have one vendor. Revisit if image reading gets worse.
- **Keep thinking on and send `reasoning_content` back.** Slower and costlier per message, and the conversation store would have to keep reasoning text; not needed for this product today.

## Evidence

DeepSeek's docs, read 2026-12-10 (pricing, thinking mode, vision pages):

| Per 1M tokens | deepseek-flash peak | off-peak |
| --- | --- | --- |
| Input, cache hit | $0.006 | $0.003 |
| Input, cache miss | $0.30 | $0.15 |
| Output | $1.20 | $0.60 |

- Peak is weekdays 01:00 to 04:00 and 06:00 to 10:00 UTC (09:00 to 12:00 and 14:00 to 18:00 Beijing); weekends and Chinese public holidays are off-peak.
- "for requests carrying the `tools` parameter, the `reasoning_content` must be fully passed back to the API in all subsequent requests … If your code does not correctly pass back `reasoning_content`, the API will return a 400 error."
- Vision: JPEG, PNG, GIF, WebP; at most 1,024 tokens per image; up to 600 images and 48 MiB per request.
- 1M context, JSON output and tool calls on `deepseek-flash`. No free quota is mentioned.
- Not checked against the real API: the DeepSeek key this agent's environment holds was refused (401), and the owner's rule above forbids testing with the owner's key unasked.

## Consequences

- One vendor and one key family for models and search. Bailian can be closed once the host runs on DeepSeek.
- Image reading moves from Qwen Omni to DeepSeek Flash without a measured comparison: this is the switch MV01 planned, made before MV01 ran. The regression set has no image case; check screenshots and scanned PDFs by hand after the switch.
- The cost estimate ignores cache hits and off-peak prices, so it reads high; the budget breaker stays on the safe side.

## Validation / Revisit

- With the owner's go: `pnpm -F @pa/server replay:chat` against `deepseek-flash`, compared with the 2026-11-16 scores (8, 7, 9 of 9), plus a screenshot and a 2-page scanned PDF.
- Revisit if the replay score drops, image answers get worse, or the monthly spend in `pnpm admin stats` is far off the estimate.
