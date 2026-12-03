# Architecture

> Language: English.

中文摘要：一个代码库、两个进程：`api` 处理请求，`worker` 跑后台任务（理解消息、发提醒、微信连接）。数据都在一个 PostgreSQL 里。业务规则放在不做 IO 的 `packages/domain`，每个模块只能通过对方的 `index.ts` 互相调用。

**Status:** on the host. Decision: [ADR 0012](../../decisions/0012-stage1-code-architecture.md).

## What it is

A modular monolith in TypeScript: a React web app, a Node (Fastify) server run as two processes, and one PostgreSQL database that also holds the job queue (pg-boss).

```mermaid
flowchart TB
  subgraph PHONE["Student"]
    PWA["Web app (home-screen PWA)"]
    WX["WeChat AI contact"]
  end
  subgraph HOST["Cloud host, Hong Kong (Docker Compose)"]
    CADDY["Caddy: HTTPS, web files, /api"]
    API["api process<br/>routes, session → UserScope"]
    WORKER["worker process<br/>understanding, agent steps,<br/>notifications, proactive looks,<br/>memory upkeep,<br/>WeChat loops"]
    PG[("PostgreSQL<br/>data + job queue")]
    FS[("uploads volume")]
  end
  subgraph EXT["Outside services"]
    LLM["DashScope models"]
    SEARCH["DeepSeek Search"]
    PUSH["Apple Web Push"]
    WEATHER["Open-Meteo"]
  end
  PWA -->|HTTPS| CADDY --> API
  WX <--> WORKER
  API --> PG
  API --> FS
  WORKER --> PG
  WORKER --> FS
  WORKER --> LLM
  WORKER --> SEARCH
  WORKER --> WEATHER
  WORKER --> PUSH
```

## Principles

1. **The model proposes; the state machine decides** ([guardrails](../agent/guardrails.md)).
2. **Every read and write carries a `UserScope`.** `user_id` comes only from the session; it is the first parameter of every user-data repository function; the database enforces it too ([data](data.md)).
3. **Channels are adapters.** App and WeChat both become the same inbound message.
4. **No user text in logs.** Logs hold ids, states and durations only.
5. **Easy for coding agents to change.** Shared types, rules in one IO-free package with the densest tests, a fixed file layout per module.

## Modules

| Module | Job |
| --- | --- |
| `identity` | Sign-up, login, sessions, codes; makes the `UserScope` |
| `inbox` | Receives messages and uploads from every channel; dedup; the conversation |
| `understanding` | Model calls, tools, cards, documents ([loop](../agent/loop.md)) |
| `agent` | Agent runtime: run log, steps |
| `tasks` | Cards, items, goals, dashboard, calendar |
| `reminders` | When to notify; the per-minute job |
| `push` | Web Push sending |
| `memory` | Memory files and the trail of every change ([memory](../agent/memory.md)) |
| `proactive` | Looks when the student has said nothing: hard gates, prepare and gate calls, the decision log ([proactive](../agent/proactive.md)) |
| `upkeep` | The memory upkeep pass after a conversation goes quiet ([ADR 0046](../../decisions/0046-memory-trail-and-upkeep.md)) |
| `artifacts` | Documents, Word and PDF export |
| `channels` | WeChat connections |
| `websearch`, `weather`, `luckin` | Clients for outside services |
| `system` | Health check, worker heartbeat |

**Boundaries** (checked by `pnpm boundaries`):

- Modules call each other only through the other's `index.ts`, never another module's tables.
- Background work goes through the job queue; payloads carry ids only.
- Outside content is validated with zod before it enters business logic.
- `domain` depends on nothing; `pa_system` is used only on an allowlist of paths.

## Directories

```text
app/web/                 React + Vite PWA (src/pages, src/api, public/push-sw.js)
app/server/
  src/main-api.ts        api process
  src/main-worker.ts     worker process
  src/services.ts        composition root (api, worker, tests)
  src/platform/          config, db (pa_app), db-system (pa_system), llm, usage, jobs, storage, logger
  src/modules/<name>/    index.ts (public), routes.ts, jobs.ts, repo.ts (UserScope first), service.ts
  src/scripts/           migrate, admin CLI, boundary check
  db/migrations/         SQL, each with its RLS policy
  eval/                  extraction eval (synthetic samples)
  test/                  integration tests, scripted model, isolation harness, chat regression set
packages/domain/         state machine, rules, schemas, reply text; no IO
deploy/                  compose, Dockerfile, Caddyfile, update, backup
app/chat/                C01 chat (historical, not in the workspace)
scripts/                 earlier experiments; daily log; host package
```

## Checks

`pnpm check` runs lint, types, module boundaries, all tests (domain unit tests, server integration tests against PostgreSQL with a scripted model, two-student isolation tests, the chat regression set), the host update script test and the docs check (tools table, links).

## Open questions

- None.
