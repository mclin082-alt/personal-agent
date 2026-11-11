# ADR 0032 · Account deletion by admin command, WeChat behind a user list, launch safety values

> Language: English.

Date: 2026-11-11. Status: **Accepted** (owner said "do" to the launch checklist, 2026-11-11; built the same day).
Related: [ADR 0029](0029-public-signup-code-with-cap.md) (data notice promises deletion), [ADR 0031](0031-wechat-channel-per-student-connection.md) (WeChat channel), [ADR 0014](0014-model-usage-limits.md) (budget breaker), [launch checklist](../delivery/daily/2026-11-11.md#launch-checklist-consolidated-in-the-evening-re-planned).

## Decision

**中文摘要：** 上线前补了三件事。① 有人要求删号时，你在服务器上运行 `pnpm admin delete-user <手机号或邮箱> --yes`，账号和全部数据（含上传的文件）一次删掉，只留下不带账号的用量费用记录。② 微信入口默认对所有人关闭；在 `deploy/.env` 的 `WECHAT_USER_IDS` 里填你自己的 user id 就只对你开放，填 `*` 才对所有人开放。③ 首批的月度模型预算上限从 ¥3,000 降到 ¥300，报告功能可以用 `DOCUMENTS_ENABLED=false` 关掉。你要做：按 runbook 更新服务器；想测微信就把自己的 id 填进去。

1. **Deletion is an admin command, not self-service yet.** `pnpm admin delete-user <login> --yes` deletes the `users` row in one transaction; every user table cascades from it (sessions, messages, attachments, tasks, proposals, events, goals, memories, documents, agent runs, Luckin orders, WeChat connections). Then the account's uploaded files are removed from disk. Without `--yes` it only says what it would do.
2. **Cost rows stay without the account.** `llm_usage.user_id` becomes null on delete (migration 0012) instead of cascading. Otherwise deleting an account would lower this month's spend and the budget breaker would allow more than the ceiling. The rows hold no text.
3. **Least privilege for the command.** `pa_system` gets `DELETE` on `users` and `SELECT (user_id, storage_key)` on `attachments`, nothing more. The cascade runs as the table owner, as foreign-key actions always do.
4. **WeChat needs a user list.** `WECHAT_USER_IDS`: empty = nobody (even with the key set), a list of user ids = only those, `*` = everyone. Students not on the list see "Coming soon". A connection of a student taken off the list is ended at the next poll.
5. **Deployment defaults for the first public batch:** monthly budget breaker ¥300 (`LLM_MONTHLY_BUDGET_FEN=30000`, was ¥3,000), model prices settable from `deploy/.env`, `DOCUMENTS_ENABLED` switchable from `deploy/.env`. The code default stays ¥3,000 (ADR 0014); only the deployment value changes.

## Context

The launch checklist found three gaps before the first 小红书 post: the data notice promises deletion on request but there was no tool; WeChat would have been open to every student as soon as its key was set, before any real-account test, while the notice does not mention WeChat and the channel's terms are unknown; and a ¥3,000 monthly ceiling is large for 100 strangers while 备案 (registration) is unverified.

## Alternatives

- **Soft delete (`users.deleted_at`).** The column exists, but it keeps the data, which is not what the notice promises. Rejected.
- **Cascade `llm_usage` too.** Simpler, but deleting a heavy user would reopen the budget. Rejected.
- **Run the command as the table owner role.** No grant needed, but the owner can do anything. Rejected for a narrow grant.
- **Leave WeChat off by not setting the key.** Works for strangers, but then the owner cannot test WeChat on the live host. The list allows both.

## Consequences

- Deleting is permanent and immediate; backups keep a copy until they expire (about a week), as the notice says.
- A pg-boss job already queued for a deleted account fails harmlessly (its message is gone).
- Self-service deletion in Settings is still S7b.
- With ¥300 reached, model calls stop for everyone until the owner raises the value; the alert is still one log line, so the owner checks `pnpm admin usage` daily.

## Evidence

`pnpm check` passes (2026-11-11): 196 server tests, 4 new (deletion removes every user-table row and the file, keeps the cost row with a null user, leaves the other student untouched, ends the deleted session; unknown or malformed login deletes nothing; WeChat list on and off). The command was run against a local database with the migration applied. **Not run on the pilot host.**
