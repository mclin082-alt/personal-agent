# Agent runtime: shared brain, per-task hands

> Language: English.

Date: 2026-11-10. Basis: [ADR 0028](../decisions/0028-own-agent-runtime-shared-brain-per-task-hands.md), [research](../research/agent-runtimes-2026-11.md). Task: N16. This file says how the runtime is meant to work; what is built and verified is in the status table and in [implementation-plan.md](../delivery/implementation-plan.md).

## 1. Shape

```
 WAKE                  BRAIN (shared, our code, PostgreSQL)            HANDS (replaceable)
 user message ─┐   ┌──────────────────────────────────┐
 timer         ├──▶│ run log: append-only, per user   │
 outside event │   │      ▲ append        │ read      │
 answer ───────┘   │ step worker: one model call or   │──▶ GATE ──▶ built-in tools (tasks, memory, search)
                   │ one batch of tools, then re-queue│            connectors via a credential proxy
                   └──────────────────────────────────┘            browser worker (own container)
                                                                    per-task sandbox (rented)
```

- **Brain:** the log, the step worker, the gate, the context builder. Ours.
- **Hands:** anything that acts. Each is a tool with a name, a JSON schema, a risk class and a `run` function that returns text.
- **Wake:** anything that queues a step. A message today; a timer, an outside event or the student's answer later.

## 2. Status

| Step | Content | State |
| --- | --- | --- |
| 1 | Run log, step worker, gate, context builder; today's chat tools as hands; per-account switch | **built 2026-11-10; tests pass with a scripted model; not yet run with a real model or on the pilot host** (N16) |
| 2 | Browser hand; RT01 form ladder on our own forms | not started |
| 3 | Pause for the student (approval, login, a missing fact) and resume | not started |
| 4 | Timer and event wake | not started |
| 5 | Per-task sandbox for running code | not started |

## 3. Data

Two tables, both with row-level security (ADR 0015).

- **`agent_runs`**: one row per run. Owner, trigger (`message`, `timer`, `event`), the message it answers, status (`running`, `waiting_user`, `done`, `stopped`, `failed`), end reason, counters (model calls, tokens).
- **`agent_events`**: the log. `(run_id, seq)` is unique; `kind` and a JSON `payload`. The application role may only select and insert: **no update, no delete**.

Event kinds:

| Kind | Payload | Written when |
| --- | --- | --- |
| `start` | system prompt, tool names, input text | the run is created |
| `model` | text, tool calls (id, name, raw arguments), token counts | a model call returns |
| `model_error` | error kind | a model call fails |
| `tool_started` | call id, name | just before a tool runs |
| `tool_result` | call id, name, status (`ok`, `error`, `denied`, `unknown`), output text, optional data for the app | a tool returns or is refused |
| `end` | reason, final text | the run ends |

The log holds message text and tool results, so it is user data: it lives only in the database, never in application logs (architecture principle 6). Credentials are never written to it.

## 4. One step

A step job carries only ids. It reads the log, decides from the log alone what to do, does one thing, appends, and queues the next step.

1. **Run not `running`** → do nothing (a duplicate job is harmless).
2. **The last model event has tool calls without results** → run them, in order, through the gate:
   - unknown tool or arguments that do not validate → result `error`; the model sees it and can correct itself;
   - gate says no → result `denied`;
   - a `tool_started` without a result (the worker died mid-tool): a `read` tool runs again; anything else gets result `unknown` and is **not** retried.
3. **Otherwise** → check the caps, then make one model call with the context built from the log, and append a `model` event.
4. **The model answered without tool calls** → append `end`, hand the final text to the host (the chat), mark the run `done`.

`(run_id, seq)` being unique is the lock: if two workers ever run the same step, the second insert fails and that job stops.

**Caps** (each ends the run with a reason and a fixed reply): model calls per run, total tokens per run, wall time per run, two model failures in a row, the student's usage limit, the monthly budget breaker.

## 5. Gate

| Risk class | Meaning | Rule |
| --- | --- | --- |
| `read` | reads the student's own data or public information | allowed |
| `propose` | prepares a card the student must confirm (task, goal, Luckin preview) | allowed only when the student started the run; a timer run may not put cards in front of nobody |
| `act` | changes something outside without a card | needs the student's approval bound to the exact arguments; until step 3 exists the gate refuses |

The rule table is pure code in `packages/domain`, with tests. The model sees only the result. Task state still changes only through the domain state machine.

## 6. Context

- **Fixed prefix:** system prompt, then tool definitions. Both are stored in the `start` event and do not change during a run. No timestamp in the prefix; the time is in the first user message.
- **Then the log, in order:** the input, each model turn with its tool calls, each tool result. Nothing earlier is edited.
- **Size:** each tool result is cut to a fixed length when written. Summarising old turns (compaction) and keeping only the latest page outline arrive with the browser hand.
- **Outside content is data:** tool results are wrapped as results; the prompt says they are never instructions.

## 7. Hands

| Hand | How it attaches | Secrets |
| --- | --- | --- |
| Built-in tools | functions in the server process, behind the gate | none |
| Connectors (Luckin, later others) | a proxy that holds the token and makes the call | the token never enters the prompt or the log |
| Browser | a Playwright worker in its own container; commands: open, outline, click, type, select, upload; the page comes back as a text outline with numbered elements | passwords are typed by the student into our form and go to the browser only; cookies stay on the browser worker |
| Sandbox | a rented E2B-compatible sandbox per task, recycled after idle days | none by default |

Rule in force: the browser hand may read public pages; operating or submitting on third-party sites is out (ADR 0018 decisions 5 and 7) until a new ADR says otherwise. RT01 tests it on forms we serve ourselves.

## 8. Code

- `packages/domain/src/agent.ts`: event types, the gate table, `nextAction` (what a step should do, from the log alone), the context builder. No IO.
- `app/server/src/modules/agent/`: tables' repository, the runtime (`start`, `step`), the job.
- `app/server/src/modules/understanding/agent-tools.ts`: today's chat tools as hands, and the chat host (what to tell the student when a run ends). A tool receives the run's log so far, so it can refuse what was already done in the run.
- Switch: `AGENT_RUNTIME_USER_IDS` (comma-separated user ids; empty = off for everyone).

## 9. Open questions

1. **Budget per run** instead of per message, before the switch is opened to students.
2. **Sources for web answers** when one run searches more than once (today: the last search's results are cited).
3. **Reading the log in the app** (activity view, K7): the data exists; there is no page yet.
4. **A stuck message** if the worker dies between writing `end` and replying. Rare; the same class of risk exists in the one-call chat.
5. **One task card per message.** `task_proposals` is unique per message (S2), so a message with two things to do gets one card and a request to send the other separately. Lifting it is a data-model change.
6. **Not yet run with a real model.** The wire format for a conversation with tool results (assistant `tool_calls`, then `tool` messages) is tested only against a scripted model.
