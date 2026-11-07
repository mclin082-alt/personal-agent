# ADR 0022 · Usage limits in tokens, shown to the student as a percentage bar

> Language: English.

Date: 2026-11-08. Status: **Accepted** (owner, 2026-11-08). **Limit values not set yet.** No code.
Supersedes: decision 1 of [ADR 0014](0014-model-usage-limits.md) (caps counted in messages) and its alternative "caps in tokens or yuan shown to the student". ADR 0014 decisions 2–5 (per-call limits, monthly budget breaker, "a limit only pauses understanding", metering every call) stay in force.
Related: [chat-input design](../design/chat-input.md), [Stage 1 architecture §15](../design/stage1-architecture.md#15-cost-model-and-usage-limits).

## Decision

**中文摘要：** 用量限制从「每天 15 条、每周 50 条消息」改为**按 token 计算**，学生只看到**百分比条**，看不到 token 数。具体额度还没定，你要定每天和每周的数值。

1. **Per-student allowance in model tokens** (input + output, all model calls of that student), one per day (reset 00:00 Asia/Shanghai) and one per week (reset Monday 00:00), as ADR 0014's reset times. Values in configuration.
2. **The student sees a percentage bar,** for example "今天已用 40%", under the chat input and in Settings. Raw token numbers are not shown.
3. **A message that starts under 100% is finished,** even if it ends above 100%; the next one is paused. A half-answered message is worse than a small overrun. Per-call output caps (ADR 0014 decision 2) bound the overrun.
4. **At 100%, as before:** only model calls pause; the message is saved, the student sees the reset time, and the task list, calendar and manual tasks keep working.
5. **Tools that are not model calls** (database queries, weather lookups) do not use tokens. Calls to outside services get their own small per-student cap, set with each tool.

## Context

ADR 0014 counted messages, because "students cannot reason about tokens". On 2026-11-08 the owner asked for tokens instead: it is how the owner's own AI use is metered, and it fits the [chat-input design](../design/chat-input.md), where messages differ a lot in cost. A typed "今天有什么事" is a few hundred tokens; a notice with four screenshots is many thousands. A message count treats them the same, so it either blocks light use too early or lets heavy use through.

The percentage bar answers ADR 0014's concern: the student never sees a token, only how much of today is used.

## Alternatives

- **Keep message counts (ADR 0014):** simple to explain, but unfair between a short question and a four-image notice, and blocks the cheap questions that tool calling invites.
- **Show raw tokens:** precise, but meaningless to students.
- **Show money (yuan):** clear, but the pilot is free; a price on screen suggests a payment that does not exist.
- **Count messages, weight by type** (image message = 3): closer to cost, but another rule to explain and tune.

## Evidence

Owner decision in chat, 2026-11-08. Tokens per call are already recorded in `llm_usage` (ADR 0014 decision 5), so the change needs no new metering. No measurement of tokens per message yet; the values below are open until the agent proposes them from pilot or eval data.

## Consequences

- Benefit: limits track real cost; cheap questions stay cheap.
- Cost: the allowance must be set in tokens, with no pilot data yet; images make vision calls large, so the first values are guesses.
- New obligations: percentage computation and bar in `platform/usage.ts` and the web app; tests for resets, the "finish the started message" rule, and isolation between students; ADR 0014's worst-case cost section must be recomputed once values are set.

## Validation / Revisit

- Before build: the agent proposes day and week values from the eval set's token counts and ADR 0014's ¥11 per student per month worst case; the owner sets them.
- Revisit after two weeks of pilot data, together with the monthly budget breaker.
