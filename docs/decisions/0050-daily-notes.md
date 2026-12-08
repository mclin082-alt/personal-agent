# ADR 0050 · Daily notes: the day is written first, MEMORY.md keeps only what lasts

> Language: English.

中文摘要：补上 Muse 有、我们没有的一层：**每日笔记** `memory/日期.md`。当天发生的、只在这一两天成立的事（今天干了什么、吃了什么、身体怎么样、一件事做到哪一步）记在当天的笔记里，一行一条，带时间；以后还成立的才进 MEMORY.md（ADR 0049）。模型在对话里用 `remember` 的 `file: daily` 写，所有人都有，不多花一次调用。今天和昨天的笔记每次对话都带上，主动循环也读。名单里的人，后台整理（ADR 0046）会把笔记里留得住的提到 MEMORY.md；不在名单里的人先只有对话当场这一次（后台给所有人开是 ADR 0049 第 6 条，owner 定了先不做）。原来叫 `memory/日期.md` 的「记忆改动流水」（ADR 0046）挪到 `memory/changes/日期.md`，把这个位置让给笔记，和 Muse 一样。**状态：已接受（12-08），正在做。**

Date: 2026-12-08. Status: **Accepted** 2026-12-08 (owner: 「写代码 5 做」, on problem 5 of [ADR 0049](0049-memory-facts-commitments-preferences.md)), being built. Changes the trail's path of [ADR 0046](0046-memory-trail-and-upkeep.md).

## Context

- Muse writes the day first (`memory/YYYY-MM-DD.md`) and promotes what lasts into `MEMORY.md`; its file says so in its first comment: keep it tight, leave raw day-to-day detail in the daily notes.
- We have no such layer. Our `memory/日期.md` is the trail of edits to the memory files, not notes of the day. So a passing state either goes into the long-term file (where it goes stale; that was 近况) or is lost when the turn did not save it.
- ADR 0049 takes 近况 out of MEMORY.md. Without a daily layer, "今天发烧了在宿舍" would have nowhere to go.

## Decision

1. **Storage:** `memory_pages` kind `daily`, name the Shanghai day `YYYY-MM-DD`, up to 3,000 characters. No schema change (the kind column is text). Row-level security as for every page.
2. **Shown** in System files as `memory/YYYY-MM-DD.md`, one per day, newest first: the person can read, edit and delete it. The trail moves to `memory/changes/YYYY-MM-DD.md`, otherwise unchanged.
3. **Written by the model in the turn,** for everyone: `remember` with `file: daily` adds one line to today's note, `- 14:30 内容` (the app adds the time), or replaces or removes one line of today's note named by `replace`. The reply says it, as for every save: 「记在今天的笔记：…」.
4. **Where a line goes,** told to the model in the prompt: will it still hold next week? Then MEMORY.md (事实 / 承诺 / 偏好) or USER.md. Only today or these days (what they did, ate, how they feel today, a step of a task, a passing mood)? Then `daily`. A state with an end later than tomorrow ("这周感冒", "出差到12月10日") is a 事实 line with its scope and last day, not a note, so it still reaches the prompt on day three.
5. **Read:** today's and yesterday's notes go with every chat message and every proactive look, after MEMORY.md, marked as notes of those days. Older notes are not given whole; `search_memory` finds them.
6. **Promoted** by the upkeep pass for people on `PROACTIVE_USER_IDS`: it gets today's note too, may add to it what the chat missed, and moves into MEMORY.md what will still hold. Dreaming gets the day's note with the day's conversation. Nobody else gets a background pass (ADR 0049, problem 6: not now).
7. **Not claims.** A note line is not indexed as a claim: notes are raw, and the claim bank is for what memory asserts. Search reads the notes themselves.
8. **Kept** until the person deletes a day; no purge in v1 (two days go into a prompt, so size is not a cost).

## Alternatives

- **Keep the trail at `memory/日期.md` and put notes at `memory/daily/`.** Fewer changes, but the person sees two files per day with near names, and Muse's place for the notes is taken by a changelog. Moving the trail is one path in one page.
- **Write the note in the background only** (the upkeep pass from the conversation). Costs a call per quiet hour and reaches only the list, which is problem 6 again.
- **Make the trail the daily note** (show what was said that day). The trail records edits to memory, not what happened; mixing them makes neither readable.

## Consequences

- Chat, upkeep and proactive prompts change: the replays are run again, with a case where a today-only fact goes to the note and a lasting one to MEMORY.md.
- One more file in every prompt (two days, at most 6,000 characters, usually a few lines).
- A person not on the list who said something lasting that the model filed as a note loses it from the prompt after two days; search still finds it. That is the cost of not running upkeep for everyone yet.

## Change log

- 2026-12-08 · Accepted · owner, on ADR 0049 problem 5.
