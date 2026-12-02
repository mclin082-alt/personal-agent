# Loop: how one message becomes steps

> Language: English.

中文摘要：一条消息有三条路：打字走「一次调用 + 工具」，图片和 PDF 走「通知提取」，名单里的学生走自建的 agent runtime（可以多轮调用工具，每一步都记在数据库里）。

**Status:** one-call chat and extraction on the host. Agent runtime step 1 built 2026-11-10, off for everyone (`AGENT_RUNTIME_USER_IDS` empty); not run with a real model.

## What it does

A message arrives from the App or WeChat. The server decides which path it takes, calls the model, runs the tools the model picked, and replies.

| Path | When | Model calls |
| --- | --- | --- |
| **One-call chat** | Typed text (most messages) | 1; `web_search` adds 1, `write_document` adds 1 |
| **Extraction** | A message with images or a PDF | 1 (vision model for images and scanned pages) |
| **Agent runtime** | Students listed in `AGENT_RUNTIME_USER_IDS` | Up to 8 per run |

## How it works

### One-call chat

1. Check the student's usage limit ([models](models.md)).
2. Build the prompt ([prompts](prompts.md)): rules, tool list, memory files, last 6 turns of the last 2 hours, up to 3 cards still waiting (`<open_cards>`), the message and its time.
3. One model call. Words → a chat bubble. Tool calls → up to 3 are run in order ([tools](tools.md)).
4. Each tool gives a card, a list or a reply. `web_search` makes a second call that answers from the results; `write_document` makes a separate writing call.

### Extraction

The message text and images or PDF go to a JSON prompt that extracts at most one item with a confidence per field. Low confidence on a key field gives a question instead of a guess. The result is a card, the same as from `write_items`.

### Agent runtime ("shared brain, per-task hands")

```
 WAKE               BRAIN (our code, PostgreSQL)                 HANDS
 message ──▶ run log (append-only) ◀──▶ step worker ──▶ GATE ──▶ built-in tools
                                                              connectors via a proxy
                                                              (later) browser, sandbox
```

- A **run** is one row in `agent_runs`; its **log** is `agent_events` (`start`, `model`, `model_error`, `tool_started`, `tool_result`, `end`). The app role may only insert and read the log, never change it.
- A **step** carries only ids. It reads the log, decides from the log alone what to do, does one thing, appends, and queues the next step:
  1. run not `running` → nothing;
  2. last model turn has tool calls without results → run them through the [gate](guardrails.md); a tool interrupted by a crash is re-run only if it is `read`, else marked `unknown`;
  3. otherwise → check the caps, one model call;
  4. a model answer with no tool calls → `end`, reply to the student.
- `(run_id, seq)` is unique, so two workers can never both write the same step.
- **Caps per run:** 8 model calls, 60,000 tokens, 120 seconds, 2 model failures in a row; plus the student's usage limit and the monthly budget.
- **Context:** fixed prefix (system prompt, tool definitions; no timestamp), then the log in order. Each tool result is cut to 4,000 characters.

## Rules and limits

- Only `messages` wake a run today. Timers, outside events and "pause for the student and resume" are not built. The proactive looks (timers and a quiet conversation) are a separate loop of two fixed calls, not agent runs ([proactive](proactive.md)).
- The agent runtime keeps one card per message; the one-call chat allows up to 5.
- Browser and sandbox hands are designed, not built. Operating third-party sites stays out ([ADR 0018](../../decisions/0018-cloud-resident-agent-no-gui.md)).

## Where the code is

| Part | File |
| --- | --- |
| Path choice, one-call chat, extraction | `app/server/src/modules/understanding/service.ts`, `input.ts`, `jobs.ts` |
| Agent runtime: repository, `start`, `step`, job | `app/server/src/modules/agent/` |
| Event types, gate, `nextAction`, caps, context builder (no IO) | `packages/domain/src/agent.ts` |
| Tools as hands | `app/server/src/modules/understanding/agent-tools.ts` |

## Open questions

1. Budget per run instead of per message, before the runtime is opened to students.
2. Sources when one run searches more than once (today: the last search is cited).
3. An activity view of the run log in the app (the data exists).
4. A message can get stuck if the worker dies between `end` and the reply.
5. Not yet run with a real model.
