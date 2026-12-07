# Memory layers and search: build and checks (2026-12-07)

> Language: English.

中文摘要：Muse 写入侧剩下的几层都做完了（owner：「都做，muse 有的我都要」）。USER.md（关于你本人，原 MEMORY.md 的「关于我」由迁移搬过来）；人物页和群体页（`memory/people/某人.md`、`memory/groups/某群.md`，各带自动生成的 INDEX.md，对话里提到谁就带上谁的页）；每一行记忆同时存成一条 claim（类型、置信度、原话、首次和最近时间、被谁取代），显示成只读的 `memory/bank/*.md`；名单里的人每晚 03:40 做 dreaming，写 `dreams/日期.md` 和 `ALIGNMENT_SYNTHESIS.md`，后者每次对话都带上，标明是判断；新工具 `search_memory` 查过去的对话、记忆（含被取代的）、人物页、复盘、资料库文档和目标，问到原话先搜再答，带日期照原文引用，搜不到就说搜不到。后台整理也管 USER.md 和人物页。真实模型回放：聊天 10/10（名单内外各一遍），读路径 6/6，主动循环 5/5，新的记忆回放通过。手机宽度截屏检查过系统文件。还没上服务器。

Design: [ADR 0048](../decisions/0048-memory-layers-and-search.md) · [memory](../design/agent/memory.md) · [tools](../design/agent/tools.md)

## State

| State | Done? |
| --- | --- |
| ADR | Yes (0048, accepted 12-07) |
| Code on origin/main | See the daily file |
| On the host | No: the next package; migration 0022 runs in `update.sh` |
| Used by a real person | No |

## What changed

- **Migration** `app/server/db/migrations/0022_memory_layers.sql`: tables `memory_pages` (person, group, dream, alignment) and `memory_claims`, each with its RLS policy and grants. Every existing line of MEMORY.md, AGENTS.md and the rest becomes a claim (confidence high, source you); the 关于我 section moves from MEMORY.md into a new USER.md row; an empty MEMORY.md is deleted. Checked on fixture data in a scratch database.
- **Domain** (`packages/domain/src`): `memory.ts` (USER.md, `remember` with `file: user | person | group`, `name`, `inferred`); `memory-pages.ts` (pages, INDEX bodies, claim kinds and confidence, bank bodies, file paths); `memory-search.ts` (`search_memory` arguments, ranking, the result block, the nothing-found reply); `dreaming.ts` (the nightly reply and the reflection body).
- **Memory module** (`app/server/src/modules/memory/`): pages, claims kept in the same transaction as every change (new, reinforced, superseded, removed; the person's whole-text save diffed line by line), the search over claims and pages, dreams and the synthesis; `GET/PUT/DELETE /api/memory-files` for the new files (409 on a stale save; bank, INDEX and reflections are read only).
- **Chat** (`understanding/`): `search_memory` on both paths (`recall.ts` searches the person's own past messages, leaving out proactive ones and the message being answered, with one turn on each side; claims; pages; reflections; Library documents; goals). In the one-call chat a second call answers from the results; an empty search is retried once without the tool so the model answers or remembers instead. Every prompt now carries USER.md, the two INDEX files, the pages of people named (at most 3) and the synthesis. The rules: search first for own words, decisions with date and reason, 「（推断）」, attribution, days not 最近, corrections everywhere.
- **Upkeep** (`upkeep/`): also adds and fixes lines in USER.md and in people and group pages.
- **Dreaming** (`dreaming/`, new): a job at 19:40 UTC (03:40 Shanghai) for `PROACTIVE_USER_IDS` people who talked in the last 24 hours; one metered call; at most one pass in 20 hours; logs hold counts only.
- **Web** (`SystemFiles.tsx`): USER.md, `memory/people/`, `memory/groups/`, `memory/bank/`, `dreams/` in System files; pages and the synthesis editable, bank, INDEX and reflections read only; a page can be deleted.

## Checks

- `pnpm check`: lint, typecheck, boundaries, docs check; 155 domain tests, 283 server tests with a database (22 skipped: the real-model replays, run separately below); update.sh 30 checks. All pass.
- New tests: `app/server/test/memory-layers.test.ts` (8: USER routing; pages, index and named injection, edit and delete; claims and the bank; the search with quotes, the nothing-found retry and remember after an empty search; history, dates and documents; dreaming; the agent runtime's remember and search; upkeep on pages) and fixtures for both tables in the RLS test. A chat regression case: 「asked for their own words days later: it searches the conversation and quotes it with the day」.
- Real model (deepseek-v4.1-flash-1017), after the last prompt change:
  - `replay:chat`: 10 / 10; with `REPLAY_ON_LIST=1`: 10 / 10.
  - `replay:background`: 6 / 6.
  - `replay:proactive`: 5 / 5.
  - `replay:memory` (new, `app/server/test/memory-layers-real.test.ts`): passes. Upkeep `done`; dreaming `done` with a usable reflection and synthesis; the own-words question quoted the right line with its day.
- Found with the real model and fixed before the runs above:
  - 「增肌目标改一下：…」 was searched instead of remembered. Fixed by a narrower tool description ("only for a question about the past"), a rule that 改一下 / 以后 / 不对，是… is a remember, and the retry after an empty search.
  - One answer described an assistant reply that never happened (「每周日21:00…」). The answer prompt now allows describing an assistant reply only by copying a 助手 line; two reruns were exact.
  - The first dreaming prompt used gendered headings; now 这个人是谁 / 该怎么做 / 待修补 and "no 他 or 她".
- Local run (API, worker, web, real model, a throwaway local account): 「我在成都读研二，计算机专业」 → 「记下了（USER.md）：…」; 「室友小王下周三去北京面试字节，他很紧张」 → a page `memory/people/小王.md` with 关系 and 近况 lines; 「增肌目标改一下…」 → a MEMORY.md line with its reason.
- Screen check at phone width (390 px): System files root, `memory/`, `memory/people/`, INDEX.md, a person page in the editor, a bank file. Not checked: desktop width.

![System files with USER.md](memory-layers-root.png) ![A person page](memory-layers-person.png) ![A bank file](memory-layers-bank.png)

## Limits

- Not on the host; no real person has used it.
- Search is `ILIKE` per keyword: a question worded differently from what was said can miss (the model is told to try other words; full-text search is in ADR 0048's Revisit).
- Small model liberties seen in the local run and replays: a page line 「室友，同住」 when only 室友 was said; 「下周三」 resolved to 12月16日 (correct here, but dreaming flagged it as worth checking); upkeep sometimes files a decision under 近况 instead of 决定.
- Dreaming and upkeep only for `PROACTIVE_USER_IDS`.
- Open for the owner (ADR 0048): the 14-day expiry of 近况 (still none in code); Spaces not built.
