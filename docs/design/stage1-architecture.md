# Stage 1 Code Architecture · University Student Errand Assistant v0.2

> Language: English (translated 2026-11-03 from the Chinese original).

Date: 2026-11-03. Status: **Target design (ADR 0012 Accepted)**; S0 scaffold implemented, product modules not yet. Task: [N03](../delivery/implementation-plan.md#current-plan--university-student-errand-assistant-v02).
Basis: [PRD v0.2](../product/prd-v0.2.md), [ADR 0009](../decisions/0009-shared-system-first.md)–[0011](../decisions/0011-web-first-and-phone-native-reminders.md); rationale for the tech stack and repo structure in [ADR 0012](../decisions/0012-stage1-code-architecture.md) (Accepted).

Scope of this document: how the v0.2 system is meant to be built (modules, data, states, directories, build order). Everything here is a **proposal**; implementation and verification status live in delivery.

**2026-11-04 change ([ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md)):** the Web phase sends no reminders. The `reminders` module (in-App reminders, Web Push, ICS) and the `reminders` / `push_subscriptions` tables move to the native App phase; Stage 1 builds a dashboard instead (PRD F14). The diagrams below still show reminders and have not been redrawn; read the reminder parts as native-App phase.

## 1. Design principles

1. **One shared system, one codebase, two processes.** A modular monolith: the `api` process serves requests; the `worker` process runs background work (understanding, reminders, follow-up, channel connections). Pilot scale (10–30 people) does not need microservices.
2. **The model proposes; the state machine decides.** The model only produces a `TaskProposal` (data). Task creation and state changes go only through the state machine in `domain`, with the actor recorded (user / system). The model cannot write task state directly.
3. **Students are not required to tap "done".** The state machine constrains the system, not the student. If the student does not respond, the task is auto-archived as Unverified by rule and reminders stop (see §4).
4. **Every read and write carries a `UserScope`.** `user_id` comes only from the server session; the first parameter of every repository function is a `UserScope`; there is no query entry point without a scope (F01).
5. **Channels are adapters.** WeChat and the App both convert messages into the same `InboundMessage`; everything after that is identical (ADR 0010). The WeChat connection mechanism is encapsulated in its adapter and does not affect other modules (§6).
6. **Sensitive content stays out of logs.** Logs record only IDs, states and durations; message text, screenshots, pickup codes and channel credentials are never logged (F03, F11).
7. **Easy for AI coding agents to change.** Full-stack TypeScript with shared types; domain rules live in one IO-free package with the densest tests; every module has a fixed file layout.

## 2. Overall structure

PNG versions of the diagrams are in [diagrams/](diagrams/); the Mermaid below is the source. Keep both in sync when editing.

### 2.1 Runtime: what the system is made of

```mermaid
flowchart TB
  subgraph STU["Student's phone"]
    direction LR
    WX["WeChat AI contact"]
    PWA["Mobile Web App (PWA)"]
    CAL["Phone built-in calendar"]
  end
  subgraph HOST["Cloud host (Docker Compose)"]
    CADDY["Caddy (HTTPS)"]
    subgraph API["api process"]
      R["HTTP routes<br/>session → user_id"]
    end
    subgraph WORKER["worker process"]
      GW["WeChat connection manager"]
      J["Background jobs<br/>understand / remind / follow up"]
    end
    PG[("PostgreSQL<br/>business data + job queue")]
    FS[("File storage<br/>screenshots / files")]
  end
  subgraph EXT["External services"]
    direction LR
    QWEN["Qwen-VL (Tongyi Qianwen)"]
    APNS["Apple Push Service"]
  end
  PWA -->|HTTPS JSON| CADDY --> R
  WX <-->|official AI channel| GW
  PWA -.->|download ICS| CAL
  R --> PG
  R --> FS
  GW --> PG
  J --> PG
  J -->|extract task| QWEN
  J -->|Web Push| APNS
```

### 2.2 Code: how the repository is composed

```mermaid
flowchart LR
  subgraph WEB["app/web (React PWA)"]
    PAGES["pages<br/>login · chat · tasks · calendar · settings"]
  end
  subgraph SERVER["app/server (Node + Fastify)"]
    ENTRY["entry points<br/>main-api.ts · main-worker.ts"]
    subgraph IN["Entry modules"]
      identity["identity<br/>invite · login · UserScope"]
      channels["channels<br/>App / WeChat adapters"]
    end
    subgraph CORE["Core flow modules"]
      inbox["inbox<br/>receive · dedup · conversation"]
      understanding["understanding<br/>extract → proposal"]
      tasks["tasks<br/>confirm · list · calendar"]
      reminders["reminders<br/>schedule · ICS · Push"]
      followup["followup<br/>did you finish · archive"]
    end
    subgraph SUP["Supporting modules"]
      privacy["privacy<br/>deletion"]
      pilot["pilot<br/>metrics"]
    end
    PLATFORM["platform/<br/>config · db · logger (redacting)<br/>auth · jobs · storage · llm"]
  end
  DOMAIN["packages/domain<br/>state machine · evidence levels · zod schemas<br/>(no IO)"]
  PAGES -->|HTTP JSON| ENTRY
  ENTRY --> identity
  ENTRY --> channels
  channels --> inbox --> understanding --> tasks --> reminders
  followup --> tasks
  followup --> channels
  tasks --> DOMAIN
  CORE --> PLATFORM
  SUP --> PLATFORM
  PAGES -.->|shared types| DOMAIN
```

Arrows mean "calls". Dependency rules: modules may use `platform` and `domain`; `domain` depends on nothing; modules call each other only through the other's `index.ts`; task state changes only via `tasks` → the `domain` state machine.

### 2.3 How one notice becomes a task

```mermaid
sequenceDiagram
  autonumber
  actor S as Student
  participant CH as channels (WeChat / App)
  participant IN as inbox
  participant UN as understanding
  participant Q as Qwen-VL
  participant TK as tasks + state machine
  participant RM as reminders / followup
  S->>CH: forwards "高数作业周五 23:59 交" (math homework due Fri 23:59)
  CH->>IN: InboundMessage (user_id from session / connection)
  IN->>IN: dedup → save (Captured)
  IN-->>UN: job (carries message_id only)
  UN->>Q: text / image
  Q-->>UN: JSON
  UN->>UN: validate → TaskProposal (Understood)
  UN->>CH: reply "Math homework, due Fri 23:59. Correct?"
  S->>CH: yes
  CH->>TK: confirm (actor = user)
  TK->>TK: state machine → Planned
  TK->>RM: schedule reminders
  RM-->>S: reminder before deadline (App / Push / phone calendar)
  RM-->>S: after deadline, asks once "Did you finish?"
  alt Student replies "done"
    S->>TK: actor = user → Completed (User-Confirmed)
  else No reply for 3 days
    RM->>TK: actor = system → Archived (Unverified)
  end
```

## 3. Modules

| Module | Responsibility | Requirements |
| --- | --- | --- |
| `identity` | Invite, registration, login, sessions; creates `UserScope` | F01, F12 |
| `inbox` | Receives messages from all channels, stores text and attachment references; dedups by content hash; records system replies to form one conversation | F02, F03, F06 |
| `understanding` | Calls the model to extract task type, deadline, place, requirements and per-field confidence from text / images; generates follow-up questions on low confidence; outputs a `TaskProposal` | F04 |
| `tasks` | Creates or updates tasks after a proposal is confirmed; list, calendar, edit, postpone, cancel; every change writes `task_events` | F05, F06 |
| `reminders` | **Native App phase, not built in Stage 1 (ADR 0016).** Computes and schedules reminder times; in-App reminders, Web Push; generates ICS calendar files (fixed UID per task) | F07, F08 |
| `followup` | Asks "Did you finish?" once after the deadline; handles the answer; auto-archives on expiry | F09 |
| `channels` | `ChannelAdapter` interface; `webapp` and `wechat` implementations; connect, disconnect, encrypted credential storage | F03, F10 |
| `privacy` | Deletes messages, tasks, connections and account data | F10, F11 |
| `pilot` | Records product events, computes pilot metrics | F12 |
| `system` | Health check and worker heartbeat; touches only system tables with no `user_id` (implemented in S0) | — |

**Module boundary rules:**

- Modules call each other only through services exported from the other's `index.ts`, never by reading the other's tables directly.
- Cross-module background work goes through the job queue; job payloads carry IDs only, never message text.
- External content (messages, screenshot text, model output) is always treated as data: validated with a zod schema before it can enter business logic.

## 4. Lifecycle and states

**Why a state machine (2026-11-03 discussion):** the state machine constrains the system and the model, not the student. It is normal for a student to finish something and never tap "done". Without a state machine, the system might "conveniently" mark a task complete when the deadline passes or a reminder is sent, and the model might change state based on one vague sentence (LIA's G3 failure was exactly "claimed success, no actual record"). With a state machine:

- State changes only as listed in the table below; any transition not listed is rejected;
- Every change records the actor (user / system); the model is not a valid actor;
- If the student does not respond, the task stays "unconfirmed" and is auto-archived as Unverified on expiry: it never pretends to be complete, and it stops nagging.

The PRD lifecycle spans three entities, not just the `tasks` table:

| Stage | Entity | Notes |
| --- | --- | --- |
| Captured | `messages` | The message is durably saved |
| Understood | `task_proposals` | Model extraction awaiting student confirmation; can be edited or rejected |
| Planned → … | `tasks` | Created only after the student confirms (PRD F05) |

**Task state machine** (`packages/domain`, pure functions):

| Current state | Event | Actor | Next state | Evidence level |
| --- | --- | --- | --- | --- |
| (none) | confirm proposal | user | Planned | — |
| Planned | edit / postpone | user | Planned (reminders recomputed) | — |
| Planned | student says "started" (optional) | user | In Progress | — |
| Planned / In Progress | deadline reached | system | Follow-up (one question sent) | — |
| Planned / In Progress / Follow-up | student says "done" | user | Completed | User-Confirmed |
| Follow-up | student says "didn't make it" | user | Failed | — |
| Follow-up | no response N days after asking (default 3, configurable) | system | Archived | Unverified |
| Any non-terminal state | cancel | user | Cancelled | — |

```mermaid
stateDiagram-v2
  [*] --> Planned: student confirms proposal
  Planned --> Planned: edit / postpone
  Planned --> InProgress: student says started (optional)
  Planned --> FollowUp: deadline reached (system)
  InProgress --> FollowUp: deadline reached (system)
  Planned --> Completed: student says done
  InProgress --> Completed: student says done
  FollowUp --> Completed: student says done
  FollowUp --> Failed: student says didn't make it
  FollowUp --> Archived: N days no response (system)
  Planned --> Cancelled: student cancels
  InProgress --> Cancelled: student cancels
  FollowUp --> Cancelled: student cancels
  Completed --> [*]
  Failed --> [*]
  Archived --> [*]
  Cancelled --> [*]
```

- Verified Success requires verifiable external evidence (for example a successful-submission screenshot); the first release only reserves the field and does not judge automatically.
- `Archived` is an addition to the Task Catalog lifecycle meaning "expired, unconfirmed"; it is not completion (see PRD F09).
- Terminal states (Completed / Failed / Cancelled / Archived) produce no more reminders; entering a terminal state cancels all pending reminders.
- The state machine rejects unlisted transitions; the model is not a valid actor.

## 5. Data model (main tables)

Every business table has a `user_id`, indexed.

| Table | Key fields |
| --- | --- |
| `users` | id, display_name, login_identifier (unique after normalization), identifier_kind (phone / email), identifier_verified_at (empty in the first release), password_hash (argon2id), created_at, deleted_at |
| `password_resets` | user_id, token_hash, expires_at, used_at (admin-generated, single-use) |
| `invites` | code_hash, created_by, used_by, expires_at |
| `sessions` | id_hash, user_id, expires_at |
| `channel_connections` | user_id, channel (`wechat`), status, credential_ciphertext, external_account_ref, connected_at, disconnected_at |
| `messages` | user_id, seq (insertion order), direction (in / out), channel, external_message_id, content_hash (normalized text plus file hashes), text, status (inbound: received / processing / processed / limited / failed), context_message_id (inbound answer to a question), proposal_id (outbound reply that presents a proposal), created_at |
| `attachments` | user_id, message_id, kind (image / pdf), mime, size, name (display only), pages, storage_key (random UUID), sha256 (of the original bytes, for dedup), position ([ADR 0017](../decisions/0017-s3-upload-file-types.md)) |
| `task_proposals` | user_id, message_id (unique), extracted (JSON), field_confidence (JSON), needs_info, question, status (pending / accepted / edited / rejected / duplicate / superseded), target_task_id (when updating an existing task), task_id (created or updated on confirmation), decided_at |
| `tasks` | user_id, type (submit / attend / collect), title, due_at, location, requirements, state, evidence_level, source_message_id, dedupe_key, open (generated: set while the state is non-terminal), created_at, updated_at. A unique index on (user_id, dedupe_key, open) allows only one open task per key |
| `task_events` | user_id, task_id, actor (user / system), event, from_state, to_state, at |
| `reminders` | Native App phase (ADR 0016). user_id, task_id, fire_at, kind (app / push), status (scheduled / sent / cancelled) |
| `push_subscriptions` | Native App phase (ADR 0016). user_id, endpoint, keys |
| `pilot_events` | user_id, event, at (no message text) |
| `llm_usage` | user_id, message_id, model, status (started / ok / error), input_tokens, output_tokens, images, estimated_cost_fen, at (no message text; see §15). One row per model call; a message counts once against the caps |

**Dedup (F06):**

- Message level: when the same user sends the same `content_hash` again within a time window, reuse the existing message and proposal instead of creating new ones.
- Task level: when an extraction matches the `dedupe_key` (type + normalized title + due date) of one of that user's open tasks, the proposal is marked "update existing task" rather than "create new".

**Isolation (F01):** two lines of defense, both from S1 ([ADR 0015](../decisions/0015-database-row-level-security.md)):

1. Application layer: every user-data repo function takes a `UserScope`.
2. Database layer: PostgreSQL Row-Level Security on every user-data table. Each user-scoped transaction runs `SET LOCAL app.user_id` from the `UserScope`; the policy allows only that user's rows, and with no setting no rows match.

Database roles: `pa_app` (RLS enforced, used for all user-scoped access), `pa_system` (bypasses RLS, used only by an allowlist of cross-user or pre-login paths: login lookups, admin CLI, reminder / follow-up schedulers, the global budget breaker, pilot metrics), and a table-owner role used only by migrations. `platform/db` exposes the two runtime handles; the module boundary check fails if `pa_system` is used outside the allowlist.

## 6. Channel adapters and WeChat

```ts
interface ChannelAdapter {
  channel: 'webapp' | 'wechat';
  startConnect(scope: UserScope): Promise<ConnectChallenge>; // e.g. a QR code
  disconnect(scope: UserScope, connectionId: string): Promise<void>;
  reply(target: ReplyTarget, text: string): Promise<ReplyResult>;
}
// Inbound: the adapter converts its own format to InboundMessage and hands it to inbox.receive()
```

- `webapp` adapter: direct sending inside the App; `api` calls `inbox.receive()`.
- **Built 2026-11-11 ([ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md)):** one connection per student, in `modules/channels`; text and images only; tested against a scripted WeChat, not yet with a real account ([S6 record](../delivery/stage1-s6.md)). The two options below are kept as the design history.
- `wechat` adapter: WeChat's official personal AI channel. The connection mechanism is not yet validated in this project (ADR 0010). Two possibilities both fit this interface:
  - **One connection per student (like a login session):** run a connection manager in `worker` that keeps a receive loop for each `channel_connections` row, reconnects on drop, and marks the connection as needing a new QR scan when it expires.
  - **One bot identity, messages carry the sender:** expose a webhook route in `api`.
- Either way, the other modules only see `InboundMessage` and are unaffected.
- Real WeChat behavior is tested with real accounts during the MVP build (S6), recording which message types arrive (PDF, merged chat history, mini-program cards) in the S6 delivery record; [RM01](../experiments/RM01-reminders-and-channels.md) part B was not run separately. No separate prototype outside the system.
- Credentials are stored only as ciphertext in `channel_connections`; decryption happens only inside the adapter; they never enter the model, logs or job payloads.
- WeChat is used only for receiving and immediate replies; reminders do not depend on WeChat push (ADR 0010, 0011).

## 7. Understanding

- Input: message text, images (passed to the model as base64 after downscaling), PDF text (text layer) or, for scanned PDFs, up to 4 page images, message arrival time, user time zone (default Asia/Shanghai). Supported uploads: JPEG / PNG / WebP and PDF up to 5 pages; everything else is rejected at upload ([ADR 0017](../decisions/0017-s3-upload-file-types.md)).
- Call: `platform/llm` is an OpenAI-compatible Chat Completions client (DashScope / Qwen by default) with JSON output. Messages with images or scanned-PDF pages use the vision model (`MODEL_VISION_NAME`), everything else the text model (`MODEL_NAME`). The output is validated with zod; the call is retried once if the reply is not valid, and if it still fails the reply is "I couldn't understand this, please add detail" and the message can be reprocessed.
- Limits: before each call `platform/usage` reserves a slot under the student's daily / weekly cap (serialized per student) and the global monthly budget is checked; usage is recorded after the call (F13, §15). Retries and later calls for the same message do not count again.
- Follow-up question: when confidence on type, title or deadline is low, the proposal carries one question; the student's next message (within 24 h) is understood together with the earlier notice and replaces that proposal.
- Rules: relative times ("next Friday") are resolved against the message arrival time; missing fields stay empty, never invented; if any key field's confidence is below the threshold, generate a follow-up question instead of guessing.
- Evaluation: `app/server/eval/` holds synthetic notice samples (assignments, schedule changes, parcels; text and screenshots), and a script measures extraction accuracy for deadline / place as the baseline for the pilot's "extraction error rate". Samples are synthetic only.

## 8. Reminders and follow-up

**Stage 1 builds only the dashboard and follow-up below; the reminder bullets (scheduling of reminders, in-App reminders, Web Push, ICS) are native App phase ([ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md)). The durable job queue is still needed in Stage 1 for follow-up and auto-archive (F09).**

- Dashboard (Stage 1, F14): the App's home page lists the student's open tasks as overdue, due today and upcoming, plus pending "Did you finish?" questions. It is a read view over `tasks` and `task_proposals`; no new table.
- Scheduling: a durable PostgreSQL-backed job queue; the `reminders` table is the source of truth and the queue only wakes up at the due time; nothing is lost or double-sent across restarts (status is checked before sending).
- In-App reminders: shown in the task list and conversation.
- Web Push: iPhone home-screen Web App as the second channel (validated by RM01 C).
- ICS: one calendar file per task with `UID` fixed to the task ID and a VALARM; after a deadline change the student is prompted to add it again (RM01 A validates whether the same UID updates or duplicates).
- Follow-up: after the deadline, ask "Did you finish?" once through the most recently used channel. WeChat cannot send proactively, so on WeChat the question is attached the next time the student messages; in the App it appears in the task and the conversation.

## 9. Directory structure

```text
package.json                 # pnpm workspace root
pnpm-workspace.yaml          # app/web, app/server, packages/* (excludes app/chat)
tsconfig.base.json
app/
  chat/                      # C01 historical asset, untouched, not in the workspace
  web/                       # React + Vite PWA
    src/pages/               # AuthPage, ResetPage, DashboardPage (待办), CalendarPage, ChatPage, TaskRow, TaskForm
    src/api/                 # type-safe client for the server (auth, tasks, health)
  server/
    src/
      main-api.ts            # api process entry
      main-worker.ts         # worker process entry
      services.ts            # composition root shared by api, worker and tests
      app.ts                 # Fastify app and route registration
      platform/              # config, db (pa_app handle, withUserScope), db-system (pa_system handle),
                             # logger (redacting), jobs, llm, llm-budget, usage, storage, media, scope
      modules/
        identity/ inbox/ understanding/ tasks/ system/      # built (S0-S4)
        followup/ channels/ privacy/ pilot/                 # planned (S5-S7)
        reminders/                                          # native App phase (ADR 0016)
          index.ts           # public service (the only entry point)
          routes.ts          # HTTP routes (if any)
          jobs.ts            # background jobs (if any)
          repo.ts            # data access; first parameter is UserScope
          *.test.ts
      scripts/               # migrate, admin CLI (invite, reset, usage), module boundary check
    db/migrations/
    eval/                    # extraction evaluation: samples.json, generator, score.ts, run-eval.ts (synthetic samples only)
    test/                    # integration tests, fake model, fixtures
    test/isolation/          # two-user isolation harness and tests (RLS discovered from the schema)
packages/
  domain/                    # state machine, evidence levels, task / proposal / attachment / dashboard rules and API schemas (zod); no IO
deploy/
  compose.yaml               # postgres, migrate, api, worker, shared uploads volume (Caddy added in S7)
  Dockerfile
```

## 10. Tests and checks

| Layer | Content |
| --- | --- |
| `domain` unit tests | All legal / illegal state transitions; terminal states stop reminders; the model cannot be an actor |
| Isolation tests | Two users; every HTTP route and service is checked to prevent reading or writing the other's messages, tasks, reminders and connections (F01) |
| Dedup tests | The same notice arriving repeatedly produces one task (F06) |
| Follow-up job tests | After a worker restart no follow-up or auto-archive is lost or repeated; nothing is asked after completion / cancellation (F09). Reminder tests (F07) move to the native App phase |
| Extraction evaluation | `pnpm eval` records accuracy per input kind (text, screenshot, text PDF, scanned PDF) on synthetic samples; a quality baseline, not a CI gate. Needs a model key; `--dry` only builds the inputs |
| Model access in tests | A scripted fake model replaces the network; the HTTP client has its own tests against a recording `fetch` |
| End-to-end | Playwright: login → send notice → confirm → task appears on the dashboard |
| Log check | Tests scan log output to confirm no message text, credentials or pickup-code-like text |

## 11. Deployment

- One cloud host, Docker Compose: PostgreSQL, `api`, `worker`, Caddy (HTTPS).
- File storage: `platform/storage` abstraction; local disk in development, private object storage or an encrypted volume in deployment. With local disk, the `api` (writes) and the `worker` (reads) must share the same volume (`uploads` in Compose). Files are not encrypted at rest yet.
- Three database URLs: the table owner (migrations and the job queue), `pa_app` (all user-scoped access) and `pa_system` (allowlisted paths only), see §5 and ADR 0015. Native image / PDF libraries (`sharp`, `@napi-rs/canvas`) must be checked inside the deployment image.
- The model key lives only in `server` environment variables and never reaches the frontend.
- **Region to be decided:** a mainland-China host needs ICP filing for the domain, which affects pilot timing; a Hong Kong host needs no filing but access quality from mainland China must be measured. Decide before S7 deployment (PRD open question 3).

## 12. Build order (walking skeleton)

Each step is runnable, testable and demoable; get the thinnest complete path working first, then fill in item by item.

This table defines content. The status and the **current order** of each step are tracked in the [implementation plan · N04 build steps](../delivery/implementation-plan.md#n04-build-steps-s). Since 2026-11-04 the order is N09 (real-model happy path), S7a (cloud deployment, the first half of S7), S5, S6, then S7b (deletion, privacy notice, pilot metrics).

| Step | Content | Requirements |
| --- | --- | --- |
| S0 | Scaffold: workspace, TypeScript, lint, tests, compose, migration, CI checks | — |
| S1 | Invite registration, login, sessions, `UserScope`; PostgreSQL RLS and database roles; isolation test framework | F01, F12 (invite) |
| S2 | App sends text → model extraction → proposal → confirm → task list; usage metering and limits | F02, F04, F05, F06, F13 |
| S3 | Image and PDF upload (max 5 pages; other types rejected, ADR 0017); vision extraction; extraction evaluation script | F02, F04, F11 |
| S4 | Dashboard (overdue / today / upcoming, pending follow-ups); calendar view. No reminders (ADR 0016) | F06, F14 |
| S5 | Follow-up question, answer handling, auto-archive | F09 |
| S6 | WeChat adapter: QR connect, inbound, reply, disconnect (tested with real accounts; record which message types arrive) | F03, F10 |
| S7 | Deletion, privacy notice, pilot metrics; cloud deployment | F10, F11, F12 |

## 13. Open items

1. ~~Login method~~: decided, see [ADR 0013](../decisions/0013-pilot-invite-and-login.md) (invite-only; phone or email + password; no verification codes).
2. Whether a WeChat reply can directly complete confirmation (PRD open question 1): the architecture supports both (confirmation is a user event that can come from any channel). Built default: confirm in the App ([ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md) point 6); the owner's answer is still open.
3. Deployment region and compliance entity: decide before S7a (deployment was pulled forward on 2026-11-04).
4. ~~PostgreSQL RLS in the first release~~: decided 2026-11-04, enabled from S1, see [ADR 0015](../decisions/0015-database-row-level-security.md).
5. Free-text replies in S5 ("done", "didn't make it"): the model is not an actor. Proposed: the model may classify the reply as data, and only the student's button (or an explicit confirmation) moves the task. Decide before S5.
6. Follow-up clock: when "Did you finish?" was asked is needed for auto-archive. Proposed: read it from the `deadline_reached` row in `task_events`; add a column only if that proves awkward. Decide before S5.
7. How the web app is served in deployment (the proxy serves `app/web/dist` and forwards `/api`), backups and encryption at rest for the database and uploads: decide in S7a.
8. ~~WeChat connection credentials: where the encryption key lives~~: decided, `CHANNEL_CREDENTIAL_KEY` in the deployment environment ([ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md) point 5). Rotation is still open.

## 14. Evolution toward a Muse-style personal agent

This architecture leaves extension points for later stages; what follows is a direction, not an accepted plan.

```mermaid
flowchart LR
  S1["Stage 1 (now)<br/>notice → task → remind → follow up<br/>Web + WeChat"]
  S2["Stage 2<br/>+ memory module: long-term preferences, timetable, usual places<br/>+ iPhone native App (same API)"]
  S3["Stage 3<br/>+ agent module: model calls tools<br/>handle Book / Pay etc. (confirmation + action grant)"]
  S4["Stage 4 (Tier 2 / 3)<br/>+ per-user isolated execution environment<br/>separate runtime service, scheduled by worker"]
  S1 --> S2 --> S3 --> S4
```

| Future capability | Where it fits | Preconditions to keep |
| --- | --- | --- |
| Long-term memory | New `memory` module; same PostgreSQL (pgvector possible) | All memory reads and writes also carry `UserScope` and are deletable |
| Native App (iPhone / Android) | Just a new frontend calling the same HTTP JSON API | `api` stays a pure JSON API with no server-side rendering; schemas come from `domain` |
| New task types (Pay, Book, Travel …) | `domain` adds types and state rules; `understanding` adds extraction schemas | The state machine remains the only way to write state |
| Acting on external systems | New `agent` module: tool registry, model loop | Reuse L01 rules: persist the grant before acting, require user confirmation, never auto-replay unknown outcomes |
| Per-user isolated execution environment | Separate runtime service (see M0/M1, VM01, Hermes), scheduled by `worker` via jobs | The execution zone holds no model key or other users' data (approach verified in M0/M1) |
| More channels | New `ChannelAdapter` implementations | Channel content is always treated as data |
| Larger scale | Split `worker` or the WeChat gateway into separate services; scale `api` horizontally | Modules interact only via services / jobs |

## 15. Cost model and usage limits

Added 2026-11-04; token and price rows revised the same day with N09 measurements. Status: **estimate**, not fully measured; the decision on limits is [ADR 0014](../decisions/0014-model-usage-limits.md) and external price facts are in the [research note](../research/personal-agent-scale-and-cost.md).

### 15.1 Formula

```text
monthly cost = fixed cost (people, servers, compliance)
             + registered users × storage per user
             + daily actives × 30 × cost per active user per day

cost per active user per day = tokens per day × price per token
                             + runtime hours per day × runtime price   (0 in Stage 1: no per-user VM)
```

The variables are scale (registered users, daily-active share) and per-user consumption (tokens per day, runtime hours). Task type decides consumption; architecture is how that consumption is served. Stage 1 extracts notices and runs no agent loop, so only the token term matters.

### 15.2 Assumptions

| Variable | Value | Basis |
| --- | --- | --- |
| Tokens per message | Measured in N09: about 650 total for text, about 1,200 for one screenshot, about 2,500 for a 2-page scanned PDF (output roughly 130 of each, estimated); +50% for follow-ups and replies | N09 result files; confirm the input / output split with `llm_usage` |
| Price | ¥1.1–2.2 per million input, ¥4.3–8.6 per million output (DeepSeek Flash's own list, off-peak to peak, at ¥7.2 per US$); the Bailian price and the vision-model price are not yet seen | [Model pricing note](../research/model-pricing-2026-11-04.md) |
| Cost per message | ¥0.001–0.006 (text about ¥0.001–0.002, screenshot about ¥0.002–0.003, 2-page scanned PDF about ¥0.003–0.006); at the old high-end guess up to ¥0.017 | Derived |
| Messages per active student per day | 3 | Guess; the most important number to measure in the pilot |
| Daily-active share | 50% of registered (pilot) | Guess; Muse reports ~25% |
| Model cost per registered user per month | ~¥0.1–0.2 | Derived (45 messages a month, 80% text, +50% allowance) |

### 15.3 Estimate by scale

| | 100 users | 1,000 users | 10,000 users |
| --- | --- | --- | --- |
| Model calls | ¥10–30 | ¥100–300 | ¥1,000–3,000 |
| Servers | one 2 vCPU / 4 GB host, ¥100–250 | one 4 vCPU / 8 GB host, ¥300–600 | managed PostgreSQL (HA) + 2 app hosts + load balancer, ¥1,500–2,500 |
| Storage, backups, bandwidth, monitoring | ~¥20–50 | ~¥50–150 | ~¥500–1,000 |
| **Technical total per month** | **~¥130–330** | **~¥450–1,050** | **~¥3,000–6,500** |
| People | the owner | the owner + part-time support | 2–3 people, ~¥100,000–150,000 |

People dominate at every one of these scales. The architecture in §11 serves 1,000 users unchanged; 10,000 needs the database moved to a managed service and a second app host, not a rewrite. Compliance cost (generative-AI app registration, possibly a security assessment) is open; see PRD open question 3.

### 15.4 Usage limits (F13)

- **Metering:** every call through `platform/llm` writes an `llm_usage` row under the caller's `UserScope`: model, input / output tokens, images, estimated cost in fen. No message text.
- **Per-user caps:** 15 model-processed messages per day (reset 00:00 Asia/Shanghai), 50 per week (reset Monday 00:00). Checked before the call; answers to follow-up questions count.
- **Per-call limits:** at most 4 images per message, images downscaled before upload, text truncated, output tokens capped, at most one retry.
- **Global breaker:** sum of `estimated_cost_fen` for the month; at the configured budget (¥3,000 for the pilot) new model calls stop for everyone and the owner is alerted.
- **When capped:** the message is saved with status "not processed (limit)"; the reply states the limit and reset time; the student can add the task by hand or reprocess the message after the reset. Dashboard, task list and follow-up (and, in the native App phase, reminders) do not call the model and are unaffected.
- **Worst case with these values:** about ¥0.5–1.3 per user per month at DeepSeek's price (¥1.2–3.6 at the old high-end guess, if every message were a scanned PDF); a 30-student pilot is then about ¥15–40 (up to ¥110 at the old guess) per month in model cost.

All limit values are configuration, revisited with pilot data (ADR 0014).