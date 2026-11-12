# Goals and calendar appointments

> Language: English. Status: **implemented** locally on 2026-11-09 (`pnpm check` passes); not yet deployed or accepted by the owner. Decision: [ADR 0024](../decisions/0024-goals-and-calendar-events.md).

**In one line:** a goal is a confirmed plan whose items become ordinary timed tasks; progress is counted from ticks.

## The loop

1. Student says a goal in chat. The model may ask 1–2 questions in words (it sees the last 6 turns of the last 2 hours).
2. The model calls `propose_goal` (title, category, end date, ≤ 5 items with `repeat` daily / weekly + weekdays / once + date, `start_time`, optional `end_time`). `normalizeGoalPlan` drops invalid items, clamps the end date to today..+89 days (default +27) and never invents items. A new plan replaces any plan still waiting.
3. The chat shows a plan card (确认 / 忽略). No task exists yet.
4. 确认 → `expandGoalPlan` creates one task per occurrence from now to the end date (type `other`, `goal_id`, `repeat_label`, dedup key prefixed with the goal id), all in one transaction, each with a `confirm` event by the user.
5. Tasks show in Calendar (block at its time; with an end, from start to end) and in Tasks only on their own day. No reminders (ADR 0016, owner option B).
6. Ticking is the normal `mark_done`. The goals section at the top of Tasks (B05, 2026-11-12; was the Goals tab) shows this week's ticks / planned, the latest done, the next step.
7. 目标达成 / 放弃目标 → goal `done` / `dropped`; open tasks still ahead are cancelled through the state machine.

## Appointments

`TaskFields.startAt` (optional). Valid only with a later `dueAt`, which is then the end. The chat tool `propose_task` has `start_at`; the model sets it only when the message gives both ends. The day view draws start to end; replies show `11月10日 周二 14:00–14:30`.

## Where the code is

| Part | File |
| --- | --- |
| Plan schema, normalization, expansion, progress, reply text | `packages/domain/src/goals.ts` |
| `startAt`, `validTimeRange` | `packages/domain/src/understanding.ts` |
| Goal table and task columns, RLS | `app/server/src/db/schema.ts`, `app/server/db/migrations/0005_goals_and_events.sql` |
| Goal service and routes (`/api/goals…`) | `app/server/src/modules/tasks/service.ts`, `goals-repo.ts`, `routes.ts` |
| `propose_goal` tool, recent turns | `app/server/src/modules/understanding/tools.ts`, `service.ts` |
| Goals section at the top of Tasks, plan card | `app/web/src/pages/GoalsSection.tsx`, `GoalCard.tsx` |
| Tests | `packages/domain/src/goals.test.ts`, `app/server/test/goals.test.ts`, RLS harness |

## Known limits

- A confirmed plan cannot be edited; drop and recreate.
- Missed goal tasks from earlier days are not listed as overdue; they count as missed in progress and stay visible in the calendar.
- The real model has not been tried on `propose_goal` yet (tests use a scripted model).
