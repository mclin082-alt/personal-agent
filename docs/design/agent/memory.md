# Memory

> Language: English.

中文摘要：记忆是「每个学生每个主题一个文件」：「关于我」（学生自己写）、「咖啡」（真实付款后写入），以及给主动循环判断用的三份：「近况」「没办完的事」「偏好」，由模型通过 `remember` 一次加一行或划掉一行（ADR 0041，只开给 `PROACTIVE_USER_IDS`）。学生在「设置 → 记忆」里能看到和删除。同一份记忆有两个读者：主动循环（不开口时）和读路径（开口时，用记忆和所有没办完的事项把没头没尾的问题的背景补上，直接综合回答，不反问；整份带上，不做检索）。

**Status:** "About me" and coffee on the host (since 2026-11-13 and 2026-11-09). The read path: built 2026-12-02, not on the host yet ([delivery](../../delivery/read-path-v1.md)). The three judgment files and `remember`: built 2026-12-02, not on the host yet ([ADR 0041](../../decisions/0041-proactive-loop-judgment-first.md)). This replaces the proposed change of 2026-11-16 (a `preferences` file written by `remember`): its two open questions are decided: saved without asking and said in the reply; three files, for what judgment needs.

**Proposed change (2026-12-03):** [ADR 0043](../../decisions/0043-memory-one-document.md): 关于我 and the three judgment files become one document the student and the model both edit. Not accepted yet; the rest of this page describes what is built.

## What the student sees

Settings → 记忆 lists the memory files. 「关于我」 is a text box (up to 1,000 characters) the student fills in, such as 「大三，计算机专业」. Every file can be deleted.

## How it works

- **One file per student and topic**: a text body (what the model reads) and exact data (what code reads). Table `memories`, row-level security.
- **Files today:**

| File | Written by | Given to the model |
| --- | --- | --- |
| `about` 关于我 | The student, in Settings | With every chat message |
| `coffee` 咖啡 | The server, after a paid Luckin order (evidence) | Only when `order_luckin` is offered |
| `status` 近况 | The model, through `remember` | With `remember`, and to every proactive look |
| `open_loops` 没办完的事 | The model, through `remember` | With `remember`, and to every proactive look |
| `preferences` 偏好 | The model, through `remember` | With `remember`, and to every proactive look |

- **Judgment files** (ADR 0041) hold one line per fact with its date, newest first, numbered; `remember` adds a line and may drop one by its number. Caps: 10, 15 and 20 lines. 近况 older than 14 days is never shown or given to the model and is removed on the next write. The text is generated from the data, so the model cannot edit earlier lines.

- **Which files go into a prompt is a fixed rule** (`ALWAYS_MEMORIES`, `TOOL_MEMORIES`), not a search.
- **One write, two readers.** `remember` writes; the proactive loop reads when the student says nothing ([proactive](proactive.md)); the read path reads when they speak.

### Read path

The student often asks without context: 「导员回了吗」「今晚还去吗」「考试带啥」. For students in `PROACTIVE_USER_IDS`, every typed message (one-call chat and agent runtime) carries:

| Context | Where | New? |
| --- | --- | --- |
| 关于我 and the three judgment files | System prompt, as data | No (came with `remember`) |
| Every other open item, read-only | `<background_items>` in the message, one line each (kind, title, time, place, requirements) | Yes |
| Items this conversation wrote, numbered for edits | `<items_in_conversation>` | No |
| Recent conversation, 6 turns within 2 hours | `<recent_conversation>` | No |

- **No search: the whole state goes in.** Three files of at most 45 lines and a few dozen items are small; a search at this size only adds a way to miss.
- **Which items:** still ahead (soonest first), then those whose time passed in the last 7 days (latest first), then those without a time; a repeating item once, at its next occurrence (same title); at most 30; items already numbered in the conversation are not repeated (`backgroundItems`).
- **Answer rule** (`BACKGROUND_RULES`): find what the message is about in the background, answer in words as one combined reply that starts with half a sentence naming it (「按你在等导员回奖学金材料来看：…」); do not ask which thing they mean; ask one short question only when two things fit equally and a wrong guess would do the wrong thing; if nothing fits, answer as usual and never invent a background. Titles and times are copied exactly; this is the one case where the model may mention items in words; listing items still goes through `find_my_tasks`. The background is context, not a request: no tool call for it unless the message asks.
- **Read only.** It changes no item and sends nothing unasked.
- **Done when** the student does not need a second sentence. Evidence: `pnpm -F @pa/server replay:background` (real model, simulated student), then the owner's own use.
- Writes are read-modify-write under a row lock, so two writers cannot lose an update.

## Rules and limits

- **The model writes only the three judgment files, one line at a time, through `remember`**, and only for students in `PROACTIVE_USER_IDS`. Files from evidence (coffee) and from the student (关于我) stay as they were. Every save is said in the reply.
- Memory text in a prompt is marked as data.
- Deleting the account deletes all memory ([security](../platform/security.md)).
- No timetable, no full memory of everything said, no search over memory yet (v2). The read path sees only the three files, 关于我 and items: goals, long projects and people are not in them yet.

## Where the code is

| Part | File |
| --- | --- |
| File names and titles; judgment lines, caps, expiry, `remember` | `packages/domain/src/memory.ts` |
| Service, repository, routes | `app/server/src/modules/memory/` |
| Which files go into a prompt | `app/server/src/modules/understanding/service.ts` |
| Read path: which items, their line; answer rules | `packages/domain/src/background.ts`; `BACKGROUND_RULES` in `app/server/src/modules/understanding/tools.ts` |
| Settings page | `app/web/src/pages/SettingsPage.tsx` |

## Open questions

- Full memory (everything worth keeping, consolidated in the background, as Muse's hourly upkeep) is v2.
- Read path v2, chosen by what acceptance shows: goals, long projects and people in memory; a search once memory is large; a longer conversation window (today instead of 2 hours).
