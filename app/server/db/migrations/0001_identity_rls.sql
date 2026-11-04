CREATE TABLE "invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_by" uuid,
	"used_at" timestamp with time zone,
	CONSTRAINT "invites_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "password_resets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "password_resets_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text,
	"login_identifier" text NOT NULL,
	"identifier_kind" text NOT NULL,
	"identifier_verified_at" timestamp with time zone,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_login_identifier_unique" UNIQUE("login_identifier"),
	CONSTRAINT "users_identifier_kind_check" CHECK ("users"."identifier_kind" in ('phone', 'email'))
);
--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_used_by_users_id_fk" FOREIGN KEY ("used_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "password_resets_user_id_idx" ON "password_resets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- Database roles and Row-Level Security (ADR 0015). Hand-written below this line.
-- pa_app: all user-scoped access; RLS always applies (not owner, NOBYPASSRLS).
-- pa_system: allowlisted cross-user / pre-login paths only (BYPASSRLS).
-- Both are created NOLOGIN here; `pnpm db:migrate` grants LOGIN and sets passwords
-- from APP_DATABASE_URL / SYSTEM_DATABASE_URL, so no password is stored in Git.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pa_app') THEN
    CREATE ROLE pa_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pa_system') THEN
    CREATE ROLE pa_system NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS;
  END IF;
END
$$;--> statement-breakpoint
-- The current user of a pa_app transaction, set with SET LOCAL app.user_id from UserScope.
-- After a transaction ends on a pooled connection the setting reads as '' rather than NULL,
-- so nullif keeps "no scope" equal to NULL, which matches no rows.
CREATE FUNCTION app_current_user_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO pa_app, pa_system;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_user_id() TO pa_app, pa_system;--> statement-breakpoint
-- System table: no user data, no RLS.
GRANT SELECT, INSERT, UPDATE ON system_heartbeats TO pa_app, pa_system;--> statement-breakpoint
-- users: created only through registration (pa_system); a student may read and rename themself.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE users FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY users_owner ON users TO pa_app
  USING (id = app_current_user_id()) WITH CHECK (id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, UPDATE (display_name) ON users TO pa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON users TO pa_system;--> statement-breakpoint
-- sessions
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE sessions FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY sessions_owner ON sessions TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions TO pa_app;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON sessions TO pa_system;--> statement-breakpoint
-- password_resets
ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE password_resets FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY password_resets_owner ON password_resets TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON password_resets TO pa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON password_resets TO pa_system;--> statement-breakpoint
-- invites: not user data and not reachable by pa_app at all.
REVOKE ALL ON invites FROM PUBLIC;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON invites TO pa_system;
