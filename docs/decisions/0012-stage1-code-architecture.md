# ADR 0012 · Stage 1 code architecture: TypeScript modular monolith

> Language: English (translated 2026-11-03 from the Chinese original).

Date: 2026-11-03. Status: **Accepted** (2026-11-03). The user's condition for accepting: the architecture must meet current user needs and be able to evolve into a Muse-style personal agent; the assessment is in the "Fit" section below.
Related: [ADR 0009](0009-shared-system-first.md) (shared system, build a lean system), [Stage 1 architecture](../design/stage1-architecture.md), [PRD v0.2](../product/prd-v0.2.md).

## Context

ADR 0009 decided to build a lean system written by AI coding agents, but did not fix the language, framework, process split or repo structure. In the 2026-11-03 discussion the user said that uncertainties such as the WeChat channel can only be learned by testing in an MVP, so the code architecture should be settled first and then built.

Constraints:

- Pilot scale of 10–30 people, one shared system;
- Durable background scheduling (reminders, follow-up) and channel receiving are needed;
- Every read and write must check `user_id` ownership (PRD F01);
- Code will mostly be written and changed by AI coding agents;
- Rules from the verified L01 asset (Node.js) must be reused.

## Decision

1. **Modular monolith, two processes.** One codebase; the `api` and `worker` processes share module code; modules call each other only through service interfaces.
2. **Full-stack TypeScript.** Backend Node.js + Fastify; frontend React + Vite PWA; shared types and zod schemas.
3. **PostgreSQL carries both business data and the job queue** (pg-boss or graphile-worker, chosen and pinned in S0), with no Redis.
4. **Domain rules live in an IO-free `packages/domain`:** task state machine, evidence levels, schemas. The model only produces proposals and is not a valid actor in the state machine.
5. **Channels are isolated behind a `ChannelAdapter` interface**, so the WeChat connection uncertainty is encapsulated in the adapter and validated with real accounts in the MVP.
6. **Directories:** pnpm workspace with `app/web`, `app/server`, `packages/domain`, `deploy/`. `app/chat` (C01) stays as it is and is not in the workspace.
7. **L01 reuse: rewrite to the rules, do not copy code.** Reuse its rules (durable intake, dedup key, owner checks, no auto-replay on unknown outcome, interruption → manual review) implemented with PostgreSQL transactions, replacing L01's single-file state + lock.

## Fit: does it meet the needs, can it evolve

**Current user needs (PRD v0.2):** every one of F01–F12 has a corresponding module (see [design §3](../design/stage1-architecture.md#3-modules)). The things students care about are directly supported by this structure:

- Forward without installing anything: the WeChat adapter and the App enter the same inbox;
- Correct deadlines: extracted results need student confirmation, and state is decided by the state machine;
- Not annoying: follow-up asks once, and no response means auto-archive;
- Reliable reminders: a durable queue, nothing lost or re-sent after a restart.

**Evolution toward a Muse-style personal agent (see [design §14](../design/stage1-architecture.md#14-evolution-toward-a-muse-style-personal-agent)):**

| Muse-style capability | How it is added | Verdict |
| --- | --- | --- |
| Long-term memory | New `memory` module, same database | No refactor needed |
| Native App | New frontend calling the same JSON API | No refactor needed; precondition: `api` stays pure JSON |
| Acting on external systems (Book, Pay) | New `agent` module, reusing L01's confirmation and action-grant rules | No refactor needed |
| Per-user isolated execution environment (Tier 2 / 3) | Separate runtime service scheduled by `worker` | New service, core modules unchanged |
| Larger scale | Split out `worker` / the WeChat gateway, scale `api` horizontally | Split along module boundaries |

**Where this architecture is weak:**

- If large amounts of Python-specific libraries are ever needed (local model inference, heavy data processing), they have to be added as separate services;
- A modular monolith depends on boundary discipline, which must be maintained through review and tests.

## Alternatives

- **Python (FastAPI) backend:** a better model ecosystem, but two languages across frontend and backend with no shared types; the L01 code is Node.js. Model calls are just HTTP requests and do not need the Python ecosystem.
- **Microservices (channels, understanding, reminders deployed separately):** unnecessary at this scale and adds deployment and debugging cost. If the WeChat gateway proves to need independent scaling it can be split out of `worker` with the interface unchanged.
- **Next.js full stack:** merges frontend and backend, but long-running workers and channel connections do not fit in it and would still need a separate process; keeping the frontend a plain PWA is simpler.
- **Redis + BullMQ queue:** mature, but one more stateful component; a PostgreSQL queue can commit in the same transaction as business data.
- **Copy L01 code directly:** L01 is single-owner, single-broker, file-based, which does not fit a multi-user shared-database model.

## Evidence

This ADR is reasoned from requirements and existing delivery records (L01, C01, M0/M1) and **ran no new experiment**. Each technical choice is validated in S0–S2.

## Consequences

- Benefit: one language, one database, one deployment; types and schemas are shared between frontend and backend, which makes it easy for AI coding agents to change; domain rules are centralized and easy to test.
- Cost: all modules share one process group, so a resource problem in one module can affect the others; the structure is maintained through module boundary rules and review.
- New obligations: pin all dependency versions in S0; every module follows the `index.ts / repo.ts / routes.ts / jobs.ts` layout; isolation tests cover every route.

## Validation / Revisit

- When S2 is done, confirm a complete path (send → extract → confirm → task) runs and passes isolation tests.
- When S6 is done, decide from the real WeChat connection mechanism whether the adapter stays in `worker` or becomes a separate service; if it must be split, record it in a new ADR.
- If the PostgreSQL queue cannot meet the punctuality or reliability needed for reminders, revisit decision 3.
