# Items: events and tasks

> Language: English.

中文摘要：学生的每件事是一个「事项」，分两种：**日程**（在某个时间发生，比如上课、开会、健身）和**待办**（在截止前完成，比如交作业、取快递）。卡片确认后才变成事项；状态只能经状态机改，模型永远改不了。

**Status:** on the host. "An event needs only a start" built 2026-11-14 (chat round 2), not on the host yet.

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
