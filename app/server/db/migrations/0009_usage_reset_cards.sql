ALTER TABLE "users" ADD COLUMN "usage_reset_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "usage_resets_granted" integer DEFAULT 0 NOT NULL;