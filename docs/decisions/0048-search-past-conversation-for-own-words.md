# ADR 0048 · Asked for the person's own words, search the past conversation first

> Language: English.

中文摘要：照 Muse 写入侧整理的第 7 节（12-07 晚补入）补一块读取规则：**问到原话、出处、「当时怎么定的」，先搜原对话再答，提炼版不许冒充原话。** 现在聊天只看得到最近 2 小时内的 6 轮对话，更早的原话模型根本拿不到，只能凭 MEMORY.md 里的提炼版作答，这正是 Muse 那次「visible progress」出错的样子。做法：给聊天加一个只读工具 `search_conversation`（按几个关键词搜这个人自己过去的对话，返回命中的几条原话，带日期和前后各一条），加一条规则：问到原话 / 出处 / 当时怎么定的，先搜再答；引用时写明日期、照原文；搜不到就说搜不到，不拿记忆里的转述当原话。顺带两条写入规矩（第 7.2 节样例）：决定要带日期和理由；推翻旧决定时改在同一行里。所有人都有，不需要额外的模型调用。夜间 dreaming（合成层）、人物页、claim 和置信度、工作区这几块不在这一步，理由见下。**状态：提议中，等 owner 确认。**

Date: 2026-12-07. Status: **Proposed** (owner: 「照着这个文档实现」, on Muse's note `muse-memory-write-side`, 2026-12-04, with section 7 added 2026-12-07). Follows [ADR 0043](0043-memory-one-document.md) and [ADR 0046](0046-memory-trail-and-upkeep.md).

## Context

- Sections 1 to 6 of Muse's note were built on 2026-12-03: one memory document (ADR 0043), the trail with sources and the upkeep pass (ADR 0046). Neither is on the host yet, and the upkeep prompt has not run against the real model. The note's gap list puts synthesis (dreaming) third, "等 1、2 稳了再说".
- Section 7 (added 2026-12-07) is new. Most of it describes Muse (the workspace next to memory, one sample per layer, curated vs synthesis). The part that asks something of us is 7.4: answers come from the distilled memory by default, and when the question is about the person's own words, where something came from or "how was it decided then", the original conversation is searched first. Muse failed this once because it answered from its paraphrase.
- Today chat sees the memory document and, as `<recent_conversation>`, at most 6 turns within 2 hours. Older words exist (table `messages`, every turn, under RLS) but no tool reaches them. Asked 「我上周说的那句原话是什么」, the model can only paraphrase MEMORY.md, which is exactly the failure Muse named.
- The trail (ADR 0046) quotes up to 120 characters of the person's words per memory change. That shows where a memory line came from, but not a conversation in which nothing was saved.
- Section 7.2's curated sample, 「2026-12-07 定版——…，因为看着 130 没动力」, keeps the decision's date and its reason in the line, and the earlier idea is replaced in the same line. Our rules already say "update the old line where it is"; they say nothing about the reason.

## Decision

1. **A read-only tool `search_conversation`,** offered with every chat message (one-call chat and agent runtime), for everyone. Input: `keywords`, 1 to 4 short words or phrases from the question (Chinese text has no word breaks, so the model picks them); optional `before`/`after` dates. It searches only this person's own `messages` (both directions, not messages a proactive look sent), with `ILIKE` per keyword, and ranks by how many keywords a message holds, newest first. It returns at most 6 hits, each with its date and time, who said it, the text (at most 300 characters around the match) and one turn before and after. It is never a source of permissions: the text comes back marked as data.
2. **The rule, in the prompt next to the memory rules:** when the person asks for their own words, where something came from, or how and when something was decided ("我原话怎么说的", "这条哪来的", "当时怎么定的", "我什么时候说过…"), call `search_conversation` before answering, and answer from what it returns: quote it word for word with its date. If nothing comes back, say so and say what the memory document holds, labelled as a summary. A line in the memory document is never presented as the person's words. For everything else, answer from memory as now, with no search.
3. **Two writing rules** (section 7.2): a decision line carries its date and its reason when the person gave one; when a decision changes, the line is replaced where it is (old idea out, new one in, with the new date), never kept as two lines. Added to `REMEMBER_PROMPT_ADDITION` and to the upkeep prompt.
4. **Not in this step,** each for a reason:
   - **Dreaming (the synthesis layer, 7.3):** the note's own order says after the trail and upkeep are stable, and they have not run on the host or against the real model yet.
   - **People and groups pages, claims with confidence, the index layer:** these become worth having once the document no longer fits a prompt (6,000 characters today); the read path decided against search at this size.
   - **The workspace (7.1):** Library documents and goals already exist and are read by their own tools; 7.1 describes them, nothing to build.
   - **Expiry:** the note's section 6 says to keep a 14-day expiry for 近况. ADR 0043 removed expiry in code (owner's decision, 2026-12-03), and the upkeep pass now removes dated 近况 lines that are over. Not changed here; open question below.

## Alternatives

- **A longer `<recent_conversation>` window** (today instead of 2 hours). Cheap, but the questions in 7.4 are about last week, and every message would carry the extra text.
- **Full-text search (`pg_trgm` or `zhparser`).** Better ranking for Chinese, but a new extension on the host; one person's messages are a few thousand rows, and `ILIKE` over the `(user_id, created_at)` index is fast enough. Revisit if a search is slow or misses.
- **Search whenever memory is used** (always fetch the source). One more step on every message for no gain on most questions; Muse's rule is to search only when the question is about the source.
- **Link each memory line to its message** (Muse's `memory_explain`). The trail already holds the words; the search covers conversations where nothing was saved, which a link cannot.

## Evidence

- Muse's note, section 7.4 and its counter-example (「visible progress」, 2026-12-07).
- Source: `messages` table (`app/server/src/db/schema.ts`); `<recent_conversation>` limits in `app/server/src/modules/understanding/tools.ts`.

## Consequences

- One more tool in every chat call (a few hundred tokens of prompt); no extra model call unless the question is about the source, then one tool round.
- The model can now read the person's older messages. They are the person's own data under RLS; results are marked as data and never grant permissions.
- Prompts change, so `replay:chat` (also with `REPLAY_ON_LIST=1`) runs again, with new cases: a question about their own words from more than 2 hours ago gets the quote and its date; a question with no match says so instead of paraphrasing; an ordinary question does not search.

## Validation / Revisit

- Tests: the search returns only the caller's messages (RLS), ranks by keyword count, respects the dates and the limit, skips proactive messages; the tool is offered on both chat paths.
- Real use: the owner asks about something said days ago and gets the words and the date.
- Revisit for full-text search when a search misses something the person can find by scrolling; for dreaming once the trail and upkeep are on the host.

## Open question for the owner

- **14-day expiry for 近况** (the note's section 6 says keep it; ADR 0043 removed it). Keep as now (upkeep removes stale lines), or bring back a hard expiry in code?
