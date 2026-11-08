# ADR 0023 · Outward work first each day; the repository freeze ends

> Language: English. 中文摘要：**取消"仓库冻结"，改为"每天先完成对外配额，之后 repo 随便做"。** agent 每次开工先问"今天对外几条"；配额由 owner 在飞书定义，不写进本仓库。

Date: 2026-11-08. Status: **Accepted** (owner decision in discussion, 2026-11-08).
Supersedes: the freeze and outside-signal parts of [ADR 0019](0019-outward-first-four-weeks.md). Keeps ADR 0019's idea that outward work comes first and its 2026-12-06 review date. Relates to [ADR 0020](0020-three-homes-feishu-planning-feishu-pa-repo.md) (personal content stays in Feishu).

## Context

ADR 0019 froze the repository for four weeks. In the first two days the freeze was lifted twice (S7a deployment on 2026-11-06, Muse-style UI on 2026-11-07), both without an outside signal, and the week ended with repository work done and no outward work recorded. The rule "outward work before code" already existed in the owner's Feishu plan; what was missing was a mechanism that applies it, and a rule that does not need an exemption every time the owner wants to build. The owner's own judgement (2026-11-08): the problem is the order of work, not building; once the outward work is done, building the product costs nothing extra.

## Decision

1. **Order, not prohibition.** Each day the owner first completes the outward quota defined in Feishu (Planning + Execution, page "对外机制与指标"). After that, repository work needs no outside signal.
2. **Budget line before repository work.** Before starting repository work the owner (or the agent on the owner's behalf) writes one line in the daily file: what and how long.
3. **Gate.** At the start of every session the agent asks whether today's outward quota is done. If not, it first helps with the outward work (drafting, tidying the target list, rewording messages), then does repository work. If the owner says to do repository work first, the agent reminds once, records "repo before quota" in the daily file Timeline, and proceeds. It does not refuse.
4. **An outside signal** (an interview, a user, a payment, a reply) may still interrupt the quota order for that item.
5. **Ideas about other projects or the owner's life** still go to Feishu and are reviewed on the weekly review day (ADR 0020 §5). Ideas about this product need no outside signal once the quota is done.
6. The numbers of the quota and the reasons behind it are personal and stay in Feishu; this repository only holds the order of work.
7. Review on 2026-12-06 (unchanged): keep, change or drop this rule.

## Alternatives

- **Keep the freeze, exempt case by case.** Rejected: two exemptions in two days; each exemption cost a decision and still left no outward work.
- **No rule, rely on the owner's memory.** Rejected: the same rule already existed in Feishu and did not hold.
- **Hard block by the agent until the quota is done.** Rejected by the owner: the time is the owner's; a reminder plus a record is enough.

## Consequences

The "frozen except for packaging" wording in the plan, AGENTS.md and project map is replaced by this rule. DR01, S7a remainder, N11, N12 are no longer paused by a freeze, but they run only after the quota and with a budget line. Task status in the implementation plan did not change. The agent's first question in every session becomes the quota question.

## Validation / Revisit

Weekly: the owner's scoreboard in Feishu has "days where repository work came before the quota"; the target is 0. If it is not 0 for two weeks, replace the reminder with a stricter gate. Revisit on 2026-12-06.
