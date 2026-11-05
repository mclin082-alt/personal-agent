# MU01 · Start from an open-source Muse clone, then find scenarios

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Opened: 2026-11-05 (Asia/Shanghai working day 2026-11-04). Requested by the owner. Result: **Attempts 0 and 0b (desk reviews) done; Attempt 1 cancelled before running (2026-11-05); no candidate met the gate**. Route disposition: **shelved** (see Re-scope below).

Standard: [Muse standard](../product/muse-standard.md) (K1–K7) · Decision that re-scoped this experiment: [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) · Related: [ADR 0009 shared system first](../decisions/0009-shared-system-first.md) (current route; this experiment can only change it through a new ADR) · [Meta Muse architecture research](../research/meta-muse-architecture.md) · [repo shortlist 2026-10-29](../research/personal-agent-repo-shortlist-2026-10-29.md) · earlier reuse attempts: [LIA](LIA-reuse.md), [Hermes](Hermes-reuse.md), [VM01](VM01-personal-vm.md).

## Why this experiment exists

The owner's strategy: our goal is a Chinese Meta Muse. Instead of building a narrow student system, start from the closest open-source copy of Muse, get its full capability (per-user environment, memory, background goals, permission gate, browser / phone operation), and **then** look for the scenarios. A broader base should find more and better scenarios.

Meta's Muse code is not public (only blog posts, see the research note). So the experiment tests the nearest open-source stand-in, not Muse itself.

## Hypothesis

Starting from **nanoMuse** (the closest public Muse clone found on 2026-11-05), within one working day of agent time and about one hour of owner time, we can run a self-hosted, multi-account copy reachable for Chinese users, using a Chinese model, and show that it handles the student errands **and** at least three useful scenarios our own system cannot, at a per-student cost we can carry for a pilot.

## Success conditions (all must hold)

| ID | Check | How it is measured |
| --- | --- | --- |
| G1 | Runs self-hosted from a pinned commit: relay + gateway + per-account runtime, with **no dependency on nanomuse.cn** services | `docker compose` on the test host; network log shows no calls to project-owned hosts except what we configure |
| G2 | Two accounts, each with its **own kept container and volume**; account B cannot read A's memory, files, goals or chats (UI and API) | Two invented accounts; cross-access attempts recorded |
| G3 | Chinese model works end to end (Bailian Qwen and / or DeepSeek, the same models N09 passed with) | One real chat answer per account; usage recorded |
| G4 | Student baseline: pasting 3 invented notices (submit, attend, collect) gives a correct goal or reminder with the right deadline; it survives a restart and fires or shows on time | Same invented samples as N09 where possible |
| G5 | **Scenario breadth:** at least 3 scenarios that our v0.2 system cannot do, working in a China-realistic setup, each judged useful for students (examples to try: watch a public school notice page on a schedule; read a course page with the browser; answer in Feishu / DingTalk / WeCom; operate an Android phone app with the owner's approval card) | Each scenario: pass / fail, calls, time, and a one-line "would a student use this" note |
| G6 | Cost and weight: memory and disk per kept container, and model calls per scenario, giving a per-student monthly estimate | `docker stats` and the relay ledger |
| G7 | We can change it: one small product change made by the agent (for example a dashboard card or a Chinese default) passes its own tests within 2 hours | Upstream test run before and after |

## Stop conditions (any one stops the attempt; results are kept)

- Not running end to end (G1) after 4 hours of agent time.
- Multi-account use needs a rewrite of the core account or storage code, or isolation fails (G2).
- It only works with project-owned hosted services (nanomuse.cn relay, demo images) that we cannot self-host.
- The owner rejects the GPL-3.0 terms (see license note below).
- Model budget reached.

## Budget

- One working day of agent time; about one hour of owner time (Codespace, model key, one phone check).
- At most 80 model calls, at most ¥10 of model spend. Invented data only: no real WeChat contacts, no real school accounts, no real messages sent to anyone.
- No new cloud servers. Runs in the owner's Codespace (this agent's container has no Docker daemon and cannot reach the model providers; checked 2026-11-05).
- (Superseded by Re-scope: the current plan does not pause.) The current plan (DR01, S7a) **pauses** for that day; it is not replaced. If MU01 passes, adoption needs a new ADR that supersedes ADR 0009 and a decision on what happens to the S0–S4 code.

## Attempt 0 · Desk review of candidates (2026-11-05) · Result: done

Read public pages and cloned source (nanoMuse `57f5c5a`, CopilotKit/OpenMuse `a4944f4`, open-instinct, personal-agent-computer). Nothing was run. The tables and sources moved to [Open-source copies of Muse: desk review](../research/muse-clone-repos-2026-11.md) (part A) because a desk review is evidence, not an experiment attempt. Outcome at the time: nanoMuse chosen as the first candidate to run.

## Attempt 0b · How similar to Muse, really? (2026-11-05) · Result: done; first candidate withdrawn

Prompted by the owner's observation that nanoMuse runs on the user's own devices and works through the screen. The comparison against Muse's defining parts is in part B of the same research note, and the scores against the seven properties are in part C. Outcome: nanoMuse copies Muse's behaviour but not its structure (the agent lives on the user's devices; its cloud mode is a demo that sleeps after 6 hours); chyroc/open-muse is closest in structure, but its core (agent loop, sandbox, memory store) is rented from Volcano Ark Managed Agents and each account brings its own Ark key. No candidate gives a per-user cloud environment that wakes on a schedule as code we could own.

## Re-scope · 2026-11-05 · after ADR 0018

- The hypothesis and G1–G7 above assumed that starting from a Muse clone gives the owner a Muse-shaped base. Attempts 0 and 0b show no candidate qualifies. The hypothesis is **not confirmed** (insufficient candidates, not a failed run); G1–G7 were never measured.
- The owner then decided the direction ([ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md)): cloud-resident agent, no screen operation. That removes nanoMuse's main mode, and makes the question "which per-user environment layer to use", not "which clone to adopt".
- **Disposition: shelved.** Reactivate if a self-hostable project shows a per-user environment that sleeps and wakes on a schedule with the user's devices off (K6 + K2 in the [Muse standard](../product/muse-standard.md)), or if the owner wants a clone run for a specific part (for example nanoMuse's permission gate for L3).
- What carries on: task **N12** (survey of the environment layer, Implementation Plan) and **N11** (interface inventory). The current plan (DR01, S7a) is **not paused**.

## Attempt 1 · Run nanoMuse Web self-hosted with two accounts · Result: cancelled before running (2026-11-05, see Re-scope)

Where: the owner's Codespace (Docker available, can reach Bailian / DeepSeek). The agent prepares a script and a checklist; the owner runs it and pastes results back (as in N09).

Steps:

1. Pin `57f5c5abed2d66fa19ab8fc39fd52eb365e4f14d`. Run upstream tests once to see the baseline.
2. Start relay + runtime with `scripts/self-host.sh --local --with-runtime`, e-mail sign-in through a local mail catcher (no SMS), our own model key in the relay. Then start the gateway with `WEB_ENABLED=1` (G1).
3. Two invented accounts; check the two kept containers, volumes and cross-access (G2).
4. One chat answer each with the N09 models (G3).
5. Three invented student notices (G4); restart; check goals and reminders.
6. Try the G5 scenarios one by one, stopping each at 10 model calls.
7. Record `docker stats`, disk and the relay ledger (G6).
8. One small change and its tests (G7).

Needs from the owner: start a Codespace on this repository, a Bailian or DeepSeek key typed only into the Codespace (never into chat), about one hour, and the GPL answer before any adoption.
