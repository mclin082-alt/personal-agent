# Deployment

> Language: English.

中文摘要：一台香港云主机，用 Docker Compose 跑 PostgreSQL、`api`、`worker` 和 Caddy（HTTPS）。更新代码只需一条命令 `deploy/update.sh`，失败会自动回滚。每晚备份，外部监控每 5 分钟检查一次健康页。

**Status:** on the host since 2026-11-06; one-command update since 2026-11-12. Decision: [ADR 0021](../../decisions/0021-pilot-host-self-managed-hong-kong-vm.md). Owner's command cheat sheet: [stage1-s7a.md](../../delivery/stage1-s7a.md).

## What it is

| Service | Job |
| --- | --- |
| `postgres` | PostgreSQL 16; data and job queue |
| `migrate` | Runs migrations, then exits |
| `api` | HTTP API (port 3000 inside) |
| `worker` | Background jobs, WeChat loops |
| `proxy` | Caddy: HTTPS, serves the built web app, forwards `/api/*` |
| volumes | `pgdata`, `uploads` (shared by `api` and `worker`), `webdist` |

Host: a self-managed Alibaba Cloud VM in Hong Kong (no 备案 filing needed). Address: an `sslip.io` name, set in `SITE_ADDRESS`.

## How it works

- **Update:** the agent builds a package (`pnpm pack:host`) and sends it; the owner runs `deploy/update.sh` on the host. It backs up, unpacks beside the live folder, checks settings (asks only for missing ones, secrets typed hidden), swaps, builds, restarts and verifies, and rolls back on failure. Messages are in Chinese.
- **Version (2026-11-16):** `deploy/VERSION` reads `$Format:%h %cs$`; `git archive` fills it with the commit and date, so every package has its own version (`aa3d886 2026-11-16`). `update.sh` prints old → new. The web build stamps it into the app and writes `/version.json` beside it (not cached by the service worker). An open app compares the two on open and when it comes back to the front (at most every 5 minutes); when they differ it shows 「有新版本 · 更新」, which loads the new service worker and reloads. Settings shows 「版本 2026-11-16 · aa3d886」 at the bottom. A local run shows `dev` and never checks.
- **Settings:** `deploy/.env` on the host only (model key, search key, VAPID keys, `CHANNEL_CREDENTIAL_KEY`, budget, user lists). Never in Git.
- **Three database URLs:** table owner (migrations, job queue), `pa_app`, `pa_system` ([data](data.md)).
- **Backup:** `deploy/backup.sh` nightly at 03:30: database dump and uploads to `~/backups`, 7 days kept. `deploy/restore-check.sh` restores into a scratch database as a drill.
- **Health:** `/api/healthz` says `ok`, or `degraded` when the database is down or the worker heartbeat is older than 3 minutes. An outside uptime monitor checks it every 5 minutes and alerts the owner's phone.

## Rules

- Releases every 2 to 3 days; only a bug that blocks a real user goes out alone.
- Before a package: `pnpm check`, the full owner test as a simulation, a screen check, the chat regression set with the real model.
- The Docker image carries the Chinese font for PDF export and the native image and PDF libraries.

## Where the code is

| Part | File |
| --- | --- |
| Services | `deploy/compose.yaml`, `deploy/Dockerfile`, `deploy/Caddyfile` |
| Update, backup, restore drill | `deploy/update.sh`, `deploy/backup.sh`, `deploy/restore-check.sh` |
| Package for the host | `scripts/pack-host/` |
| Version stamp, update check | `app/web/vite.config.ts`, `app/web/src/version.ts` |

## Open questions

- Deploying automatically from `main` (needs SSH from GitHub and a stored key).
- Access quality from mainland China is not measured.
