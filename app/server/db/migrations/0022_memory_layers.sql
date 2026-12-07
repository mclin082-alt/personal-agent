CREATE TABLE "memory_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"file" text NOT NULL,
	"page" text,
	"section" text,
	"text" text NOT NULL,
	"kind" text NOT NULL,
	"confidence" text NOT NULL,
	"source" text NOT NULL,
	"quote" text,
	"status" text NOT NULL,
	"superseded_by" uuid,
	"times" integer DEFAULT 1 NOT NULL,
	"first_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memory_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "memory_claims" ADD CONSTRAINT "memory_claims_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_pages" ADD CONSTRAINT "memory_pages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memory_claims_user_status_idx" ON "memory_claims" USING btree ("user_id","status","last_at");--> statement-breakpoint
CREATE INDEX "memory_claims_user_file_idx" ON "memory_claims" USING btree ("user_id","file","page");--> statement-breakpoint
CREATE UNIQUE INDEX "memory_pages_user_kind_name_idx" ON "memory_pages" USING btree ("user_id","kind","name");--> statement-breakpoint
-- RLS and grants (ADR 0015, ADR 0048). Hand-written below this line.
ALTER TABLE memory_pages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memory_pages FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memory_pages_owner ON memory_pages TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_pages TO pa_app;--> statement-breakpoint
ALTER TABLE memory_claims ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memory_claims FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY memory_claims_owner ON memory_claims TO pa_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_claims TO pa_app;--> statement-breakpoint
-- ADR 0048: the 关于我 section of MEMORY.md moves to USER.md (memories name 'user'). A section
-- runs from its heading to the next heading. Runs as the table owner, like 0020.
CREATE TEMP TABLE memory_lines AS
SELECT "user_id", "name", "line", "n",
       max(CASE WHEN "line" ~ '^#{1,6}\s' THEN btrim(regexp_replace("line", '^#{1,6}\s+', '')) END)
         OVER (PARTITION BY "user_id", "name", "grp") AS "section"
FROM (
  SELECT m."user_id", m."name", t."line", t."n",
         sum(CASE WHEN t."line" ~ '^#{1,6}\s' THEN 1 ELSE 0 END)
           OVER (PARTITION BY m."user_id", m."name" ORDER BY t."n") AS "grp"
  FROM "memories" m, regexp_split_to_table(m."body", E'\n') WITH ORDINALITY AS t("line", "n")
  WHERE m."name" IN ('memory', 'agents')
) AS "numbered";--> statement-breakpoint
-- Every line already there becomes an active claim (source: the person, as nothing older says
-- otherwise; its time: when the file last changed).
INSERT INTO "memory_claims" ("user_id", "file", "section", "text", "kind", "confidence", "source", "status", "first_at", "last_at")
SELECT l."user_id",
       CASE WHEN l."name" = 'memory' AND l."section" = '关于我' THEN 'user' ELSE l."name" END,
       l."section",
       left(btrim(regexp_replace(regexp_replace(l."line", '^\s*([-*•]|[0-9]+[.、])\s*', ''), '\s*（[0-9]{1,2}月[0-9]{1,2}日）\s*$', '')), 200),
       CASE WHEN l."name" = 'agents' OR l."section" = '偏好' THEN 'opinions'
            WHEN l."section" = '关于我' THEN 'world'
            ELSE 'experience' END,
       'high', 'you', 'active', m."updated_at", m."updated_at"
FROM memory_lines l JOIN "memories" m ON m."user_id" = l."user_id" AND m."name" = l."name"
WHERE btrim(l."line") <> '' AND l."line" !~ '^#{1,6}\s';--> statement-breakpoint
INSERT INTO "memories" ("user_id", "name", "body", "data", "created_at", "updated_at")
SELECT l."user_id", 'user', btrim(string_agg(l."line", E'\n' ORDER BY l."n"), E' \n'), '{}'::jsonb, m."created_at", m."updated_at"
FROM memory_lines l JOIN "memories" m ON m."user_id" = l."user_id" AND m."name" = 'memory'
WHERE l."name" = 'memory' AND l."section" = '关于我'
GROUP BY l."user_id", m."created_at", m."updated_at"
HAVING count(*) FILTER (WHERE btrim(l."line") <> '' AND l."line" !~ '^#') > 0
ON CONFLICT ("user_id", "name") DO NOTHING;--> statement-breakpoint
UPDATE "memories" m
SET "body" = coalesce((
  SELECT btrim(regexp_replace(string_agg(l."line", E'\n' ORDER BY l."n"), E'\n{3,}', E'\n\n', 'g'), E' \n')
  FROM memory_lines l
  WHERE l."user_id" = m."user_id" AND l."name" = 'memory' AND l."section" IS DISTINCT FROM '关于我'
), '')
WHERE m."name" = 'memory' AND EXISTS (
  SELECT 1 FROM memory_lines l WHERE l."user_id" = m."user_id" AND l."name" = 'memory' AND l."section" = '关于我');--> statement-breakpoint
DELETE FROM "memories" WHERE "name" = 'memory' AND btrim("body") = '';--> statement-breakpoint
DROP TABLE memory_lines;
