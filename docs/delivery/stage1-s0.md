# S0 · Project scaffold

> Language: English (translated 2026-11-03 from the Chinese original).

Task: first step of N04 ([Stage 1 architecture §12](../design/stage1-architecture.md#12-build-order-walking-skeleton)). Basis: [ADR 0012](../decisions/0012-stage1-code-architecture.md).
Status: **Local acceptance passed** (2026-11-03); actual container run and the first GitHub Actions run are unverified. See "Results" at the end.

## Goal

Set up a runnable, testable empty project skeleton so that from S1 onward each step only needs code added to modules. S0 contains no product features.

## Scope

Included: workspace, TypeScript, lint, tests, database migration, job queue, `api` / `worker` process entry points, PWA shell, `domain` task state machine, log redaction, module boundary check, Docker Compose, CI configuration.

Not included: registration and login (S1), model calls (S2), any user data, cloud deployment (S7).

## Acceptance criteria

| ID | Criterion | How verified |
| --- | --- | --- |
| S0-1 | pnpm workspace contains `app/web`, `app/server`, `packages/domain`; `app/chat` is not in the workspace; all dependencies pinned to exact versions, lockfile committed | `pnpm install --frozen-lockfile` succeeds |
| S0-2 | One command runs all checks: format and lint, TypeScript strict type check, unit and integration tests, module boundary check | `pnpm check` passes |
| S0-3 | Database migration runs from an empty database and is harmless when repeated | `pnpm db:migrate` run twice in a row |
| S0-4 | `api` process: `GET /api/healthz` returns 200 when the database is available and reports worker heartbeat status; returns 503 when the database is unavailable | Integration test + manual curl |
| S0-5 | `worker` process: starts the job queue, runs a heartbeat job and writes it to the database; `api` can read the latest heartbeat | Integration test + manually running both processes |
| S0-6 | `app/web`: the PWA builds (manifest and service worker generated), the home page shows system status, and the response shape is validated with the shared schema in `domain` | `pnpm --filter @pa/web build` |
| S0-7 | The `domain` task state machine matches [design §4](../design/stage1-architecture.md#4-lifecycle-and-states): every legal transition, illegal transitions rejected, `model` is not a valid actor, terminal states produce no reminders | Unit tests |
| S0-8 | Log redaction: message text, passwords, credentials, tokens, cookies and similar fields never appear in log output | Unit test |
| S0-9 | Module boundaries: a module may only import another module's `index.ts`; `platform` cannot import modules; `domain` does no IO | Boundary check script + its unit tests |
| S0-10 | Configuration is validated by a schema at startup; if a required environment variable is missing the process refuses to start with a clear error | Unit test |
| S0-11 | `deploy/compose.yaml` describes postgres, api, worker | `docker compose config` validation; actual container run depends on the environment |
| S0-12 | GitHub Actions runs install, migration, `pnpm check` and the web build on push | Workflow file committed; first run result recorded separately |

## Running locally

Prerequisites: Node 22, pnpm 10, PostgreSQL 16 (local or in a container).

```bash
cp .env.example .env
```

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm db:migrate
```

From S1 on, `.env` also needs `APP_DATABASE_URL` and `SYSTEM_DATABASE_URL` (see `.env.example`); the owner role in `DATABASE_URL` must be a superuser the first time, because the migration creates the BYPASSRLS role `pa_system`. Create the first invite code with `pnpm admin invite` ([S1 record](stage1-s1.md)).

```bash
pnpm check
```

Run `pnpm dev:worker`, `pnpm dev:api` and `pnpm dev:web` in three terminals, then open <http://localhost:5173>.

Added by S2 and S3 (see their records):

- Model: set `MODEL_API_KEY` in the untracked `.env` (and, if needed, `MODEL_NAME`, `MODEL_VISION_NAME`, `MODEL_BASE_URL`). Without a key, messages are saved but not understood. Never commit the key.
- Uploaded files go to `STORAGE_DIR` (default `app/server/data/uploads`, git-ignored). The api and the worker must see the same directory.
- Admin commands: `pnpm admin invite`, `pnpm admin reset <login>`, `pnpm admin usage`.
- Extraction evaluation: `pnpm eval --dry` (no model) or `pnpm eval` (needs a key); samples are regenerated with `node app/server/eval/make-samples.cjs` (dev container only).

## Results

Environment: cloud dev container, Node 22.23.4, pnpm 10.28.0, local PostgreSQL 16. Dependency versions were chosen as "stable releases at least two weeks old" and pinned exactly (TypeScript 7.0.2, Fastify 5.12.7, drizzle-orm 0.45.4, pg-boss 12.38.0, zod 4.6.7, React 19.1.10, Vite 8.3.4, vite-plugin-pwa 2.0.0, Vitest 4.1.12, Biome 2.5.15).

| ID | Result | Evidence |
| --- | --- | --- |
| S0-1 | Pass | `pnpm install --frozen-lockfile` succeeded; `app/chat` is not in the workspace; `.npmrc` sets `save-exact` |
| S0-2 | Pass | `pnpm check`: Biome found no issues in 42 files; `tsc` strict passed in all three packages; the boundary check passed on 20 files; all 33 tests passed (domain 18, server 15). Also verified: a deliberately added type error made `tsc` fail; a deliberate cross-module import of an internal file made the boundary check fail |
| S0-3 | Pass | `pnpm db:migrate` succeeded twice on an empty database, creating only the `system_heartbeats` table |
| S0-4 | Pass | Integration tests cover 200 / 503; real-process curl: before the worker started `{"status":"degraded","db":"ok","worker":{"status":"missing"}}`, after it started `{"status":"ok",...,"worker":{"status":"ok"}}` |
| S0-5 | Pass | Integration test: the heartbeat job ran through the queue and wrote to the database; after really running `main-worker.ts`, the api read the heartbeat |
| S0-6 | Pass | `pnpm --filter @pa/web build` generated `manifest.webmanifest` and `sw.js`; an iPhone 13 viewport screenshot shows all three items "正常" (OK): [s0-web-health.png](s0-web-health.png) |
| S0-7 | Pass | All 12 legal transitions tested one by one; every other state × event × actor combination is rejected; `model` and other unknown actors are all rejected; terminal states have no exits and no reminders |
| S0-8 | Pass | Unit test: message text, pickup codes, passwords, tokens, phone numbers, emails, credentials, cookies and Authorization never appear in log output |
| S0-9 | Pass | Boundary check script + 5 unit tests |
| S0-10 | Pass | Unit test: missing `DATABASE_URL` refuses to start; the error message does not echo variable values |
| S0-11 | Partial | `docker compose config` validation passed; this environment has no Docker daemon, so **image build and container run are unverified**; to be verified before S7 deployment |
| S0-12 | Unverified | The workflow file is committed; this session could not read GitHub Actions results (the GitHub tool connection failed earlier); a later check found no workflow runs on the branch yet; check the Actions tab |

Known limitations:

- In S0 only the `system` module demonstrates the internal module layout (`index` / `routes` / `jobs` / `repo` / `health`); `system` only touches system tables with no `user_id`, so it does not take a `UserScope`.
- The `UserScope` type is defined; its creation entry point is left to the `identity` module in S1.
- PostgreSQL RLS is not added in S0. Decided 2026-11-04: enabled from S1 ([ADR 0015](../decisions/0015-database-row-level-security.md)).
