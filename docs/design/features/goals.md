# Goals

> Language: English.

中文摘要：学生在对话里说一个目标（比如「12 月过六级」），助手可能先问一两个问题，然后出一张计划卡：最多 5 个重复的行动，每个有时间。确认后每次行动都变成一个普通事项，打勾就算进度。

**Status:** on the host; accepted by the owner on the phone, 2026-11-09. Decision: [ADR 0024](../../decisions/0024-goals-and-calendar-events.md).

Visual explainer: [Goals 功能图解](https://claude.ai/artifact/CLgZXGbk8KPn8zg7KVGqys) (claude.ai artifact, owner-only).

## What the student sees

1. 「每周跑步三次」 → the assistant may ask 1 or 2 questions (which days, what time).
2. A **plan card**: the goal, end date, up to 5 actions (e.g. 「周一三五 07:30 跑步」). [确认] [忽略].
3. After confirming, every occurrence is an item in Calendar and Tasks, on its own day.
4. **The 目标 tab** (ADR 0044, Muse's Goals page): 正在跟, per goal a check box (达成, after a confirm) and one status line: this week's ticks / planned, the next step, the end date; tapping the title shows the plan. 新建目标 lists the categories, each opening chat with one full example.
5. 目标达成 or 放弃目标 ends the goal; its open items still ahead are cancelled.

## How it works

- The model calls `propose_goal` (title, category, end date, actions with `repeat` daily / weekly + weekdays / once + date, start time, optional end time).
- `normalizeGoalPlan` drops invalid actions, keeps the end date between today and +89 days (default +27), and never invents actions. A new plan replaces one still waiting.
- `expandGoalPlan` makes one item per occurrence from now to the end date, in one transaction, each with a `confirm` event by the student.
- Ticking is the normal "mark done".

## Rules and limits

- The student's stated availability is a hard limit in the prompt (weekdays only means no weekend items). Hours per day can still come out short with the cheap model (B19).
- A confirmed plan cannot be edited; drop it and make a new one.
- Missed goal items from earlier days are not listed as overdue; they count as missed in progress.
- Goal items get the student's default alert.

## Where the code is

| Part | File |
| --- | --- |
| Plan schema, normalize, expand, progress, reply text | `packages/domain/src/goals.ts` |
| Goal service, repository, routes | `app/server/src/modules/tasks/service.ts`, `goals-repo.ts`, `routes.ts` |
| `propose_goal` tool | `app/server/src/modules/understanding/tools.ts` |
| Goals section, plan card | `app/web/src/pages/GoalsSection.tsx`, `GoalCard.tsx` |

## Open questions

- Goals are parked for the current bet ("remember and remind"); no change planned.
