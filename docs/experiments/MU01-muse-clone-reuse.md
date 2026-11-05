# MU01 · Start from an open-source Muse clone, then find scenarios

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Opened: 2026-11-05 (Asia/Shanghai working day 2026-11-04). Requested by the owner. Result: **Attempt 0 passed (desk review); Attempt 0b (similarity check, 2026-11-05) changed the first candidate from nanoMuse to chyroc/open-muse; Attempt 1 waits for the owner's choice**. Route: **candidate**, not adopted.

Yardstick: [What makes Muse "Muse"](../research/muse-yardstick.md) (K1–K7, added 2026-11-05) · Related: [ADR 0009 shared system first](../decisions/0009-shared-system-first.md) (current route; this experiment can only change it through a new ADR) · [Meta Muse architecture research](../research/meta-muse-architecture.md) · [repo shortlist 2026-10-29](../research/personal-agent-repo-shortlist-2026-10-29.md) · earlier reuse attempts: [LIA](LIA-reuse.md), [Hermes](Hermes-reuse.md), [VM01](VM01-personal-vm.md).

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
- The current plan (DR01, S7a) **pauses** for that day; it is not replaced. If MU01 passes, adoption needs a new ADR that supersedes ADR 0009 and a decision on what happens to the S0–S4 code.

## Attempt 0 · Desk review of candidates (2026-11-05) · Result: passed

Done by reading public pages and the cloned source (pinned commits below). Nothing was run.

| Candidate | How close to Muse | Multi-user | Works for China | License | Verdict |
| --- | --- | --- | --- | --- | --- |
| [nanoMuse](https://github.com/nano-muse/nanoMuse) `57f5c5a` (2026-11-04), v1.0.9 | Explicitly copies Muse: a **Sentinel** gate before every tool (risk levels, approval cards, audit log, taint tracking), a vault that keeps credentials from the model, Markdown memory files, goals and routines that run while the app is closed, phone and computer operation | **Yes, in two ways:** a relay with phone / e-mail sign-up and per-account model allowance; and "nanoMuse Web", a gateway that keeps **one container per signed-in account** with its own volume, sleeps it when idle and wakes it on the next visit (`demo/showcase/gateway/showcase_gateway/accounts.py`) | Strong: Bailian, DeepSeek, Kimi among about 25 providers; Aliyun SMS sign-in for mainland numbers; Feishu, DingTalk, WeCom channels; a Hong Kong deploy file; mirror at nanomuse.cn. **WeChat is not a channel** (only operated on a phone through the screen) | GPL-3.0-or-later | **Test first** |
| [CopilotKit/OpenMuse](https://github.com/CopilotKit/OpenMuse) `a4944f4` (2026-10-26) | Muse-like product: durable task plans, approvals, browser worker, optional Linux terminal, iOS / Android / web | **No**: one owner with a shared access key; "not a multi-tenant authentication system" | Weak: every deployment needs a CopilotKit Intelligence key (a US hosted service that stores conversations); default models OpenAI / Anthropic / Google; Gmail and Google Calendar only | MIT (the hosted service is not covered) | Second, only if nanoMuse stops on G1 or G2 |
| [open-instinct](https://github.com/mariagorskikh/open-instinct) | Per-person microVM, agent-to-agent trust tiers, a sign-up gateway that provisions one agent per person | Yes | **No**: built on iMessage, Inkbox, Maritime, Composio and Stripe, none of which serve Chinese students | MIT | Rejected for China; keep as a design reference for per-person provisioning |
| [vesten-ai/personal-agent-computer](https://github.com/vesten-ai/personal-agent-computer) | One desktop VM per agent (Incus), credentials swapped in at the egress proxy: the closest copy of Muse's VM boundary | No (single admin token) | Neutral (Linux host, any OpenAI-compatible model) | Apache-2.0 | Design reference only; 0 stars, "expect rough edges" |

Sources checked 2026-11-05: the four repository pages above; nanoMuse `docs/sentinel.md`, `docs/self-hosting.md`, `docs/web.md`, `cloud/README.md`, `demo/showcase/README.md`; OpenMuse README.

### What changed since the 2026-10-29 shortlist

On 10-29 nanoMuse was described as "device-local agent + relay; cloud multi-user web deployment unverified". Its source now contains the per-account kept-container gateway and a Hong Kong deployment. That is the main reason the owner's strategy is worth a real test now.

### Risks already visible

- **GPL-3.0.** Running it as a web service does not by itself require publishing our changes (that would be AGPL). Shipping our own Android or iOS app built on it does: the app's source must then be offered under GPL. Our repository is public today, so this may be acceptable; it is the owner's decision.
- **Moving fast.** About 1,800 changelog lines and releases every few days. Following upstream will cost effort; forking freezes us out of fixes.
- **Size.** About 135,000 lines of Python (the runtime, relay and gateway), 90,000 of TypeScript, and about 530,000 of Kotlin and Swift for the phone apps, counted in this checkout without built files. Our whole v0.2 system is far smaller. We would be operating a large code base we did not write.
- **The gateway is labelled a showcase.** "nanoMuse Web" lives under `demo/`. Whether it is meant for production use is a G1 / G2 question.
- **Phone operation** in the showcase runs on a simulated phone (MobileGym). Operating a student's real WeChat on their own phone is a different and riskier thing; it is not in scope without a separate decision.

## Attempt 0b · How similar to Muse, really? (2026-11-05) · Result: passed; first candidate changed

The owner read nanoMuse and noticed it runs on the user's own devices and acts through the screen (GUI). Asked to check how similar to Muse each candidate really is before running anything. Done by reading source and docs; nothing was run.

### Muse's defining parts (from [our Muse research](../research/meta-muse-architecture.md)) against the candidates

✓ = has it, △ = partly or only in a demo / mocked test, ✗ = does not.

| Muse part | nanoMuse `57f5c5a` | chyroc/open-muse `e5860df` (2026-10-31) | CopilotKit/OpenMuse `a4944f4` |
| --- | --- | --- | --- |
| A cloud environment per user that is the home of their data | ✗ Main design runs on the user's phone and computer. Its README table says so itself: "Meta Muse: a cloud VM per user; nanoMuse: your phone, your computer, or a server of yours". The per-account container exists only in the `demo/showcase` gateway (defaults: at most 60 accounts, 12 running, 640 MB each) | ✓ Each account gets its own agent, cloud environment (Linux sandbox with browser, terminal, files) and memory store on Volcano Ark Managed Agents (火山方舟托管 Agent) | △ One server for one owner |
| Keeps working after the app is closed | △ Only while the user's phone or computer is on. In the cloud demo the gateway **stops a container after 6 hours idle and only the owner's own request wakes it** (`accounts.py reap_once`, `wake.py`), so background goals stop | △ A 5-minute timer on Volcengine veFaaS drives background work and reminders, using each account's sealed credential. Its own verification record says check-ins, reminders and service delivery are **tested only against a mock**, not real Ark | △ Only while the host runs |
| Sandbox kept apart from trusted services (Muse: Hatch in a runtime cell; Sentinel, credential service outside it) | △ The Sentinel gate and the vault run **inside the same Python process** as the agent. Only shell and Python calls are boxed (bubblewrap) | ✓ / △ The sandbox is Ark's; credentials are sealed in the separate service. But **the app itself holds the account's Ark key** and calls Ark directly | △ |
| Permission gate and approvals | ✓ Strongest of the three (risk levels, approval cards, audit log, taint tracking) | △ Approvals for device actions; Ark permission policy for the cloud agent | ✓ |
| Editable memory | ✓ Markdown files | ✓ MEMORY.md / SOUL.md in the Ark memory store | ✓ |
| Model calls through a controlled path, no key in the work area | ✓ Relay with short-lived session keys | ✗ Client calls Ark with the key; "the service never proxies chat traffic" | ? |
| Accounts for many users | △ Relay accounts are real; the per-account runtime is the demo gateway | ✓ Email and password accounts (Supabase Auth), rows keyed by verified owner, encrypted at rest | ✗ |
| Main way it acts | **GUI: screenshots and taps on the user's own phone and computer** (Muse does not do this) | Browser and terminal in the cloud sandbox (Muse-like) | Browser worker and optional terminal |
| Works in mainland China | ✓ | ✓ Whole deployment on Volcengine (Beijing); "everything is reachable from mainland networks" | ✗ |
| Size, maturity | about 135k lines Python + 90k TS + phone apps; 3.2k stars; very active | about 108k lines TS + 6k Swift; 105 stars, 614 commits; iOS is the main tested platform | Alpha; 6.2k stars |

### Conclusion of Attempt 0b

- **nanoMuse is not Muse-shaped.** It copies Muse's *product behaviour* (Sentinel, memory, goals, approvals) but its *architecture* is the opposite: the agent lives on your own devices and works through the screen. Its cloud per-user mode is a demo and does not keep working while the user is away. The owner's reading was right. It drops to "reference for the Sentinel gate".
- **chyroc/open-muse is the closest to Muse's architecture**: per-account cloud environment, memory store, background timer, all in mainland China. The catch is that the hard part (agent loop, sandbox, memory store) is **not code we get**. It is rented from Volcano Ark Managed Agents. The repository is the apps plus a small account and schedule service.
- Muse-shaped and fully self-hosted: **no candidate found** (also searched: open-duet is single-owner self-hosted with its multi-user cloud only as a paid hosted service; personal-agent-computer has one VM per agent but no accounts; open-instinct is US-only services).

### New risks for chyroc/open-muse (to check first in Attempt 1)

1. **Key model.** Each account connects **its own Ark API key**. Students will not each open a Volcengine account. If we use one operator key for everyone, the docs warn that "a holder of the same Ark key can still reach any resource directly", and the key is read back to every device. So a shared key would let any student reach every other student's data. Making it work needs a server-side proxy so the key never reaches the app. That is a real change to its core design.
2. **Platform dependence and cost.** Ark Managed Agents official docs and prices were **not found in one search** (only an npm package `@volcengine/ark-managed-agents` and this repo's own real-Ark test records). "Cloud calls and cloud environments may incur charges." Cost per student is unknown.
3. **Small project.** One main author, iOS first; Android tested on one phone; background check-ins tested only against a mock.

### Proposed change to Attempt 1 (owner to confirm)

Run **chyroc/open-muse** instead of nanoMuse. New first check **G0**: with one operator Ark key, can two student accounts be kept apart without the key reaching the app (read the code path; if it needs a proxy, estimate it before building). Then G1–G7 as written, with "self-hosted" in G1 read as "our own Volcengine account, no dependency on the author's services". Needs from the owner: a Volcengine account with Ark Managed Agents enabled, and the Ark price page.

Sources checked 2026-11-05: nanoMuse README, `docs/architecture.md`, `docs/every-device.md` (status table), `demo/showcase/gateway/showcase_gateway/accounts.py`, `wake.py`, `config.py`; chyroc/open-muse README, `docs/how-it-works.md`, `docs/verification.md`, `server/DEPLOY.md`, `server/wrangler.jsonc`; [open-duet](https://github.com/Anil-matcha/open-duet) README; [@volcengine/ark-managed-agents](https://socket.dev/npm/package/@volcengine/ark-managed-agents).

## Attempt 1 · Run nanoMuse Web self-hosted with two accounts · Result: planned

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
