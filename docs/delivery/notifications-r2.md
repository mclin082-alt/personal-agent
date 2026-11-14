# Notifications round 2: the alert is an ordinary field (delivery record)

> Language: English. Owner-facing summary first.

**中文摘要：** 第二轮已实现并通过全部自动检查：提醒时间现在是每个事项的普通字段（默认提前 10 分钟，可在设置或对话里改），对话只用一个写工具 `write_items`（新建或修改，一条或多条）；另外修复了“设置后几分钟内的提醒被丢掉”的问题。需要你：更新服务器后按下面「Owner test」走一遍，大约 25 分钟。

Design: [notifications.md, round 2](../design/features/notifications.md). ADR: [0035](../decisions/0035-web-push-notifications-for-home-screen-app.md). Round 1 record: [notifications-r1.md](notifications-r1.md).

## What changed

- **Every item stores its own alert** (`tasks.alert_minutes`, minutes before its start or deadline; null = off). It is filled when the item is written: what the message or the form says, else the student's default.
- **One default per student**, `reminder_settings.default_alert_minutes`, **10 min** for events and deadlines alike. It changes new items only. Settings → 提醒 has a 「新事项默认」 row; the chat changes it too.
- **One write tool `write_items`** replaces `propose_task` and `set_reminder`, in both the one-call chat and the agent runtime. New items → a card (one per message, as before). Edits → applied at once, reply lists each change old → new.
- The task card shows 「提醒：提前 10 分钟」; the task detail shows the real value (never 「默认」); the manual form has a 提醒 row (「按默认」 until changed).
- **Fix (owner report 21:35):** a notification due within 5 minutes after the item was created or edited was dropped. Now only one already in the past at that moment is skipped.
- Settings → 提醒 shows how to see the task name on the lock screen (Show Previews → 始终).
- Migration 0015 gives every existing item the value round 1 would have used (events 10 min, deadlines 120 min, or the student's own round-1 settings; muted items off), then drops the old columns.

## Decisions taken without the owner's answer (say if you want them changed)

1. **Deadlines: one alert, default 10 min, like events** (the owner's words: "一个默认时间，10 分钟或 20 分钟"). The round-1 「前一晚 21:00」 notification is gone for new items. Change by setting the default, or per item.
2. **Edits by chat are applied at once, not through a card.** My earlier recommendation was a card. Reason for the change: the app holds one card per message, so a card cannot carry several edits ("把这周的都改成提前 20 分钟"), and the owner's round-1 rule was that the agent adjusts itself. Safety kept: only the student's own open items, the time and alert ranges are checked, no state field, and the reply lists every change so a wrong one is seen at once.

## Checks

| Check | Result |
| --- | --- |
| `pnpm check` (lint, types, module boundaries, 116 domain + 224 server tests, update script) | **Pass**, 2026-11-13, local PostgreSQL 16 |
| RR-28 new item gets the default, shown on the card | Pass (server test `RR-28/31`, `RR-24 to RR-26 …` chat test) |
| RR-29 「提前一天提醒我」 on a new item | Pass (card shows 「提醒：提前 1 天」) |
| RR-30 edit one item by chat, old → new | Pass (「已修改「高数考试」：提醒：提前 10 分钟 → 提前 1 天。」) |
| RR-31 default changes new items only | Pass |
| RR-32 another student's item, out-of-range alert, no state change | Pass (404, 400, state stays `planned`) |
| RR-33 sent once at `anchor − alert`; a new time or alert sends again | Pass (domain tests) |
| RR-03 fix: alert set 3 min before its time is still sent | Pass (domain test) |
| Migration backfill on round-1 rows | Pass (events 10, deadlines 120, own value kept, muted off, student's own settings used) |
| A real model choosing `write_items` | **Not run** (no model here) |
| A real device | **Not run**: owner test below |

## Owner test (after the update, about 25 minutes)

Upload the package to `~` on the host and run `~/personal-agent/deploy/update.sh`. The database update runs by itself.

**A. The fix: hand-added task, short alert (about 10 min)**

1. Open the app **from the home-screen icon**. 待办 → 「+ 新任务」: 事项 「手动测试」, 开始 = now + 8 min, 结束 = 30 min later, 提醒 = 提前 5 分钟. Save.
2. Lock the iPad. At start − 5 min a notification 「手动测试 · 今天 … 开始 · 还有 5 分钟」 should arrive. (Before the fix this one was dropped.)

**B. One tool, the alert as a field (chat, about 15 min)**

3. In 对话 send 「15 分钟后开测试会议，开半小时」. The card should show 「提醒：提前 10 分钟」. Confirm.
4. Send 「测试会议提前 12 分钟提醒我」. Reply: 「已修改「测试会议」：提醒：提前 10 分钟 → 提前 12 分钟。」 The task's 提醒 row should show 提前 12 分钟.
5. Lock. At start − 12 min the notification should arrive.
6. Send 「以后默认提前 20 分钟提醒我」. Reply: 「好，以后新事项默认提前 20 分钟提醒。已有的事项不变。」 设置 → 提醒 → 新事项默认 should show 提前 20 分钟. Set it back to 10 there.

**C. Lock-screen text (1 min)**

7. iPad 设置 → 通知 → 事务助理 → 显示预览 → 始终. The next notification should show the task name on the locked screen.

Send the agent: the arrival times of steps 2 and 5, the replies of steps 4 and 6, and one lock-screen screenshot.

## Agent's run of the owner test (2026-11-13 night; owner asked the agent to test)

**Steps 1 to 4 pass in a simulation**: the real server code and database, a simulated clock and a scripted model (server test "owner's round-2 test"). Hand-added task with 5 min → one notification at start − 5 min; chat card shows 「提醒：提前 10 分钟」; 「测试会议提前 12 分钟提醒我」 → 「已修改「测试会议」：提醒：提前 10 分钟 → 提前 12 分钟。」 and one notification at start − 12 min; default to 20 and back to 10.

**Screens on a local server (emulated iPad):** the task detail shows 提醒 「提前 5 分钟」 for a hand-added task; a task without a value got 10 min; Settings shows 「新事项默认 提前 10 分钟」.

- Task detail: ![task](notifications-r2-task.png)
- Settings → 提醒: ![settings](notifications-r2-settings.png)

**Not tested by the agent, and why:**
- **The real model choosing `write_items`**: the DeepSeek key in this environment is rejected ("invalid key"), and the host's model is reached only from the host.
- **Delivery to the owner's iPad and the lock-screen text** (step 5): needs the host update and the owner's device.

## Result (owner, 2026-11-13 22:12 to 22:15, iPad, on the host)

- **New item by chat, default alert: pass, first try.** 「测试会议」 22:21: the locked iPad showed 「测试会议 · from 事务助理 · 今天 晚上 10:21 开始 · 还有 10 分钟」 at 22:12 (start − 9 to 10 min). The task detail showed 提醒 「提前 10 分钟」.
- **Lock-screen text: pass.** The task name and time show on the locked screen (previews on).
- **Hand-added task: failed on the first try, passed on the second.** First 「手动测试」 at 22:10: **no notification** (owner: "第一次测试好像没过"). Moved to 22:20 with 5 min: the notification arrived at 22:15 「手动测试 · 今天 晚上 10:20 开始 · 还有 5 分钟 · home」. **Cause of the first failure not confirmed.** Most likely the alert time was already past when the task was saved (start 22:10 with a 5 or 10 min alert, saved after 22:05 or 22:00), and the rule skips that notification silently. If so, the bug is that the student is not told. Needs: when the first one was saved and its 提醒 value. Owner may test once more. Feishu feedback row (Status To do), backlog B21.
- **Hand-added task, third try: pass (22:20).** 「手动测试3」 22:25 with 提前 5 分钟: the notification arrived at 22:20, on time, with the task name on the lock screen. So hand-added tasks work in 2 of 3 tries; the first failure is still unexplained (B21 stays open, lower priority).
- Not run: step 3 (edit by chat), step 4 (default by chat). So the real model choosing an edit through `write_items` is still unseen.
