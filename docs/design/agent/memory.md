# Memory

> Language: English.

中文摘要：记忆是「每个学生每个主题一个文件」，现在有两个：「关于我」（学生自己写）和「咖啡」（真实付款后写入）。模型只能读，不能写。学生在「设置 → 记忆」里能看到和删除。

**Status:** on the host ("About me" since the 2026-11-13 update; coffee since 2026-11-09).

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

- Should the model propose memory (a card the student confirms), as Muse does? Not designed.
