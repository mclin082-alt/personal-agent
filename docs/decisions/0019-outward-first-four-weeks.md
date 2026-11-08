# ADR 0019 · Four weeks with the repository frozen to packaging

> Language: English.

Date: 2026-11-06. Status: **Partly superseded by [ADR 0023](0023-outward-first-daily-quota.md) on 2026-11-08** (the freeze and the outside-signal rule are replaced by the daily outward quota; the idea that outward work comes first stays). Earlier status: **Accepted** (S7a exempted from the freeze by the owner on 2026-11-06, see the [daily file](../delivery/daily/2026-11-06.md); UI alignment with a Muse-style interaction exempted on 2026-11-07 without an outside signal, see the [daily file](../delivery/daily/2026-11-07.md); budget to be set at the 2026-11-08 review) (owner decision in discussion, 2026-11-06). Time-boxed: review on 2026-12-06.
Relates to: [ADR 0018](0018-cloud-resident-agent-no-gui.md) (long-term direction, unchanged) and the v0.2 plan (unchanged as a plan; its work is paused, not cancelled). Trimmed on 2026-11-06 under [ADR 0020](0020-three-homes-feishu-planning-feishu-pa-repo.md): the owner's personal plan and its reasons live in Feishu (Planning + Execution), not in this public repository. Earlier versions stay in git history.

## Context

In the ten days before this decision the repository grew by 50+ commits and a large set of documents, while no outside person had used the product. The direction changed about five times in three days (student assistant, Muse clone, cloud agent, service interfaces, sandbox survey). Without a rule, a new idea always looked reasonable on its own and was started at once.

## Decision

1. For four weeks (2026-11-06 to 2026-12-06) the repository is **frozen except for packaging**: a locally runnable happy path, a demo, a one-page README, removing what should not be public. DR01, S7a, N11 and N12 are paused, not cancelled.
2. New ideas are not started in the middle of a week. Product ideas go to Feishu, Personal Agent project; ideas about the owner's time or other projects go to Feishu, Planning + Execution (see ADR 0020 §5). They are reviewed on the weekly review day and at the monthly review.
3. Only an **outside signal** changes the plan: an interview, a user, a payment, or a reply from someone outside. A new idea, article or tool is not one. A request from an interviewer or a user for something specific in the repository ends the freeze early for that item.
4. Each day's repository work follows the daily file; the day's other work is planned in Feishu, not here.
5. Review on 2026-12-06: keep, change or end the freeze.

## Consequences

Plan tasks DR01, S7a, N11, N12 keep their status and simply do not run. The agent must not start research or new repository work because the owner raised a new idea; it records the idea in the right Feishu place when asked and asks which outside signal triggered it. Rule in AGENTS.md.
