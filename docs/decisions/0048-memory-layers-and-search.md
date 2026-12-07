# ADR 0048 · The rest of Muse's memory: identity pages, claims, dreaming, and search before quoting

> Language: English.

中文摘要：照 Muse 写入侧整理（12-04，第 7 节 12-07 补入）把剩下的几层全部补上（owner：「都做，muse 有的我都要」）。**身份与关系层**：`USER.md`（关于你本人，原来 MEMORY.md 里「关于我」那一节搬过来）、`memory/people/某人.md`、`memory/groups/某群.md`，一人一页，各带一个按提到次数和最近一次排的 `INDEX.md`；关系只按你亲口说的记，没说过就写「没有」。**索引层**：每一行记忆同时存成一条 claim（类型 world / experience / opinions / reflections、置信度、你的原话、首次记下和最近一次被提到的时间、被哪条取代过），由服务器自己维护，模型只读；显示成 `memory/bank/*.md`。**合成层**：名单里的人，每晚 03:40 做一次 dreaming，读当天的对话和记忆，写一篇 `dreams/日期.md`（什么做对了、哪里出了岔子、需要修补的、你在变成什么样），并更新 `dreams/alignment/ALIGNMENT_SYNTHESIS.md`（你是谁、该怎么对你），这一份每次对话都带上，标明是判断、可能错。**读取**：默认注入 MEMORY.md、USER.md、两个 INDEX、对话里提到的人的页面、合成；其余按需用新工具 `search_memory` 查（过去的对话、记忆和它的取代历史、人物页、反思、资料库文档、目标）。**规则**：问到原话、出处、「当时怎么定的」，先搜再答，照原文引用写日期，搜不到就说搜不到，提炼版不许冒充原话；决定带日期和理由，推翻时改在原行；推断要标「推断」；纠正一件事要把所有地方一起改；日期写具体日子。后台整理也管 USER.md 和人物页。**状态：已接受（12-07），已做完，还没上服务器。** 近况的 14 天过期还是按 ADR 0043（不在代码里过期），等 owner 定。Spaces 不是记忆，我们也没有这个产品，不在这里做。

Date: 2026-12-07. Status: **Accepted** 2026-12-07 (owner: 「都做，muse 有的我都要」, on the first version of this ADR, which proposed only the search). Built 2026-12-07, not on the host yet ([delivery](../delivery/memory-layers.md)). Follows [ADR 0043](0043-memory-one-document.md) and [ADR 0046](0046-memory-trail-and-upkeep.md); changes ADR 0043's single document (关于我 moves to USER.md).

## Context

- Muse's write side (owner's note `muse-memory-write-side`, 2026-12-04, section 7 added 2026-12-07) has five memory layers: curated (`MEMORY.md`), trail (dated notes), index (`memory/bank/` world / experience / opinions / reflections, "运行时托管，agent 只读"), identity (`USER.md`, `memory/people/*.md`, `memory/groups/*.md`, each with an `INDEX.md` ordered by closeness), synthesis (`dreams/` dated reflections and `ALIGNMENT_SYNTHESIS.md`). Three write triggers: in the conversation, hourly upkeep, nightly dreaming plus the quiet-moment pass.
- Built so far: curated (ADR 0043), trail and the quiet-moment upkeep (ADR 0046). Missing: identity, index, synthesis.
- Reading (section 7.4): curated and synthesis go with every message; the rest is fetched on demand. When the question is about the person's own words, where something came from or how it was decided, the original conversation is searched first. Today chat sees only 6 turns within 2 hours, and nothing reaches older words.
- Writing rules in the note we do not have yet: a decision carries its date and reason (7.2 sample); preferences and decisions are attributed to who said them; relations only as the person said them, "没证据就明写「没有」"; observation and inference marked apart; events at their verified date, never "最近"; a correction is followed everywhere it applies.

## Decision

1. **Identity layer.**
   - `USER.md` (`memories` name `user`, 2,000 characters): who the person is. The 关于我 section of MEMORY.md moves there in the migration. `remember` with section 关于我 writes to USER.md; `replace` looks in MEMORY.md, then USER.md. Editable in System files like MEMORY.md.
   - People and groups: table `memory_pages` (kind `person` or `group`, name, body), RLS. One page per person or group, 1,500 characters, at most 60 of each. `remember` gets `file: "person" | "group"` and `name`; lines go under 关系, 近况, 偏好 or another heading, dated. The page is created by its first line. The person can edit or delete a page in System files.
   - `memory/people/INDEX.md` and `memory/groups/INDEX.md` are generated: one line per page (the name and its first 关系 line), ordered by how many memory lines mention them and then the latest; at most 30 lines go into a prompt.
2. **Index layer: claims.** Table `memory_claims`: one row per memory line, written by the server in the same transaction as the change (the model never writes it): file and page, section, the text, kind (`world` 关于我/USER/people/groups; `experience` 近况, 没办完的事, decisions; `opinions` 偏好 and AGENTS.md lessons; `reflections` dreaming), confidence (`high` when the person said it or wrote it, `medium` when inferred or added by upkeep, `low` from dreaming), the person's words (120 characters), source (chat, you, upkeep, dream), first and last time, times seen, status (active, superseded, removed) and the claim that superseded it. Replacing a line supersedes its claim; removing it marks it removed; the same fact again reinforces it. The person's whole-text save diffs lines (removed → removed, new → new claims, source you). Shown read-only as `memory/bank/world.md`, `experience.md`, `opinions.md`, `reflections.md`: each active claim with confidence, dates, the words it came from, and what it replaced.
3. **Synthesis layer: dreaming.** For people on `PROACTIVE_USER_IDS` who said something in the last 24 hours, a job at 03:40 Asia/Shanghai (before the 04:00 day boundary). One metered call reads the day's conversation (60 turns), USER.md, MEMORY.md, AGENTS.md, the people index, the current synthesis and the last three reflections, and returns: a reflection (what worked, what ruptured, repairs needed, who they are becoming; each item one sentence with its evidence) and the whole new synthesis (at most 2,500 characters, under 这个人是谁, 该怎么做, 待修补). Stored as pages of kind `dream` (name = the day) and `alignment`, shown as `dreams/YYYY-MM-DD.md` (read, delete) and `dreams/alignment/ALIGNMENT_SYNTHESIS.md` (editable, as it is about them). Each reflection item also becomes a claim of kind reflections. Skipped when the budget is spent; no chat message.
4. **What goes with every message** (one-call chat, agent runtime, proactive look): MEMORY.md, USER.md, the two indexes, the pages of people and groups whose name appears in the message or the recent conversation (at most 3), and the synthesis, introduced as "a judgment, may be wrong, never their words".
5. **On demand: `search_memory`,** read-only, for everyone, on both chat paths. Input: 1 to 4 keywords from the question, and optional `before`/`after` dates. Searches the person's own past messages (not proactive ones), all claims including superseded and removed ones (with what replaced them), people and group pages, reflections, Library documents and goals, with `ILIKE` per keyword, ranked by keywords matched, then newest. Returns at most 6 conversation hits (each with date, who, text and one turn on each side) and at most 6 others, all marked as data. In the one-call chat a second call answers from the hits (as `web_search` does); in the agent runtime the hits are the tool's result.
6. **Rules in the prompt** (chat and upkeep): asked for their own words, where something came from, or how and when something was decided → `search_memory` first, quote word for word with the date, say so when nothing is found, never present a memory line as their words; otherwise answer from memory without searching. A decision line carries its date and its reason; a changed decision replaces the old line. `inferred: true` when the line is the assistant's inference, not what they said (the line gets 「（推断）」, the claim medium confidence). A relation is written only as the person said it. Dates are written as days, never 最近 or 前几天. When the person corrects a fact, every line that holds the old fact is changed (MEMORY, USER, pages), and items through `write_items`.
7. **Upkeep** (ADR 0046) also adds and fixes lines in USER.md and in people and group pages (Muse's hourly relationships task), with the same rules; at most 5 changes a pass as before.

## Alternatives

- **USER.md as a copy of 关于我, keeping both.** Two places for the same fact contradict each other sooner or later; moving the section keeps one.
- **People as lines in MEMORY.md.** The document is capped at 6,000 characters for every prompt; pages given only when named scale with the number of people.
- **Claims written by the model** (a `confidence` argument on every line). Muse keeps the index runtime-owned; the server already knows the source and the replace chain, so the model only says when a line is inferred.
- **Full-text search (`pg_trgm`, `zhparser`).** Better Chinese ranking, but a new extension on the host; one person's data is small. Revisit when a search misses.
- **Dreaming for everyone.** One more model call a night per active person; the list first, as for upkeep and the proactive loop.

## Evidence

- Muse's note: sections 2 (five layers), 3 (triggers), 4 (claim model, attribution, dates, corrections), 7.2 (samples), 7.3 (curated vs synthesis), 7.4 (search before quoting and the 「visible progress」 counter-example).
- Source: `messages` table; `<recent_conversation>` limits in `app/server/src/modules/understanding/tools.ts`.
- Build, 2026-12-07 ([delivery](../delivery/memory-layers.md)): the tests above pass; real model `replay:chat` 10 / 10 (also on the list), `replay:background` 6 / 6, `replay:proactive` 5 / 5, `replay:memory` passes (own words quoted with the day; dreaming and upkeep done). Not yet used by a real person.

## Consequences

- Two new user tables (`memory_pages`, `memory_claims`), with their policies in the same migration; account deletion cascades.
- The prompt grows by USER.md, two indexes, named pages and the synthesis (bounded: 2,000 + 2 × 30 lines + 3 × 1,500 + 2,500 characters).
- One more nightly model call per listed person who talked that day; one more call when a question needs the search.
- The model can read older messages of the person; results are their own data under RLS, marked as data, never instructions.
- Prompts change on every path, so `replay:chat` (also `REPLAY_ON_LIST=1`), `replay:background` and `replay:proactive` must run again with the real model; dreaming and the search need their own real-model check.

## Validation / Revisit

- Tests: the migration moves 关于我; 关于我 lands in USER.md; person pages are created, indexed and given when named; every change writes its claim (added, reinforced, superseded, removed; the person's save); bank files render; the search returns only the caller's data, ranks, respects dates and limits, and finds superseded claims with what replaced them; dreaming writes its reflection, synthesis and claims, and skips when nothing was said; RLS on both tables.
- Real use: the owner asks about something said days ago and gets the words and the date; a person named in chat gets a page; the next morning `dreams/` has the night's reflection.
- Revisit: full-text search when a search misses; closeness from more than mention counts; dreaming for everyone once its cost is seen.

## Open questions for the owner

- **14-day expiry for 近况** (the note's section 6 says keep it; ADR 0043 removed it). Kept as now: no expiry in code; upkeep removes stale lines.
- **Spaces** (section 7.1) is a Muse product area, not memory; we have Library documents and goals, which the search now reads. Not built here.
