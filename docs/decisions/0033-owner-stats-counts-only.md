# ADR 0033 · Owner stats: one admin command, counts only, plus an outside crash alert

> Language: English.

Date: 2026-11-11. Status: **Accepted** (owner asked for owner data and said "可以做", 2026-11-11; built the same day).
Related: [ADR 0015](0015-database-row-level-security.md) (pa_system allowlist), [ADR 0014](0014-model-usage-limits.md) (usage report, budget breaker), [ADR 0032](0032-account-deletion-and-launch-safety-values.md) (column-level grants), backlog B14 and B16 in the [implementation plan](../delivery/implementation-plan.md#backlog-from-feedback).

## Decision

**中文摘要：** 你现在可以在服务器上运行 `pnpm admin stats`，一屏看到：系统是否正常、本月花费、注册（每天、每个注册码）、多少人在用、从消息到完成任务的每一步、失败次数、每个账号的活跃情况。只有数字，看不到学生写的内容，数据库层面就禁止了。系统崩了要靠外部监控提醒你（B16，你自己花约 10 分钟设置）。你要做：更新服务器后，每天早晚各运行一次；设置外部监控。

1. **One command: `pnpm admin stats`.** Shows in one screen: worker heartbeat; month and today cost against the budget, today's tokens; failures in the last 7 days; sign-ups today, in the last 7 days and per day; uses per sign-up code; accounts that sent a message today and in the last 7 days; the path message → task card → confirmed → task → completed for the last 7 days; one row per account (joined, last message, messages in 7 days, open and completed tasks). Lines that need attention start with `!!`.
2. **Counts only, enforced by the database.** Migration 0013 grants `pa_system` `SELECT` on id, owner, kind, status and time columns of `messages`, `task_proposals`, `tasks` and `agent_runs`, and on no text column. A test checks that `pa_system` gets "permission denied" for message text, task titles and proposal fields.
3. **No web admin page yet.** It would need its own login and would be reachable from the internet. At pilot scale (up to about 100 accounts) a command over SSH is enough. Revisit when the owner checks stats daily from a phone or more people need them.
4. **Crashes are caught from outside the server.** An uptime monitor checks `https://<host>/api/healthz` every 5 minutes for `"status":"ok"` and alerts the owner's phone. The health page reports `degraded` when the database is down or the worker heartbeat is older than 3 minutes. A check on the server itself cannot report the server being down. The owner sets it up ([runbook](../delivery/stage1-s7a.md#daily-check-and-crash-alert-added-2026-11-11)).

## Context

The first 小红书 post went live on 2026-11-11. The owner asked whether they should have owner data, such as sign-ups, what users do and token cost, and how they would know if the system crashed. Cost per account (`pnpm admin usage`) and uses per sign-up code already existed. Sign-ups over time, activity, the path to a finished task and failures did not. Nothing outside the server watched it, and the budget alert was only a log line.

## Alternatives

- **Event table (`pilot_events`) with page views.** It would show who opens the dashboard without sending anything. It needs new writes in the web app and a decision on each metric. It stays in S7b "pilot metrics"; this command uses only what the tables already record.
- **Read message text to understand users.** Rejected. The data notice does not say the owner reads content. Who the users are is asked directly instead (backlog B15).
- **Grant `pa_system` full `SELECT` on the tables.** Simpler, but then a typo in an admin query could print student text. Rejected.

## Consequences

- Page opens without a message are not counted. A student who only checks the dashboard looks inactive.
- "Completed in 7 days" uses the task's last update time, so a task completed earlier and edited this week is counted again. Good enough for a daily look.
- The per-account rows show the login (phone or email), as `pnpm admin usage` already does. The owner needs it for reset cards and deletion.
