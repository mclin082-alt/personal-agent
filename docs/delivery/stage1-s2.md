# S2 · Text notice → proposal → confirm → task list, with usage limits

> Language: English.

Task: third step of N04 ([Stage 1 architecture §12](../design/stage1-architecture.md#12-build-order-walking-skeleton)), including N08. Requirements: PRD F02 (text part), F04, F05, F06, F13. Decisions: [ADR 0014](../decisions/0014-model-usage-limits.md), [ADR 0015](../decisions/0015-database-row-level-security.md).
Status: **Local acceptance passed with a scripted model and a local mock model server** (2026-11-04). **Update (N09, 2026-11-04):** the real model client was run with a real key from the owner's Codespace through `pnpm eval`: text extraction 21/21 on invented samples ([N09](stage1-n09.md)). The full app flow (api, worker, database, real model) has **not** been run; S2-13 used the mock server. This container still cannot reach DashScope. First CI run and container run also unverified.

## Goal

A student pastes a notice in the App. The system saves it, the worker asks the model to extract a task, the student sees a proposal with a question if something is unclear, and only after the student confirms does a task appear in the list. Every model call is metered, per-student daily / weekly caps and a global monthly budget apply, and hitting a limit never blocks the task list.

## Scope

Included: `messages`, `task_proposals`, `tasks`, `task_events`, `llm_usage` tables, all under RLS; `inbox`, `tasks`, `understanding` modules; `platform/llm` (OpenAI-compatible client, DashScope by default), `platform/usage` (metering and caps), `platform/llm-budget` (breaker, `pa_system`); job queue path api → worker; message-level and task-level dedup; follow-up question and answer; manual task add, edit, done, cancel; `/api/usage`; `pnpm admin usage`; web chat and task pages.

Not included: images and files (S3); extraction evaluation set (S3); calendar view, reminders, ICS, Web Push (S4); follow-up after deadline (S5); WeChat (S6); deletion (S7).

## Effort

Estimate before starting: about 3–4 engineering days (24–32 h) for one developer; the largest parts are the confirm / dedup state handling, the limits and the web UI. Actual: one agent session on 2026-11-04 (about 1.5 h wall time). The tests and the browser run found and fixed four bugs (below).

## Acceptance criteria

| ID | Criterion | How verified |
| --- | --- | --- |
| S2-1 | Sending text saves the message and returns at once; understanding runs in the worker; the job payload carries ids only, never text | Integration test + live run with api and worker processes |
| S2-2 | The model gets the notice in a delimited block with the message time (Asia/Shanghai); output is JSON, validated with zod; missing fields stay empty; malformed, offset-less or long-past deadlines are dropped | Domain unit tests + integration test of the prompt |
| S2-3 | Low confidence on type, title or deadline → a proposal that asks one question; the student's next message is understood together with the earlier notice and supersedes the question proposal | Integration test |
| S2-4 | No task exists before the student confirms; confirm creates a `planned` task with a `task_events` row (actor user); edit-then-confirm stores the edits; reject creates nothing; confirming twice (also in parallel) creates one task | Integration tests |
| S2-5 | Message-level dedup: the same text (whitespace / full-width differences) from the same student within 7 days makes no new message and no model call; another student's same text is separate | Integration test |
| S2-6 | Task-level dedup: a re-worded notice of an open task is "already in the list" or an update proposal that keeps fields the new notice does not mention; never a second open task (also enforced by a unique index) | Integration test |
| S2-7 | Not a task → a reply, no proposal; model error or bad JSON → one retry, then a "could not understand" reply, message reprocessable; no model key → message saved, student told | Integration tests |
| S2-8 | Every model call writes an `llm_usage` row (tokens, cost estimate, status) with no text column; a message counts once however many calls | Integration tests (schema check included) |
| S2-9 | Daily (15) and weekly (50) caps per student, reset at 00:00 Asia/Shanghai and Monday 00:00; at the cap the message is saved as `limited` and the reply states the limit and reset time; the limited message can be reprocessed after the reset; caps are per student; parallel messages cannot pass the cap | Integration tests with a controlled clock |
| S2-10 | Global monthly breaker (¥3,000) stops model calls for everyone, logs one owner alert, resumes next month | Integration test |
| S2-11 | When capped, task list, manual add, edit, done and cancel keep working; state changes go through the domain state machine (done from a terminal state is rejected) | Integration test |
| S2-12 | Two-user isolation: B cannot see A's conversation or tasks, confirm / reject A's proposals, reprocess A's messages, or edit / cancel / complete A's tasks; a job with B's scope cannot process A's message; all new tables are under RLS | Integration tests + generic RLS harness + mutation check |
| S2-13 | Web app on a phone viewport: send, proposal, confirm, duplicate notice, edit-then-confirm, not-a-task, task list, done, usage line | Playwright live run |
| S2-14 | No message text or login name in api / worker logs | Grep after the live run |
| S2-15 | `pnpm admin usage` shows this month's spend vs budget and per-student counts, without text | Manual run |

## Results

Environment: cloud dev container, Node 22.23.4, PostgreSQL 16. No new dependencies.

| ID | Result | Evidence |
| --- | --- | --- |
| S2-1 | Pass | `test/s2-flow.test.ts`: payload is `{ userId, messageId }` and contains no notice text; live run: api queued, worker processed through pg-boss |
| S2-2 | Pass | `packages/domain/src/understanding.test.ts` (10 tests), `prompt.test.ts`; prompt contains `Message time: 2026-11-04T10:00:00+08:00` and the notice |
| S2-3 | Pass | Question "截止时间是什么时候？"; answer prompt contains the earlier notice and question; statuses `superseded`, `pending` |
| S2-4 | Pass | Parallel double confirm → 200 and 409, one task; edited and rejected statuses recorded |
| S2-5 | Pass | Exact repeat and a repeat with extra line breaks → `duplicate: true`, no job, one model call |
| S2-6 | Pass | Re-worded repeat → `duplicate` ("已经在列表里"); new place → update keeps `纸质版交到讲台`; one task; events `confirm`, `edit` |
| S2-7 | Pass | Bad JSON then valid → proposal; HTTP 503 then bad JSON → failed after 2 calls, reprocess → proposal; no key → "暂时不可用" |
| S2-8 | Pass | Row `{status: ok, input_tokens: 3000, estimated_cost_fen: 2.6000}`; columns have no text field; two messages with four calls count as 2 |
| S2-9 | Pass | Limit 2: third message `limited`, reply "今天的自动识别次数（2 条）已用完，11月5日 周四 00:00 恢复。…"; B unaffected; after reset reprocess works; weekly cap 3 then hit "11月9日 周一 00:00 恢复"; 6 parallel reservations with limit 3 → exactly 3 |
| S2-10 | Pass | Spend at budget → no model call, "本月额度已满"; 1 December → works again |
| S2-11 | Pass | Manual add 201, edit, done → `completed` / `user_confirmed`, cancel after done → 409 |
| S2-12 | Pass | All 404 / 409 as listed; generic RLS tests now cover 8 tables; disabling RLS on `tasks` → 3 RLS tests fail, pass again after restoring |
| S2-13 | Pass | Live run with api + worker + a local OpenAI-compatible mock server (exercises the real HTTP client, auth header and `json_object` format; reply wrapped in a code fence): [chat](s2-web-chat.png), [tasks](s2-web-tasks.png); usage line "今日自动识别 3/15 · 本周 3/50" |
| S2-14 | Pass | `grep -ciE "高数|快递|8-2-1234|谢谢|s2@example"` on api and worker logs: 0; no warn / error lines |
| S2-15 | Pass | Prints "this month: ¥0.00 of ¥3000.00 budget" and a per-student table |

`pnpm check`: Biome clean (93 files), strict types in all packages, boundaries ok (52 files), 107 tests pass (domain 38, server 69). Migrations run twice; web build ok; `docker compose config` ok.

Bugs found and fixed during S2:

1. Stored text was NFKC-normalized, which turned Chinese full-width punctuation into ASCII. Normalization is now used only for the dedup hash.
2. The dedup form collapsed whitespace to one space; Chinese has no spaces between words, so an extra line break defeated dedup. It now drops all whitespace.
3. An update merged the new wording of the title, so a cosmetic re-wording looked like a change. Type and title (part of the matched key) now keep the existing values.
4. In the browser, newer Chromium returns a Promise from `scrollIntoView`, which the chat page returned from an effect and crashed React. Fixed.

Not verified:

- **The full app flow with a real model.** The model call itself was checked in N09 (see the status line). Sending a real notice through api and worker with a real key, then `pnpm admin usage`, is still open. The default model names (`qwen3.8-flash`, `qwen3-vl-plus`) are not the ones N09 used (`deepseek-v4.1-flash`, `qwen3.8-omni-flash`) and the `MODEL_EXTRA_BODY` setting is needed; see the plan's carried-over items.
- First GitHub Actions run; Docker image build and container run.
- Extraction quality on real notices: S3 adds the evaluation set.
- "A capped student still gets reminders" (ADR 0014): reminders arrive in S4; S2 shows that everything without a model call keeps working when capped.

Known limitations:

- The owner alert for the budget breaker is one error-level log line; nothing is sent.
- Answer-to-question linking uses only the newest open question within 24 h; an unrelated next message is left to the model (`answers_previous`).
- `llm_usage.message_id` is set to null if a message is deleted (S7), which would drop it from the count. Revisit with deletion.
- Times are shown and entered in Asia/Shanghai only.
