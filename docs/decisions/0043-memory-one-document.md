# ADR 0043 · Memory is one document the student and the model both edit

> Language: English.

中文摘要：记忆从「一个主题一个文件」改成「每人一份文档」：「关于我」「近况」「没办完的事」「偏好」四张卡合成一份「我的记忆」，学生在设置里看到的就是这一份全文，可以直接改、保存、清空；模型也改这一份，但只能加一行、或按原文改 / 删一行，不能整份重写，每次改动在回复里说一句。聊天、读路径、主动循环都读这一整份。咖啡记录（付款后服务器写的证据）不并进来。**状态：提议，等你确认。需要你定的：** 文档里要不要留几个小标题（见「Open questions」）；模型写记忆是否开放给所有人。

Date: 2026-12-03. Status: **Proposed**. Changes the memory route of [ADR 0041](0041-proactive-loop-judgment-first.md) (decision 6: three files, one line at a time) and the file table in [memory](../design/agent/memory.md). Owner's ask (2026-12-03, looking at the demo's Settings page next to Muse's `MEMORY.md`): 「memory 这里改一下，一个文档就搞定了，user 可看可编辑，把关于我那些全删掉」.

## Context

- Settings → 记忆 shows four cards today: 关于我 (a text box), and 没办完的事, 偏好, 近况 (numbered lines, delete-only). To a visitor it reads as a database dump, not as "what it knows about me", and the three model-written files cannot be corrected, only deleted whole.
- Muse keeps one `MEMORY.md` the user can open and edit. One document matches how a person thinks of memory, and lets them fix one wrong line instead of deleting a file.
- The split into files bought code-enforced structure: per-file caps (10/15/20 lines), 近况 expiring after 14 days, and the model unable to touch earlier lines. Those are what we give up.
- Every reader already takes the whole state, with no search (memory design, read path): one document fits that as well as four files.

## Decision

1. **One document per student,** `memory` 我的记忆: plain text, up to 4,000 characters. It replaces `about`, `status`, `open_loops` and `preferences`. `coffee` stays as it is: written by the server from a paid order, given only with `order_luckin`, not part of the document.
2. **The student** sees the whole document in Settings → 记忆 as one text box: edit, save, clear. No separate cards.
3. **The model** edits it through `remember`, by text, never by rewriting the whole: add one line (it carries its date, 「（12月3日）」), or replace or remove one line given its exact current text (it must match exactly once, otherwise nothing changes and the model is told). Saved at once and said in the reply, as now. Who may: unchanged, students in `PROACTIVE_USER_IDS` (see open questions).
4. **Readers:** the whole document goes with every chat message (in place of 关于我 plus the three files), to the read path and to every proactive look. Still no search.
5. **No expiry in code.** Lines carry their dates; the model is told to remove a line that is plainly over when it sees one, and the proactive gate's "check it against the present" still stops a stale reason from being sent.
6. **Two writers, no lost update.** Model writes stay read-modify-write under a row lock. A student's save carries the version it loaded; if the model wrote in between, the save is refused, the new text is shown, and nothing is lost.
7. **Migration,** in one migration: each student's 关于我 text and the live lines of the three files become one document (a short heading before each part, so nothing loses its meaning), and the old rows go. The demo seed writes the document directly.

## Alternatives

- **Keep the files, make lines editable.** Keeps caps and expiry, but the page still reads as four boxes; the owner's point is that memory is one thing.
- **The model rewrites the whole document each time** (closest to Muse). Simplest, but one bad call can erase what the student wrote; exact-line edits limit the damage to one line.
- **Only the student writes it** (as 关于我 was). Safe, but drops ADR 0041: said once, it holds next time.

## Consequences

- Structure moves from code into the prompt: no per-kind caps, no automatic 14-day expiry. The 4,000-character cap is the only hard limit; a full document makes `remember` refuse to add until a line is removed.
- The model can now change a line the student wrote. Every change is said in the reply and visible in Settings; a wrong edit becomes a chat regression case.
- Prompts change for chat, the read path and the proactive loop, so their real-model replays must be run again: `replay:chat` (also with `REPLAY_ON_LIST=1`), `replay:background`, `replay:proactive`.
- About a day of work with tests: domain (`memory.ts`), memory module and migration, `remember`, the three prompt builders, Settings, the demo seed.

## Validation / Revisit

- The three replays pass; the demo's starter questions answer as well as before; the owner edits a line in Settings and the next reply uses the edit.
- Revisit when a document hits the cap, or when stale lines are seen in replies: then expiry or a background tidy-up (Muse's hourly upkeep) comes back, as v2.

## Open questions (owner)

1. **Headings or not.** (a) The document starts empty and is free text; the model keeps related lines together. (b) It starts with three light headings, 近况 / 没办完的事 / 偏好, that the student may delete. Recommendation: (b): the proactive loop judges better when "what is open" is easy to find, and it costs the student nothing.
2. **Model writes for everyone, or still only `PROACTIVE_USER_IDS`.** Recommendation: keep the list until the owner's own week of use (ADR 0041) shows the saves are right.
