# Data

> Language: English.

中文摘要：所有数据在一个 PostgreSQL 里。每张用户表都有 `user_id`，并由数据库的行级权限（RLS）保证一个学生只能读写自己的行。跨用户的少数路径（登录查找、提醒扫描、统计、删号）用另一个受限角色，只在白名单里用。

**Status:** on the host. Migrations 0000 to 0016 (0016 not on the host yet). Decision: [ADR 0015](../../decisions/0015-database-row-level-security.md).

## Tables

| Table | Holds |
| --- | --- |
| `users` | Login (phone or email), password hash (argon2id), accepted notice version, last reset card |
| `sessions`, `password_resets`, `invites` | Sessions; single-use reset links; personal and public sign-up codes (hashes only) |
| `messages` | Every message in and out: channel, text, status, content hash for dedup |
| `attachments` | Uploaded images and PDFs: kind, size, pages, random storage key, sha256 |
| `task_proposals` | Cards: extracted fields, confidence, question, status; unique per message and `seq` |
| `tasks` | Items ([items](../features/items.md)): type, title, `start_at`, `due_at`, place, notes, state, `alert_minutes`, goal, source message, dedup key |
| `task_events` | Every state change with its actor |
| `goals` | Goals and their plans |
| `memories` | Memory files: text body and data |
| `artifacts` | Documents |
| `agent_runs`, `agent_events` | Agent runs and their append-only log |
| `push_subscriptions` | A student's devices for Web Push |
| `reminder_settings` | The student's default alert |
| `reminders` | Each notification sent or tried; unique on item, slot and anchor (the claim) |
| `channel_connections` | WeChat logins, sealed |
| `luckin_orders` | Luckin previews and orders (LK01) |
| `llm_usage` | One row per model or search call: tokens, images, cost. No text; stays without the account when it is deleted |
| `system_heartbeats` | Worker heartbeat (no user data) |

The exact columns are in `app/server/src/db/schema.ts`.

## Isolation: two lines

1. **Application:** every user-data repository function takes a `UserScope` first.
2. **Database:** row-level security on every user table. A user-scoped transaction runs as `pa_app` and sets `app.user_id`; the policy shows only that user's rows; with no setting, no rows match.

| Role | Used for |
| --- | --- |
| `pa_app` | All user-scoped work; RLS enforced |
| `pa_system` | Allowlisted paths only: login lookup, admin commands, the notification scan, the budget breaker, owner stats, account deletion. Column grants only: ids, states, times; never a text column |
| table owner | Migrations and the job queue |

## Rules

- **Every new user table ships with its RLS policy in the same migration.** The isolation harness finds RLS tables from the schema and tests them with two students.
- Deleting a user cascades to every user table; `llm_usage` keeps its rows with `user_id` null.
- Uploads live on a shared volume (`uploads`), named by random keys; not encrypted at rest yet.
- Dedup: the same text again reuses the message and card; a card matching an open item becomes an update.

## Where the code is

| Part | File |
| --- | --- |
| Schema | `app/server/src/db/schema.ts` |
| Migrations | `app/server/db/migrations/` |
| `pa_app` and `pa_system` handles | `app/server/src/platform/db.ts`, `db-system.ts` |
| Isolation tests | `app/server/test/isolation/` |

## Open questions

- Encryption at rest for the database and uploads.
