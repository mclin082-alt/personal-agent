-- N17 calendar redesign (ADR 0039). New columns on existing user tables only: the RLS policies
-- messages_owner, tasks_owner and task_events_owner and the table-level grants of 0002 already
-- cover them (ADR 0015). The reminder worker's cross-user scan (0014) also reads the second
-- alert and the all-day flag, so pa_system gets those two columns, nothing else.
ALTER TABLE "messages" ADD COLUMN "items" jsonb;--> statement-breakpoint
ALTER TABLE "task_events" ADD COLUMN "source_message_id" uuid;--> statement-breakpoint
ALTER TABLE "task_events" ADD COLUMN "changes" jsonb;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "alert_minutes_2" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "all_day" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "repeat_rule" jsonb;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "series_id" uuid;--> statement-breakpoint
ALTER TABLE "task_events" ADD CONSTRAINT "task_events_source_message_id_messages_id_fk" FOREIGN KEY ("source_message_id") REFERENCES "public"."messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_events_source_message_idx" ON "task_events" USING btree ("source_message_id");--> statement-breakpoint
GRANT SELECT (alert_minutes_2, all_day) ON tasks TO pa_system;
