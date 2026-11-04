# N09 · Real-model happy path

> Language: English.

Task: N09 in the [implementation plan](implementation-plan.md). Builds on S2 (text), S3 (images, PDFs) and S4 (dashboard), which so far ran only with a scripted / mock model.
Status: **Prepared, not run.** The agent's cloud container cannot reach DashScope (the egress proxy refuses both `dashscope.aliyuncs.com` and `dashscope-intl.aliyuncs.com`) and has no key, so nothing below has been called against a real model. The owner runs steps 1–5 on their own machine.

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
| N09-1 | `pnpm model:check` passes: both configured model names exist on the endpoint, JSON mode returns strict JSON, no `<think>` text leaks into the reply | Owner runs it; paste the output (it prints no key) | Not run |
| N09-2 | 3–5 real WeChat messages pasted into the Web App each give a sensible proposal: at most a minor edit (title or location) is needed, and a wrong type or time counts as a miss. At least 4 of 5 pass | Owner's judgement per message; record only the shape and outcome (see "Recording results"), never the text | Not run |
| N09-3 | One `pnpm eval` run (21 samples) is recorded with per-kind numbers. Targets: text and WeChat-shaped text `all` ≥ 0.8; image and scanned-PDF `all` ≥ 0.75 (this also closes S3-10, which needs the real vision model) | `eval/results/<time>.json` (git-ignored); copy the summary table below | Not run |
| N09-4 | Model names, parameters and prices are confirmed from the provider console and the config defaults updated; `pnpm admin usage` shows measured tokens and a cost close to the estimate | Owner checks the console; agent updates `config.ts` / `.env.example` | Not run |
| N09-5 | Every failure found has a record here (cause, fix or "left as is"); no real message text, key or student data is in Git | Review of the diff and this file | Not run |

## Steps for the owner

1. **Env.** `cp .env.example .env`, then set `MODEL_API_KEY` in `.env` (never in chat or Git). Use the endpoint that matches the key: the mainland key works with the default `MODEL_BASE_URL`; an international key needs `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`. A key and endpoint from different regions fail with 401.
2. **Check the model.** `pnpm model:check`. Fix what it reports before going further: a 404 means the name in `MODEL_NAME` / `MODEL_VISION_NAME` is wrong (the console lists the real names); a 400 may mean the model rejects JSON mode or needs `MODEL_EXTRA_BODY='{"enable_thinking":false}'`.
3. **Run the eval.** `pnpm eval` (about 21 calls, a few yuan at most). Keep the summary table.
4. **Happy path in the Web App.** Start Postgres, then `pnpm db:migrate`, `pnpm admin invite`, and `pnpm dev:worker`, `pnpm dev:api`, `pnpm dev:web` in three terminals ([local run](stage1-s0.md#running-locally)). Register with the invite code, then paste 3–5 real WeChat messages you have actually received, ideally different shapes: a teacher's group notice, a merged chat record, a parcel message, a message with `[图片]`, a screenshot. Confirm one proposal and check it appears on the dashboard.
5. **Check cost.** `pnpm admin usage`, and compare with the price shown in the provider console.
6. Give the results to the agent (below); it fixes what you found.

## Recording results

Write only what is safe to keep. For each real message in step 4, one row: the shape (for example "merged chat record, two notices"), the outcome (ok / minor edit / wrong type / wrong time / no task found / error), and what was wrong, described without copying the text. If a failure needs the text to be fixed, the agent adds an **invented** sample of the same shape to `eval/samples.json` instead of copying yours.

### Results (fill in after the run)

| Run | Date | By | What ran | Outcome |
| --- | --- | --- | --- | --- |
| 1 | — | — | `model:check` | — |
| 2 | — | — | `eval` (21 samples) | — |
| 3 | — | — | Web App, real pastes | — |

Eval summary table: —

Failures and fixes: —

## Known limits going in

- The extraction schema holds **one task per message**; a paste with several notices (sample w05) yields one. The prompt does not say which; w05 expects the earliest deadline. Splitting a paste into several proposals is a design change, not part of N09.
- Prices in config are high-end guesses and the vision price is unchecked ([carried-over items](implementation-plan.md#carried-over-items-added-2026-11-04)).
- Real WeChat copy formats are unknown until step 4; w01–w09 are invented.
