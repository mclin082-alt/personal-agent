> Archived 2026-11-13 ([ADR 0037](../../decisions/0037-feishu-and-repo-split-by-question-and-one-front-door.md)): historical, kept as written; the current design / requirements are listed in [project-map §0](../../project-map.md).

> Status (2026-11-10, ADR 0027): historical working draft, partly adopted in ADR 0009 to 0011. Undecided product thinking lives in Feishu Personal Agent ("04 Direction & Business"); this file is not updated.

# Personal Agent for China: Product and Technical Strategy Brief

> **Repo 注记（2026-11-03）：** 本文是与外部 AI 讨论形成的工作草稿，写作时**未参考本 repo**，不是 PRD，也不是已接受的决定。其中「No code has been written」与 repo 现状不符：C01、M0/M1、VM01、L01、LIA、Hermes 等已有代码和验收证据。2026-11-03 讨论后已采纳：学生场景、共享系统、自建精简系统（[ADR 0009](../../decisions/0009-shared-system-first.md)）；**未采纳**：concierge pilot 与人工审核（[ADR 0010](../../decisions/0010-wechat-as-one-channel.md)），以及只依赖微信（[ADR 0011](../../decisions/0011-web-first-and-phone-native-reminders.md)）。正文保持原样。按 [ADR 0008](../../decisions/0008-repo-lark-boundary.md)（Proposed），确认后原文将移到 Lark，仍有效的结论合入 vision / ADR。

**Version:** 0.2 (handoff edition) | **Date:** 2026-11-02 | **Status:** Working draft, for review | **Audience:** Any collaborator or AI assistant picking up this work with no prior context

**Provenance:** This document consolidates (a) the *Personal Agent: Product Discovery Brief V0.1* (2026-10-29, by Alex), and (b) a four-part advisory discussion on feasibility, build-versus-reuse, the "China version of Meta Muse" vision, and multi-user architecture. The *Task Catalog and Success Criteria V0.2* file was supplied but **not reviewed**; it is flagged under Open Questions. External facts were researched on 2026-11-02 and may change quickly.

---

## 1. Summary

**What is being built.** A general personal AI agent for China, a "China version of Meta Muse", that understands a user's real-world obligations, remembers them, and helps push them to completion. The long-term goal is a personal agent for everyone. The first users are Chinese university students, under the thesis *Start with Campus, Build for Life*.

**Where the project stands.** Product discovery is complete in draft form. The strategy is thoughtful, but every key claim is still an unvalidated hypothesis. No code has been written. The builder (Alex) must turn the idea into working software, which is the main open problem.

**Core recommendation.**

1. Split the system into a **control plane** (users, tasks, reminders, approvals, channels) and an **agent runtime** (a sandboxed worker that performs actions on a computer).
2. For the first 10 to 100 students, build **only a shared, multi-tenant control plane**. Do not give each student an agent installation or a VM.
3. Use open-source agents (OpenClaw, Hermes) as **reference designs and a later sandbox runtime**, not as the product foundation.
4. Validate with a concierge pilot before investing in sandbox infrastructure.
5. Design the **approval gate and audit log from day one**, because they are the seed of the Muse-style trust architecture.

**Biggest risks.** (1) Access to WeChat and Chinese super-apps. (2) Whether students keep handing tasks over. (3) Reliability of deadline and completion tracking. (4) Compliance for a public AI service in China. (5) Competition from large platforms that have native access to their own ecosystems.

---

## 2. Background and Context

### 2.1 Product vision (from the Discovery Brief)

A general personal agent that moves from *answering questions* to *managing real-world tasks*. It should remember unfinished matters across conversations, coordinate information and tools, and act proactively with the user's permission. Six product principles: Task-Oriented, Cross-Domain, Persistent, Proactive, Actionable, Trustworthy.

### 2.2 Market entry

- **Initial users:** college students in China, treated as a horizontal segment (study, social, finance, travel, life services) and a "mini society" whose tasks mirror adult life.
- **Beachhead:** high-task-density students, such as class committee members, club leaders, students running several group projects, and those juggling internships and applications.
- **Status:** explicitly a strategic hypothesis, not validated by user research.

### 2.3 Problem hypothesis

Students' obligations are scattered across WeChat groups, SMS, email, campus systems and delivery apps. They must notice, interpret, remember, schedule, complete and close each item themselves. Messages carry information, but the follow-through is on the user. The central question is whether students have a frequent, important need that current tools solve poorly.

### 2.3.1 MVP candidates in the brief

Three generalizable task types: **Submit** (deadline obligations), **Attend** (time and place commitments), **Collect** (parcels, documents, cards). The brief stresses that these are candidates only. Other task types are Pay, Book, Coordinate, Resolve, Travel and Purchase.

### 2.4 Success definition (from the brief)

Three separate measures: **User Outcome Success** (the thing got done), **Agent Execution Success** (the agent did its own part correctly), and **User Effort Reduction**. Task states must match evidence: Verified Success, User-Confirmed Success, Unverified, In Progress, Failed, Cancelled. The agent must never claim completion merely because it sent a reminder.

---

## 3. Goals and Non-Goals

**Goals**

- Validate with real students that handing over notices to an agent reduces missed obligations and effort.
- Build a system whose architecture can grow into a Muse-class personal agent without a rewrite.
- Establish trust mechanisms (approval, audit, evidence-based status) from the first pilot.

**Non-goals (for now)**

- A general-purpose computer-using agent that books, pays and negotiates autonomously.
- Supporting all campus services or every Chinese platform.
- Building a foundation model or an agent framework from scratch.
- Scaling beyond campus before the core loop is proven.

---

## 4. Reference Landscape

External facts below were gathered on 2026-11-02. Treat them as a snapshot.

### 4.1 Meta Muse

- Announced 8 September 2026. A personal agent that can send email, book travel, fill forms, negotiate and complete checkout, and keep working in the background after the app is closed.
- Used through its own app or through WhatsApp. At launch it was reported as US-only and for adults.
- **Architecture:** each user's agent and data live in a dedicated cloud virtual machine ("Muse Secure VM"), isolated from other users. Credentials for connected services are stored there. A separate permission agent, **Sentinel**, runs isolated on the same machine, and outbound actions require its approval.
- Meta acknowledges that prompt injection is unsolved, so its protections are layered mitigations, not guarantees.
- One outlet reports that Muse is modeled on OpenClaw. Treat that as unconfirmed secondary reporting.

### 4.2 OpenClaw

An open-source (MIT) personal agent framework created by Peter Steinberger. It is self-hosted and built around an always-running **Gateway** that connects chat channels to an agent, plus a **Workspace** of plain files holding memory. It is designed for one person running it on their own machine or server. Listed channels include WhatsApp, Telegram, Discord, Slack and iMessage. Stewardship moved to an independent foundation in 2026. Hosted deployments exist (one provider starts at about US$24 per month per instance).

### 4.3 Hermes Agent

An open-source (MIT) agent from Nous Research, released February 2026. It features persistent memory stored in a local directory, automatic skill creation, a messaging gateway (Telegram, Discord, Slack, WhatsApp), scheduled jobs, MCP support and model-provider flexibility. It is also single-user by design.

### 4.4 Shared security caveat

Both open-source agents (and Muse's design) face the same structural risk: an agent that has access to private data, ingests untrusted content and can take external actions. For this product, forwarded group chats and screenshots are untrusted content.

### 4.5 Not verified

- Whether OpenClaw or Hermes have community support for WeChat. None of the sources found list it as a supported channel.
- Whether either project has built-in multi-tenant support.

---

## 5. Assessment of the Current Strategy

**Strengths**

- Task-first framing and evidence-based completion states are better than a generic chatbot approach.
- Targeting a high-task-density beachhead is the right instinct.
- The brief openly labels hypotheses and risks.
- Deferring high-privilege actions (payment, external submission) to the user in v1 is prudent.

**Concerns**

1. **Channel dependence.** Personal WeChat is not an open third-party API. Proactive reminders are the core value, so unreliable outbound messaging undermines the product.
2. **Input effort.** The agent sees only what students forward. If forwarding is a habit students don't keep, the product fails the same way a todo app does.
3. **Existing alternatives.** WeChat favorites and pinned messages, phone calendars, built-in phone assistants and free chatbots each cover part of the job, and student willingness to pay is low.
4. **Weak virality for a personal tool.** Spread is stronger when one person's use benefits many, such as a class monitor collecting submissions. That points to the **Coordinate** task, which the brief currently deprioritizes.
5. **Privacy and compliance.** Screenshots contain third parties' personal information, and a public generative AI service in China has regulatory obligations. Exact requirements are unverified and need legal review.

---

## 6. Key Design Decisions

### D1. Separate the control plane from the agent runtime

- **Control plane:** user accounts, channel adapters, task database and state machine, reminder scheduler, approval gate, audit log. This *is* the product.
- **Agent runtime:** a sandboxed worker that can browse and operate software. Needed only when the product takes real actions.
- **Rationale:** the brief's MVP loop (notice, task, reminder, follow-up) needs no computer-using agent. Muse is both layers, but the first needs only the first.

### D2. Start multi-tenant and shared

One backend serves all students. Every record carries a `user_id`, data is isolated at the database level, and compute is shared. Marginal cost per student is mostly LLM calls, so 10 to 100 users is cheap.

### D3. Isolation in tiers, not a VM per user from day one

| Tier | What it is | Use |
| --- | --- | --- |
| 1 | Shared backend, per-user data isolation | All of Stage 1; scales to thousands |
| 2 | Per-user container, started on demand, persistent volume, sleeps when idle | Tasks needing a browser or tools |
| 3 | Dedicated VM | High-risk work such as holding payment credentials or running untrusted code |

Muse can afford a VM per user because it holds credentials and acts in the world. An always-on instance per student would be uneconomical and unnecessary for a notice-tracking MVP.

### D4. Reuse open-source agents as reference and later runtime, not as the foundation

- Single-user design does not map to a multi-user product.
- Their loose agent loop is a poor fit for a product whose promise is correct deadlines and correct completion status. That needs an explicit state machine.
- Their default model providers are generally not usable in China without changes.
- Useful to borrow: memory-as-files, skill format, cron-style scheduling, gateway pattern. Later, either can run inside a Tier 2 sandbox.
- Building a general agent framework from scratch is not recommended.

### D5. Channel strategy

- **Pilot (about 10 to 30 students):** students forward notices to a single WeChat account operated by Alex. He reviews an admin page showing each notice and its extracted task, then approves before reminders go out. **Do not use unofficial WeChat automation tools**: they risk account bans and violate platform rules.
- **Scaling:** Official Account, WeCom (Enterprise WeChat) or a mini program, each likely requiring registration and review. Requirements are unverified.
- **Push channel:** SMS is reliable for reminders but incurs per-message cost and may need template approval.

### D6. Model layer

Use domestic models (for example Qwen or DeepSeek) behind a provider abstraction so models can be swapped. Confirm filing and compliance requirements for a public-facing generative AI service before any broad launch.

### D7. Approval gate and audit log from day one

In the pilot, the human reviewer *is* the approval gate. This produces the earliest dataset of extraction errors and models the Sentinel-style permission layer that later real actions will require.

---

## 7. Proposed Architecture

Define these modules and their interfaces from the start. Later stages replace implementations, not interfaces.

| Module | Stage 1 implementation | Later |
| --- | --- | --- |
| Channel adapter | Alex-operated WeChat account plus admin page | Official Account, WeCom, mini program, app |
| Task store and state machine | Database with the brief's six states and evidence field | Same |
| Understanding | LLM extraction of task, deadline, location, requirements, with confidence score | Same, with better models and memory |
| Scheduler and follow-up | Reminders via chosen push channel | Adaptive follow-up |
| Approval gate and audit log | Human reviewer approves | Policy rules and user confirmation |
| Executor | None or human | Sandboxed agent runtime (Tier 2/3) |
| Memory | Per-user structured store | Per-user long-term memory |
| Model provider | One domestic LLM | Swappable, routed |

**Minimum data model:** `user`, `notice` (raw input, source, timestamp), `task` (type, deadline, state, evidence, linked notices), `reminder`, `approval_event`, `audit_log`.

---

## 8. Phased Plan

### Stage 0: Preparation (about 1 week)

Recruit 10 to 30 beachhead students. Review the Task Catalog file. Check WeChat route options and basic compliance questions. Draft consent and data-handling terms, since notices may contain third-party information.

### Stage 1: Concierge pilot (about 2 to 4 weeks)

- Students forward real notices. Alex (or a script plus his review) extracts tasks and sends reminders.
- Build only the shared control plane described in Section 7.
- **Measure (proposed, calibrate with the team):** share of students still forwarding in week 2; deadlines the agent plausibly saved; extraction error rate caught at review; reminders judged annoying; and a "would you miss it if we turned it off" check.
- **Exit:** a clear read on whether students keep using it and which task types matter.

### Stage 2: Multi-user alpha (about 2 to 4 months solo, estimate)

Automate the extraction-to-reminder loop with a confidence threshold for auto-approval. Move to an official channel. Add Tier 2 per-user containers only if a real task needs them. Add user-facing confirmation flows and a Personal Agenda view.

### Stage 3: First real actions

Select one or two services where integration is permitted and valuable. Every action passes the approval gate. Introduce a credential vault and a sandboxed runtime, which may be an adapted OpenClaw or Hermes.

### Stage 4: Broaden

More task types, users beyond campus, richer memory. This is a team-and-funding-scale effort.

---

## 9. Effort Estimates

These are rough, assume a solo developer using AI coding tools, and are not measured.

| Path | Estimate |
| --- | --- |
| Prototype on OpenClaw or Hermes for Alex and a few friends | 20 to 40 hours |
| Thin custom control plane for about 20 users | 100 to 200 hours |
| Multi-user sandboxed alpha | Low hundreds of additional hours |
| Muse-class platform | Team-scale, many months |

The WeChat route could double the pilot estimate or block it entirely.

---

## 10. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| WeChat and super-app access is restricted | Human-in-the-loop pilot; evaluate official channels early; do not use unofficial automation |
| Students stop forwarding | Measure week-2 retention first; reduce input friction; consider Coordinate use cases |
| Unreliable deadlines or completion status | Explicit state machine; evidence field; human review in pilot; never claim completion without evidence |
| Prompt injection via forwarded content | Treat all inputs as untrusted; no autonomous actions without approval; least privilege |
| Privacy of third-party data in screenshots | Consent, minimization, filtering of codes and sensitive data, data-handling policy |
| Regulatory compliance | Legal review before broad launch; keep model provider swappable |
| Large-platform competition | Focus on campus workflows and reliable completion tracking; avoid competing on generic chat |
| Cost of per-user infrastructure | Tiered isolation; on-demand containers |

---

## 11. Open Questions

1. What does the Task Catalog and Success Criteria V0.2 file define, and does it fit this plan?
2. Which WeChat route is feasible and compliant for the pilot and for scale?
3. Does Alex have a team or funding, or is this solo? This changes how much of the plan is realistic.
4. Which real student tasks are most frequent and painful? The brief's research plan (20 to 30 interviews) is still needed.
5. How far should the agent take each task, from reminder to preparation to submission?
6. Do OpenClaw or Hermes support multi-tenant use or WeChat? Verify directly.
7. What reliability level will users require before depending on the agent?
8. What are the filing and data-residency requirements for a public AI service in China?

---

## 12. Next Actions

1. Review the Task Catalog file and reconcile it with Section 8.
2. Run 20 to 30 task-focused student interviews (brief, Phase 1) in parallel with the pilot build.
3. Define the module interfaces and data model in Section 7.
4. Build the shared control plane and admin review page.
5. Choose the pilot WeChat approach and obtain consent from participants.
6. Run the concierge pilot and report the Stage 1 metrics.
7. Decide on Stage 2 scope based on results.

---

## 13. How This Advice Evolved

For context, so a new reader does not repeat earlier mistakes:

- The first assessment judged the idea promising but unproven, and flagged WeChat, input effort, competition, virality and compliance.
- The first build-versus-reuse advice said OpenClaw and Hermes are poor foundations because they are single-user.
- After the Muse vision was clarified, that advice was **revised**. Muse's design (one isolated VM per user) shows single-user agents can serve as a per-user runtime, so they are more relevant later. The control plane and permission layer remain the work Alex must build himself.
- The final clarification established that a shared control plane, not per-user agent installs, is how to serve the first 10 to 100 students, and that stages share interfaces so Stage 1 work carries into Stage 2.

---

## Appendix A. Glossary

- **Control plane:** the shared system managing users, tasks, reminders, approvals and channels.
- **Agent runtime:** the sandboxed worker that performs actions on a computer.
- **Multi-tenant:** one system serving many users with their data kept separate.
- **Concierge pilot:** delivering the service largely by hand to learn before automating.
- **Approval gate:** a checkpoint where an action or output must be approved before it takes effect.
- **Prompt injection:** malicious instructions hidden in content that an AI processes.

## Appendix B. Sources (accessed 2026-11-02)

- Personal Agent: Product Discovery Brief V0.1 (provided file).
- Meta Muse coverage: Associated Press via ABC News (abcnews.com), Axios (axios.com), VKTR (vktr.com), The Rundown (therundown.ai), Fox Business (foxbusiness.com), Relevant Audience (relevantaudience.com).
- OpenClaw: DigitalOcean overview (digitalocean.com), Operator guide (operator.io), AI Engineer organization page (ai.engineer), RuntimeWire (runtimewire.com).
- Hermes Agent: github.com/NousResearch/hermes-agent, hermes-agent.org, agentic-ai.readthedocs.io.
