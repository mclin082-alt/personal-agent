# Items: events and tasks

> Language: English.

中文摘要：学生的每件事是一个「事项」，分两种：**日程**（在某个时间发生）和**待办**（在截止前完成）。学生手动填表和助手在对话里写，走的是**同一个入口**：同样的检查、同样的保存、同样的历史记录。助手写的事项**立刻保存**，在回复里按天显示，写错了点开改、让助手改或一键「撤销」。状态只能经状态机改，模型永远改不了。

**Status:** built 2026-11-16 (N17, [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md)), **not on the host yet**. Target screens: [calendar-mockups](calendar-mockups/README.md). Before N17 a new item from chat was a card the student confirmed.

## What the student sees

- **In chat:** 「明早十点健身，周五前交实验报告，周三下午两点开组会」 → 「已添加 3 项」 and one small day view per day touched: items already there in grey, new ones in colour with 「新」, an overlap named in one line. One 「撤销这 N 项」 under the reply. Details: [chat](chat.md).
- **In the 待办 tab:** the calendar (日 / 周 / 月) with events as blocks and tasks as one-line pills with a circle; the tasks again in the 待办 panel below or beside it ([UI layout](ui.md)).
- **Tap any item** (in a reply or the calendar) → the form. **Tap an empty slot or +** → the form for a new item, a one-hour block at that time.

## The idea in four layers

```
 4 Change   student: tap the item, edit the form      assistant: 「组会改到三点」
 3 Show     the same day view, in the reply and in the 待办 tab, drawn from saved rows
 2 Fill     student: the form                         assistant: write_items (fills the same fields)
            └───────────── one door: same checks, same save, same history ─────────────┘
 1 Record   日程 (Apple's Event)  ·  待办 (Apple's Reminder)
```

The assistant is a second pair of hands on the same form. It has no store, draft or card of its own.

## Two kinds

| | Event (日程) | Task (待办) |
| --- | --- | --- |
| Example | 周三 14:00–15:00 开会 | 周五 14:00 前交报告 |
| Required | title, start | title, deadline |
| Time forms | start + end · start only · all-day | date + time · date only (shown 23:59, 「可改」) |
| Optional | place, repeat, alert, second alert, notes | place, repeat, alert, second alert, notes |
| Missing required time (chat) | the assistant asks; nothing is saved for it | the assistant asks; nothing is saved for it |
| Alert counts from | the start; **all-day: 09:00 of its day** | the deadline |
| Done? | never asked: we cannot know if the student went | the student ticks it |

The kind is read from the data: an item with a start is an event. An event with no end is stored with start = end and shown as one time.

## Fields

| Field | Column |
| --- | --- |
| Title | `title` |
| Start (event) | `start_at` |
| End (event) or deadline (task) | `due_at` |
| All-day (event) or date only (task) | `all_day` |
| Place | `location` |
| Notes | `requirements` |
| Alert, minutes before; null = off; 0 = 「准点」 | `alert_minutes` |
| Second alert; null = none | `alert_minutes_2` |
| Repeat rule (daily / weekly + weekdays / monthly, end date) | `repeat_rule`, `series_id` |
| Repeat label of a goal item | `repeat_label` |
| Chat message that added it | `source_message_id` |
| Type | `type`: submit / attend / collect / other |

Times are stored with the zone (Asia/Shanghai); the model gives local wall time and the server adds the zone.

**Kept out on purpose:** invitees, travel time, attachments, URL, and every grouping field (calendar, list, tags, subtasks, flag, priority). A field is kept only if a notice can fill it or a notification uses it. "Urgent" comes back only with a stronger channel (alarm, phone call).

## How it works

- **One door.** The form (`POST /api/tasks`, `PATCH /api/tasks/:id`) and `write_items` both call `tasks.saveNew` / `tasks.saveEdit` (`app/server/src/modules/tasks/service.ts`). Every save writes a `task_events` row with its source (the form, or the chat message) and the changes, old → new.
- **Write first.** An item from chat with its required time is saved at once as `planned` and notified like any other. A missing start or deadline gets one question.
- **Read back.** The reply's day views are drawn from the saved rows (`GET /api/conversation` → `messages.items`), never from the model's words.
- **Overlap never blocks.** Both items are saved and drawn side by side; the reply adds 「与『组会』时间重叠」.
- **Edit by number.** The server lists the items of this conversation to the model with numbers (`<items_in_conversation>`); an edit names the number. A title keyword is the fallback; two matches get a question.
- **Undo.** `POST /api/messages/:id/undo` cancels, through the state machine, what that message added, except items edited or ticked since.
- **Repeat.** Each occurrence is its own item; the rule is kept beside them so a later Apple Calendar export can send it as one series.

## States

```
 saved (form or chat) ──▶ planned ──start──▶ in_progress
                            │  ▲ edit          │
                            │  └──────────────┘
                            ├──deadline reached (system)──▶ follow_up ──no answer N days──▶ archived
                            ├──mark done──▶ completed      (from planned, in_progress, follow_up)
                            ├──mark failed──▶ failed       (from follow_up)
                            └──cancel / delete / 撤销──▶ cancelled   (from any open state)
```

- Every change writes a `task_events` row with the actor: `user` or `system`. **The model is never an actor**: a chat write is recorded as the student's message. Unlisted changes are refused.
- Completed, failed, archived and cancelled are final: no more notifications.
- Goal plans keep their card: a plan is a proposal, not an item ([goals](goals.md)).

## Rules and limits

- **The assistant cannot mark done, cancel or delete.** The student does that in the form (「删除」) or with 「撤销」.
- **Duplicates** (type + title + day): from chat they update the open item; **the form refuses** them (「同一天已经有一个同名的事项了」).
- **A form edit does not strike through an earlier chat reply**; only a chat edit does.
- **Item numbers are shown to the model, not to the student.**
- **Repeat** is set only when creating, at most 100 occurrences, end date required. From chat without an end date, the assistant asks.
- **Up to 10 items** per `write_items` call.
- **A 「准点」 alert** (0 minutes) is sent at the time itself, up to 10 minutes late if the worker was busy, and says 「现在」.
- The "Did you finish?" follow-up (`follow_up`, `archived`) is defined but not built (S5); it would apply to tasks only.

## Where the code is

| Part | File |
| --- | --- |
| State machine, evidence levels | `packages/domain/src/task-state.ts` |
| Fields, kinds, time rules, repeat, change text | `packages/domain/src/understanding.ts`, `write-items.ts` |
| One door (saveNew, saveEdit, undo, reply read-back), routes | `app/server/src/modules/tasks/service.ts`, `repo.ts`, `routes.ts` |
| Chat tool | `app/server/src/modules/understanding/write-items.ts` |
| Reminders (second alert, all-day, 准点) | `packages/domain/src/reminders.ts`, `app/server/src/modules/reminders/` |
| Calendar, form, chat reply | `app/web/src/pages/CalendarPage.tsx`, `DayView.tsx`, `WeekView.tsx`, `TaskForm.tsx`, `ItemsReply.tsx` |

## Open questions

- S5 follow-up: can a free-text reply (「做完了」) move a task, or only a button?
- Sending items to Apple Calendar (bet step 2): the record is shaped for it; whether a subscription link works needs the iPhone test in [reminder channels](../../research/reminder-channels-2026-11.md).
- A wrong time from chat can remind wrongly before the student looks. Watch in the pilot; each case becomes a chat regression case.
