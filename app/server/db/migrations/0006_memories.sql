CREATE TABLE "memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "luckin_orders" ADD COLUMN "remembered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "memories_user_name_idx" ON "memories" USING btree ("user_id","name");--> statement-breakpoint
-- RLS and grants for memories (ADR 0015). Hand-written below this line.
ALTER TABLE memories ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memories FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memories_owner ON memories TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memories TO pa_app;
