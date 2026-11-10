# ADR 0028 · We build our own agent runtime: a shared brain with per-task hands

> Language: English. 中文摘要：**决定自己写 agent runtime，形状是「共享大脑，按任务接手」**：每次运行的记录存在我们自己的数据库里，循环是一个可以随时挂掉再接上的小 worker，所有工具都过一道模型改不了的关卡，密码和 token 不给模型看；浏览器、沙箱是可以替换的"手"，以后再接。**不改变**「不操作第三方网站」的规定（ADR 0018 第 5、7 条），浏览器先只在我们自己的测试表单上练。**你要做的：**没有；第一步默认关闭，只对名单里的账号打开。

Date: 2026-11-10. Status: **Accepted** (owner, in chat, 2026-11-10: agreed to "shared brain, per-task hands", then "write the documents, then start to build").
Supersedes: [ADR 0002 · independent runtime](0002-independent-runtime.md) decision 2 (LangGraph as the loop) and decision 4 (a VM per user as the first environment to test).
Amends: [ADR 0018](0018-cloud-resident-agent-no-gui.md) decision 3 ("the form of the environment is open; N12 decides"): the form is now decided as below. ADR 0018 decisions 5 and 7 (no operating or submitting on third-party sites) are **not** changed by this ADR.
Related: [research](../research/agent-runtimes-2026-11.md) · [design](../design/agent-runtime.md) · experiment [RT01](../experiments/RT01-agent-runtime-form-filling.md) · task N16.

## Context

- **We have no runtime.** The chat makes one model call that may pick one tool; web search adds a second call. There is no loop in which the model acts, sees the result and acts again.
- **Every direction under discussion needs one.** The owner's argument (2026-11-10): a personal agent without a runtime is a wrapper around a model call, so whether students want any particular errand cannot make the runtime unnecessary. Form filling is a good first test ground because difficulty rises a step at a time and the result can be checked field by field.
- **The strong runtimes agree on the shape** ([research](../research/agent-runtimes-2026-11.md)): the record of a run is an append-only log kept outside the loop; the loop is small and stateless; tools sit behind one interface; permission is decided outside the model; secrets never reach the model.
- **What we already have fits that shape:** accounts and row-level security, a PostgreSQL job queue, a task state machine the model cannot bypass, confirm cards, memory files, usage metering.

## Decision

1. **We write the runtime core ourselves:** the run log, the step worker, the gate and the context builder. They carry the product rules (caps, pausing for the student, approvals, the activity record).
2. **Shared brain.** One codebase and one database serve all users. A run's state is rows in PostgreSQL under row-level security, not a process or a machine.
3. **The run is an append-only event log.** The database refuses updates and deletes on it for the application role. It is also the activity record (Muse standard K7).
4. **One step per job.** A step is one model call or one batch of tool calls; it appends events and queues the next step. A crash retries the step. Pausing is not queuing; an answer or a timer queues it again.
5. **Every tool goes through a gate the model cannot change.** Each tool declares a risk class (read, propose, act). The gate is code. An act with an unknown outcome is never retried blindly.
6. **Hands are replaceable and attached per task.** Built-in tools now; then connectors through a proxy that holds the token; then a browser worker in its own container; a rented sandbox when a task needs to run code. A per-user computer is a later hand, not the base.
7. **Secrets never reach the model or the log.**
8. **Borrow outside the core:** Playwright for the browser, an E2B-compatible service for the sandbox, the existing pg-boss queue.
9. **First step ships behind a per-account switch, off by default.** The accepted chat (2026-11-09) stays as it is for everyone else.

## Alternatives

- **A computer per user holding everything (Muse's shape, ADR 0018's reading).** Not chosen as the base: cost per idle user; Anthropic abandoned the same one-container shape because a dead container lost the session; Manus allocates a sandbox per task by default. The cost of our choice: users are separated by database rules, not by a machine boundary. Kept as a later hand.
- **LangGraph (ADR 0002).** Its checkpointer and graph duplicate what PostgreSQL and the job queue already give us, and the loop is the smallest part.
- **Claude Agent SDK or Codex as the base.** Built around their own models and one local user with a file system; we run DeepSeek and Qwen for many users under row-level security.
- **Hermes or OpenClaw as the base.** One owner per install; the permission check runs in the agent's own process (see the [clone review](../research/muse-clone-repos-2026-11.md)).
- **Rent a managed-agent service (for example Volcano Ark).** The core would be someone else's service. Kept as a fallback for the sandbox layer only.

## Consequences

- **Gains.** Multi-step work, crash recovery, an activity record and a single place for permission rules, with no new infrastructure.
- **Costs.**
  - In agent mode the model writes the answer from tool results. This is an exception to chat-input rule "facts come from tools, shown by the app"; cards and confirmations are unchanged.
  - The per-message usage limit (ADR 0014, 0022) does not fit runs of many calls. A per-run budget is needed before this is opened widely.
  - We own the hard parts ourselves: context growth, prompt-cache discipline, loop detection.
- **Not decided here.** Whether the product does job-application filling; whether the agent may touch real third-party sites (needs its own ADR against 0018 decisions 5 and 7); which sandbox service to rent (N12).

## Validation / Revisit

- RT01's ladder tests the browser hand on our own forms. If step E01 does not pass within its limit, revisit how a page is shown to the model, not this ADR.
- If a 50-step run cannot be kept under about ¥3 at our model price, revisit the context builder and caching.
- If users must be separated by a machine boundary (a compliance finding in N05, or tools that run untrusted code for every user), revisit decision 2 and 6.
