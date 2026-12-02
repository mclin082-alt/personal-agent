CREATE TABLE "proactive_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"trigger" text NOT NULL,
	"slot_key" text NOT NULL,
	"decision" text NOT NULL,
	"reason_code" text,
	"reason" text,
	"title" text,
	"body" text,
	"why_now" text,
	"message_id" uuid,
	"push_status" text,
	"opened_at" timestamp with time zone,
	"feedback" text,
	"feedback_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "proactive_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"off" boolean DEFAULT false NOT NULL,
	"paused_until" timestamp with time zone,
	"looks" text[] NOT NULL,
	"after_conversations" boolean DEFAULT true NOT NULL,
	"preferences" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "proactive_run_id" uuid;--> statement-breakpoint
ALTER TABLE "proactive_runs" ADD CONSTRAINT "proactive_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proactive_runs" ADD CONSTRAINT "proactive_runs_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proactive_settings" ADD CONSTRAINT "proactive_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "proactive_runs_user_slot_idx" ON "proactive_runs" USING btree ("user_id","slot_key");--> statement-breakpoint
CREATE INDEX "proactive_runs_user_created_idx" ON "proactive_runs" USING btree ("user_id","created_at");--> statement-breakpoint
-- RLS and grants for the proactive loop (ADR 0015, ADR 0041). Hand-written below this line.
ALTER TABLE proactive_settings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE proactive_settings FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY proactive_settings_owner ON proactive_settings TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON proactive_settings TO pa_app;--> statement-breakpoint
ALTER TABLE proactive_runs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE proactive_runs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY proactive_runs_owner ON proactive_runs TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
-- No DELETE: a run row is the record of a decision (deleting the account removes it).
GRANT SELECT, INSERT, UPDATE ON proactive_runs TO pa_app;
