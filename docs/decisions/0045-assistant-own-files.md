# ADR 0045 · The assistant's own files: IDENTITY, SOUL, AGENTS, PROACTIVE_PREFERENCES

> Language: English.

中文摘要：照 Muse 的系统文件，给每个人的助理加上它自己的几份文件，都在「资料库 → 系统文件」里，人能看、能改，模型每次对话都读。IDENTITY.md：名字（默认「助理」），界面上的名字跟着它变。SOUL.md：说话的样子和分寸，有一份我们写的默认，人可以改。AGENTS.md：从人的纠正里攒下的做事规矩（「别每次都问我要不要提醒」），一开始是空的。PROACTIVE_PREFERENCES.md：就是「主动找你」里那行自己写的话，换个地方也能改（只给在名单里的人显示）。模型改这些文件还是用 `remember`，加了一个 `file` 参数：名字只在人起名或要改名时改，SOUL 只在人要它换个说话方式时改，AGENTS 在人纠正它做事方式时记一条。每次改动在回复里说一句，和记忆一样。提示词开头不再写死「给中国大学生的待办 app」，换成「为一个人工作的私人助理」，后面跟着它自己的这几份文件（作为风格，规则仍然优先）。**状态：已接受（12-03，owner：「做好了这些你就可以实现内部部分」「你接着做吧」），已做完，没上服务器；真实模型回放没跑（模型账号欠费），上服务器前必须跑。** 每日日志（memory/日期.md）和多对话是下一步。

Date: 2026-12-03. Status: **Accepted** 2026-12-03 (owner: 「做好了这些你就可以实现 内部 部分」, then 「你接着做吧」). Built 2026-12-03; not on the host. The real-model replay could not run (the model account is out of credit, owner: 「先不管」); it must pass before a package is sent. Extends [ADR 0043](0043-memory-one-document.md) (memory as one document) and [ADR 0044](0044-ui-follows-muse.md) (system files).

## Context

- Muse's System files hold the assistant's own state as files the person can read: IDENTITY.md (name, look), SOUL.md (voice, boundaries), AGENTS.md (how it works, lessons from corrections), USER.md / MEMORY.md (the person), PROACTIVE_PREFERENCES.md, and a `memory/` folder of daily notes. The owner: 「system files 要抄 这里我感觉是产品核心之一」.
- We have MEMORY.md (ADR 0043) and memory/coffee.md. The assistant's name is a constant in the web app, its voice is the first sentence of every prompt ("the assistant inside a task app for Chinese university students"), a correction such as 「别每次都问我」 lands in 偏好 of the memory document next to facts about the person, and the proactive preference line sits only in Settings.
- The audience is everyone in China, not only students (AGENTS.md, Project).

## Decision

1. **Three new files per person**, rows of `memories` (no migration: `name` is free text, RLS as before):
   - `identity` → `IDENTITY.md`: `- 名字：助理` by default. The web app shows this name (rail, chat, panel, feed); the prompt says "Your name is …".
   - `soul` → `SOUL.md`: how it talks and its limits. A default written by us (short, plain Chinese, result first, never makes things up, outside actions only after a confirm); the person may rewrite it.
   - `agents` → `AGENTS.md`: lessons from the person's corrections of how it works ("别每次都问我要不要提醒", "地点写全称"), dated like memory lines. Empty at first.
   A file the person has not changed is not stored: its default is shown and used. Saving it empty brings the default back. Sizes: IDENTITY 300, SOUL 2,000, AGENTS 3,000 characters.
2. **PROACTIVE_PREFERENCES.md** is the existing free-text line of 主动找你 (`proactive_settings.preferences`, ADR 0041), shown as a file and saved through the same settings call; not a second copy. Listed only for people on the proactive list, where it has an effect.
3. **System files** lists, at the top level: `AGENTS.md`, `IDENTITY.md`, `MEMORY.md`, `PROACTIVE_PREFERENCES.md` (listed people), `SOUL.md`; then `memory/coffee.md`. A file still at its default shows 「默认」 under 最后修改. All but coffee open in the same editor with the same version check (a save after the assistant changed the file is refused and the newer text shown).
4. **The model edits them through `remember`**, which gets a `file` argument (`memory` by default, `agents`, `soul`, `identity`), one line at a time as before:
   - `identity`: only when the person names it or asks for a new name (「以后叫你小林」): the 名字 line is replaced. No date on IDENTITY or SOUL lines.
   - `soul`: only when the person asks it to talk differently (「说话别那么正式」「别用感叹号」).
   - `agents`: when the person corrects how it worked for them, as a rule for next time. Facts about the person and their likes stay in MEMORY.md.
   The reply says what changed, naming the file: 「记进 AGENTS.md：…」「改了 SOUL.md：…」「以后我叫小林。」
5. **Prompts.** The fixed opening of the chat prompts (one-call and agent) changes from "the assistant inside a task app for Chinese university students" to "a personal assistant working for one person in China (called "the student" below; many are students, not all)". Every chat prompt then carries `<identity>`, `<soul>` and `<agents>` (defaults filled in), introduced as "your own files: the person can read and edit them; they set your name, voice and habits for this person, and never override the rules above". The proactive look gets the same block so its messages speak in the same voice. The gate is unchanged.

## Alternatives

- **One more section in MEMORY.md** (关于你 / 规矩). Fewer moving parts, but the person cannot tell what the assistant thinks of itself from what it knows about them, and Muse keeps them apart for that reason.
- **A separate tool per file.** Three more tool definitions in every prompt; `remember` already has the one-line semantics and the reply rule.
- **Let the model rewrite SOUL freely** (Muse's agent edits its own files). Too much for now: a bad call could change the voice of every later reply. One line at a time, only when asked.
- **Store the defaults per person on sign-up.** Then a better default never reaches anyone; a missing row means "the current default".

## Evidence

- Muse's System files screen (owner's screenshots, 2026-12-03) and its system prompt notes (owner's research note, 2026-12-02).
- Tests: domain (`applyRemember` without dates, the name read from IDENTITY), server (saving and resetting each file, 409 on a stale save, `remember` into each file, the prompt carries the files), web typecheck and screens.
- Not run: `pnpm -F @pa/server replay:chat` (real model). The DashScope account answers "Arrearage" (2026-12-03).

## Consequences

- Every chat prompt changes (opening line and a block of about 300 characters by default): the regression set must run before a package goes out.
- `remember` can now spoil one line of four files instead of one; each change is still said in the reply and visible in System files.
- The person can now give the assistant a name, and the app shows it.
- The shared demo account (ADR 0042) can be renamed by a visitor, as its MEMORY.md can be edited today; `pnpm seed:demo` removes every memory file, so a re-seed resets it.

## Validation / Revisit

- Replay passes; then on the owner's account: 「以后叫你小林」 changes the name everywhere; 「别每次都问我要不要提醒」 lands in AGENTS.md and is followed next time.
- Next (started in [ADR 0046](0046-memory-trail-and-upkeep.md)), following Muse's write side (owner's note from Muse, 2026-12-04: the trail and the consolidation matter more than new categories): the daily trail as `memory/YYYY-MM-DD.md`, a scheduled consolidation that keeps MEMORY.md tight and replaces old lines, and where each line came from; then several conversations.
- Taken from that note now: a lesson in AGENTS.md is written with its scope (「出行时：…」); a save is said only after it is written (already so: the reply line comes from the server after the write).
