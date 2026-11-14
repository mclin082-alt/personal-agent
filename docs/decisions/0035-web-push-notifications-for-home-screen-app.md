# ADR 0035 · Web Push notifications for students who add the site to the home screen

> Language: English.

中文摘要：Web 阶段开始发提醒：把网站添加到主屏幕的 iPhone / iPad 学生，在每个已确认任务前收到一条 Web Push 提醒（活动前 10 分钟；待办前一晚 21:00 和截止前 2 小时），学生可以在对话里让助理改时间。Android 暂时没有。**需要你做的：** 下次发版后在 iPhone 上验收（RR-21）。

Date: 2026-11-13. Status: **Accepted; decisions 2 and 3 partly superseded by [ADR 0036](0036-alert-as-a-field-and-one-write-tool.md) (same day).** (owner, 2026-11-13: "记好后可以 build 了"). Built the same day. Partly supersedes [ADR 0016](0016-web-phase-dashboard-without-reminders.md): decision 1 ("the Web App sends no notifications") and decision 2 for F07. ADR 0016's dashboard (F14), follow-up (F09) and the native-App notes still stand. F08 (phone calendar) stays deferred.
Related: [design · notifications](../design/features/notifications.md) · [RM01 part C](../experiments/RM01-reminders-and-channels.md) · [PRD v0.2](../product/prd-v0.2.md) F07, F14 · [ADR 0015](0015-database-row-level-security.md) (RLS).

## Context

- ADR 0016 (2026-11-04) made the Web phase a dashboard without notifications, because testing Web Push on real phones cost time and a native App would notify reliably later.
- On 2026-11-13 the candidate bet became "remember and remind" (AGENTS.md). Without a notification the student must remember to open the app, which is the very thing the product promises to remove.
- RM01 part C passed on the owner's iPad on 2026-11-13: a notification sent from the Hong Kong host through Apple's push service showed on the locked screen with our text. Delivery is no longer the unknown it was on 11-04.

## Decision

1. **The Web App sends notifications by Web Push** to students who added the site to the home screen and allowed notifications (iPhone / iPad, iOS 16.4 or newer).
2. **Defaults for everyone, changed by talking.** Events 10 min before; deadlines 21:00 the evening before and 2 h before. The student changes their defaults or one item's alert by asking the assistant (owner's rule: a personal agent adjusts itself), or in the task's 提醒 row.
3. **A notification is only sent for a confirmed, open task with a time.** The model never sends a notification and never changes a task's state. It may change notification timing only for the student who asked, in that message's run (tool `set_reminder`); the reply says what changed and how to change it back.
4. **Subscriptions, settings and sent notifications are stored per student, with RLS** (tables `push_subscriptions`, `reminder_settings`, `reminders`, migration 0014). Finding due notifications across students is one allowlisted `pa_system` path; each send runs under the owner's scope (ADR 0015).
5. **Android and desktop browsers get no notifications in round 1**, even where Web Push would work; the app says so plainly. Revisit after 10 returning users.
6. **PRD F07 comes back into the Web phase** for home-screen iOS students, with the acceptance criteria in the design doc (PRD updated 2026-11-13).

## Alternatives

- **Keep ADR 0016 (no notifications):** the bet cannot be tested.
- **ICS file per task:** no trust or install step, but one tap per task and unknown on Chinese Android; kept as a fallback (Feishu bet page).
- **iCloud Calendar write:** needs an Apple app-specific password from the student; step 2 of the bet, only if students come back.
- **Native App:** needs 备案 (app filing) and store review; later.

## Evidence

RM01 part C result of 2026-11-13 (iPad, locked screen, our text). Not yet seen: an iPhone, Focus mode, sound, delay measured to the second.

## Consequences

- The student must add the site to the home screen from Safari; many will not. The guide in the app is part of this feature, not an extra.
- Task titles appear on the lock screen. The data notice must say so.
- A wrong date now produces a wrong notification, which is worse than none. The confirm step and the visible date on the card stay mandatory.
- New owner-visible counts (subscriptions, notifications sent / failed / tapped) in `pnpm admin stats`, counts only (ADR 0033).

## Validation / Revisit

- Pass: the owner's iPhone receives a real task notification on the locked screen at the planned minute, and a tap opens that task.
- Revisit on 2026-11-19 (bet review) and when Android students ask for notifications.
