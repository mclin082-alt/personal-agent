# S4 · Dashboard and calendar view (no reminders)

> Language: English.

Task: fifth step of N04 ([Stage 1 architecture §12](../design/stage1-architecture.md#12-build-order-walking-skeleton)). Requirements: PRD F06 (calendar view), F14 (dashboard). Decision: [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md): the Web phase sends no reminders; in-App reminders, Web Push and ICS move to the native App (N07).
Status: **Local acceptance passed** (2026-11-04), including a live run with api, worker and a mock model.

## Goal

The App's home page shows what is overdue, due today and coming up, and what is waiting on the student (proposals to confirm; "Did you finish?" questions from S5). A month calendar shows tasks by day. Because the Web phase sends no reminders, this is the place a student looks.

## Design reference

The owner asked to follow Apple's Calendar and Reminders apps. Patterns taken (layout only, no Apple branding or assets):

- **Reminders:** summary cards with counts at the top (here: 已过期 / 今天 / 计划 / 待处理); grouped lists; a hollow circle to tick a task off, with a short delay in which tapping again undoes it; red date when overdue; tap a row for details.
- **Calendar:** month grid with the title "2026年11月", ‹ › and 今天; today's number in red, the selected day filled; a dot under days with tasks; the selected day's list under the grid.
- Local choices: weeks start on Monday (usual in China); dots are red for overdue open tasks, grey for done ones.

No web search was needed for these well-known patterns.

## Scope

Included: `GET /api/dashboard` (groups by Asia/Shanghai day, pending proposals, follow-up tasks, completed in the last 7 days); `GET /api/calendar?month=YYYY-MM`; pure domain functions (`groupTasks`, `monthGrid`, `monthRange`, `tasksByDate`); web home page (待办), calendar tab (日历), chat tab (对话) with a count of proposals to confirm; refresh every minute and when the page becomes visible.

Not included (ADR 0016): reminder scheduling, Web Push, ICS, `reminders` and `push_subscriptions` tables. Not included (S5): moving tasks to `follow_up` after the deadline, the "didn't make it" answer, auto-archive. The dashboard already shows a `follow_up` section so S5 only adds the transitions.

## Effort

Estimate before starting: about 1.5–2 engineering days (mostly UI). Actual: one agent session on 2026-11-04 (about 1 h), plus merging the owner's ADR 0016 branch.

## Merge and renumbering

The owner's ADR 0016 (Web phase without reminders) was on branch `claude/sleepy-sagan-y46u8g`; S1–S3 were on this branch, where the S3 file-type ADR had also been numbered 0016. The owner's branch was merged here; the S3 ADR was renumbered to [ADR 0017](../decisions/0017-s3-upload-file-types.md) and every reference in docs and code comments updated. Plan conflicts kept the owner's scope (N02 closed, S4 = dashboard + calendar, F07 / F08 deferred) and this branch's progress (S0–S3 done).

## Acceptance criteria

| ID | Criterion | How verified |
| --- | --- | --- |
| S4-1 | Open tasks grouped as overdue, today, upcoming and no deadline, by Asia/Shanghai day; terminal tasks (completed, failed, cancelled, archived) are not to-dos | Domain unit tests + integration test |
| S4-2 | Grouping follows the clock: a task due tonight becomes overdue after its deadline without any write | Integration test with a controlled clock |
| S4-3 | Proposals waiting for confirmation are listed; confirming or editing is reflected on the dashboard at once | Integration test |
| S4-4 | `follow_up` tasks are listed separately from overdue ones | Integration test |
| S4-5 | Calendar returns tasks of one Shanghai month keyed by date, including done tasks, without cancelled / archived or undated ones; month boundaries in Shanghai time; default is the current month; malformed months rejected | Domain + integration tests |
| S4-6 | Two-user isolation: B's dashboard and calendar never show A's tasks or proposals; routes need a session | Integration test + generic route harness |
| S4-7 | A student at the model cap still sees the dashboard and calendar (N08 / ADR 0014 obligation, with reminders replaced by the dashboard per ADR 0016) | Integration test |
| S4-8 | Web: summary counts, grouped lists, red overdue date, tick with undo, recently completed, add task, month grid with today, dots, day list, month navigation; phone viewport | Playwright live run, screenshots |
| S4-9 | No reminders of any kind are sent or scheduled (ADR 0016) | No reminder code or tables exist; review |

## Results

| ID | Result | Evidence |
| --- | --- | --- |
| S4-1 | Pass | `packages/domain/src/dashboard.test.ts`; `test/s4-dashboard.test.ts`: 早上的课 overdue, 今晚交作业 today, 明早体检 (00:30 next day) upcoming, 取快递 no deadline, done and cancelled not listed |
| S4-2 | Pass | At 00:05 the next day 今晚交作业 is overdue and 明早体检 is today |
| S4-3 | Pass | Pending proposal listed; after confirm it moves to today; after a deadline edit to upcoming |
| S4-4 | Pass | A `follow_up` task appears only under follow-ups |
| S4-5 | Pass | Nov 30 23:30 local in November, Dec 1 00:30 local in December; done task listed with its state; `2026-13`, `2026-1`, `x`, `2026-11-01` → 400 |
| S4-6 | Pass | All B's groups empty; calendar `{}` |
| S4-7 | Pass | With a daily limit of 1, the second message is `limited`; dashboard, pending list and calendar still work |
| S4-8 | Pass | Live run with the real clock: summary "已过期1 · 今天1 · 计划3 · 待处理1"; tick then tick again keeps the task; tick and wait completes it and it appears under 最近完成; 5 days with dots; today's list; next month "2026年12月". [Dashboard](s4-web-dashboard.png), [calendar](s4-web-calendar.png). Logs: no task titles or login names |
| S4-9 | Pass | No `reminders` / `push_subscriptions` tables or reminder jobs in the code |

The live run found one layout bug: the calendar's first week row stretched to about twice the height of the others. Fixed by giving the grid fixed row heights and moving the weekday labels to their own row; re-checked (all rows 48 px).

`pnpm check`: lint, types, boundaries, 142 tests pass (domain 46, server 96). Web build ok.

Known limitations:

- Tick-to-complete waits 2.5 s before the request so it can be undone; closing the page inside that window cancels the completion.
- The dashboard refreshes every minute and on return to the page, not in real time from other devices.
- Times are shown and grouped in Asia/Shanghai only.
- The architecture diagrams still show reminders (noted in the architecture doc since ADR 0016).
