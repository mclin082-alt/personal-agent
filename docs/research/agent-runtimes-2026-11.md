# How agent runtimes are built: what the open ones and the personal agents share (2026-11)

> Language: English.

Status: research note, checked 2026-11-10. Purpose: the facts behind [ADR 0028](../decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md). "First-hand" means the page itself was read in the writing session; "summary" means only a search extract or a third-party write-up was available.

## Sources

| Source | Read | What it covers |
| --- | --- | --- |
| [Anthropic: Scaling Managed Agents: decoupling the brain from the hands](https://anthropic.com/engineering/managed-agents) | first-hand | session, harness and sandbox split; credentials; recovery |
| [Claude Agent SDK: How the agent loop works](https://code.claude.com/docs/en/agent-sdk/agent-loop) | first-hand | loop, limits, permissions, hooks, compaction, sessions |
| [Claude Duet safety, privacy, and security](https://claude.com/resources/articles/claude-duet-safety-privacy-and-security) | first-hand | browser on its own machine, credential handling, approvals |
| [Manus: Context Engineering for AI Agents](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) | first-hand | prompt cache, tool masking, files as memory |
| [Hermes Agent architecture](https://hermes-agent.nousresearch.com/docs/developer-guide/architecture) | first-hand | loop, session database, cron, tool registry |
| [OpenClaw runtime docs](https://docs.openclaw.ai/pi.md) | first-hand | owns its loop (`@openclaw/agent-core`), sessions, compaction hooks |
| [OpenHands SDK: conversation architecture](https://docs.openhands.dev/sdk/arch/conversation) | first-hand | append-only event log, stuck detection |
| [Codex app-server README](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md) | first-hand | threads, turns, items; approval as a request from the server |
| OpenAI: [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop), [Unlocking the Codex harness](https://openai.com/index/unlocking-the-codex-harness), [Introducing dots](https://openai.com/index/introducing-dots/) | **summary only** (pages refused the fetch) | loop, app server, Dots product facts |
| Instinct | **summary only**; no architecture published | cloud computer, stored credentials |
| Meta Muse | our own notes of 2026-10-26, first-hand then: [meta-muse-architecture](meta-muse-architecture.md) | Sentinel, authd, browser broker, VM per user |

## What they share

| Pattern | Evidence | Meaning for us |
| --- | --- | --- |
| **The run is an append-only log kept outside the loop** | Managed Agents: the session is "an append-only log of everything that happened", read with `getEvents()`. OpenHands: `EventLog`, an "immutable append-only store". Hermes: sessions in SQLite with full-text search. Codex: threads persisted as rollout files, with resume and fork | A crashed run resumes from the log; the log is the activity record |
| **The loop is small and stateless** | Managed Agents: `wake(sessionId)` starts a new harness that reads the log and continues. Agent SDK: the loop repeats "until Claude produces a response with no tool calls", capped by `maxTurns` and a budget | The loop is the easy part and can be restarted at will |
| **Tools sit behind one interface** | Managed Agents: `execute(name, input) → string`; the harness does not know whether a hand is a container or something else. Hermes: one registry, six terminal backends | Browser, connector and sandbox are interchangeable "hands" |
| **Permission is decided outside the model** | Muse: Sentinel is "the permission authority"; the agent "cannot grant itself permission". Duet: the approval check "runs outside the model". Codex: approval is a request from the server that the client must answer. Agent SDK: `canUseTool` and `PreToolUse` hooks run in the application | A page with hidden instructions cannot approve its own action |
| **Secrets never reach the model or its machine** | Managed Agents: tokens "are never reachable from the sandbox"; a proxy fetches them from a vault. Duet: credentials "never enter the machine where the agent works"; a placeholder sits there. Muse: authd. Dots: saved passwords not exposed to the model (summary) | Token vault plus proxy; passwords typed by the user go straight to the browser |
| **The browser is a separate machine with a fixed command set** | Duet: the browser "runs in its own dedicated virtual machine"; cookies stay there; page text comes back. Muse: a browser broker | A browser worker in its own container |
| **Timers and events start runs** | OpenClaw: heartbeat and cron (summary). Hermes: each scheduler tick "creates a fresh AIAgent" for due jobs. Muse and Duet: schedules and routines | A wake is just another event that queues a step |
| **Stable prefix, append-only context, files as memory** | Manus: "keep your prompt prefix stable"; about 50 tool calls per task; about 100:1 input to output tokens; cached input one tenth the price on its model. Hermes: the system prompt does not change mid-conversation. Agent SDK: automatic compaction, with standing rules re-injected | Caching decides the cost; never put a timestamp at the start of the prompt; never edit earlier turns |
| **Small always-loaded memory plus a searchable archive; skills as stored procedures** | Hermes: `MEMORY.md`, `USER.md`, skills as procedural memory (summary). Muse: memory files the user can edit | Our memory files, a structured profile, and per-site notes |

One lesson stands out. Anthropic's first design kept the harness, the sandbox and the log in one container; when the container failed, the session was lost, and they split the three apart. After the split, time to first token fell about 60% at the median and over 90% at the 95th percentile, because a container is provisioned only when a task needs one.

## Where they differ

| Question | Options seen | Note |
| --- | --- | --- |
| Where does a user's state live? | A VM per user (Muse, Duet, Dots) or a shared service with per-task sandboxes (Manus by default, Managed Agents) | See the [environment survey](per-user-environment-survey-2026-11.md) for cost |
| How is a page shown to the model? | An accessibility outline with element references (Playwright MCP, browser-use) or screenshots | Outlines cost far fewer tokens; one vendor-adjacent source gives 500 to 5,000 tokens against 10,000 to 50,000 |

## What this does not show

- No vendor has published retention or task-success numbers for these designs.
- The OpenAI and Instinct rows rest on summaries.
- Costs for our models are not measured. Alibaba's documentation states that implicit cache hits are billed at 20% of the input price and explicit ones at 10%; whether tool definitions take part in the cached prefix was not found.
- Whether Chinese recruitment sites block or forbid automation was not checked.
