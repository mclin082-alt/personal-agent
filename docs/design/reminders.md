# Reminders by Web Push (design, draft)

> Language: English.

Status: **Draft, 2026-11-13. Not built.** Waits for the owner's answers to Q1–Q5 below and for [ADR 0035](../decisions/0035-web-push-reminders-for-home-screen-app.md) to be accepted. Status of the work is tracked only in [implementation-plan.md](../delivery/implementation-plan.md).
Related: [RM01 part C](../experiments/RM01-reminders-and-channels.md) (delivery test, passed on iPad) · B20 (tap opens the task) · [Feishu bet page](https://jcn6q1v5652h.feishu.cn/wiki/HNI7w3hOyi6mT7k6yqtcR9svn2d).

## In one paragraph

A student who added the site to the home screen turns reminders on once. From then on, **every confirmed task with a time gets a notification before it**, named by the task and the time, e.g. 「小组会议 · 下午 3:00 开始 · 还有 15 分钟」. Tapping it opens that task. Nothing is sent for a task that is done, cancelled, or has no time. The worker checks once a minute; no model is called.

## Two kinds of items: events and tasks (added 2026-11-13, owner question)

We build neither a Calendar app nor a Reminders app. We build the step before both: a notice becomes the right kind of item, then we remind. Common practice (Apple Calendar vs Reminders, Google Calendar events vs Google Tasks): an **event** holds a fixed time block and simply ends; a **task** has a deadline and stays until it is checked off. Since iOS 18 Apple also shows dated reminders inside Calendar, so one view with both kinds is normal.

| | Event (日程, like a class timetable) | Task (待办, a deadline) |
| --- | --- | --- |
| Example | 周三 14:00–15:00 开会 | 周五 14:00 前交报告 |
| In our data | `start_at` set (end in `due_at`) | only `due_at` |
| Reminder | before the start, then nothing more | before the deadline; the task stays open |
| Done? | never asked: we cannot know if the student went (PRD: a class ending ≠ attended) | the student ticks it; after the deadline we ask once (F09, S5) |

Consequence for S5 (not built yet): the "Did you finish?" follow-up applies to tasks only, not to events.

## Fields: what we keep from Apple Calendar and Reminders (added 2026-11-13, owner screenshots)

Apple's event editor has: title, starts, ends, all-day, repeat, end repeat, location, invitees, calendar, alert, travel time, notes, URL. Apple's reminder editor has: title, notes, URL, date, time, urgent, repeat, end repeat, early reminder, list, tags, subtasks. **Rule: keep a field only if a notice can fill it or a reminder needs it.**

| Field | Keep? | Ours |
| --- | --- | --- |
| Title | yes | `title` |
| Start / end (event) · date + time (task) | yes | `start_at` / `due_at` |
| Repeat | yes (exists) | `repeat_label` |
| Location | yes (exists) | `location` |
| Notes | yes (exists) | `requirements` |
| **Alert** (event) · **Early reminder** (task) | **yes, new** | `alert_minutes` per item; empty = the student's default |
| Done circle (tasks only) | yes (exists) | state `completed` |
| **Source notice** | yes, ours only (Apple has none) | `source_message_id`, shown as 「原通知」 |
| All-day, end repeat | later | date-only deadlines are 23:59 today |
| Invitees, travel time, calendar / list, tags, subtasks, URL, urgent, flag | no | not from notices; adds typing |

## UI: one timeline like Apple Calendar (added 2026-11-13, owner request)

Apple draws both kinds on one day timeline: **events as blocks** from start to end, **tasks as one-line pills with a circle** at their time, tickable in place. Ours today draws a deadline task as a 30-minute block before the deadline, so it looks like an event. Change: tasks become pills with a circle (tap the circle = done); events stay blocks. Tapping either opens a detail panel with the kept fields above, including 「提醒」 (the alert). Round 1 builds the pill and the alert row; the rest of the panel already exists as the task form.

## The agent changes reminder timing (added 2026-11-13, owner request)

**Owner's rule: a good personal agent adjusts itself.** The defaults below are only a start; the student changes them by talking.

- 「以后提前 20 分钟提醒我」 → the student's default for events becomes 20 min. Applied at once; the reply says so with an undo button: 「好，以后活动提前 20 分钟提醒你。[撤销]」 Upcoming reminders are re-planned.
- 「这个考试提前一天提醒我」 → only that item's `alert_minutes` changes.
- 「别提醒我了」 / 「这个不用提醒」 → reminders off for the student / for that item.
- Two new agent tools: `set_reminder_default(kind, minutes | off)` and `set_task_alert(task_id, minutes | off)`. Both act only on the student's own data under their scope; the server checks the range (0 min to 7 days) and the task's owner.
- Why no confirm card here, unlike a new task: it changes only when the student is reminded, never what the task is or whether it is done (the model still cannot change task state), and it is undone with one tap.
- The Settings 提醒 section shows the current defaults, so the student can see what the agent changed.

## Owner decisions needed before code (Q1–Q5)

**2026-11-13 owner answer:** the defaults are only a start; the agent must change them when the student asks (section above). Still needed: the two starting values (Q1, Q2).

Agent proposal in **bold**; reply with a letter or your own rule.

| # | Question | Proposal | Alternatives |
| --- | --- | --- | --- |
| Q1 | **Events** (task has a start time: class, meeting, exam): when? | **One reminder 15 min before the start** (time to walk across campus) | a) 10 min (your example) · b) 30 min · c) 1 h + 10 min (two) |
| Q2 | **Deadlines** (task has only an end time: homework, sign-up form): when? | **Two: 21:00 the evening before the due day, and 2 h before the deadline** | a) only 2 h before · b) 09:00 on the due day + 2 h before · c) 1 day before at the same clock time + 2 h before |
| Q3 | **Quiet hours:** never send between 23:00 and 07:00? | **No quiet hours in round 1.** With Q1/Q2 as proposed, only an event before 07:15 or a deadline before 09:00 lands at night, which is rare | Quiet 23:00–07:00, moved to 22:30 the night before |
| Q4 | **On/off switch scope** | **Per device:** the switch turns reminders on or off for this phone. Two devices both on = both ring | Per account (one switch for all devices) |
| Q5 | **Lock screen privacy:** task titles show on the locked screen | **Show the title** (the reminder is useless without it) and say so in the data notice | Generic text 「你有一个任务快到时间了」 |

## Which tasks get which reminders

- Eligible: task state `planned` or `in_progress` (confirmed by the student; proposals never get reminders).
- **Event** = `start_at` set. Anchor = `start_at`. Slot: `event_before` (Q1).
- **Deadline** = only `due_at` set. Anchor = `due_at`. Slots: `deadline_eve`, `deadline_soon` (Q2). A date-only deadline is stored as 23:59 by the understanding step, so it is a deadline like any other.
- No time at all → no reminder.
- **Skip rule:** a slot is skipped if, at the moment of planning, it is in the past or less than 5 minutes away (the student has just seen the task). If both deadline slots are skipped, nothing is sent.
- **Never late:** a reminder is never sent after its anchor time. If the worker was down, an overdue reminder is sent late only while the anchor is still in the future; otherwise it is marked `expired`.
- Times shown in the text are Asia/Shanghai (same as the rest of the app).

## Notification text

Title = task title (cut at 40 characters). Body by slot:

| Slot | Body (example) |
| --- | --- |
| `event_before` | 下午 3:00 开始 · 还有 15 分钟 · 图书馆 A302 (place only if set) |
| `deadline_eve` | 明天 23:59 截止 |
| `deadline_soon` | 今天 23:59 截止 · 还有 2 小时 |

The minutes or hours in the body are computed when sent, not when planned. The app name 事务助理 is added by iOS.

## Data (new migration, RLS in the same file)

- `push_subscriptions`: `id`, `user_id`, `endpoint` (Apple / Google / Mozilla / Microsoft hosts only, as in the test), `p256dh`, `auth`, `device_label` (e.g. "iPhone · iOS 18.1", from the user agent; shown in Settings), `created_at`, `last_sent_at`, `disabled_at`, `disabled_reason`. Unique on (`user_id`, `endpoint`). RLS: `user_id = app.user_id`.
- `reminders`: `id`, `user_id`, `task_id` (cascade delete), `slot`, `send_at`, `state` (`scheduled`, `sent`, `failed`, `cancelled`, `expired`, `skipped_no_device`), `sent_at`, `push_status`, `opened_at`, `created_at`. Unique on (`task_id`, `slot`). RLS: `user_id = app.user_id`.
- No message text in either table. Payloads are built at send time from the task row.

## Flow

1. **Plan.** Whenever a task is created by confirmation, edited, or changes state, the tasks service (same transaction) cancels its `scheduled` reminder rows and plans new ones by the rules above. Pure function in `packages/domain` (`planReminders(task, now)`), unit-tested.
2. **Find due.** A pg-boss cron job, every minute: the allowlisted `pa_system` query takes up to 200 rows with `state = 'scheduled' and send_at <= now()`, oldest first, `FOR UPDATE SKIP LOCKED`. This file is added to the boundary allowlist with its reason (ADR 0015).
3. **Send.** For each row, under the owner's `UserScope`: re-read the task (still open, anchor unchanged, anchor still in the future, else `cancelled` / `expired`), load the student's active subscriptions (none → `skipped_no_device`), send to each with `TTL` = seconds until the anchor and `urgency: high`, record the result. 404 / 410 from the push service → that subscription gets `disabled_at` (the student removed the app or turned notifications off). Another error → one retry next minute, then `failed`.
4. **Tap.** The payload carries `url: /?task=<task id>&r=<reminder id>`. The service worker focuses an open window and posts it the URL, or opens a new window at it. The app reads `task` and opens the Tasks tab with that task expanded; it reports `opened_at` with one `POST /api/reminders/<id>/opened`. If the task is no longer open, the Tasks tab opens with a short note 「这个任务已经完成或取消了」.

## App changes

- **Settings → 提醒** replaces the 提醒测试 card. One switch 「任务提醒」 for this device, the list of devices that receive reminders (label, last sent, remove), and one line with the current rule (e.g. 「活动前 15 分钟；截止前一晚 21:00 和截止前 2 小时」). A small 「发一条试试」 link keeps the old test (sends one now, using the stored subscription).
- **Home-screen guide** (the step most students will fail at). The 提醒 section shows one of five states:

| Where the student is | What we show |
| --- | --- |
| WeChat / 小红书 / other in-app browser | 「提醒需要在 Safari 里打开」 + copy-link button |
| iPhone Safari, not on the home screen | Three steps with pictures: 分享 → 添加到主屏幕 → 从主屏幕图标打开 |
| Home-screen app, not yet allowed | Button 「开启提醒」 (asks iOS for permission) |
| Permission denied | 「去 设置 → 通知 → 事务助理 打开」 |
| Android, desktop, iOS older than 16.4 | 「这台设备暂时收不到提醒，请在任务页查看」 |

- **First-value prompt:** after the student confirms their first task that has a time, the confirmation shows one line 「要在开始前提醒你吗？」 that leads to the guide. Shown once per device; never again after a dismiss.
- **Logout** removes this device's subscription first, so a shared phone does not show the previous student's tasks.

## Acceptance criteria

Each criterion is checked by an automated test (T) or on a device by the owner (D). IDs are used in the delivery record.

**Planning**

- RR-01 (T) Confirming a task with `start_at` 16:00 at 10:00 plans one reminder at 15:45 (with Q1 as proposed).
- RR-02 (T) Confirming a deadline task due Friday 23:59 on Wednesday plans reminders Thursday 21:00 and Friday 21:59 (Q2 as proposed).
- RR-03 (T) A slot in the past or under 5 min away is not planned; a task due in 30 min gets no reminder.
- RR-04 (T) A task with no time gets no reminder rows.
- RR-05 (T) Editing the time re-plans: old `scheduled` rows become `cancelled`, new ones match the new time. Rows already `sent` are kept.
- RR-06 (T) Marking done, failed or cancelled cancels every `scheduled` row of that task. A proposal that is never confirmed has no rows.

**Sending**

- RR-07 (T) A due reminder is sent exactly once, even with two workers running (row lock) and after a worker restart.
- RR-08 (T) A reminder whose anchor has passed is marked `expired` and not sent.
- RR-09 (T) The body states the task and the time in Chinese as in the table; minutes are computed at send time.
- RR-10 (T) A 410 from the push service disables that subscription; the next reminder skips it. A student with no active subscription gets `skipped_no_device`, no error.
- RR-11 (T) The worker never reads or sends another student's task: the send runs under the reminder owner's scope; a two-user test proves student B's subscription never receives A's task.
- RR-12 (T) No model call happens anywhere in planning or sending.

**Storage and safety**

- RR-13 (T) `push_subscriptions` and `reminders` have RLS; the existing RLS test suite covers both tables (student B cannot read, insert or delete A's rows).
- RR-14 (T) Only the allowed push hosts are accepted as endpoints (kept from the test).
- RR-15 (T) Deleting an account (`pnpm admin delete-user`) removes its subscriptions and reminders.
- RR-16 (T) Logout removes this device's subscription.

**App**

- RR-17 (T + D) Tapping a reminder opens the app on the Tasks tab with that task expanded (B20), both when the app was closed and when it was in the background.
- RR-18 (T) Opening from a reminder records `opened_at` once.
- RR-19 (D) Settings → 提醒 shows the right one of the five guide states in: WeChat's browser, iPhone Safari, the home-screen app before and after allowing, and an Android phone.
- RR-20 (D) Turning the switch off on a device stops reminders to that device; turning it on again resumes them for upcoming tasks.

**Agent-adjusted timing and UI**

- RR-24 (T) 「以后提前 20 分钟提醒我」 sets the student's event default to 20 min, re-plans upcoming event reminders, and the reply offers 撤销, which restores the old value.
- RR-25 (T) 「这个考试提前一天提醒我」 about a named task changes only that task's alert; other tasks keep the default.
- RR-26 (T) The agent cannot set an alert on another student's task or outside 0 min to 7 days, and never changes task state through these tools.
- RR-27 (T + D) The day timeline draws a deadline task as a one-line pill with a circle at its due time; tapping the circle marks it done. Events stay blocks.

**Owner checks (release gate)**

- RR-21 (D) On the owner's **iPhone**, locked, app closed: a task 「测试会议」 starting in 20 min produces one notification at start − 15 min (±1 min) reading 「测试会议 · 下午 x:xx 开始 · 还有 15 分钟」, and a tap opens that task.
- RR-22 (T) `pnpm admin stats` shows, for the last 7 days: active subscriptions, reminders sent / failed / opened, and tasks completed after a reminder. Counts only.
- RR-23 (T) `pnpm check` passes.

## Not in round 1

Timing settings by hand in a form (the agent does it by chat); snooze; repeat until done; reminders for follow-up questions (S5); sound choice; Focus-mode advice; Android; iCloud Calendar; ICS. Each is parked until a real student asks or the 11-19 review says so.

## Build order and estimate (about one and a half working days)

1. Migration + RLS + repo + domain `planReminders` with tests (RR-01–06, 13): 2 h.
2. Worker cron, send, expiry, disable on 410, allowlist entry (RR-07–12, 15): 2 h.
3. Subscription API, Settings 提醒 section, guide states, logout cleanup (RR-14, 16, 19, 20): 2 h.
4. Tap to task, opened report, first-value prompt (RR-17, 18): 1 h.
5. Agent tools for timing, task pill on the timeline, alert row (RR-24–27): 2 h.
6. Admin stats counts, data-notice line, PRD F07 text, delivery record (RR-22): 1 h.
7. Owner iPhone check RR-21 after the next release.
