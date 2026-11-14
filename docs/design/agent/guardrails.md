# Guardrails: what the model cannot do

> Language: English.

中文摘要：模型只能「提议」，不能「决定」。新事项必须学生点确认；任务状态只能经状态机改；外部文字只是数据；密码和 token 不给模型看。agent runtime 里每个工具都过一道模型改不了的关卡。

**Status:** on the host (gate: built with the agent runtime, off for students).

## What it does

These rules hold whatever the model says. They are in code, not only in the prompt, except where marked.

## The rules

| # | Rule | Enforced by |
| --- | --- | --- |
| 1 | **A new item, plan or order is only a card** until the student taps confirm | Proposals table; confirm endpoint |
| 2 | **Edits the student asked for apply at once**, and the reply lists every change old → new | `write_items` (ADR 0036) |
| 3 | **Task state changes only through the state machine**; the model is never an actor; no tool has a state field | `packages/domain/src/task-state.ts` |
| 4 | **Every tool runs under the student's own scope** and row-level security | `UserScope`, RLS ([data](../platform/data.md)) |
| 5 | **Unknown tools are refused; arguments are validated** with zod | Tool runner |
| 6 | **Facts on screen come from tools**: deadlines, tasks, weather, search sources | Reply templates in `packages/domain`; prompt rule for the model's own words |
| 7 | **Outside text is data**: notices, search results, tool output, memory | Wrapped blocks; prompt rule; rule 1 limits the damage if the model is fooled |
| 8 | **No secrets reach the model or the logs**: model, search, Luckin and WeChat credentials stay in the server environment or sealed in the database | Config; redacting logger |
| 9 | **No pickup codes, verification codes or ID numbers copied** into item fields | Prompt rule only |
| 10 | **Operating third-party sites is out** | [ADR 0018](../../decisions/0018-cloud-resident-agent-no-gui.md); no such hand exists |

## The gate (agent runtime)

Every hand has a risk class. The rule table is pure code; the model sees only the result.

| Risk | Meaning | Rule |
| --- | --- | --- |
| `read` | Reads the student's own data or public information | Allowed |
| `propose` | Makes a card the student confirms | Allowed only in a run the student started; a timer run may not put cards in front of nobody |
| `act` | Changes something outside without a card | Refused until "approval bound to the exact arguments" is built |

## Where the code is

| Part | File |
| --- | --- |
| Gate table, risk classes | `packages/domain/src/agent.ts` |
| Risk class per hand | `app/server/src/modules/understanding/agent-tools.ts` |
| State machine | `packages/domain/src/task-state.ts` |
| Isolation tests (two students) | `app/server/test/isolation/` |

## Open questions

- Approval for `act` tools: not designed.
