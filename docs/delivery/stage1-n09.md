# N09 · Real-model happy path

> Language: English.

Task: N09 in the [implementation plan](implementation-plan.md). Builds on S2 (text), S3 (images, PDFs) and S4 (dashboard), which so far ran only with a scripted / mock model.
Status: **Eval, latency and price estimate done; real-message test and Bailian price check deferred** (2026-11-04). The agent's cloud container cannot reach DashScope (its egress proxy refuses both hosts) and has no key, so the owner ran the checks in a GitHub Codespace (outside China) with their own key. Three `pnpm eval` runs on 21 invented samples are recorded below. Real WeChat messages (N09-2) were **not** tested: the owner has none to hand and chose to do it before launch. Real-world accuracy is therefore unverified.

## Goal

Show that a real Qwen key, real model names and real WeChat-copied text give sensible proposals end to end: paste → proposal → confirm → task on the dashboard. Replace guesses (model names, parameters, prices, the shape of copied WeChat text) with measured facts.

## What was prepared (2026-11-04, by the agent)

| Item | What | Verified |
| --- | --- | --- |
| `pnpm model:check` | About 3 tiny calls: lists models the key can see, calls the text and vision model once each in JSON mode, reports strict-JSON yes/no, `<think>` blocks, latency, tokens; explains 400 / 401 / 404 | Runs and fails cleanly with no network; **never run against a real model** |
| `MODEL_EXTRA_BODY` | Optional JSON object merged into every model request (for example `{"enable_thinking":false}`), so a model-specific field is fixed in `.env` with no code change; it cannot replace `model`, `messages`, `max_tokens`, `temperature` or `response_format` | 2 new unit tests pass (`llm.test.ts`, `config.test.ts`) |
| Eval samples w01–w09 | Invented text shaped like WeChat copies: sender and time prefixes, `[图片]` / `[动画表情]`, a merged chat record, a quoted reply, system lines, a prompt-injection line, and (w05) two notices in one paste. They only approximate WeChat's real format; step 3 replaces the guesswork | `pnpm eval --dry` builds all 21 inputs |
| Eval kinds | Summary now has `wechat` and `wechat-multi` rows next to text / image / PDF | Dry run |

`pnpm check`: lint, typecheck and module boundaries pass; unit tests pass (36); 7 database test files cannot run in the agent container (no PostgreSQL server), and fail the same way without these changes.

## Acceptance criteria

The accuracy numbers are initial working targets, not PRD requirements (the PRD sets none yet); change them here if they prove wrong.

| ID | Criterion | How verified | Result |
| --- | --- | --- | --- |
| N09-1 | `pnpm model:check` passes: both configured model names exist on the endpoint, JSON mode returns strict JSON, no `<think>` text leaks into the reply | Owner runs it; paste the output (it prints no key) | Output not seen by the agent; the eval calls below show both models answer in JSON mode |
| N09-2 | 3–5 real WeChat messages pasted into the Web App each give a sensible proposal: at most a minor edit (title or location) is needed, and a wrong type or time counts as a miss. At least 4 of 5 pass | Owner's judgement per message; record only the shape and outcome (see "Recording results"), never the text | **Deferred to before launch** (owner decision 2026-11-04) |
| N09-3 | One `pnpm eval` run (21 samples) is recorded with per-kind numbers. Targets: text and WeChat-shaped text `all` ≥ 0.8; image and scanned-PDF `all` ≥ 0.75 (this also closes S3-10, which needs the real vision model) | `eval/results/<time>.json` (git-ignored); copy the summary table below | **Met** on invented samples: 21/21 in runs 2 and 3 (run 1: 17/21, four timeouts) |
| N09-4 | Model names, parameters and prices are confirmed from the provider console and the config defaults updated; `pnpm admin usage` shows measured tokens and a cost close to the estimate | Owner checks the console; agent updates `config.ts` / `.env.example` | **Partly:** names and the thinking parameter confirmed; token use measured; cost estimated from DeepSeek's own price list; the Bailian price (the route we use) and the vision price are not seen; config defaults not yet changed |
| N09-5 | Every failure found has a record here (cause, fix or "left as is"); no real message text, key or student data is in Git | Review of the diff and this file | Failures recorded below; no real message text or key in Git |

## Steps for the owner

1. **Env.** `cp .env.example .env`, then set `MODEL_API_KEY` in `.env` (never in chat or Git). Use the endpoint that matches the key: the mainland key works with the default `MODEL_BASE_URL`; an international key needs `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. A key and endpoint from different regions fail with 401.
2. **Check the model.** `pnpm model:check`. Fix what it reports before going further: a 404 means the name in `MODEL_NAME` / `MODEL_VISION_NAME` is wrong (the console lists the real names); a 400 may mean the model rejects JSON mode or needs `MODEL_EXTRA_BODY='{"enable_thinking":false}'`.
3. **Run the eval.** `pnpm eval` (about 21 calls, a few yuan at most). Keep the summary table.
4. **Happy path in the Web App.** Start Postgres, then `pnpm db:migrate`, `pnpm admin invite`, and `pnpm dev:worker`, `pnpm dev:api`, `pnpm dev:web` in three terminals ([local run](stage1-s0.md#running-locally)). Register with the invite code, then paste 3–5 real WeChat messages you have actually received, ideally different shapes: a teacher's group notice, a merged chat record, a parcel message, a message with `[图片]`, a screenshot. Confirm one proposal and check it appears on the dashboard.
5. **Check cost.** `pnpm admin usage`, and compare with the price shown in the provider console.
6. Give the results to the agent (below); it fixes what you found.

## Recording results

Write only what is safe to keep. For each real message in step 4, one row: the shape (for example "merged chat record, two notices"), the outcome (ok / minor edit / wrong type / wrong time / no task found / error), and what was wrong, described without copying the text. If a failure needs the text to be fixed, the agent adds an **invented** sample of the same shape to `eval/samples.json` instead of copying yours.

### Results

All runs: owner's Codespace, mainland endpoint `dashscope.aliyuncs.com`, vision model `qwen3.8-omni-flash`, 21 invented samples (4 text, 8 WeChat-shaped, 1 multi-notice, 4 image, 2 PDF text, 2 scanned PDF). The "tokens" figure is input plus output per call, from the saved result files. Runs 1–3 did not time calls; run 4 did.

| Run | Text model | `MODEL_EXTRA_BODY` | Correct | Misses |
| --- | --- | --- | --- | --- |
| 1 | `qwen3.8-max-0902` | none | 17/21 | 4 × `timeout` (30 s): p01, w02, w03, w04 |
| 2 | `qwen3.8-max-0902` | `{"enable_thinking":false}` | 21/21 | none |
| 3 | `deepseek-v4.1-flash` | `{"enable_thinking":false}` | 21/21 | none (the saved file confirms the text model name) |
| 4 | `deepseek-v4.1-flash` | `{"enable_thinking":false}` | 21/21 | none; first run with per-call timing |

Per-kind numbers in runs 2–4: every kind 1.0 (text 4, WeChat 8, multi 1, image 4, PDF text 2, scanned PDF 2).

Token comparison, same inputs:
- Run 1 → run 2 (thinking off): input tokens are identical per sample, so the drop is output. Text calls fell by about 45–60% (t01 1241 → 681, w05 1658 → 708); image calls by about 15–50% (i01 1391 → 1185, i04 2211 → 1140). The four run-1 timeouts recorded no tokens.
- Run 2 → run 3 (DeepSeek instead of Qwen max): text calls about 4–8% fewer tokens (t01 681 → 627, w03 710 → 657). Tokenizers differ, so this is not a clean cost comparison. Image and scanned-PDF rows are identical, as the vision model did not change.

Latency (run 4, Codespace outside China → mainland endpoint): median 1,237 ms, p90 2,699 ms, max 3,718 ms. Text-model calls (DeepSeek) 0.9–1.5 s; vision calls (`qwen3.8-omni-flash`) 2.4–3.7 s for images and about 2.7 s for scanned PDFs. All calls are far below the 30 s timeout, so the timeout stays as it is. A host in Hong Kong or the mainland may be faster; DR01-3 re-measures from the real host.

### Price

Details and sources: [model pricing note](../research/model-pricing-2026-11-04.md). The owner pasted DeepSeek's own price list; the agent could not open the page. Summary at ¥7.2 per US$ (assumed), peak price, all input counted as cache miss:

| Message | Cost |
| --- | --- |
| Text (about 650 tokens) | 0.23 fen (off-peak 0.11) |
| One screenshot (about 1,200 tokens) | 0.34 fen, vision price estimated with DeepSeek Flash's; at the old config guess 0.89 fen |
| 2-page scanned PDF (about 2,500 tokens) | 0.62 fen (old guess 1.67) |

At the 50-a-week cap a student costs at most about ¥0.5–1.3 a month (¥1.2–3.6 at the old guess). The earlier cost model assumed about 5× more tokens per message; architecture §15 is revised.

Still open: DeepSeek's own price applies only if we call its API directly; through Bailian the console price applies and has not been seen. The vision model's price is unknown. `MODEL_PRICE_*` defaults stay at the high-end guess until the route is decided.

### Failures and fixes

| Finding | Cause | Fix | Status |
| --- | --- | --- | --- |
| 4 of 15 text-model calls timed out at 30 s in run 1 | Most likely the model's "thinking" output: with `enable_thinking:false` the timeouts disappeared and output tokens dropped a lot. Not proven: no latency was measured, and server load could also have played a part | `MODEL_EXTRA_BODY={"enable_thinking":false}` in `.env`; also passed through `deploy/compose.yaml` (it was missing, with `MODEL_BASE_URL`) | Fixed for these samples |
| The setting applies to both the text and the vision model | One shared setting | Worked for Qwen max, DeepSeek and `qwen3.8-omni-flash`. If a model ever rejects the field (400), split it per model | Watch |

Decisions the owner stated: the long-term text model is `deepseek-v4.1-flash` (1M free tokens until 2026-12-13); vision stays `qwen3.8-omni-flash` (1M until 2026-12-17). Not yet applied to `config.ts` / `.env.example` defaults. After the free quotas end, prices apply and are unchecked.

## Known limits going in

- The extraction schema holds **one task per message**; a paste with several notices (sample w05) yields one. The prompt does not say which; w05 expects the earliest deadline. Splitting a paste into several proposals is a design change, not part of N09.
- Prices in config are high-end guesses and the vision price is unchecked ([carried-over items](implementation-plan.md#carried-over-items-added-2026-11-04)).
- Real WeChat copy formats are unknown; w01–w09 are invented, so 21/21 says the path works, not how accurate it is on real messages. Test 3–5 real pastes before the pilot.
