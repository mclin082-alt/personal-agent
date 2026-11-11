-- Owner stats (`pnpm admin stats`, backlog B14, ADR 0033). Hand-written.
-- pa_system may count rows across students, but only through these columns: ids, owner, kind,
-- status and time. No text column (message text, task title, proposal fields) is granted, so the
-- admin CLI cannot read what students wrote even by mistake.
GRANT SELECT (user_id, direction, channel, status, created_at) ON messages TO pa_system;--> statement-breakpoint
GRANT SELECT (user_id, status, created_at) ON task_proposals TO pa_system;--> statement-breakpoint
GRANT SELECT (user_id, state, created_at, updated_at) ON tasks TO pa_system;--> statement-breakpoint
GRANT SELECT (user_id, status, created_at) ON agent_runs TO pa_system;
