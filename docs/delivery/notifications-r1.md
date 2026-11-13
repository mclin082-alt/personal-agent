# Notifications round 1 · delivery record

> Language: English.

中文摘要：任务提醒已做完（2026-11-13），本地所有自动检查通过，还没上服务器。**你要做的：** 下次发版后，在 iPhone 上从桌面图标打开 → 设置 → 提醒 → 打开开关，建一个 20 分钟后开始的「测试会议」，锁屏等 10 分钟前的通知，点开看是否打开那个任务（RR-21）。

Date: 2026-11-13. Design and acceptance criteria: [notifications design](../design/notifications.md). Decision: [ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md).

## State

**Built and checked here; not on the host; not seen on an iPhone.**

## What was built

- Domain rules (`packages/domain/src/reminders.ts`): which notification is due, the notification text, the agent's timing request.
- Migration 0014: `push_subscriptions`, `reminder_settings`, `reminders` (RLS), `tasks.alert_minutes` / `alert_off`, column-limited `pa_system` grants.
- Server module `reminders`: subscribe / unsubscribe / devices / settings / test / opened routes, `PUT /api/tasks/:id/alert`, the once-a-minute worker job, the chat tool `set_reminder` (one-call chat and agent).
- Web: Settings → 提醒 (switch, five-state guide, devices, test), tap opens the task (B20), first-value prompt in chat, 提醒 row in the task detail, tasks as pills with a circle on the day timeline, logout removes this device first.
- `pnpm admin stats`: section 提醒 (devices; sent, opened, completed after a notification, failures; counts only).
- The RM01 test card and its in-memory test were removed; the test lives on as 「发一条试试」.

## Checks

`pnpm check` passed on 2026-11-13 (lint with one older warning, typecheck, boundaries, 120 domain tests, 224 server tests against PostgreSQL 16, update-script checks). Web build passed.

| Criterion | How | Result |
| --- | --- | --- |
| RR-01 to RR-09, RR-12 | domain tests (`reminders.test.ts`), server tests (`test/reminders.test.ts`) | pass |
| RR-10, RR-11, RR-14, RR-15, RR-16 (server side), RR-18 | server tests | pass |
| RR-13 | RLS suite covers the three new tables | pass |
| RR-17 | browser check (Playwright, iPhone size): `/?task=<id>` opens Tasks with that task expanded; screenshot below | pass for a cold start; the "app already open" path (service worker message) not seen on a device |
| RR-19 | browser check of four guide states (iOS 18 Safari, WeChat browser, home-screen before and after permission); Android not checked | pass in emulation |
| RR-20 | server test (unsubscribe); the switch on a real device not seen | partly |
| RR-22 | `pnpm admin stats` section 提醒 written; covered by the existing stats test run | pass (no count assertions yet) |
| RR-23 | `pnpm check` | pass |
| RR-24 to RR-26 | domain and server tests with a scripted model | pass; no real model run |
| RR-27 | browser check, day timeline | pass in emulation |
| **RR-21** | **owner's iPhone, locked, after the next release** | **not run** |

Not checked: a real iPhone, a real model choosing `set_reminder`, sound and Focus mode, Android.

## Screenshots (emulated iPhone, local)

- Day timeline, tasks as pills: ![day](notifications-r1-day.png)
- Opened from a notification: ![opened](notifications-r1-opened.png)
- Guide states (Safari, WeChat browser, home screen before permission, home screen ready): ![guide](notifications-r1-guide.png)

## Owner steps after the update (RR-21, plus two short checks)

Package `pa-20261113-1231-63b4ec8.tar.gz`, sent 2026-11-13. Upload it to `~` on the host and run `~/personal-agent/deploy/update.sh`.

**Must (the whole loop, about 15 minutes of waiting):**

1. On the iPhone open the app **from the home-screen icon** → 设置 → 提醒 → turn on 任务提醒 → allow notifications.
2. In 对话 send 「20 分钟后开测试会议，开半小时」 and confirm the card.
3. Lock the phone. About 10 minutes before the start a notification should read 「测试会议 · 今天 … 开始 · 还有 10 分钟」.
4. Tap it: the app should open 待办 with 测试会议 open and highlighted.

**Two short checks while waiting (each under a minute):**

5. In 对话 send 「以后提前 20 分钟提醒我」: the reply should say 「好，提醒改为：活动开始前 20 分钟……」, and 设置 → 提醒 should show the new rule. This is the only check of the real model choosing the new tool. Say 「改回 10 分钟」 afterwards, before step 3 is due, or the test notification moves to 20 minutes before.
6. 设置 → 提醒 → 「发一条试试」: a test notification arrives at once.

Send the agent: the time the step-3 notification arrived, a lock-screen screenshot, whether the tap opened the task, and the replies of step 5.

The host already has `VAPID_PRIVATE_KEY` (made for the RM01 test). Phones that used the old 提醒测试 card must turn on the new switch once.
