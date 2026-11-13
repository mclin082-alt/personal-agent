CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sent_at" timestamp with time zone,
	"disabled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "reminder_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"event_minutes" integer,
	"deadline_minutes" integer,
	"deadline_eve" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"slot" text NOT NULL,
	"anchor_at" timestamp with time zone NOT NULL,
	"send_at" timestamp with time zone NOT NULL,
	"state" text NOT NULL,
	"sent_at" timestamp with time zone,
	"push_status" integer,
	"opened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "alert_minutes" integer;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "alert_off" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_settings" ADD CONSTRAINT "reminder_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_user_endpoint_idx" ON "push_subscriptions" USING btree ("user_id","endpoint");--> statement-breakpoint
CREATE UNIQUE INDEX "reminders_task_slot_anchor_idx" ON "reminders" USING btree ("task_id","slot","anchor_at");--> statement-breakpoint
CREATE INDEX "reminders_user_created_idx" ON "reminders" USING btree ("user_id","created_at");--> statement-breakpoint
-- RLS and grants for reminders (ADR 0015, ADR 0035). Hand-written below this line.
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY push_subscriptions_owner ON push_subscriptions TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON push_subscriptions TO pa_app;--> statement-breakpoint
ALTER TABLE reminder_settings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE reminder_settings FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY reminder_settings_owner ON reminder_settings TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON reminder_settings TO pa_app;--> statement-breakpoint
ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE reminders FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY reminders_owner ON reminders TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
-- No DELETE: a reminder row is the record that it was sent.
GRANT SELECT, INSERT, UPDATE ON reminders TO pa_app;--> statement-breakpoint
-- pa_system: the worker's once-a-minute scan finds which open tasks of which students may be due,
-- through ids, state and time columns only (never the title), and which students have a device.
-- The send itself runs under the owner's scope. Stats count reminders by state and time.
GRANT SELECT (id, user_id, state, start_at, due_at, alert_off) ON tasks TO pa_system;--> statement-breakpoint
GRANT SELECT (user_id, disabled_at) ON push_subscriptions TO pa_system;--> statement-breakpoint
GRANT SELECT (user_id, task_id, state, created_at, opened_at) ON reminders TO pa_system;
