-- Guest trial (ADR 0038): a visitor can try a few messages before signing up. A guest is an
-- ordinary users row without login name, kind or password; sign-up fills in the same row, so
-- everything the guest sent stays. RLS: the users_owner policy and the grants of 0001 and 0012
-- already cover the new column (pa_app reads its own row; pa_system creates, upgrades, deletes).
ALTER TABLE "users" ALTER COLUMN "login_identifier" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "identifier_kind" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "guest_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_account_or_guest_check" CHECK (("users"."login_identifier" is null) = ("users"."password_hash" is null) and ("users"."login_identifier" is null) = ("users"."identifier_kind" is null) and ("users"."login_identifier" is not null or "users"."guest_since" is not null));