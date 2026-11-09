# Open-source copies of Muse and similar agents: desk review (2026-11-05)

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: research note, checked 2026-11-05. Moved here from the [MU01](../experiments/MU01-muse-clone-reuse.md) ledger because a desk review of other people's code is evidence, not an experiment attempt. Nothing in it was run. The "reading at the time" column answered the question "which repo could be our base?"; [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md) later changed the question, so use the facts, not the verdicts. The yardstick used is the [Muse standard](../product/muse-standard.md) (K1–K7).

## A. First pass: which repos exist (2026-11-05)

Done by reading public pages and the cloned source (pinned commits below). Nothing was run.

| Candidate | How close to Muse | Multi-user | Works for China | License | Reading at the time |
| --- | --- | --- | --- | --- | --- |
| [nanoMuse](https://github.com/nano-muse/nanoMuse) `57f5c5a` (2026-11-04), v1.0.9 | Explicitly copies Muse: a **Sentinel** gate before every tool (risk levels, approval cards, audit log, taint tracking), a vault that keeps credentials from the model, Markdown memory files, goals and routines that run while the app is closed, phone and computer operation | **Yes, in two ways:** a relay with phone / e-mail sign-up and per-account model allowance; and "nanoMuse Web", a gateway that keeps **one container per signed-in account** with its own volume, sleeps it when idle and wakes it on the next visit (`demo/showcase/gateway/showcase_gateway/accounts.py`) | Strong: Bailian, DeepSeek, Kimi among about 25 providers; Aliyun SMS sign-in for mainland numbers; Feishu, DingTalk, WeCom channels; a Hong Kong deploy file; mirror at nanomuse.cn. **WeChat is not a channel** (only operated on a phone through the screen) | GPL-3.0-or-later | **Test first** |
| [CopilotKit/OpenMuse](https://github.com/CopilotKit/OpenMuse) `a4944f4` (2026-10-26) | Muse-like product: durable task plans, approvals, browser worker, optional Linux terminal, iOS / Android / web | **No**: one owner with a shared access key; "not a multi-tenant authentication system" | Weak: every deployment needs a CopilotKit Intelligence key (a US hosted service that stores conversations); default models OpenAI / Anthropic / Google; Gmail and Google Calendar only | MIT (the hosted service is not covered) | Second, only if nanoMuse stops on G1 or G2 |
| [open-instinct](https://github.com/mariagorskikh/open-instinct) | Per-person microVM, agent-to-agent trust tiers, a sign-up gateway that provisions one agent per person | Yes | **No**: built on iMessage, Inkbox, Maritime, Composio and Stripe, none of which serve Chinese students | MIT | Rejected for China; keep as a design reference for per-person provisioning |
| [vesten-ai/personal-agent-computer](https://github.com/vesten-ai/personal-agent-computer) | One desktop VM per agent (Incus), credentials swapped in at the egress proxy: the closest copy of Muse's VM boundary | No (single admin token) | Neutral (Linux host, any OpenAI-compatible model) | Apache-2.0 | Design reference only; 0 stars, "expect rough edges" |

Sources checked 2026-11-05: the four repository pages above; nanoMuse `docs/sentinel.md`, `docs/self-hosting.md`, `docs/web.md`, `cloud/README.md`, `demo/showcase/README.md`; OpenMuse README.

### What changed since the 2026-10-29 shortlist

On 10-29 nanoMuse was described as "device-local agent + relay; cloud multi-user web deployment unverified". Its source now contains the per-account kept-container gateway and a Hong Kong deployment. That is the main reason the owner's strategy is worth a real test now.

### Risks already visible

- **GPL-3.0.** Running it as a web service does not by itself require publishing our changes (that would be AGPL). Shipping our own Android or iOS app built on it does: the app's source must then be offered under GPL. Our repository is private (owner confirmed 2026-11-09; this line said "public" before), so shipping such an app would mean publishing or offering that app's source separately; it is the owner's decision.
- **Moving fast.** About 1,800 changelog lines and releases every few days. Following upstream will cost effort; forking freezes us out of fixes.
- **Size.** About 135,000 lines of Python (the runtime, relay and gateway), 90,000 of TypeScript, and about 530,000 of Kotlin and Swift for the phone apps, counted in this checkout without built files. Our whole v0.2 system is far smaller. We would be operating a large code base we did not write.
- **The gateway is labelled a showcase.** "nanoMuse Web" lives under `demo/`. Whether it is meant for production use is a G1 / G2 question.
- **Phone operation** in the showcase runs on a simulated phone (MobileGym). Operating a student's real WeChat on their own phone is a different and riskier thing; it is not in scope without a separate decision.

## B. Second pass: how similar to Muse, really? (2026-11-05)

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

### Conclusion of the second pass

- **nanoMuse is not Muse-shaped.** It copies Muse's *product behaviour* (Sentinel, memory, goals, approvals) but its *architecture* is the opposite: the agent lives on your own devices and works through the screen. Its cloud per-user mode is a demo and does not keep working while the user is away. The owner's reading was right. It drops to "reference for the Sentinel gate".
- **chyroc/open-muse is the closest to Muse's architecture**: per-account cloud environment, memory store, background timer, all in mainland China. The catch is that the hard part (agent loop, sandbox, memory store) is **not code we get**. It is rented from Volcano Ark Managed Agents. The repository is the apps plus a small account and schedule service.
- Muse-shaped and fully self-hosted: **no candidate found** (also searched: open-duet is single-owner self-hosted with its multi-user cloud only as a paid hosted service; personal-agent-computer has one VM per agent but no accounts; open-instinct is US-only services).

### Risks seen in chyroc/open-muse

1. **Key model.** Each account connects **its own Ark API key**. Students will not each open a Volcengine account. If we use one operator key for everyone, the docs warn that "a holder of the same Ark key can still reach any resource directly", and the key is read back to every device. So a shared key would let any student reach every other student's data. Making it work needs a server-side proxy so the key never reaches the app. That is a real change to its core design.
2. **Platform dependence and cost.** Ark Managed Agents official docs and prices were **not found in one search** (only an npm package `@volcengine/ark-managed-agents` and this repo's own real-Ark test records). "Cloud calls and cloud environments may incur charges." Cost per student is unknown.
3. **Small project.** One main author, iOS first; Android tested on one phone; background check-ins tested only against a mock.

Sources checked 2026-11-05: nanoMuse README, `docs/architecture.md`, `docs/every-device.md` (status table), `demo/showcase/gateway/showcase_gateway/accounts.py`, `wake.py`, `config.py`; chyroc/open-muse README, `docs/how-it-works.md`, `docs/verification.md`, `server/DEPLOY.md`, `server/wrangler.jsonc`; [open-duet](https://github.com/Anil-matcha/open-duet) README; [@volcengine/ark-managed-agents](https://socket.dev/npm/package/@volcengine/ark-managed-agents).

## C. Scores against the Muse standard

✓ = has it, △ = partly / demo only / tested only against a mock, ✗ = does not. K6 (own cloud computer) and K2 (works while away) are the first gate under the owner's weighting.

| | K1 goal | K2 away | K3 memory | K4 acts | K5 trust gate | K6 own computer | K7 activity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nanoMuse | ✓ | △ only while your own devices are on; cloud demo sleeps after 6 h | ✓ | ✓ through your phone and PC screens | △ gate in the same process | ✗ (your devices; cloud mode is a demo) | ✓ audit log |
| chyroc/open-muse | ✓ (tested on real Ark) | △ timer exists; mock-tested only | ✓ | ✓ cloud browser and terminal | △ app holds the Ark key | ✓ rented from Volcano Ark | △ |
| CopilotKit/OpenMuse | ✓ durable task plans | △ only while the host runs | ✓ | ✓ browser worker | △ | △ one server, one owner | ✓ progress view |
| Our v0.2 (for comparison) | △ tasks with deadlines and an evidence-based "done?" check, but it does not do the work itself | △ no reminders in the Web phase | ✗ no long-term memory | ✗ reads notices only | n/a (takes no actions) | ✗ shared system by design (ADR 0009) | △ task history |

## D. What this shows

- No candidate gives us, as code we could own, a per-user cloud environment that wakes on a schedule while the user is away (K6 + K2). The ones that have K6 rent it from a service (Volcano Ark, Maritime); the ones with the best agent behaviour (nanoMuse) run on the user's device.
- The layer that is missing everywhere is the platform that creates, sleeps, wakes, upgrades and recovers many per-user environments. See the four layers in [system-architecture](../design/system-architecture.md#direction-update-2026-11-05-adr-0018).
