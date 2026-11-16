# Notifications

> Language: English.

中文摘要：学生把网站加到主屏幕、打开提醒后，每个已确认、有时间的事项都会在「开始或截止前 N 分钟」收到一条手机通知，点开直接到这件事。N 是事项自己的字段（默认提前 10 分钟），在对话里说一句或在设置里就能改。

**Status:** on the host; tested by the owner on iPad, 2026-11-13. iPhone check not done. Android: none. Decisions: [ADR 0035](../../decisions/0035-web-push-notifications-for-home-screen-app.md), [ADR 0036](../../decisions/0036-alert-as-a-field-and-one-write-tool.md).

## What the student sees

- **Lock screen:** 「小组会议 · 今天 下午 3:00 开始 · 还有 10 分钟」 (title = item title, up to 40 characters). Tapping it opens the app on Tasks with that item expanded. An item no longer open shows 「这个任务已经完成或取消了」.
- **Settings → 提醒:** three rows, no explanatory lines (owner, 2026-11-16): 「任务提醒」 (the switch for this device, or the guide to get there), 「新事项默认」 (准点, 5, 10, 15, 30 min, 1 h, 2 h, 1 day, off), and 「已开启的设备 N 台 ›」, folded; open, it lists each device with 「移除」 and 「发一条试试」. The same iPad can appear more than once (each re-install subscribes again). The lock-screen preview hint was removed.
- **Item detail:** a 「提醒」 row with the item's own value, never 「默认」.
- **Chat:** 「这个考试提前一天提醒我」 changes one item; 「以后默认提前 20 分钟」 changes the default for new items; 「不用提醒」 turns one item off.
- **First-value prompt:** after the first confirmed item with a time on a device without notifications: 「要在快到时间时提醒你吗？」 once per device.

**Setup guide** (most students fail here), one of five states:

| Where the student is | What we show |
| --- | --- |
| WeChat, 小红书 or another in-app browser | 「提醒需要在 Safari 里打开」 + copy link |
| iPhone Safari, not on the home screen | Three steps: 分享 → 添加到主屏幕 → 从主屏幕图标打开 |
| Home-screen app, not yet allowed | 「开启提醒」 (asks iOS) |
| Permission denied | 「去 设置 → 通知 → 事务助理 打开」 |
| Android, desktop, iOS before 16.4 | 「这台设备暂时收不到提醒，请在任务页查看」 |

## How it works

- **The alert is an ordinary field** of each item: `alert_minutes` before the anchor (an event's start, a task's deadline), or null = off. It is always stored, never "empty = default".
- **The student's default** (`default_alert_minutes`, starts at 10) fills new items when the input says nothing. Changing it changes new items only.
- **Every minute** a worker job:
  1. lists open items with a start or deadline in the next 8 days, of students with a device (ids only, `pa_system`);
  2. per student, under their own scope, asks `dueReminder` whether one is due now;
  3. claims it with a row in `reminders` (unique on item, slot, anchor), so it is sent once even with two workers;
  4. sends to each of the student's devices with `TTL` = seconds until the anchor.
- Nothing is planned ahead, so an edited time or a closed item needs no clean-up.

## Rules and limits

- Only confirmed, open items (`planned`, `in_progress`) are notified; cards never are.
- **Never late, never a burst:** nothing is sent after the anchor. A notification already past when the item was confirmed or last edited is skipped; one after that is sent however soon.
- Editing the time or the alert after a send allows one new send for the new time.
- A refused device (404 / 410) is switched off; other failures are not retried.
- Logout removes this device's subscription first (a shared phone must not show the previous student's items).
- No model call anywhere. No message text is stored; the notification text is built at send time.
- Not built: snooze, repeat until done, quiet hours, sound, Android, iCloud Calendar.

## Where the code is

| Part | File |
| --- | --- |
| When a notification is due (pure) | `packages/domain/src/reminders.ts` |
| Worker job, claim, settings, routes | `app/server/src/modules/reminders/` |
| Web Push sending | `app/server/src/modules/push/` |
| Service worker (show, tap) | `app/web/public/push-sw.js` |
| Settings section, guide states | `app/web/src/pages/RemindersCard.tsx` |
| Alert row | `app/web/src/pages/AlertSelect.tsx` |

Code names keep the word `reminders` (module, tables); it means notification. Students see 提醒.

## Open questions

- B21: a hand-added task missed its notification once; not reproduced.
