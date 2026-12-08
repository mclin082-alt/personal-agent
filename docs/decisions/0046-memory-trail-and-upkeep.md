# ADR 0046 · The memory trail and the upkeep pass

> Language: English.

中文摘要：照 Muse 的写入侧（Muse 给的整理，12-04）补两块。**流水**：每次记忆有变动（对话里 `remember` 记下 / 更新 / 划掉、你在系统文件里改、后台整理改的），都记一行，带时间、哪份文件、改了什么、为什么（你当时说的原话，或整理的理由）。按天显示成 `memory/2026-12-03.md`，在系统文件的 memory 文件夹里，只读，可以按天删。这就是 Muse 说的「出处链」：每条记忆能查到哪来的、被什么取代过。**整理**：对话安静 20 分钟后（最多每小时一次），后台读一遍这段对话、MEMORY.md、AGENTS.md 和今天的流水，补上对话里漏记的、划掉已经过去或被推翻的、合并重复的，一次最多改 5 行，大多数时候什么都不改。每一改都走同一个一行一改的口子，记进流水并写明理由。不碰 IDENTITY 和 SOUL。先只给 `PROACTIVE_USER_IDS` 名单里的人（和读路径、主动循环一样，因为每次要花一次模型调用）。夜间 dreaming（「这个人是谁」的合成）和每条记忆的置信度不在这一步。**状态：已接受（12-03，owner：「做」），已做完，没上服务器；真实模型回放没跑（模型账号欠费）。**

Date: 2026-12-03. Status: **Accepted** 2026-12-03 (owner: 「做」, after ADR 0045 named this the next step). Built 2026-12-03; not on the host. The real-model check of the upkeep prompt has not run (model account out of credit). Follows [ADR 0043](0043-memory-one-document.md) and [ADR 0045](0045-assistant-own-files.md).

## Context

- Muse's write side (owner's note from Muse, dated 2026-12-04) has five layers; we have the curated one (MEMORY.md) and the own files. Its gap list, in order: (1) no trail and no way to see where a line came from or what replaced it; (2) no consolidation pass, so memory only grows and never tightens; (3) no synthesis (nightly dreaming), later.
- Muse's rule, kept as it is: "Memory upkeep (hourly when there is new signal): new conversation is consolidated into `MEMORY.md`. Newer claims supersede older ones, and the dated notes under `~/memory/` keep the full trail." And: "Quiet-moment pass: after a substantial conversation goes quiet, one bounded sweep internalizes what just happened."
- Today a line can be replaced or removed and nothing says what it was, who said so, or when.

## Decision

1. **The trail:** a table `memory_log` (user, time, file, kind, the line, the old line, source, the person's words or the reason), RLS like every user table. One row for every change to MEMORY.md and the own files: `remember` from chat (source 「你说」 with the message, at most 120 characters), the person's save in System files (「你改了」), and the upkeep pass (「整理」 with its reason, and one row per pass). Written in the same transaction as the change, so the trail never says something that did not happen.
2. **What the person sees:** System files → `memory/` lists one file per day, `memory/2026-12-04.md`, newest first (the last 30 days), next to `coffee.md`. Read only, with 删除 per day. Each line: 「14:05 记下了（MEMORY.md）：这周感冒了 ← 你说：「这周感冒了在家」」. The demo reset (`pnpm seed:demo`) clears the demo account's trail, since it quotes earlier visitors.
3. **The upkeep pass:** for people on `PROACTIVE_USER_IDS`. The worker checks every 10 minutes; a pass runs when there are messages newer than the last pass, the newest is at least 20 minutes old, and the last pass was over an hour ago. One metered model call reads the conversation since the last pass (at most 24 hours, 40 turns), MEMORY.md, AGENTS.md and today's trail, and returns at most 5 changes (`file` memory or agents, `add`, `section`, `replace`, `why`) or none. Each change goes through `remember`'s one-line door with the file's cap; one that does not apply changes nothing. No chat message: the trail and the file show it. Skipped when the model budget is spent.
4. **Rules of the pass** (Muse's selection rules): keep what should still hold next time (who they are, people who matter, preferences, decisions, commitments, outcomes that change their situation); not progress, tool calls or what an item already holds; replace a contradicted line where it is instead of adding a second; remove a dated 近况 line that is plainly over; only what the person said, never a guess; never passwords, codes or ID numbers; usually change nothing.

## Alternatives

- **The trail as a text file per day in `memories`.** One row rewritten all day, no per-line source; the table gives the provenance Muse asks for and renders the same file.
- **A model-written diary of the day** (Muse's dated notes are fuller). A second model call per day and text nobody checks; what changed in memory, and why, is what the person needs to trust it.
- **A nightly pass for everyone.** Simpler to schedule, but memory missed in a conversation then waits a day, and it costs a call per active person; the quiet-moment pass on the list first.

## Evidence

- Muse's note (2026-12-04), sections 2 to 4 and the gap list.
- Tests: domain (rendering a day, the reply schema), server (every change writes its row with its source; the person's save; a pass that changes two lines and logs its reasons; a pass not run while the conversation is fresh or already done; the list only; RLS isolation of the trail).
- Not run: the upkeep prompt with the real model.

## Consequences

- A new user table and migration (with its policy). Account deletion removes the trail with the user (cascade).
- The trail quotes the person's words; it is theirs to read and delete, and never leaves their account.
- One more background model call per quiet conversation for listed people.

## Validation / Revisit

- With the real model on the owner's account: a conversation where a fact was said but not saved ends up in MEMORY.md after the pass, with its reason in the trail; a pass after a chat with nothing new changes nothing.
- Next: nightly dreaming (who this person is, how to act for them), then several conversations.

Amended by [ADR 0050](0050-daily-notes.md) (2026-12-08): the trail is shown at `memory/changes/YYYY-MM-DD.md`; `memory/YYYY-MM-DD.md` is now the day's note.
