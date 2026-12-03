# ADR 0043 · Memory is one document the student and the model both edit

> Language: English.

中文摘要：记忆从「一个主题一个文件」改成「每人一份文档」：「关于我」「近况」「没办完的事」「偏好」四张卡合成一份「我的记忆」，学生在设置里看到的就是这一份全文，可以直接改、保存、清空；模型也改这一份，但只能加一行、或按原文改 / 删一行，不能整份重写，每次改动在回复里说一句。聊天、读路径、主动循环都读这一整份。咖啡记录（付款后服务器写的证据）不并进来。Muse 的四条写入规矩和两条「不吓到人」的取用规矩写进了提示词。**状态：已接受（12-03），已做完，还没上服务器。** 模型写记忆对所有人开放；读路径的事项背景和主动循环仍只给名单里的人。日志层、后台提炼、做梦是下一步。

Date: 2026-12-03. Status: **Accepted** 2026-12-03 (owner: 「memory 是一定要做的…你直接改不就好了…muse 有的我都要」). Built 2026-12-03 ([delivery](../delivery/memory-one-document.md)); not on the host yet. Changes the memory route of [ADR 0041](0041-proactive-loop-judgment-first.md) (decision 6: three files, one line at a time) and the file table in [memory](../design/agent/memory.md). Owner's ask (2026-12-03, looking at the demo's Settings page next to Muse's `MEMORY.md`): 「memory 这里改一下，一个文档就搞定了，user 可看可编辑，把关于我那些全删掉」.

## Context

- Settings → 记忆 shows four cards today: 关于我 (a text box), and 没办完的事, 偏好, 近况 (numbered lines, delete-only). To a visitor it reads as a database dump, not as "what it knows about me", and the three model-written files cannot be corrected, only deleted whole.
- Muse keeps one `MEMORY.md` the user can open and edit. One document matches how a person thinks of memory, and lets them fix one wrong line instead of deleting a file.
- The split into files bought code-enforced structure: per-file caps (10/15/20 lines), 近况 expiring after 14 days, and the model unable to touch earlier lines. Those are what we give up.
- Every reader already takes the whole state, with no search (memory design, read path): one document fits that as well as four files.

## Decision

1. **One document per student,** `memory` 我的记忆: plain text, up to 6,000 characters. It replaces `about`, `status`, `open_loops` and `preferences`. `coffee` stays as it is: written by the server from a paid order, given only with `order_luckin`, not part of the document.
2. **The student** sees the whole document in Settings → 记忆 as one text box: edit, save, clear. No separate cards.
3. **The model** edits it through `remember`, by text, never by rewriting the whole: add one line under a section heading (近况, 没办完的事, 偏好, 关于我, or one already there; made when missing), carrying its date 「（12月3日）」; or replace or remove one line named by part of its text (it must fit exactly one line, otherwise nothing changes and the reply says so). The same fact again only gets the new date. Saved at once and said in the reply. **Who: every student** (Muse remembers for everyone); the read path's items and the proactive loop stay on `PROACTIVE_USER_IDS`.
4. **Muse's rules, as ours** (owner's research note 「Muse 架构拆解」, 2026-12-02, quoting Muse's system prompt): write before answering; memory is not a transcript, log or ledger; when things change, update the old line where it is instead of adding a contradicting one; the save is said only after it succeeded. Using it: 「no surprises」, what is brought up must have an obvious link to the conversation; use only what the message needs.
5. **Readers:** the whole document goes with every chat message (in place of 关于我 plus the three files), to the read path and to every proactive look. Still no search.
6. **No expiry in code.** Lines carry their dates; the model is told to remove a line that is plainly over when it sees one, and the proactive gate's "check it against the present" still stops a stale reason from being sent.
7. **Two writers, no lost update.** Model writes stay read-modify-write under a row lock. A student's save carries the version it loaded; if the model wrote in between, the save is refused, the new text is shown, and nothing is lost.
8. **Migration,** in one migration: each student's 关于我 text and the live lines of the three files become one document (a short heading before each part, so nothing loses its meaning), and the old rows go. The demo seed writes the document directly.

## Alternatives

- **Keep the files, make lines editable.** Keeps caps and expiry, but the page still reads as four boxes; the owner's point is that memory is one thing.
- **The model rewrites the whole document each time** (closest to Muse). Simplest, but one bad call can erase what the student wrote; exact-line edits limit the damage to one line.
- **Only the student writes it** (as 关于我 was). Safe, but drops ADR 0041: said once, it holds next time.

## Consequences

- Structure moves from code into the prompt: no per-kind caps, no automatic 14-day expiry. The 6,000-character cap is the only hard limit; a full document makes `remember` refuse to add until a line is removed.
- The model can now change a line the student wrote. Every change is said in the reply and visible in Settings; a wrong edit becomes a chat regression case.
- Prompts change for chat, the read path and the proactive loop, so their real-model replays must be run again: `replay:chat` (also with `REPLAY_ON_LIST=1`), `replay:background`, `replay:proactive`.
- Every student now gets `remember` and the no-surprises rule; the chat regression replay (9 / 9, on and off the list) showed no unasked saves.
- A fuller memory feeds the proactive loop more: in its replay, the case 「one ordinary class, nothing to send」 now sees the student's cold (the old `remember` had saved only one of the three facts) and sent a 「感冒期间上课方案」 in 2 of 4 runs, against the gate's own rule to skip when the student is sick or resting. Open for the next round of the loop.

## Validation / Revisit

- The three replays pass; the demo's starter questions answer as well as before; the owner edits a line in Settings and the next reply uses the edit.
- Revisit when a document hits the cap, or when stale lines are seen in replies: then expiry or a background tidy-up (Muse's hourly upkeep) comes back, as v2.

## Next (owner: everything Muse has)

In this order, each first written up here or in its own ADR:

1. **Daily log** (`memory/日期.md` in Muse): the raw material the document is distilled from. Who writes it and what goes in is not clear from Muse's material yet; ask Muse first (the questions are in the research note).
2. **Background upkeep** (Muse: about hourly, only with new signal): distil the log into the document, tidy stale lines. Needs step 1.
3. **Dreaming** (nightly reflection and an alignment summary of who the student is).
4. **People and groups**, one page each with an index given every turn; **memory search** once the document no longer fits.

The two open questions of the proposal were decided by the owner's go: headings yes (the model files under them, the student may change them); `remember` for everyone.
