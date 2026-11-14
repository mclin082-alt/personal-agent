# Notifications by Web Push (design)

> Language: English.

Status: **Round 1 accepted, built and accepted by the owner on the iPad, 2026-11-13.** **Round 2 built 2026-11-13 (owner request), not on the host yet:** the alert is an ordinary field of the item, written by one write tool; see the next section and the [round 2 record](../delivery/notifications-r2.md). Where round 2 changes a round 1 section, that section says so at its top. [ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md). Work status lives only in [implementation-plan.md](../delivery/implementation-plan.md); check results in the [delivery record](../delivery/notifications-r1.md).

What this document is: in product teams it is usually called a **design doc** (or tech spec). It says what we build and how, and its acceptance criteria say when it is done. The step that turns it into code is the implementation; the record of what was checked is the delivery record.
Related: [RM01 part C](../experiments/RM01-reminders-and-channels.md) (delivery test, passed on iPad) · B20 (tap opens the task) · [Feishu bet page](https://jcn6q1v5652h.feishu.cn/wiki/HNI7w3hOyi6mT7k6yqtcR9svn2d).

## Round 2 (built 2026-11-13): the alert is an ordinary field, one write tool

**In short: when to notify is a field of the item, like its title. It is filled when the item is written, shown on the card, and changed the same way as any other field. The special tool `set_reminder` and the per-kind rules go away.**

### What was wrong with round 1 (owner's review)

- The alert was treated as special. Round 1 left `alert_minutes` empty on most items and worked out the time at send time from rules (events 10 min; deadlines 21:00 the evening before and 2 h before). The student could not see on the item when it would notify.
- The agent had a separate tool `set_reminder` for timing. Changing a title or a time had no tool at all. So one kind of change had its own path and every other kind had none.

### The rule

1. **Every item has one field `alert`:** minutes before its anchor (the start of an event, the deadline of a task), or `off`. It is always stored as a value, never "empty = default".
2. **The student has one default alert** (`default_alert_minutes`, starts at **10 min**). When an item is written and the input says nothing about notifying, `alert` = the default. When the input says 「提前一天提醒我」, `alert` = 1440. 「不用提醒」 → `off`.
3. **Changing the default changes new items only**, as in Apple Calendar. Existing items keep the value they show. (Say 「把现在的也都改成 20 分钟」 to change them too; that is an ordinary edit of many items.)
4. **The worker just reads the field:** send once at `anchor − alert`. No slots, no evening rule, no per-kind defaults.

### One read tool, one write tool

| Tool | Does | Replaces |
| --- | --- | --- |
| `find_my_tasks` (read) | lists the student's items | unchanged |
| `write_items` (write) | **creates or edits one or many items in one call.** Each entry: `match` (null = new; else a short part of an existing item's title) and the fields to set: `title`, `start_at`, `due_at`, `location`, `requirements`, `alert_minutes`, `alert_off`. Optional `default_alert_minutes` / `default_alert_off` change the student's default. | `propose_task` and `set_reminder` |

- Create vs edit is only whether `match` is set. Items are named by a title keyword, not an id, so the same tool works in the one-call chat (which cannot look up ids first) and in the agent runtime.
- **New items: a card**, one per message (unchanged rule); the card shows 「提醒：提前 10 分钟」.
- **Edits: applied at once** (decided while building, see "Answers" below). The server checks the item is the student's own and open, the time range and the alert range (0 min to 7 days); no state field exists in the tool, so done and cancel stay with the student. The reply lists every change old → new: 「已修改「高数考试」：提醒：提前 10 分钟 → 提前 1 天。」 A keyword that matches no item or several is answered with a question.
- A changed default is applied at once too: 「好，以后新事项默认提前 20 分钟提醒。已有的事项不变。」
- `propose_goal` stays as it is (it plans repeating actions, a different job); goal items get the default alert.

### The student changes it by hand too

- The task detail's 「提醒」 row shows the item's real value (e.g. 「提前 10 分钟」), never 「默认」.
- Settings → 提醒 shows one row 「默认提前」 (准点, 5, 10, 15, 30 min, 1 h, 2 h, 1 day), the same value the agent changes.

### What changes from round 1

| Round 1 | Round 2 |
| --- | --- |
| `alert_minutes` null = per-kind default; `alert_off` separate | `alert_minutes` always set; null = off. Migration fills existing open items from the current rules (events 10, deadlines 120) |
| `reminder_settings (event_minutes, deadline_minutes, deadline_eve)` | one column `default_alert_minutes` |
| Deadlines: 21:00 the evening before **and** 2 h before (Q2) | **one alert per item**, default 10 min for both kinds (agent's answer, see below; owner may change) |
| Tools `propose_task` + `set_reminder` | one tool `write_items` (create and edit, one or many) |
| Domain: `reminderSlots`, `planSetReminder` | `dueReminder` reads one field; `planSetReminder` deleted; `write_items` rules in `packages/domain/src/write-items.ts` |
| Skip any notification within 5 min after a confirm or edit | skip only one already past at the confirm or edit (owner report 21:35) |

### Answers taken while building (owner asked to build the same evening; change in one line if wanted)

1. **Deadlines get one alert, default 10 min, like events** (the owner's words). The round-1 evening-before notification is gone for new items; old items keep the value round 1 would have used (migration 0015).
2. **Edits by chat are applied at once, not through a card.** Earlier recommendation was a card; changed because the app holds one card per message, so a card cannot carry several edits, and the owner's round-1 rule was that the agent adjusts itself. The reply listing every change is the safeguard.

### Acceptance (round 2)

- RR-28 (T) A new item written without alert words gets `alert` = the student's default; the card shows it.
- RR-29 (T) 「明天下午3点开会，提前一天提醒我」 gives one item with `alert` = 1440 on the card.
- RR-30 (T) 「这个考试提前一天提醒我」 changes that one item, alert 10 min → 1 day, and the reply says so.
- RR-31 (T) 「以后默认提前 20 分钟」 changes the default; existing items keep their value; the next new item gets 20.
- RR-32 (T) `write_items` rejects an id of another student, an alert outside 0 min to 7 days, and any state field.
- RR-33 (T) The worker sends exactly once at `anchor − alert`; editing the alert or the time after a send allows one new send for the new time (same claim key rule as round 1).

## Terms (owner decision 2026-11-13)

We use one neutral word per thing, whatever each platform calls it, as with event and task:

| Our term | What it is | Apple | Google / Android |
| --- | --- | --- | --- |
| **event** | has a start and an end | Calendar event | Calendar event |
| **task** | has a deadline, ticked when done | Reminders item | Google Tasks item |
| **notification** | what we send to the phone before an event or task | Alert / Early reminder | Notification |

"Reminder" is not used in documents: on Apple it names the task app, so it confused the two. Code identifiers keep the name `reminders` (module, tables `reminders`, `reminder_settings`, tool `set_reminder`) until a later clean-up; they mean notification. Product text for students stays 提醒.

## In one paragraph

A student who added the site to the home screen turns notifications on once. From then on, **every confirmed task with a time gets a notification before it**, named by the task and the time, e.g. 「小组会议 · 今天 下午 3:00 开始 · 还有 10 分钟」. Tapping it opens that task. Nothing is sent for a task that is done, cancelled, or has no time. The worker checks once a minute; no model is called.

## Two kinds of items: events and tasks (added 2026-11-13, owner question)

We build neither a Calendar app nor a Reminders app. We build the step before both: a notice becomes the right kind of item, then we remind. Common practice (Apple Calendar vs Reminders, Google Calendar events vs Google Tasks): an **event** holds a fixed time block and simply ends; a **task** has a deadline and stays until it is checked off. Since iOS 18 Apple also shows dated notifications inside Calendar, so one view with both kinds is normal.

| | Event (日程, like a class timetable) | Task (待办, a deadline) |
| --- | --- | --- |
| Example | 周三 14:00–15:00 开会 | 周五 14:00 前交报告 |
| In our data | `start_at` set (end in `due_at`) | only `due_at` |
| Notification | before the start, then nothing more | before the deadline; the task stays open |
| Done? | never asked: we cannot know if the student went (PRD: a class ending ≠ attended) | the student ticks it; after the deadline we ask once (F09, S5) |

Update 2026-11-14: as built, an event needs an end (`start_at` only with `due_at`), so 「十点去健身」 had nowhere to go. Round 2 of the chat design makes the two kinds separate, with an event needing only a start: [chat-input.md, Round 2](chat-input.md#round-2-proposed-2026-11-14-a-conversation-that-remembers-the-card).

Consequence for S5 (not built yet): the "Did you finish?" follow-up applies to tasks only, not to events.

## Fields: what we keep from Apple Calendar and Reminders (added 2026-11-13, owner screenshots)

Apple's event editor has: title, starts, ends, all-day, repeat, end repeat, location, invitees, calendar, alert, travel time, notes, URL. Apple's reminder editor has: title, notes, URL, date, time, urgent, repeat, end repeat, early reminder, list, tags, subtasks. **Rule: keep a field only if a notice can fill it or a notification needs it.**

| Field | Keep? | Ours |
| --- | --- | --- |
| Title | yes | `title` |
| Start / end (event) · date + time (task) | yes | `start_at` / `due_at` |
| Repeat | yes (exists) | `repeat_label` |
| Location | yes (exists) | `location` |
| Notes | yes (exists) | `requirements` |
| **Alert** (event) · **Early reminder** (task) | **yes, new** | `alert_minutes` per item, always set (round 2; round 1 had empty = default) |
| Done circle (tasks only) | yes (exists) | state `completed` |
| **Source notice** | yes, ours only (Apple has none) | `source_message_id`, shown as 「原通知」 |
| All-day, end repeat | later | date-only deadlines are 23:59 today |
| Invitees, travel time, calendar / list, tags, subtasks, URL, urgent, flag | no | not from notices; adds typing |

## UI: one timeline like Apple Calendar (added 2026-11-13, owner request)

Apple draws both kinds on one day timeline: **events as blocks** from start to end, **tasks as one-line pills with a circle** at their time, tickable in place. Ours today draws a deadline task as a 30-minute block before the deadline, so it looks like an event. Change: tasks become pills with a circle (tap the circle = done); events stay blocks. Tapping either opens a detail panel with the kept fields above, including 「提醒」 (the alert). Round 1 builds the pill and the alert row; the rest of the panel already exists as the task form.

## The agent changes notification timing (added 2026-11-13, owner request)

> **Replaced by round 2** (tool `write_items`, one default). Kept as the round 1 record.

**Owner's rule: a good personal agent adjusts itself.** The defaults below are only a start; the student changes them by talking.

- 「以后提前 20 分钟提醒我」 → the student's default for events becomes 20 min. Applied at once; the reply says what changed and how to change it back (no button; see RR-24): 「好，以后活动提前 20 分钟提醒你。[撤销]」 Upcoming notifications are re-planned.
- 「这个考试提前一天提醒我」 → only that item's `alert_minutes` changes.
- 「别提醒我了」 / 「这个不用提醒」 → notifications off for the student / for that item.
- Two new agent tools: `set_reminder_default(kind, minutes | off)` and `set_task_alert(task_id, minutes | off)`. Both act only on the student's own data under their scope; the server checks the range (0 min to 7 days) and the task's owner.
- Why no confirm card here, unlike a new task: it changes only when the student is notified, never what the task is or whether it is done (the model still cannot change task state), and it is undone with one tap.
- The Settings 提醒 section shows the current defaults, so the student can see what the agent changed.

## Why the lock screen said only "Notification" (2026-11-13, owner question)

**It is the device's privacy setting, not our app, and an app cannot override it.** iOS and iPadOS hide the content of every notification on a locked screen when **Show Previews** is "When Unlocked", which is Apple's default. The screen then shows the app name and "Notification". Our service worker always sends the task title and the time (`app/web/public/push-sw.js` passes them to `showNotification`); at 18:15 the same iPad showed the full text after Show Previews was set to Always.

- Why it came back at 20:55: likely the setting was changed for the earlier home-screen app, and a re-added home-screen app is a new app with Apple's defaults, or the global setting is "When Unlocked". To check: Settings → Notifications → 事务助理 → Show Previews.
- **Product change (round 2, built):** the Settings 提醒 guide gets one more step after permission is granted: 「想在锁屏直接看到是什么事：设置 → 通知 → 事务助理 → 显示预览 → 始终」. We cannot read this setting from the page, so the step is shown once and stays as a hint.
- RR-34 (D) After that step, a notification on the locked iPhone shows the task title and time.

## Decisions (Q1–Q5, settled 2026-11-13)

The owner's rule: the defaults are only a start; the agent changes them when the student asks (section above). The owner then said to build; the agent took the values below and the owner can change them in one line.

| # | Question | Decided |
| --- | --- | --- |
| Q1 | Events: when? | **10 min before the start** (the owner's own example) |
| Q2 | Deadlines: when? | **21:00 the evening before the due day, and 2 h before the deadline** |
| Q3 | Quiet hours? | **None in round 1** |
| Q4 | Switch scope | **Per device** |
| Q5 | Title on the lock screen? | **Yes** |

## Which tasks get which notifications

> **Round 2 replaces the slot rules below with one field per item** (`anchor − alert`). Eligibility, the skip rule and "never late, never a burst" stay.

- Eligible: task state `planned` or `in_progress` (confirmed by the student; proposals never get notifications).
- **Event** = `start_at` set. Anchor = `start_at`. Slot: `event_before` (Q1).
- **Item's own alert** (`tasks.alert_minutes`, set in the task or by the agent) replaces the defaults with one slot `custom`; `tasks.alert_off` turns the item's notifications off.
- **Deadline** = only `due_at` set. Anchor = `due_at`. Slots: `deadline_eve`, `deadline_soon` (Q2). A date-only deadline is stored as 23:59 by the understanding step, so it is a deadline like any other.
- No time at all → no notification.
- **Skip rule (changed 2026-11-13 after an owner report):** a slot whose time had already passed when the task was confirmed or last edited is skipped (the student was looking at it then). A slot after that is always sent, however soon. The first rule (skip anything within 5 minutes of the edit) silently dropped a 5-minute alert the owner set 4 minutes ahead.
- **Never late, never a burst:** a notification is never sent after its anchor time. If the worker was down, only the latest slot whose time has come is sent, while the anchor is still ahead.
- Two deadline slots less than an hour apart: only the later one.
- Times shown in the text are Asia/Shanghai (same as the rest of the app).

## Notification text

Title = task title (cut at 40 characters). Body by slot:

| Slot | Body (example) |
| --- | --- |
| `event_before` | 今天 下午 3:00 开始 · 还有 10 分钟 · 图书馆 A302 (place only if set) |
| `deadline_eve` | 明天 晚上 11:59 截止 · 还有 27 小时 |
| `deadline_soon` | 今天 晚上 11:59 截止 · 还有 2 小时 |

The minutes or hours in the body are computed when sent, not when planned. The app name 事务助理 is added by iOS.

## Data (migration 0014, RLS in the same file)

- `push_subscriptions`: `id`, `user_id`, `endpoint` (Apple / Google / Mozilla / Microsoft hosts only), `p256dh`, `auth`, `label` (e.g. "iPhone · iOS 18.1"; shown in Settings), `created_at`, `last_sent_at`, `disabled_at`. Unique on (`user_id`, `endpoint`).
- `reminder_settings`: one row per student (`event_minutes`, `deadline_minutes`, `deadline_eve`); no row = the defaults; null minutes = off.
- `reminders`: one row per notification sent or tried: `task_id`, `slot`, `anchor_at`, `send_at`, `state` (`sending`, `sent`, `failed`, `no_device`), `sent_at`, `push_status`, `opened_at`. **Unique on (`task_id`, `slot`, `anchor_at`)**: this is the claim that stops a second send.
- `tasks` gains `alert_minutes` and `alert_off`.
- RLS `user_id = app.user_id` on all three new tables. `pa_system` may read only ids, state and times: `tasks (id, user_id, state, start_at, due_at, alert_off)`, `push_subscriptions (user_id, disabled_at)`, `reminders (user_id, task_id, state, created_at, opened_at)`; never a title.
- No message text anywhere. The notification text is built at send time from the task row.

## Flow (as built)

**Changed from the draft:** nothing is planned ahead. The draft planned notification rows on every task change and cancelled them on edits; the build instead computes, every minute, which notification is due. An edited time or a closed task then needs no clean-up, which removes a class of bugs (stale notifications after an edit).

1. **Find candidates.** A pg-boss job every minute. The allowlisted `pa_system` query (`modules/reminders/system-repo.ts`) lists open, not muted tasks whose start or deadline is in the next 8 days, of students with at least one device. Ids only.
2. **Decide and claim.** Per student, under their own `UserScope`: read settings, the tasks and the notifications already sent; the pure domain function `dueReminder` (`packages/domain/src/reminders.ts`) returns the notification due now, if any; insert its row (unique index; a second worker gets nothing).
3. **Send** after the transaction commits, to each of the student's devices, `TTL` = seconds until the anchor, `urgency: high`. 404 / 410 → that device gets `disabled_at`. Any other refusal → the row is `failed`; **no retry** in round 1 (the draft had one retry; the claim row would need a second state for it).
4. **Tap (B20).** The payload carries `url: /?task=<task id>&r=<reminder id>`. iOS ignores `navigate()` for a home-screen app, so the service worker posts the URL to the open app (or opens a new window at it), and the app itself opens the Tasks tab with that task expanded and highlighted, then reports `opened_at`. A task no longer open shows 「这个任务已经完成或取消了」.

## App changes

- **Settings → 提醒** replaces the 提醒测试 card. One switch 「任务提醒」 for this device, the rule in force (「活动开始前 10 分钟；待办前一晚 21:00、截止前 2 小时」), the hint 「想改提醒时间，直接在对话里说」, the devices that receive notifications (label, last sent, remove), and 「发一条试试」 (one test notification now).
- **Home-screen guide** (the step most students will fail at). The 提醒 section shows one of five states:

| Where the student is | What we show |
| --- | --- |
| WeChat / 小红书 / other in-app browser | 「提醒需要在 Safari 里打开」 + copy-link button |
| iPhone Safari, not on the home screen | Three steps with pictures: 分享 → 添加到主屏幕 → 从主屏幕图标打开 |
| Home-screen app, not yet allowed | Button 「开启提醒」 (asks iOS for permission) |
| Permission denied | 「去 设置 → 通知 → 事务助理 打开」 |
| Android, desktop, iOS older than 16.4 | 「这台设备暂时收不到提醒，请在任务页查看」 |

- **First-value prompt:** when the latest card in chat is a confirmed task with a time and this device gets no notifications, one line 「要在快到时间时提醒你吗？」 with 「开启提醒」 (opens Settings) and 「不用」. Once per device.
- **Task detail:** a 「提醒」 row (默认, 准点, 提前 5 分钟 … 2 天, 不提醒) for the item's own alert.
- **Day timeline:** events are blocks; tasks are one-line pills with a circle at their time (tap = done).
- **Logout** removes this device's subscription first, so a shared phone does not show the previous student's tasks.

## Acceptance criteria

Each criterion is checked by an automated test (T) or on a device by the owner (D). IDs are used in the delivery record.

**Planning**

- RR-01 (T) Confirming a task with `start_at` 16:00 at 10:00 gets one notification at 15:50 (Q1: 10 min).
- RR-02 (T) Confirming a deadline task due Friday 23:59 on Wednesday gets notifications Thursday 21:00 and Friday 21:59 (Q2).
- RR-03 (T) A slot already past at the confirm or edit is skipped; a slot after it is sent however soon; a deadline task due in 30 min (both slots past) gets no notification.
- RR-04 (T) A task with no time gets no notification rows.
- RR-05 (T) After the time is edited, the notification follows the new time and nothing is sent for the old one.
- RR-06 (T) A task marked done, failed or cancelled gets no notification. A proposal that is never confirmed gets none.

**Sending**

- RR-07 (T) A due notification is sent exactly once, even with two workers running (row lock) and after a worker restart.
- RR-08 (T) A notification whose anchor has passed is not sent.
- RR-09 (T) The body states the task and the time in Chinese as in the table; minutes are computed at send time.
- RR-10 (T) A 410 from the push service disables that subscription; the next notification skips it. A student with no active device is not scanned at all, no error.
- RR-11 (T) The worker never reads or sends another student's task: the send runs under the notification owner's scope; a two-user test proves student B's subscription never receives A's task.
- RR-12 (T) No model call happens anywhere in planning or sending.

**Storage and safety**

- RR-13 (T) `push_subscriptions` and `reminders` have RLS; the existing RLS test suite covers both tables (student B cannot read, insert or delete A's rows).
- RR-14 (T) Only the allowed push hosts are accepted as endpoints (kept from the test).
- RR-15 (T) Deleting an account (`pnpm admin delete-user`) removes its subscriptions and notifications.
- RR-16 (T) Logout removes this device's subscription.

**App**

- RR-17 (T + D) Tapping a notification opens the app on the Tasks tab with that task expanded (B20), both when the app was closed and when it was in the background.
- RR-18 (T) Opening from a notification records `opened_at` once.
- RR-19 (D) Settings → 提醒 shows the right one of the five guide states in: WeChat's browser, iPhone Safari, the home-screen app before and after allowing, and an Android phone.
- RR-20 (D) Turning the switch off on a device stops notifications to that device; turning it on again resumes them for upcoming tasks.

**Agent-adjusted timing and UI**

- RR-24 (T) 「以后提前 20 分钟提醒我」 sets the student's event default to 20 min; upcoming notifications follow it. **Changed in the build:** no 撤销 button; the reply says 「想改回来，说一声或在 设置 → 提醒 里改」 (a chat button needs a new card type; not worth it in round 1).
- RR-25 (T) 「这个考试提前一天提醒我」 about a named task changes only that task's alert; other tasks keep the default.
- RR-26 (T) The agent cannot set an alert on another student's task or outside 0 min to 7 days, and never changes task state through these tools.
- RR-27 (T + D) The day timeline draws a deadline task as a one-line pill with a circle at its due time; tapping the circle marks it done. Events stay blocks.

**Owner checks (release gate)**

- RR-21 (D) On the owner's **iPhone**, locked, app closed: a task 「测试会议」 starting in 20 min produces one notification at start − 10 min (±1 min) reading 「测试会议 · 下午 x:xx 开始 · 还有 15 分钟」, and a tap opens that task.
- RR-22 (T) `pnpm admin stats` shows, for the last 7 days: active subscriptions, notifications sent / failed / opened, and tasks completed after a notification. Counts only.
- RR-23 (T) `pnpm check` passes.

## Not in round 1

Timing settings by hand in a form (the agent does it by chat); snooze; repeat until done; notifications for follow-up questions (S5); sound choice; Focus-mode advice; Android; iCloud Calendar; ICS. Each is parked until a real student asks or the 11-19 review says so.

## Build order (built 2026-11-13 in one session)

1. Migration + RLS + repo + domain `planReminders` with tests (RR-01–06, 13): 2 h.
2. Worker cron, send, expiry, disable on 410, allowlist entry (RR-07–12, 15): 2 h.
3. Subscription API, Settings 提醒 section, guide states, logout cleanup (RR-14, 16, 19, 20): 2 h.
4. Tap to task, opened report, first-value prompt (RR-17, 18): 1 h.
5. Agent tools for timing, task pill on the timeline, alert row (RR-24–27): 2 h.
6. Admin stats counts, data-notice line, PRD F07 text, delivery record (RR-22): 1 h.
7. Owner iPhone check RR-21 after the next release.
