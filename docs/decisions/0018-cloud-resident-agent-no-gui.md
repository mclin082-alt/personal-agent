# ADR 0018 · The agent lives in the cloud, not on the user's device, and acts through interfaces, not through the screen

> Language: English.

> **Status update (2026-11-10): decision 3 amended by [ADR 0028](0028-own-agent-runtime-shared-brain-per-task-hands.md).** The form of the environment is decided: a shared brain with per-task hands; a per-user computer is a later hand. Decisions 5 and 7 are unchanged.

Date: 2026-11-05. Status: **Accepted as the long-term direction** (owner decided 2026-11-05 in discussion). It does **not** change the first-release plan: Stage 1 stays the shared system of [ADR 0009](0009-shared-system-first.md) until the open questions below (tasks N11, N12) are answered.
Amends: [ADR 0009](0009-shared-system-first.md) decision 1. There, a per-user environment was a later tier added "only when a task needs an execution environment". This ADR makes the per-user cloud environment the target shape, and keeps the shared system as the way to get there. ADR 0004 (per-user control plane, Superseded) is not revived as a design; its ideas are inputs to N12.
Related: [Muse standard](../product/muse-standard.md) (K1–K7) · [system architecture, direction update](../design/platform/system-architecture.md#direction-update-2026-11-05-adr-0018) · [landscape](../research/personal-agent-landscape-2026-11.md) · [GUI agents and platform openness](../research/gui-agents-and-platform-openness.md) · [open-source copies of Muse](../research/muse-clone-repos-2026-11.md) · [service interfaces](../research/china-service-agent-interfaces.md) · [MU01](../experiments/MU01-muse-clone-reuse.md).

## Context

The owner wants a Chinese Meta Muse. Defining it ([Muse standard](../product/muse-standard.md)) showed that two of its seven properties are a gate: the agent keeps working while the user is away (K2), which needs a cloud environment of its own for each user (K6). We then compared how an agent can be built: running on the user's own devices and operating apps through screenshots, or living in the cloud.

Facts that bear on the choice (sources in the research notes; mostly secondary):

- The leading personal agents launched in September–October 2026 share one shape: a cloud computer per user or per agent, its own browser, connected accounts, work that continues with the user's devices off, approvals for risky actions, and the user can look in or take over (Muse, OpenAI Dots, Claude Duet, Manus Cue, Instinct). Today's architecture was not found.
- The open-source "Muse" clones either run on the user's devices (nanoMuse) or rent the cloud layer from a service (open-muse on Volcano Ark, open-instinct on Maritime). None gives us, as code we own, a per-user environment that wakes on a schedule.
- Operating other companies' apps through the screen was blocked in practice: the first Doubao phone assistant was restricted by WeChat, Taobao and Alipay within about 48 hours, and its second generation reportedly only connects to apps that offer MCP. Operating by screenshots is also slow and token-heavy (nanoMuse's own showcase: 21 model calls and 155 s for a two-app task).
- Our own Luckin attempt (R01) never placed a real order and never proved the account belonged to the user. Since then (June 2026) Luckin has opened an official AI platform where the user logs in and gets a token, and payment stays with the user; Alipay, map platforms and WeChat have also started agent programmes. First-pass list and its limits: [Chinese consumer services that offer agent interfaces](../research/china-service-agent-interfaces.md).

## Decision

1. **Target shape.** Each user's agent state (memory, goals, task plans), credentials and background work live in a cloud environment that persists and keeps working when the user's devices are off. Phone, web, chat apps, and later glasses or small screens are terminals.
2. **What the terminal keeps.** Capturing input and showing results; the user's own confirmations (login codes, payments, approving risky actions); notifications; and data that exists only on the device (for example an account bound to the phone).
3. **The form of the environment is open.** What is required: one persistent environment per user, isolated from other users, woken by schedule or event, with a cost per idle user we can afford. A full desktop VM per user is one option, not the requirement; a lighter sandbox or container may do. N12 decides.
4. **No agent on the user's device as the main mode.** The agent does not borrow the user's phone or computer to do its work.
5. **No operating of third-party apps through the screen** (screenshots, simulated taps, accessibility control), neither on the user's device nor in a cloud phone. This is a product rule, not a judgment that GUI technology cannot work.
6. **Acting goes through interfaces.** In order of preference: official APIs and MCP servers offered by the service; the user's own accounts through a proper authorization (for example OAuth), under the user's name; licensed payment channels with the user's own confirmation; merchants who agree to connect with us (later, merchant agents).
7. **Allowed exception: reading public web pages** from a cloud browser (for example school notice pages or course pages). Writing or submitting on a third-party site without an agreement stays out.
8. **The first release is unchanged.** The student errand assistant of PRD v0.2 on the shared system continues. It is the first step toward the target, not a different product.

## Alternatives

- **Agent on the user's devices (nanoMuse's main design).** Rejected: it stops when the phone is locked or off (fails K2), makes the user watch a phone being used, and ties capability to each device. Kept as a reference for its permission gate, memory files and approval cards.
- **Shared system as the end state (ADR 0009 read narrowly).** Fine for reading notices and tracking tasks; cannot keep per-user credentials and work with the isolation Muse-style actions need. Kept as the path for the first release.
- **Cloud with screen operation, including a cloud phone for Chinese apps.** Rejected: it faces the same platform blocking, the same compliance risk (using other companies' apps against their terms), and the same cost. I (the agent) proposed the cloud phone on 2026-11-05; the owner's argument and the Doubao evidence withdrew it.
- **Rent an agent platform (Volcano Ark Managed Agents, Maritime, and similar).** Not decided. It may be the fastest way to get the environment layer, but it makes the core someone else's service and raises key-handling problems (see the open-muse notes in the research). N12 compares it with building.

## Evidence

[Muse standard](../product/muse-standard.md), [landscape](../research/personal-agent-landscape-2026-11.md), [GUI agents and platform openness](../research/gui-agents-and-platform-openness.md), [desk review of the clones](../research/muse-clone-repos-2026-11.md), [R01](../experiments/R01-connection.md). **Limits:** the vendor pages were not readable in the writing session, so product facts rest on press and search extracts. The claim that GUI is only a transition and that the future is agent-to-agent with merchants is the owner's forecast, not something the evidence shows; the evidence shows only that big platforms block GUI agents today and that the leading products use a cloud computer per user.

## Consequences

- **Gains.** K2 and K6 become possible; one direction for the product, the documents and the code; GUI experiments end.
- **Costs and new duties.**
  - We must run many per-user environments: create, sleep, wake on a schedule, upgrade, recover, limit cost. Every open-source copy lacks this layer; it is the hard part (N12).
  - A cloud environment that holds user credentials needs the trust parts of Muse: a permission gate outside the agent, credential handling the agent cannot read, an activity log (K5, K7). Not needed yet, required before the first action on a user's behalf.
  - Reach is limited by what services connect to us. The services that block GUI agents are building their own agents and will not open interfaces to a small third party either, so the real question is which services will connect and why (N11).
  - Hosting user credentials and personal data in our environment needs a compliance review before opening to outside users (N05).
- **What does not change.** PRD v0.2 scope, S0–S4 code, the plan order DR01 → S7a → S5 → S6.

## Validation / Revisit

- N11 (interface inventory): if the services students need offer too few interfaces for the target scenarios to be useful, revisit decision 6.
- N12 (cloud environment survey): if no form of per-user environment meets the cost and wake requirements, revisit decision 3 and the timing, not the direction.
- If a platform opens an official programme for third-party agents that includes screen or accessibility access, revisit decision 5.
- If the first release shows students do not need anything beyond notices and reminders, revisit how far toward the target to go.
