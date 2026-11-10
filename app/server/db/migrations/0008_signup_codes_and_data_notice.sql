ALTER TABLE "invites" ADD COLUMN "max_uses" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "use_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "data_notice_version" text;--> statement-breakpoint
-- ADR 0029: invites used before this migration count as one use.
UPDATE "invites" SET "use_count" = 1 WHERE "used_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_max_uses_check" CHECK ("invites"."max_uses" >= 1);--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_use_count_check" CHECK ("invites"."use_count" >= 0 and "invites"."use_count" <= "invites"."max_uses");