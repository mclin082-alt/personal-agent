CREATE TABLE "memory_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"file" text NOT NULL,
	"kind" text NOT NULL,
	"line" text,
	"old" text,
	"source" text NOT NULL,
	"note" text
);
--> statement-breakpoint
ALTER TABLE "memory_log" ADD CONSTRAINT "memory_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memory_log_user_at_idx" ON "memory_log" USING btree ("user_id","at");--> statement-breakpoint
-- RLS and grants for memory_log (ADR 0015, ADR 0046). Hand-written below this line.
ALTER TABLE memory_log ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memory_log FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memory_log_owner ON memory_log TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_log TO pa_app;
