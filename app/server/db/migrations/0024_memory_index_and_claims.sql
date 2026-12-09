-- ADR 0051 phase 1 (memory spec 2.1-2.3): the entry index, upkeep runs, and claims reshaped to
-- Muse's (extracted, with quote, speaker and evidence). Every claim already there is from the
-- ADR 0048 per-line model and becomes legacy (owner, Q1): kept and searchable, never in the bank.
-- Runs as the table owner.
CREATE TABLE "memory_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"path" text NOT NULL,
	"line" integer NOT NULL,
	"section" text,
	"body" text NOT NULL,
	"source_type" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memory_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"trigger" text NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dropped" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text NOT NULL,
	"error" text
);
--> statement-breakpoint
ALTER TABLE "memory_claims" ALTER COLUMN "file" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "memory_claims" ALTER COLUMN "confidence" SET DATA TYPE numeric(3, 2)
  USING (CASE "confidence" WHEN 'high' THEN 0.9 WHEN 'medium' THEN 0.6 ELSE 0.4 END);--> statement-breakpoint
ALTER TABLE "memory_claims" ALTER COLUMN "source" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "run_id" uuid;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "salience" text;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "speaker" text;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "supersedes" uuid;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "valid_until" date;--> statement-breakpoint
ALTER TABLE "memory_claims" ADD COLUMN "legacy" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "memory_log" ADD COLUMN "claim_id" uuid;--> statement-breakpoint
ALTER TABLE "memory_entries" ADD CONSTRAINT "memory_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_runs" ADD CONSTRAINT "memory_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "memory_entries_user_path_line_idx" ON "memory_entries" USING btree ("user_id","path","line");--> statement-breakpoint
CREATE INDEX "memory_runs_user_started_idx" ON "memory_runs" USING btree ("user_id","started_at");--> statement-breakpoint
ALTER TABLE "memory_claims" ADD CONSTRAINT "memory_claims_run_id_memory_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."memory_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memory_claims_user_run_idx" ON "memory_claims" USING btree ("user_id","run_id");--> statement-breakpoint
-- RLS and grants (ADR 0015) for the two new tables; memory_claims and memory_log keep theirs.
ALTER TABLE memory_entries ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memory_entries FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memory_entries_owner ON memory_entries TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_entries TO pa_app;--> statement-breakpoint
ALTER TABLE memory_runs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memory_runs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memory_runs_owner ON memory_runs TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_runs TO pa_app;--> statement-breakpoint
-- memory_claims keeps its policy from 0022; it is restated here so the three tables of ADR 0051
-- have theirs in one migration.
DROP POLICY IF EXISTS memory_claims_owner ON memory_claims;--> statement-breakpoint
ALTER TABLE memory_claims ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memory_claims FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memory_claims_owner ON memory_claims TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_claims TO pa_app;--> statement-breakpoint
-- Q1: every claim so far is legacy. The chain is kept both ways: the new row points at the old.
UPDATE "memory_claims" SET "legacy" = true;--> statement-breakpoint
UPDATE "memory_claims" n SET "supersedes" = o."id"
FROM "memory_claims" o
WHERE o."superseded_by" = n."id" AND o."user_id" = n."user_id";--> statement-breakpoint
-- Entries for the files written before the index, by the rule of indexLines (packages/domain):
-- a content line is not blank, not a heading (#..###### and a space), not a comment line; its
-- section is the heading above it. Paths as System files shows them.
WITH "files" AS (
  SELECT "user_id", CASE "name" WHEN 'memory' THEN 'MEMORY.md' WHEN 'user' THEN 'USER.md' ELSE 'AGENTS.md' END AS "path",
         "name" AS "source_type", "body", "updated_at"
  FROM "memories" WHERE "name" IN ('memory', 'user', 'agents')
  UNION ALL
  SELECT "user_id",
         CASE "kind" WHEN 'person' THEN 'memory/people/' || "name" || '.md'
                     WHEN 'group' THEN 'memory/groups/' || "name" || '.md'
                     WHEN 'daily' THEN 'memory/' || "name" || '.md'
                     WHEN 'dream' THEN 'dreams/' || "name" || '.md'
                     ELSE 'dreams/alignment/ALIGNMENT_SYNTHESIS.md' END,
         CASE "kind" WHEN 'person' THEN 'page' WHEN 'group' THEN 'page' WHEN 'alignment' THEN 'synthesis' ELSE "kind" END,
         "body", "updated_at"
  FROM "memory_pages" WHERE "kind" IN ('person', 'group', 'daily', 'dream', 'alignment')
),
"lines" AS (
  SELECT f."user_id", f."path", f."source_type", f."updated_at", t."line", t."n",
         count(*) FILTER (WHERE t."line" ~ '^#{1,6}\s') OVER (PARTITION BY f."user_id", f."path" ORDER BY t."n") AS "grp"
  FROM "files" f, regexp_split_to_table(f."body", E'\n') WITH ORDINALITY AS t("line", "n")
),
"headed" AS (
  SELECT *, max(CASE WHEN "line" ~ '^#{1,6}\s' THEN nullif(btrim(regexp_replace("line", '^#{1,6}\s+', '')), '') END)
              OVER (PARTITION BY "user_id", "path", "grp") AS "section"
  FROM "lines"
)
INSERT INTO "memory_entries" ("user_id", "path", "line", "section", "body", "source_type", "updated_at")
SELECT "user_id", "path", "n", "section", "line", "source_type", "updated_at"
FROM "headed"
WHERE "line" !~ '^\s*$' AND "line" !~ '^#{1,6}\s' AND "line" !~ '^\s*<!--';
