ALTER TABLE "llm_usage" DROP CONSTRAINT "llm_usage_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "llm_usage" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "llm_usage" ADD CONSTRAINT "llm_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Account deletion by the admin CLI (ADR 0032). Hand-written below this line.
-- pa_system deletes the users row; every user table cascades from it (foreign-key actions run as
-- the table owner and are not subject to RLS). llm_usage rows keep their cost with user_id null.
GRANT DELETE ON users TO pa_system;--> statement-breakpoint
-- The CLI needs the storage keys of the account's files to remove them from disk; nothing else.
GRANT SELECT (user_id, storage_key) ON attachments TO pa_system;
