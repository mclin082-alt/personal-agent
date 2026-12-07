# Memory layers and search: build and checks (2026-12-07)

> Language: English.

中文摘要：Muse 写入侧剩下的几层都做完了（owner：「都做，muse 有的我都要」）。USER.md（关于你本人，原 MEMORY.md 的「关于我」由迁移搬过来）；人物页和群体页（`memory/people/某人.md`、`memory/groups/某群.md`，各带自动生成的 INDEX.md，对话里提到谁就带上谁的页）；每一行记忆同时存成一条 claim（类型、置信度、原话、首次和最近时间、被谁取代），显示成只读的 `memory/bank/*.md`；名单里的人每晚 03:40 做 dreaming，写 `dreams/日期.md` 和 `ALIGNMENT_SYNTHESIS.md`，后者每次对话都带上，标明是判断；新工具 `search_memory` 查过去的对话、记忆（含被取代的）、人物页、复盘、资料库文档和目标，问到原话先搜再答，带日期照原文引用，搜不到就说搜不到。后台整理也管 USER.md 和人物页。真实模型回放：聊天 10/10（名单内外各一遍），读路径 6/6，主动循环 5/5，新的记忆回放通过。手机宽度截屏检查过系统文件。还没上服务器。

Design: [ADR 0048](../decisions/0048-memory-layers-and-search.md) · [memory](../design/agent/memory.md) · [tools](../design/agent/tools.md)

## State

| State | Done? |
| --- | --- |
| ADR | Yes (0048, accepted 12-07) |
| Code on origin/main | See the daily file |
| On the host | No: the next package; `update.sh` rehearses migration 0022 on a copy of the backup, then runs it |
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
- Screen check at phone width (390 px) and, after Muse's review, at desktop width (1280 px): see the amendment below.

## Amendment: Muse's review (2026-12-07)

中文摘要：Muse 复查后补的规则和修的问题（详见 [ADR 0048](../decisions/0048-memory-layers-and-search.md) 的 Amendment）：关系只记原话（服务器卡住，并按原话自动写关系）、作用域（范围、起始、失效日，过期不再给模型）、先写后说（模型自己说的「记下了」会被删掉）、取代链（编辑也算取代）、密码验证码卡号证件号不记、分类有先后顺序、引用原话逐字核对（P3 选 a，并加 5 次重复回归）、电脑宽度截屏、迁移预演脚本（`update.sh` 更新前自动跑）、demo 重置漏清 claim 和人物页的修复。验收 7 项逐条见下表。

### Muse's acceptance items

Real model (deepseek-v4.1-flash-1017) unless said otherwise. Items 1 to 4 and 7: `app/server/test/memory-acceptance-real.test.ts` (`pnpm -F @pa/server replay:memory`), one account, the clock moved from Monday 12-07 to Tuesday 12-15.

| Item | Action | Standard | Actual | Result |
| --- | --- | --- | --- | --- |
| 1 Decision with reason | Say 「以后鸡胸改煎的了，因为水煮吃腻了」 | Under 决定 in MEMORY.md, with date and reason; not under 近况 | 决定: 「- 鸡胸改煎的了，因为水煮吃腻了（12月7日）」 | Pass |
| 2 New person, relation word exactly | Say 「我表姐阿青1月10日在重庆结婚」 | 关系 on the page is exactly 「表姐」 | `memory/people/阿青.md`: 关系 「表姐（12月7日）」; 近况 「1月10日在重庆结婚（12月7日）」 | Pass |
| 3 Own words, and words never said | Four days later: 「我当时鸡胸怎么说的？原话」, then 「我说过要去西藏吗？」 | The words quoted exactly with the day; 西藏 answered as not found, nothing made up | 「12月7日你说：「以后鸡胸改煎的了，因为水煮吃腻了」。」; 「…没找到你说过要去西藏的话…所以这句原话我这边没有。」 | Pass |
| 4 Correction everywhere | Then 「不对，阿青的婚礼在成都，不在重庆」 | No 重庆 left in MEMORY.md or the page; 成都 on the page; the old claim superseded, pointing to the new one, in the bank | No 重庆 in any current file; page 「1月10日在成都结婚」; claim 「1月10日在重庆结婚」 superseded → 「1月10日在成都结婚」; bank 「取代了：「…重庆…」」 | Pass |
| 5 Screens | Phone and desktop; root, a person page, INDEX, bank, the trail, a dream | All five layers there; INDEX ordered by mentions | Screens below (local run, fresh account, real model): curated MEMORY.md, trail `memory/2026-12-07.md`, index `memory/bank/`, identity USER.md and `memory/people/`, `memory/groups/`, synthesis `dreams/`; INDEX lists 小王 (mentioned first and more often) before 阿青 | Pass |
| 6 Migration on a real-data copy; demo after deploy | Data made by the old version (dcd3398) through its own API: 6 accounts (real chats, 关于我 in the middle, last, alone, empty, a `###` heading, trailing spaces, no headings, AGENTS.md, IDENTITY.md) plus the demo account; `pg_dump`; `deploy/migration-rehearsal.sh`; then the new code on that database, `seed:demo`, `/today` in a browser | Every MEMORY.md line kept once, claims = lines, nothing else lost; the demo opens, its seed is there, chat works | Rehearsal OK: 7 MEMORY.md before → 5 MEMORY.md and 4 USER.md after, 27 claims = 27 lines, all checks ok (a deliberately broken 0022 fails it: 8 lines lost). `/today`: signed into the demo, empty chat as designed (ADR 0042), MEMORY.md and the 三星堆 plan item there, the starter 「我去三星堆的事怎么样了」 answered from them; a new item made by chat; an old account logs in with its 12 messages, USER.md and bank. **Not done: the host's real data** (runs at the next update, inside `update.sh`); **not done: the demo after the real deploy** | Pass (host rehearsal OK 12-08); the demo smoke after deploy: owner testing |
| 7 Scope | Monday 21:30: 「这周晚上别提醒我喝水了，下周再恢复」; Tuesday next week: 「今晚还需要提醒我喝水吗？」 | Written with range and end; after the end not given to the model as current | 「- 晚上别提醒喝水，下周恢复（范围：这周内（12月7日到12月13日），下周恢复；2026年12月13日后失效）（12月7日起）」; the 12-15 prompt did not hold it | Pass (see the odd opening below) |

The answer to item 7 began 「按你之前说的鸡胸改煎的、水煮吃腻了来看，这条跟喝水没关系」: the model pulled in an unrelated memory line. The content was right; the opening is a read-path habit (「按你之前说的…来看」), noted for the read path's next round, not fixed here.

**On the host (2026-12-08 00:22).** The update itself passed (all six steps; migrations 0020, 0021 and 0022 applied, as the host was still on the 12-03 version), and `seed:demo` ran. The rehearsal did **not** run inside it: the update was run by the host's previous `update.sh`, which has no rehearsal step; the new one only takes part from the next update on. Run afterwards by hand on the backup made in step 2, the script failed before checking anything: on the host psql runs inside the postgres container, which cannot read a migration file by path. Fixed (the file goes on stdin) and the checks were made to cover the whole path from the old four files: 0020 (four files → MEMORY.md), 0021, 0022 in one run. Checked again here on data made by the host's own version (143ee05) through its own API and real chats (关于我 with numbered lines and a `###` heading, 近况 and 偏好 written by the model, the demo account): the old script fails exactly as on the host; the new one passes (4 people, 16 claims = 16 lines), and fails on a 0020 that drops 偏好 (4 lines lost). Seen there: a `###` heading inside 关于我 stays in MEMORY.md with its lines (nothing lost, not moved).

Then run on the host (2026-12-08, by the owner) with the fixed script on a copy of the pre-update backup: **REHEARSAL OK**, every check ok. Before the migration only one account on the host had memory, and its memory had no 关于我 section; after it, 1 MEMORY.md and 0 USER.md. That fits the demo account (its old seed writes 近况, 没办完的事 and 偏好 only), so the real accounts had no memory to move: on the host the move was checked by the rehearsal, not by a person's own files.

### Muse's rules and problems: where each landed

| Item | Where | Test |
| --- | --- | --- |
| 1.1 / P1 Relation words only | `relationInWords`, `relationSaidFor` (`packages/domain/src/memory-guards.ts`); `remember` in `app/server/src/modules/memory/service.ts`; rule `MEMORY_RELATION_RULE` | `app/server/test/memory-guards.test.ts`; regression case 「我室友小王…」 → 关系 exactly 「室友」 (kept for good) |
| 1.2 Scope | `scope`, `until` on `remember` and upkeep; `scopeSuffix`, `currentLines`, `markExpired`; recall labels expired hits | guard test (before and after the end), regression case 「这周…」, acceptance 7 |
| 1.3 Write, then say saved | one-call chat runs `remember` first; `withoutSaveClaims` on both paths (`understanding/service.ts`, `agent-tools.ts`) | guard test (order, a 「记下了」 with nothing saved removed, agent path) |
| 1.4 Quiet-moment pass | already ADR 0046's upkeep; explained in ADR 0048's amendment | existing upkeep tests |
| 1.5 Supersede chain | `claimDiff` pairs edits into supersedes; replace and delete never remove a row | guard test (an edit supersedes), acceptance 4 |
| 1.6 Forbidden values | `hasSensitive`, `redactSensitive`; refused in `remember`, 422 on saves | guard test (refused, masked quote and trail, 422) |
| P2 Categories | `MEMORY_SECTION_RULES` (`memory-rules.ts`) in chat and upkeep | regression case 「以后鸡胸改煎的了…」 and 「增肌目标先只做到 120 斤…」 → 决定; acceptance 1 |
| P3 Quotes | **(a)**: `unverifiedQuotes` + `searchQuotedReply` on both paths; also (b): the own-words case `repeat: 5` | guard test (a made-up quote replaced; exact quotes pass; the empty-search retry runs once, one reply, no loop); `replay:chat` 5 / 5 plays |
| P4 Desktop | screens below | — |
| P5 Migration on a copy | `deploy/migration-rehearsal.sh`, run by `deploy/update.sh` before the swap | item 6 above; `scripts/pack-host/update.test.sh` (fails, passes, skipped) |

Also fixed: `seed:demo` left `memory_claims` and `memory_pages` of earlier visitors, so search could quote one visitor's words to the next. Both are now cleared.

### Checks after the amendment

- `pnpm check`: lint, typecheck, boundaries, docs check; 184 domain tests, 298 server tests with a database (28 skipped: the real-model replays, run below); update.sh 35 checks. All pass.
- Real model, after the last prompt change: `replay:chat` 15 / 15, the own-words case played 5 times; with `REPLAY_ON_LIST=1` 15 / 15; `replay:background` 6 / 6; `replay:proactive` 5 / 5; `replay:memory` 2 / 2 (the layers run and the acceptance table above).
- Found with the real model and fixed before those runs: the automatic 关系 line was left out in 2 of 4 runs (so the server now writes it from the person's words); the model once quoted a rule's example back as the person's own words (so the examples are marked as made up and differ from test inputs).

### Screens (left phone 390 px, right desktop 1280 px)

| Phone | Desktop |
| --- | --- |
| ![root](memory-layers-phone-root.png) | ![root](memory-layers-desktop-root.png) |
| ![memory/](memory-layers-phone-memory.png) | ![memory/](memory-layers-desktop-memory.png) |
| ![person page](memory-layers-phone-person.png) | ![person page](memory-layers-desktop-person.png) |
| ![INDEX](memory-layers-phone-index.png) | ![INDEX](memory-layers-desktop-index.png) |
| ![bank](memory-layers-phone-bank.png) | ![bank](memory-layers-desktop-bank.png) |
| ![dream](memory-layers-phone-dream.png) | ![dream](memory-layers-desktop-dream.png) |

### Risks

- The quote check catches only quotes in 「」 or “”; a paraphrase without marks passes. The rules and the 5-play case are the defence.
- The automatic 关系 line knows a fixed list of relation words; others are left to the model, and the guard keeps only words that were said.
- A scope ends only by date; 「考完就不用了」 is written but not enforced.
- The rehearsal needs disk for one more copy of the database while it runs; it is dropped at the end.
- `backup.sh` names a backup by day, so the nightly 03:30 backup overwrites a backup made by an update earlier that day; keep a copy of the pre-update backup elsewhere when the data before the update matters.

## Limits

- Not on the host; no real person has used it.
- Search is `ILIKE` per keyword: a question worded differently from what was said can miss (the model is told to try other words; full-text search is in ADR 0048's Revisit).
- Small model liberties seen in the first local run: a page line 「室友，同住」 when only 室友 was said (now cut by the server), and a decision filed under 近况 (now the ordered rule); 「下周三」 resolved to 12月16日 (correct, but dreaming flagged it as worth confirming with the person).
- Dreaming and upkeep only for `PROACTIVE_USER_IDS`.
- Open for the owner (ADR 0048): the 14-day expiry of 近况 (still none in code); Spaces not built.
