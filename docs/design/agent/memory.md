# Memory

> Language: English.

中文摘要：记忆是「每个学生每个主题一个文件」：「关于我」（学生自己写）、「咖啡」（真实付款后写入），以及给主动循环判断用的三份：「近况」「没办完的事」「偏好」，由模型通过 `remember` 一次加一行或划掉一行（ADR 0041，只开给 `PROACTIVE_USER_IDS`）。学生在「设置 → 记忆」里能看到和删除。

**Status:** "About me" and coffee on the host (since 2026-11-13 and 2026-11-09). The three judgment files and `remember`: built 2026-12-02, not on the host yet ([ADR 0041](../../decisions/0041-proactive-loop-judgment-first.md)). This replaces the proposed change of 2026-11-16 (a `preferences` file written by `remember`): its two open questions are decided: saved without asking and said in the reply; three files, for what judgment needs.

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
- Writes are read-modify-write under a row lock, so two writers cannot lose an update.

## Rules and limits

- **The model writes only the three judgment files, one line at a time, through `remember`**, and only for students in `PROACTIVE_USER_IDS`. Files from evidence (coffee) and from the student (关于我) stay as they were. Every save is said in the reply.
- Memory text in a prompt is marked as data.
- Deleting the account deletes all memory ([security](../platform/security.md)).
- No timetable, no full memory of everything said, no search over memory yet (v2).

## Where the code is

| Part | File |
| --- | --- |
| File names and titles; judgment lines, caps, expiry, `remember` | `packages/domain/src/memory.ts` |
| Service, repository, routes | `app/server/src/modules/memory/` |
| Which files go into a prompt | `app/server/src/modules/understanding/service.ts` |
| Settings page | `app/web/src/pages/SettingsPage.tsx` |

## Open questions

- Full memory (everything worth keeping, consolidated in the background, as Muse's hourly upkeep) is v2.
