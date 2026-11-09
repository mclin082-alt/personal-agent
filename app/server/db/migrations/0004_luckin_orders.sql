CREATE TABLE "luckin_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"status" text NOT NULL,
	"request" jsonb NOT NULL,
	"preview" jsonb NOT NULL,
	"previewed_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"luckin_order_id" text,
	"pay_url" text,
	"pay_qr_url" text,
	"order_status_code" integer,
	"order_status_name" text,
	"failure" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "luckin_orders" ADD CONSTRAINT "luckin_orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "luckin_orders" ADD CONSTRAINT "luckin_orders_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "luckin_orders_message_idx" ON "luckin_orders" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "luckin_orders_user_idx" ON "luckin_orders" USING btree ("user_id","created_at");--> statement-breakpoint
-- RLS and grants for luckin_orders (ADR 0015). Hand-written below this line.
ALTER TABLE luckin_orders ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE luckin_orders FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY luckin_orders_owner ON luckin_orders TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON luckin_orders TO pa_app;
