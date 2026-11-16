# Memory

> Language: English.

中文摘要：记忆是「每个学生每个主题一个文件」，现在有两个：「关于我」（学生自己写）和「咖啡」（真实付款后写入）。模型只能读，不能写。学生在「设置 → 记忆」里能看到和删除。
 memory  任务完成后自动updates
**Status:** on the host ("About me" since the 2026-11-13 update; coffee since 2026-11-09).

## Proposed change (2026-11-16): save what the student says, without being asked

Not built; waiting for the owner's yes. Why: in the owner's Today test (2026-11-16, [record](https://jcn6q1v5652h.feishu.cn/wiki/YY8twgdDri1zdAkZV6rcEF6pn9d)) the order details were saved only after the owner asked, because saving was left to the model's judgment. The owner's rule: **said once, it holds next time, with no reminder.**

- **New file `preferences` 偏好**, given to the model with every message (like 关于我). One line per preference, newest first, at most 30 lines; the oldest drop off.
- **New chat tool `remember`.** The model calls it when the student states a preference or corrects us ("提醒提前一天", "别在早上 8 点前提醒我"). The server writes the line; the model cannot edit or delete earlier lines.
- **Saved without asking, shown at once.** Under the reply: 「记忆已更新：偏好 · 撤销」. Undo removes that line. Settings → 记忆 shows the file and every line can be deleted.
- **The rule changes** from "the model never writes memory" to: **the model may only add lines to `preferences`, through `remember`; files written from evidence (`coffee`) stay server-only.**
- **A missed save is a test failure**, not a judgment call: each case where the student had to repeat a preference becomes a chat regression case.

Open questions for the owner:

1. Save silently with undo (proposed, as Today does), or ask first with a card (as Muse does)?
2. One `preferences` file, or one file per topic (reminders, coffee, courses)? Proposed: one file until it is longer than 30 lines in practice.

Build list (after the yes):

| Part | File |
| --- | --- |
| Add `preferences` to names, titles and `ALWAYS_MEMORIES`; line cap | `packages/domain/src/memory.ts` |
| Append and undo-one-line service | `app/server/src/modules/memory/service.ts`, `repo.ts`, `routes.ts` |
| `remember` tool | `app/server/src/modules/understanding/agent-tools.ts`; row in `docs/design/agent/tools.md` |
| 「记忆已更新 · 撤销」 under the reply | `app/web/src/` chat message component |
| Regression cases: preference stated → `remember` called; next chat applies it | `app/server/test/chat-regression/cases.ts` |

## What the student sees

Settings → 记忆 lists the memory files. 「关于我」 is a text box (up to 1,000 characters) the student fills in, such as 「大三，计算机专业」. Every file can be deleted.

## How it works

- **One file per student and topic**: a text body (what the model reads) and exact data (what code reads). Table `memories`, row-level security.
- **Files today:**

| File | Written by | Given to the model |
| --- | --- | --- |
| `about` 关于我 | The student, in Settings | With every chat message |
| `coffee` 咖啡 | The server, after a paid Luckin order (evidence) | Only when `order_luckin` is offered |

- **Which files go into a prompt is a fixed rule** (`ALWAYS_MEMORIES`, `TOOL_MEMORIES`), not a search.
- Writes are read-modify-write under a row lock, so two writers cannot lose an update.

## Rules and limits

- **The model never writes memory.** Only the student or evidence (a paid order) does.
- Memory text in a prompt is marked as data.
- Deleting the account deletes all memory ([security](../platform/security.md)).
- No timetable, no long-term facts learned from chat, no search over memory yet.

## Where the code is

| Part | File |
| --- | --- |
| File names and titles | `packages/domain/src/memory.ts` |
| Service, repository, routes | `app/server/src/modules/memory/` |
| Which files go into a prompt | `app/server/src/modules/understanding/service.ts` |
| Settings page | `app/web/src/pages/SettingsPage.tsx` |

## Open questions

- Should the model propose memory (a card the student confirms), as Muse does? See the proposed change above.
