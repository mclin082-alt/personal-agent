# Items: events and tasks

> Language: English.

中文摘要：学生的每件事是一个「事项」，分两种：**日程**（在某个时间发生，比如上课、开会、健身）和**待办**（在截止前完成，比如交作业、取快递）。卡片确认后才变成事项；状态只能经状态机改，模型永远改不了。

**Status:** on the host. "An event needs only a start" built 2026-11-14 (chat round 2), not on the host yet.

## Proposed change (2026-11-16, second draft): one record, two writers

**Accepted by the owner 2026-11-16; not built** (task N17). Reasons, alternatives and the answers: [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md). Screens: mock-up "Calendar redesign", https://claude.ai/artifact/971AppgNRHGgqytEZ64Jnu (private to the owner). What Today does: [research](../../research/today/2026-11-16-calendar-write/README.md).

**The idea in four layers** (owner's model, 2026-11-16)

```
 4 Change   student: tap the item, edit the form      assistant: 「组会改到三点」
 3 Show     the same day view, in the reply and in the Calendar tab, drawn from saved rows
 2 Fill     student: the form                         assistant: write_items (fills the same fields)
            └───────────── one door: same checks, same save, same history ─────────────┘
 1 Record   日程 (Apple's Event)  ·  待办 (Apple's Reminder)
```

The assistant is a second pair of hands on the same form. It has no store, no draft and no card of its own.

**1 · Record: Apple's two objects**

| | 日程 Event | 待办 Reminder |
| --- | --- | --- |
| Required | title, start | title, deadline |
| Time forms | start + end · start only · all-day | date + time · date only (shown 23:59, 「可改」) |
| Optional | place, repeat, alert, second alert, notes | place, repeat, alert, second alert, notes |
| Done? | never asked | the student ticks it |

New columns: `all_day`; `alert_minutes_2`; `repeat_rule` (daily / weekly + weekdays / monthly, with a required end date; each occurrence is still its own item, the rule is kept so an Apple Calendar export can send it later). Times are stored with the zone (Asia/Shanghai); the model gives local wall time and the server adds the zone.

Still left out: invitees, travel time, attachments, URL, and every grouping field: calendar (work / life), list, tags, subtasks, flag, priority. A field is kept only if a notice can fill it or a notification uses it. Apple's "Early Reminder" is our alert. "Urgent" comes back only with a stronger channel (alarm or phone call).

**2 · Fill: one door**

- The form and `write_items` call the same server function with the same field rules. What differs is only what is recorded: 「手动」 or the chat message it came from.
- **By hand, as in Apple Calendar:** tap an empty slot (or +) → a one-hour block appears at that time and the form opens; a switch 日程 / 待办 on top; save. No model call.
- **By the assistant:** an item with its required time is saved at once, no card. A missing start or deadline gets one question; nothing is saved for that item until the answer.
- Form rows follow Apple's two forms ([research](../../research/apple-calendar/README.md)); the full row list and the page layout are in [UI layout](ui.md). A 待办 has a 时间 switch: off = date only.

**3 · Show: the day, read back**

- 「明早十点健身，周五前交实验报告，周三下午两点开组会」 → 「已添加 3 项」 and a small day view for each day touched: items already there in grey, new ones in colour with 「新」. Items on the same day share one view; items on different days get one each. More than 3 days: a list grouped by day.
- The view is drawn from the saved rows, never from the model's words. This is the read-back check.
- **An overlap never blocks.** Both items are saved and drawn side by side; the reply adds one line: 「与『组会』时间重叠」.

**4 · Change: either writer, same item**

- Tap an item (in the reply or the Calendar tab) → the same form. Or tell the assistant; the edit is applied at once.
- **How an edit shows in chat** (owner, 2026-11-16): in the earlier reply the changed item is struck through with 「已改 ↓」; the new reply shows only the changed items, each on its day, with old → new. Unchanged items stay as they were. One rule, whether 1 of 3 or 3 of 3 changed.
- **An edit names the item by the number the server showed** in this conversation; a title keyword is the fallback, and two matches get a question.
- 「撤销」 under a reply removes what that message added, except items edited or ticked since.
- The last edit wins. Every change is a history row: who (form or chat message), old → new.
- The assistant still cannot mark done, cancel or delete.

**Rules kept:** duplicates (type + title + date) update the open item · goal plans keep their card · written items are `planned` and notified like any other.

**Build list** (after the yes)

| Step | Files |
| --- | --- |
| Migration: `all_day`, `alert_minutes_2`, `repeat_rule`, source on the item event | `app/server/db/migrations/0018_*.sql` |
| One save function for form and tool; field rules; second alert in "what is due now"; overlap check | `packages/domain/src/write-items.ts`, `understanding.ts`, `reminders.ts`, `app/server/src/modules/tasks/service.ts` |
| Write new items directly; undo for a message; repeat for any item; edit by number | `app/server/src/modules/understanding/write-items.ts`, `app/server/src/modules/tasks/repo.ts`, `routes.ts` |
| Prompt and tool text: write, do not propose; ask only for a missing required time | `app/server/src/modules/understanding/prompt.ts`, `tools.ts`, `docs/design/agent/tools.md` |
| Day view inside a reply, 「新」, overlap line, 「撤销」 | `app/web/src/pages/ChatPage.tsx`, `DayView.tsx` |
| Tap a slot to add; switch 日程 / 待办; all-day strip; new field rows | `app/web/src/pages/DayView.tsx`, `CalendarPage.tsx`, `TaskForm.tsx`, `AlertSelect.tsx` |
| Regression cases: 5 items in one message; a missing time is asked; undo; an overlap is written and named | `app/server/test/chat-regression/cases.ts` |

**Not in this change:** sending items to Apple Calendar. The record is shaped so that it can be exported later (bet step 2); whether a subscription link is usable needs the iPhone test in [reminder channels](../../research/reminder-channels-2026-11.md).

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
