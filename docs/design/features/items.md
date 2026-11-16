# Items: events and tasks

> Language: English.

中文摘要：学生的每件事是一个「事项」，分两种：**日程**（在某个时间发生，比如上课、开会、健身）和**待办**（在截止前完成，比如交作业、取快递）。卡片确认后才变成事项；状态只能经状态机改，模型永远改不了。

**Status:** on the host. "An event needs only a start" built 2026-11-14 (chat round 2), not on the host yet.

## Proposed change (2026-11-16): write first and show the day; Apple-style hand entry

Not built; waiting for the owner's yes and four answers. Reasons and alternatives: [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md) (Proposed).

**What the student sees**

- **Many items from one input, no cards.** 「明早十点健身，周五前交实验报告，周三下午两点开组会」 → the reply says 「已添加 3 项」 and shows each day that got something, as a small day view: items already there in grey, new ones in colour with 「新」.
- **Correct where you see it.** Tap an item in that view to open its form; or say 「组会改到三点」 (applied at once, listed old → new). 「撤销」 under the reply removes what that message added.
- **Still asked, not guessed:** an event with no start or a task with no deadline gets one question; it is written after the answer.
- **More than 3 days touched:** a list grouped by day instead of day views.
- **By hand, as in Apple Calendar:** tap an empty slot in the day view (or +) → a new item at that time, one hour long; a switch 日程 / 待办 on top; fill and save. No model call.
- **Form order:** title · starts / ends (or deadline) · all-day · repeat · place · alert · second alert · notes.

**Fields added**

| Field | Column | Notes |
| --- | --- | --- |
| All-day | `all_day` | Shown in a strip above the day's hours; alert counts from 09:00 that day |
| Repeat (any item) | reuses the goal repeat | Each occurrence is its own item; an end date is required |
| Second alert | `alert_minutes_2` | Same choices as the alert; null = off |

Still left out: invitees, travel time, attachments, URL, tags, subtasks.

**Rules**

- An item written from chat is `planned` at once and is notified like any other.
- The day view in the reply is drawn from the saved rows, not from the model's words (the read-back check).
- Each written item records the chat message it came from; 「撤销」 cancels those not edited or ticked since.
- A duplicate (type + title + date) updates the open item, as today.
- The model still cannot mark done, cancel or delete.
- Goal plans keep their card.

**Build list** (after the yes)

| Step | Files |
| --- | --- |
| Migration: `all_day`, `alert_minutes_2`, source message on the item event | `app/server/db/migrations/0018_*.sql` |
| Field rules, second alert in "what is due now" | `packages/domain/src/write-items.ts`, `understanding.ts`, `reminders.ts` |
| Write new items directly; undo for a message; repeat for any item | `app/server/src/modules/understanding/write-items.ts`, `app/server/src/modules/tasks/service.ts`, `repo.ts`, `routes.ts` |
| Prompt and tool text: write, do not propose; ask only for a missing required time | `app/server/src/modules/understanding/prompt.ts`, `tools.ts`, `docs/design/agent/tools.md` |
| Day view inside a reply, 「新」 mark, 「撤销」 | `app/web/src/pages/ChatPage.tsx`, `DayView.tsx` |
| Tap a slot to add; switch 日程 / 待办; new field rows | `app/web/src/pages/DayView.tsx`, `CalendarPage.tsx`, `TaskForm.tsx`, `AlertSelect.tsx` |
| Regression cases: 5 items in one message; a missing time is asked; undo | `app/server/test/chat-regression/cases.ts` |

## What the student sees

- A **card** in chat first; tapping 确认 makes it an item.
- Items appear in **Tasks** (overdue, today, upcoming) and in the **Calendar**: events as blocks from start to end, tasks as one-line pills with a circle at their time. Tapping the circle marks a task done.
- Tapping an item opens its detail: the fields below and the original notice (「原通知」).
- An item can also be added and edited by hand in a form.

## Two kinds

| | Event (日程) | Task (待办) |
| --- | --- | --- |
| Example | 周三 14:00–15:00 开会 | 周五 14:00 前交报告 |
| Required | title, start | title, deadline |
| Optional | end, place, notes, alert | place, notes, alert |
| Missing time | the assistant asks when it starts | a date without time → 23:59, marked 「可改」 |
| Alert counts from | start | deadline |
| Done? | never asked: we cannot know if the student went | the student ticks it |

The kind is read from the data: an item with a start is an event. An event with no end is stored with start = end and shown as one time.

## Fields

| Field | Column |
| --- | --- |
| Title | `title` |
| Start (event) | `start_at` |
| End (event) or deadline (task) | `due_at` |
| Place | `location` |
| Notes | `requirements` |
| Repeat (goal items) | `repeat_label` |
| Alert, minutes before; null = off | `alert_minutes` |
| Source notice | `source_message_id` |
| Type | `type`: submit / attend / collect / other |

Kept out on purpose: all-day, invitees, travel time, lists, tags, subtasks, URL, flags. A field is kept only if a notice can fill it or a notification needs it.

## States

```
 card ──confirm──▶ planned ──start──▶ in_progress
                     │  ▲ edit          │
                     │  └──────────────┘
                     ├──deadline reached (system)──▶ follow_up ──no answer N days──▶ archived
                     ├──mark done──▶ completed      (from planned, in_progress, follow_up)
                     ├──mark failed──▶ failed       (from follow_up)
                     └──cancel──▶ cancelled         (from any open state)
```

- Every change writes a `task_events` row with the actor: `user` or `system`. **The model is never an actor.** Unlisted changes are refused.
- Completed, failed, archived and cancelled are final: no more notifications.
- `archived` means "expired, never confirmed", not done.

## Rules and limits

- **Duplicates:** the same text sent again reuses the message and card; a card matching an open item (type + title + due date) becomes an update to it.
- The "Did you finish?" follow-up (`follow_up`, `archived`) is defined but not built (S5); it would apply to tasks only.

## Where the code is

| Part | File |
| --- | --- |
| State machine, evidence levels | `packages/domain/src/task-state.ts` |
| Fields, kind, time rules | `packages/domain/src/understanding.ts`, `write-items.ts` |
| Tasks, cards, dashboard, routes | `app/server/src/modules/tasks/` |
| Tasks page, calendar, day view, form | `app/web/src/pages/TasksPage.tsx`, `CalendarPage.tsx`, `DayView.tsx`, `TaskForm.tsx`, `TaskRow.tsx` |

## Open questions

- S5 follow-up: can a free-text reply (「做完了」) move a task, or only a button? When was the question asked (column or event row)?
