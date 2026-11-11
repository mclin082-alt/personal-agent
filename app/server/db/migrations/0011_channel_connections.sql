CREATE TABLE "channel_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"status" text NOT NULL,
	"credential_ciphertext" text,
	"external_account_ref" text NOT NULL,
	"external_user_ref" text NOT NULL,
	"sync_cursor" text,
	"reply_context_ciphertext" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_inbound_at" timestamp with time zone,
	"disconnected_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "external_message_id" text;--> statement-breakpoint
ALTER TABLE "channel_connections" ADD CONSTRAINT "channel_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "channel_connections_user_idx" ON "channel_connections" USING btree ("user_id","connected_at");--> statement-breakpoint
CREATE UNIQUE INDEX "channel_connections_active_idx" ON "channel_connections" USING btree ("user_id","channel") WHERE "channel_connections"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "messages_user_external_idx" ON "messages" USING btree ("user_id","channel","external_message_id");--> statement-breakpoint
-- RLS and grants for channel connections (ADR 0015, ADR 0031). Hand-written below this line.
ALTER TABLE channel_connections ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE channel_connections FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY channel_connections_owner ON channel_connections TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
-- No DELETE: a disconnect clears the credential and keeps the row as the record of it.
GRANT SELECT, INSERT, UPDATE ON channel_connections TO pa_app;--> statement-breakpoint
-- pa_system only lists live connections for the worker's receive loops; it never writes.
GRANT SELECT ON channel_connections TO pa_system;
