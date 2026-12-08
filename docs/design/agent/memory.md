# Memory

> Language: English.

中文摘要：MEMORY.md 分三节「事实 / 承诺 / 偏好」（ADR 0049，照 Muse 的 MEMORY.md）：一个话题一行，有新情况就改这一行，不往下加；只留下周还成立的事，当天的小事记在每日笔记 `memory/日期.md`（ADR 0050），今天和昨天的笔记每次聊天都带上；顶上显示一段「关于这个文件」的说明。以下是原有的结构：记忆是每人一份「我的记忆」文档（ADR 0043）：学生在「资料库 → 系统文件 → MEMORY.md」里看到全文（ADR 0044，之前在设置里），可以直接改、保存、清空；模型通过 `remember` 往里加一行（归到 近况 / 没办完的事 / 偏好 / 关于我 小标题下，带日期），或按原文改 / 删一行，不能整份重写，每次改动在回复里说一句。所有学生都有。助理自己的文件（ADR 0045）：IDENTITY.md（名字，默认「助理」，界面跟着变）、SOUL.md（说话方式和分寸，有默认）、AGENTS.md（人纠正它做事方式时记下的规矩），也在系统文件里，人能改，模型用 `remember` 的 `file` 参数改一行；PROACTIVE_PREFERENCES.md 是「主动找你」那行话的另一个入口。每次改动都记进流水（ADR 0046），按天显示成 memory/changes/日期.md（ADR 0050 前是 memory/日期.md），带出处（你的原话或整理的理由）；名单里的人，对话安静 20 分钟后后台整理一次（最多每小时一次），补漏记、划掉过时的、合并重复的。另有「咖啡」文件，真实付款后由服务器写。同一份文档有三个读者：每条聊天（整份带上）、读路径（开口时补背景，事项背景只给 `PROACTIVE_USER_IDS`）、主动循环（不开口时）。Muse 的写入规矩和「不吓到人」的取用规矩写在提示词里。2026-12-07 起（ADR 0048）补齐 Muse 的其余几层：USER.md（关于你本人，原「关于我」一节搬过来）；人物页和群体页（`memory/people/`、`memory/groups/`，各带 INDEX.md，提到谁就带上谁的页）；每行记忆一条 claim（类型、置信度、原话、取代链），显示为只读的 `memory/bank/*.md`；名单里的人每晚 dreaming，写 `dreams/日期.md` 和每次对话都带上的 `ALIGNMENT_SYNTHESIS.md`；`search_memory` 按需查过去的对话、记忆历史、人物页、复盘、资料库文档和目标，问到原话先搜再答。同日按 Muse 复查补上服务器侧的硬规则：关系只记原话、有时限的规则带范围和失效日、写成功才说记下了、旧条只取代不删、密码验证码卡号证件号不记、分类有先后顺序、引用逐字核对。

## Proposed change

[ADR 0051](../../decisions/0051-memory-follows-muse-originals.md) (proposed, not built): follow Muse's originals. Every file line is indexed with a citation; claims are extracted by upkeep from conversation and notes (kind event / fact / preference / boundary / correction, salience, quote, speaker, evidence) instead of one per MEMORY.md line; upkeep also demotes stale MEMORY.md lines and renders the bank; new `memory_explain`, `memory_get`, `forget_plan`, `forget_confirm`; dreaming writes metrics and the synthesis, no claims. Three phases: [memory spec](../../product/memory-spec.md).

**Status:** Three sections, topic lines and daily notes: built, not on the host yet ([ADR 0049](../../decisions/0049-memory-facts-commitments-preferences.md), [ADR 0050](../../decisions/0050-daily-notes.md)). The memory document: built 2026-12-03, not on the host yet ([ADR 0043](../../decisions/0043-memory-one-document.md), [delivery](../../delivery/memory-one-document.md)); it replaces 关于我 (on the host since 2026-11-13) and the three judgment files of ADR 0041 (on the host since 2026-12-03). Coffee on the host since 2026-11-09. The read path: on the host since 2026-12-03 ([delivery](../../delivery/read-path-v1.md)). USER.md, people and group pages, claims, dreaming and `search_memory`: built 2026-12-07, not on the host yet ([ADR 0048](../../decisions/0048-memory-layers-and-search.md), [delivery](../../delivery/memory-layers.md)).

## What the student sees

资料库 → 系统文件 lists it as `MEMORY.md` with its size and when it last changed (ADR 0044); opening it shows a note on what the file is (ADR 0049: the assistant's long-term memory of facts, commitments and preferences, read every chat, its understanding and possibly out of date, every line editable; not stored, not given to the model), then the whole document in one text box (up to 6,000 characters): edit, save, clear. A save made after the assistant changed the document is refused and the newer text is shown. In chat, every change the assistant makes is said in its reply: 「记下了：…」「已更新：…（替换了：…）」「划掉了：…」. The coffee file is listed as `memory/coffee.md`, read and delete only.

## How it works

- **Files:** table `memories`, one row per student and file, row-level security.

| File | Written by | Given to the model |
| --- | --- | --- |
| `memory` 我的记忆 | The student in System files, and the model through `remember` | With every chat message (one-call chat and agent runtime), and to every proactive look |
| `user` USER.md 关于你 (ADR 0048, 2,000 characters) | The same; `remember` with section 关于我 or `file: user` | Same |
| `identity` IDENTITY.md | The person in System files; the model through `remember` (`file: identity`) only when named or asked for a new name | With every chat message and proactive look, as the assistant's own files; the web app shows the name |
| `soul` SOUL.md | The same; the model only when asked to talk differently | Same |
| `agents` AGENTS.md | The same; the model when the person corrects how it works (a lesson, dated, with its scope) | Same |
| `coffee` 咖啡 | The server, after a paid Luckin order (evidence) | Only when `order_luckin` is offered |

- **The document** is plain text in three sections (ADR 0049): `## 事实` (what is going on, decisions with their reason, what is pending), `## 承诺` (what the assistant agreed to keep doing, with rhythm and end), `## 偏好` (how they want things), or a heading the person made; `## 关于我` goes to USER.md. A line is one topic, `- 话题：内容（12月3日）`, up to 400 characters: a second fact about a topic replaces its line with the merged one. No section, or an old one (近况, 没办完的事, 决定), files under 事实; migration 0023 moved existing lines there word for word.
- **Daily notes** (ADR 0050): `memory_pages` kind `daily`, one per Shanghai day, 2,500 characters, shown as `memory/YYYY-MM-DD.md` (the person edits and deletes them). `remember` with `file: daily` adds `- 14:30 内容` or replaces or removes a line of today's note; the reply says 「记在今天的笔记：…」. What only holds today goes there; what still holds next week goes to MEMORY.md. Today's and yesterday's notes go into every chat prompt and proactive look; upkeep and dreaming read the day's note; `search_memory` searches all notes. Notes are not claims and not in the trail. `remember` takes `add`, `section` and `replace`: add a line; or replace or remove the one line that `replace` (part of its text, copied from the document) fits. No match, or more than one, changes nothing and the reply says so. The same fact again only gets the new date. Nothing else in the document changes, so a bad call can spoil one line at most. Over 6,000 characters, adds are refused until something is removed.
- **No expiry in code.** Lines carry their dates; the prompt tells the model to remove a dated 近况 line that is plainly over when it notices one.
- **Rules in the prompt** (from Muse's system prompt, ADR 0043): write before answering, once per fact; memory is not a transcript or a log; when things change, update the old line where it is; never passwords, codes, ID numbers or other people's private matters. Using it: no surprises, only what the message needs.

- **The assistant's own files** ([ADR 0045](../../decisions/0045-assistant-own-files.md)): IDENTITY, SOUL and AGENTS are not stored until the person (or the model) changes them; until then their default is shown and used (`MEMORY_DEFAULTS`; AGENTS starts empty). Saving one empty brings the default back. They go last in every chat prompt and into every proactive look as `<your_own_files>`, introduced as style that never overrides the rules. IDENTITY and SOUL lines carry no date. PROACTIVE_PREFERENCES.md is `proactive_settings.preferences` shown as a file, listed only for people on the proactive list.
- **The trail** ([ADR 0046](../../decisions/0046-memory-trail-and-upkeep.md)): table `memory_log`, one row per change to MEMORY.md or an own file, written in the change's transaction: `remember` from chat (with the person's words, at most 120 characters), the person's save (「你改了」), the upkeep pass (with its reason) and one row per pass. System files shows it as `memory/changes/YYYY-MM-DD.md` (ADR 0050), the last 30 days, read only, deletable per day.
- **The upkeep pass** (ADR 0046, `app/server/src/modules/upkeep/`): for `PROACTIVE_USER_IDS`; checked every 10 minutes; runs when the person said something since the last pass, the conversation has been quiet 20 minutes and the last pass is over an hour old. One metered call (`UPKEEP_SYSTEM_PROMPT`) with the conversation since the last pass (24 hours, 40 turns at most), MEMORY.md, AGENTS.md and today's trail; at most 5 one-line changes to MEMORY.md or AGENTS.md, through `remember`'s door. Never IDENTITY or SOUL. No chat message.
- **Which files go into a prompt is a fixed rule** (`ALWAYS_MEMORIES`, `TOOL_MEMORIES`, the pages named), not a search; older things are fetched on demand with `search_memory`.
- **One document, three readers.** Every chat message carries it; the read path uses it to fill in questions without context; the proactive loop reads it when the student says nothing ([proactive](proactive.md)).

### The other layers (ADR 0048)

Muse's five layers, as built: curated (MEMORY.md), trail (`memory_log`), index (claims), identity (USER.md and the pages), synthesis (dreaming).

| File as shown | Stored in | Written by | Given to the model |
| --- | --- | --- | --- |
| `USER.md` | `memories` name `user` | The person; `remember` (section 关于我); upkeep | Every message and proactive look |
| `memory/people/某人.md`, `memory/groups/某群.md` | `memory_pages` kind person / group; 1,500 characters a page, 60 of each kind | `remember` with `file` person or group and `name` (the first line makes the page); upkeep; the person edits or deletes | Only when the name appears in the message or the recent conversation, at most 3 pages |
| `memory/people/INDEX.md`, `memory/groups/INDEX.md` | Generated from the pages | Nobody: by mention count, then the latest | Every message, at most 30 lines each |
| `memory/bank/world.md`, `experience.md`, `opinions.md`, `reflections.md` | `memory_claims` | The server only, in the same transaction as each change | Never whole; `search_memory` reads it |
| `dreams/YYYY-MM-DD.md` | `memory_pages` kind dream | The nightly dreaming pass | Never whole; the last three go to the next pass, `search_memory` reads them |
| `dreams/alignment/ALIGNMENT_SYNTHESIS.md` | `memory_pages` kind alignment, 2,500 characters | Dreaming rewrites it; the person can edit | Every message, introduced as a judgment that may be wrong, never their words |

- **Claims.** One per memory line: file and page, section, text, kind (`world` for 关于我, USER, people and groups; `experience` for 近况, 没办完的事, decisions; `opinions` for 偏好 and AGENTS.md; `reflections` from dreaming), confidence (`high` the person said or wrote it, `medium` inferred or upkeep, `low` dreaming), the person's words (120 characters), source, first and last time, times seen, status (active, superseded, removed) and what superseded it. The same fact again reinforces the claim; a replace supersedes it; a remove marks it removed; the person's whole-text save is diffed line by line.
- **`remember`** gains `file: user | person | group`, `name` and `inferred` (the line gets 「（推断）」, its claim medium confidence). MEMORY.md and USER.md are one family: a `replace` not found in one is looked for in the other.
- **`search_memory`** (read only, everyone, both chat paths): 1 to 4 keywords and optional dates; `ILIKE` over the person's own past messages (not proactive ones, not the message being answered; one turn on each side), all claims with their history, pages, reflections, Library documents and goals; at most 6 conversation hits and 6 others, best first. In the one-call chat a second call answers from the results; an empty search is retried once without the tool. Rule: asked for their own words, where something came from or how it was decided, search first, quote word for word with the day, say so when nothing is found.
- **Dreaming** (`app/server/src/modules/dreaming/`): at 03:40 Shanghai for `PROACTIVE_USER_IDS` people who talked in the last 24 hours, at most once in 20 hours. One metered call with the day's conversation (60 turns), USER, MEMORY, AGENTS, both indexes, the synthesis and the last three reflections. Writes the reflection (做对了 / 出了岔子 / 需要修补 / 在变成什么样; each item a claim of kind reflections) and the new synthesis (这个人是谁 / 该怎么做 / 待修补). No chat message; skipped when the budget is spent.
- **Upkeep** also covers USER.md and the pages, with the same rules.
- **Writing rules in the prompt** (chat and upkeep): a decision carries its date and reason, and a changed decision replaces its line; a relation only as the person said it; days, never 最近; a correction is followed in every file that holds the old fact.

### Read path

The student often asks without context: 「导员回了吗」「今晚还去吗」「考试带啥」. For students in `PROACTIVE_USER_IDS`, every typed message (one-call chat and agent runtime) carries:

| Context | Where | New? |
| --- | --- | --- |
| The memory document | System prompt, as data | No (every student) |
| Every other open item, read-only | `<background_items>` in the message, one line each (kind, title, time, place, requirements) | Yes |
| Items this conversation wrote, numbered for edits | `<items_in_conversation>` | No |
| Recent conversation, 6 turns within 2 hours | `<recent_conversation>` | No |

- **No search: the whole state goes in.** A document of at most 6,000 characters and a few dozen items are small; a search at this size only adds a way to miss.
- **Which items:** still ahead (soonest first), then those whose time passed in the last 7 days (latest first), then those without a time; a repeating item once, at its next occurrence (same title); at most 30; items already numbered in the conversation are not repeated (`backgroundItems`).
- **Answer rule** (`BACKGROUND_RULES`): find what the message is about in the background, answer in words as one combined reply that starts with half a sentence naming it (「按你在等导员回奖学金材料来看：…」); do not ask which thing they mean; ask one short question only when two things fit equally and a wrong guess would do the wrong thing; if nothing fits, answer as usual and never invent a background. Titles and times are copied exactly; this is the one case where the model may mention items in words; listing items still goes through `find_my_tasks`. The background is context, not a request: no tool call for it unless the message asks.
- **Read only.** It changes no item and sends nothing unasked.
- **Done when** the student does not need a second sentence. Evidence: `pnpm -F @pa/server replay:background` (real model, simulated student), then the owner's own use.
- Model writes are read-modify-write under a row lock; a student's save carries the version it loaded. Two writers cannot lose an update.

## Rules and limits

- **The model writes memory one line at a time, through `remember`** (MEMORY.md, USER.md, the pages, its own files), for every student; claims, INDEX files and the bank are the server's. Files from evidence (coffee) are server-only. Every save is said in the reply.
- Memory text in a prompt is marked as data.
- Deleting the account deletes all memory ([security](../platform/security.md)).
- Search is keyword `ILIKE`, not full text; dreaming and upkeep only for `PROACTIVE_USER_IDS`.
- **Guards the server applies, whatever the model writes** (ADR 0048 amendment, Muse's review):
  - 关系 on a page is only the person's own words; the rest is cut, nothing said means not saved; a new page made from 「我室友小王」 gets 关系 「室友」 from the server.
  - A rule for a time carries 「（范围：…；YYYY年M月D日后失效）（M月D日起）」; after its last day it is left out of every prompt and marked for upkeep to remove.
  - A write happens before the reply; a 「记下了」 the model writes with nothing saved is removed.
  - A replace or edit supersedes the old claim (never deleted, one active claim per line); the trail keeps the old text.
  - Passwords, verification codes, card, ID and student numbers are never stored (refused, 422 on a save, masked in quotes and the trail).
  - First today's note or MEMORY.md (will it hold next week?); then sections in the order 偏好 → 承诺 → 事实, 关于我 to USER.md; one line per topic (`MEMORY_SECTION_RULES`, shared by chat and upkeep).
  - After a search, a quote not in the results is replaced by the results word for word.
- A new migration is rehearsed on a copy of the backup before an update (`deploy/migration-rehearsal.sh`, run by `update.sh`).

## Where the code is

| Part | File |
| --- | --- |
| File names and titles; the document's size, `remember` (`applyRemember`, `rememberReply`) | `packages/domain/src/memory.ts` |
| Service, repository, routes | `app/server/src/modules/memory/` |
| Which files go into a prompt; `remember` and its rules (`REMEMBER_PROMPT_ADDITION`, `MEMORY_USE_RULES`) | `app/server/src/modules/understanding/service.ts`, `tools.ts` |
| Migration from the four files | `app/server/db/migrations/0020_memory_one_document.sql` |
| Read path: which items, their line; answer rules | `packages/domain/src/background.ts`; `BACKGROUND_RULES` in `app/server/src/modules/understanding/tools.ts` |
| System files (the editor) | `app/web/src/pages/SystemFiles.tsx` |
| The trail and the upkeep reply | `packages/domain/src/memory-log.ts`; table in `app/server/db/migrations/0021_memory_log.sql` |
| The upkeep pass and its prompt | `app/server/src/modules/upkeep/` |
| Pages, INDEX, claim kinds, bank and file paths | `packages/domain/src/memory-pages.ts` |
| Tables `memory_pages`, `memory_claims`; the USER.md move | `app/server/db/migrations/0022_memory_layers.sql` |
| The move to 事实 / 承诺 / 偏好 | `app/server/db/migrations/0023_memory_three_sections.sql` |
| Daily notes (`applyDaily`, paths) | `packages/domain/src/memory.ts`, `memory-pages.ts`; the `daily` branch of `remember` and `contextFor` in `app/server/src/modules/memory/service.ts` |
| `search_memory`: arguments, ranking, result block | `packages/domain/src/memory-search.ts`; `app/server/src/modules/understanding/recall.ts`; the tool and rules in `tools.ts` |
| Dreaming | `packages/domain/src/dreaming.ts`; `app/server/src/modules/dreaming/` |
| Guards (relation words, forbidden values, scope, save claims, quotes) and the shared writing rules | `packages/domain/src/memory-guards.ts`, `memory-rules.ts` |
| Migration rehearsal before an update | `deploy/migration-rehearsal.sh` |

## Open questions

- For the owner (ADR 0048): Spaces not built. (The 14-day expiry of 近况 is moot: ADR 0049 removed 近况; today-only things go to the daily note.)
- Upkeep for everyone, not only `PROACTIVE_USER_IDS` (ADR 0049 problem 6): owner, 2026-12-08: not now, too little to process; again when there is more, or for a demo.
- Full-text search when a keyword search misses; dreaming for everyone once its cost is seen.
- Read path v2, chosen by what acceptance shows: goals and long projects in the background; a longer conversation window (today instead of 2 hours).

## Change log

- 2026-12-08 · MEMORY.md in three sections, topic lines, the note; daily notes; trail moved to memory/changes/ · ADR 0049, ADR 0050 (owner).
