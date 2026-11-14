# ADR 0024 · Goals copied from Muse, and calendar appointments with a start and an end

> Language: English. 中文摘要：**加了 Goals 和"有开始/结束时间的日程"。** Goals 照抄 Muse 的界面，闭环照另一个 App：说出目标 → agent 拆成带时间、会重复的 task → 你确认后进日历和任务列表 → 做完打勾 → Goals 页显示本周进度。**不发提醒**，只在 App 里显示（owner 选 B）。你要做的：在手机上验收一次（见下方 Validation）。

Date: 2026-11-09. Status: **Accepted** (owner decisions in chat, 2026-11-09).
Relates to: [PRD v0.2](../product/prd-v0.2.md) (adds to it; the T01–T03 scope is unchanged), [Muse standard](../product/muse-standard.md) K1, [ADR 0016](0016-web-phase-dashboard-without-reminders.md) (no reminders in the Web phase, kept), [ADR 0023](0023-outward-first-daily-quota.md) (work order). Design: [goals.md](../design/features/goals.md).

## Context

The owner asked for a Goals feature like Muse's. Research (2026-11-09) found Muse's Goals tab has seven categories and a Tracking list; goals are set up in conversation and turned into a plan; official sources say little more. A first proposal from the agent added an own "differentiator" (linking incoming notices to goals). The owner rejected it: **copy Muse, invent nothing**, because the basic loop is not proven yet. The owner pointed to another app whose loop is clear: a goal is broken into daily tasks that go into the calendar, and the user ticks them off.

The owner also found a gap: a task had only a deadline, so "明天下午 2 点到 2 点半 coffee chat" could not be written to the calendar as an appointment.

## Decision

1. **A goal is a folder of tasks.** In chat the agent may ask one or two questions, then proposes a plan of at most 5 items, each with a time and a repeat rule (daily, chosen weekdays, or once). **Nothing is created until the student presses 确认.** Then every occurrence up to the goal's end date (default 4 weeks, at most 90 days) becomes an ordinary task, so Calendar, Tasks and ticking work unchanged and the task state machine still governs every change.
2. **Categories:** Muse's seven (Health, Relationships, Finance, Career, Interests, Productivity, Other) plus **学业 Academics** for exams and certificates.
3. **Goals tab:** Tracking (each active goal: this week's ticks out of planned, latest done, next step) and "Create a goal" by category; a category's ＋ opens the chat with a starter sentence. A goal can be marked reached or dropped; tasks still ahead are then cancelled.
4. **Progress is counted from ticked tasks,** never self-reported.
5. **Reminders: none (owner chose option B).** Like a calendar without alerts, the app only shows what is due; a goal task appears on the to-do list only on its own day. ADR 0016 stands.
6. **Appointments:** a task may have a start time; it is then a block from start to end (`dueAt` is the end). The chat model fills it only when the message gives both a start and an end.
7. **Not built (deliberately):** linking notices to goals, background work on goals, Health or Finance connectors, an Ideas tab driven by goals, the agent creating goals on its own.

## Alternatives

- **Store a repeat rule and create each day's task on the fly** (a scheduler). Rejected for now: needs a background job and cross-user scheduling (the `pa_system` path) before the loop is even validated. Creating all occurrences at confirm costs at most 5 × 90 rows per goal.
- **Push reminders (Web Push) or wait for the native App.** Owner chose neither (option B): too much work now; the student has to open the app.
- **Own differentiator (notices feed goals).** Rejected by the owner, see Context.

## Consequences

- New table `goals` with RLS (migration 0005); `tasks` gets `start_at`, `goal_id`, `repeat_label`; task type `other` for goal actions.
- The typed-message prompt now carries the last few turns (up to 6, within 2 hours) so the agent can ask before it plans. This is context, not instructions.
- Changing a confirmed plan is not possible yet; the student drops the goal and makes a new one.
- A daily goal fills the calendar with one block per day, as in the reference app.

## Validation / Revisit

Owner acceptance on the phone: (1) say a goal, answer the questions, confirm the card, see the tasks in Calendar and Tasks; (2) tick one, see Tracking move; (3) type "明天下午2点到2点半 coffee chat", confirm, see a 14:00–14:30 block. Revisit after the first outside student has used Goals for a week: do they come back to tick without reminders?
