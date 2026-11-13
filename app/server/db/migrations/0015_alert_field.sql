DROP INDEX "reminders_task_slot_anchor_idx";--> statement-breakpoint
ALTER TABLE "reminder_settings" ADD COLUMN "default_alert_minutes" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "reminders_task_slot_anchor_send_idx" ON "reminders" USING btree ("task_id","slot","anchor_at","send_at");--> statement-breakpoint
-- ADR 0035 round 2: the alert is an ordinary field of the item, always stored. Hand-written
-- backfill before the old columns go: each item gets the value round 1 would have used (its own
-- alert, else the student's event or deadline rule, else 10 / 120 min); muted items get null (off).
-- The student's single default starts from their event rule (round 1 default 10 min).
UPDATE "reminder_settings" SET "default_alert_minutes" = "event_minutes";--> statement-breakpoint
UPDATE "tasks" t SET "alert_minutes" = CASE
    WHEN t."alert_off" THEN NULL
    WHEN t."alert_minutes" IS NOT NULL THEN t."alert_minutes"
    WHEN t."start_at" IS NOT NULL THEN CASE WHEN s."user_id" IS NULL THEN 10 ELSE s."event_minutes" END
    ELSE CASE WHEN s."user_id" IS NULL THEN 120 ELSE s."deadline_minutes" END
  END
  FROM "tasks" t2 LEFT JOIN "reminder_settings" s ON s."user_id" = t2."user_id"
  WHERE t2."id" = t."id";--> statement-breakpoint
ALTER TABLE "reminder_settings" DROP COLUMN "event_minutes";--> statement-breakpoint
ALTER TABLE "reminder_settings" DROP COLUMN "deadline_minutes";--> statement-breakpoint
ALTER TABLE "reminder_settings" DROP COLUMN "deadline_eve";--> statement-breakpoint
ALTER TABLE "tasks" DROP COLUMN "alert_off";--> statement-breakpoint
-- The worker's scan now reads alert_minutes instead of alert_off (the drop removed that grant).
GRANT SELECT (alert_minutes) ON tasks TO pa_system;