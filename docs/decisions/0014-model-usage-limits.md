# ADR 0014 · Model usage limits: per-user caps, per-call limits and a global budget breaker

> Language: English.

Status note 2026-11-08: decision 1 (caps counted in messages) is **superseded by [ADR 0022](0022-token-based-usage-limits.md)** (caps in tokens, shown as a percentage bar). Decisions 2–5 stay in force.

Date: 2026-11-04. Status: **Accepted** (user confirmed 2026-11-04; limit values are initial and tunable).
Note 2026-11-04: [ADR 0016](0016-web-phase-dashboard-without-reminders.md) moved reminders to the native App phase; in the Web phase "reminders keep working" reads as "the dashboard, calendar, task list and follow-up keep working" (checked in S2 / S4). The limits themselves are unchanged.
Related: [PRD v0.2](../product/prd-v0.2.md) F13; [Stage 1 architecture §15](../design/stage1-architecture.md#15-cost-model-and-usage-limits); [research](../research/personal-agent-scale-and-cost.md); [ADR 0013](0013-pilot-invite-and-login.md).

## Context

The only Stage 1 cost that moves with user behaviour is model calls (Qwen extraction of notices and screenshots). Servers, people and compliance are fixed per month. Our cost estimate depends on two numbers we have not measured: notices per active student per day and the daily-active share. Without a cap, a heavy user, a leaked invite code or a retry bug can make the model bill open-ended.

The user proposed (2026-11-04) copying the pattern of Claude's plan limits: per-user daily and weekly caps, so the worst-case loss is known in advance.

## Decision

1. **Per-user caps on model-processed messages:** 15 per day (resets 00:00 Asia/Shanghai), 50 per week (resets Monday 00:00). A message counts once it reaches `understanding`, including answers to follow-up questions. Values live in configuration.
2. **Per-call limits,** so one message has a bounded cost: at most 4 images per message, images downscaled before upload, text truncated to a fixed length, a cap on output tokens, and at most one retry (already in the design).
3. **Global monthly budget breaker:** the server sums estimated model cost for the month; at ¥3,000 (pilot value) it stops new model calls for everyone and alerts the owner. Implemented in our code; a cloud billing alert is a second signal, not the breaker.
4. **Hitting a limit only pauses understanding of new messages.** The message is saved, the student is told the limit and the reset time, and can add the task by hand or have the message processed after the reset. Reminders, calendar, task list and follow-up keep working, because they make no model calls.
5. **Every model call is metered** per `UserScope` (tokens in / out, images, model, estimated cost) in an `llm_usage` table. The same data gives the measured tokens per task that our cost model needs.

## Worst case with these values

Per message at the high end of the price range: about ¥0.05. One user: 50 per week, about 215 per month, about ¥11 per month. The pilot (10–30 students) is then capped at about ¥330 per month in model cost, far under the ¥3,000 breaker; the breaker is the backstop for bugs and registration mistakes. At 1,000 users the per-user caps alone allow about ¥11,000 per month, so the breaker value must be revisited before growing past the pilot.

## Alternatives

- **No cap, monitor the bill:** simplest, but the loss is unbounded until someone notices.
- **Global budget only:** bounds the loss, but one heavy user can use up everyone's budget.
- **Paid tiers (like Muse's $20 / $100):** puts heavy-use cost on the user, but the pilot is free and invite-only and has no payment flow. Revisit after the pilot.
- **Caps in tokens or yuan shown to the student:** more precise, but students cannot reason about tokens. We show message counts and keep tokens and cost internal.

## Evidence

User decision on 2026-11-04. Cost estimate and pricing ranges in [Stage 1 architecture §15](../design/stage1-architecture.md#15-cost-model-and-usage-limits) and the [research note](../research/personal-agent-scale-and-cost.md), whose price facts are partly to be verified. No experiment was run.

## Consequences

- Benefit: worst-case model cost is known; the metering table turns the cost model from guesses into measurements.
- Cost: a small amount of code in `platform/llm` and one table; a student who forwards a lot on one day may hit the cap.
- New obligations: tests for counting, resets, the breaker and "reminders still fire when capped"; a way for the owner to see usage and adjust limits.

## Validation / Revisit

- S2 acceptance: caps enforced per user and isolated between users; the breaker stops calls at the threshold; a capped user still gets reminders.
- Revisit after two weeks of pilot data (real messages per day, cost per message), and before any growth past the pilot.
