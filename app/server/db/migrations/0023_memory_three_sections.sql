-- ADR 0049: MEMORY.md's headings become 事实 / 承诺 / 偏好. Lines under 近况, 没办完的事, 决定,
-- 其他 or no heading go under 事实, word for word and in their order; 承诺 and 偏好 keep theirs;
-- any heading the person made stays, after the three. Claims follow. Runs as the table owner.
WITH "lines" AS (
  SELECT m."user_id", t."ord", t."line"
  FROM "memories" m, regexp_split_to_table(m."body", E'\n') WITH ORDINALITY AS t("line", "ord")
  WHERE m."name" = 'memory'
),
"grouped" AS (
  SELECT *, count(*) FILTER (WHERE "line" ~ '^#{1,6}\s') OVER (PARTITION BY "user_id" ORDER BY "ord") AS "grp"
  FROM "lines"
),
"headed" AS (
  SELECT *, max(CASE WHEN "line" ~ '^#{1,6}\s' THEN btrim(regexp_replace("line", '^#{1,6}\s+', '')) END)
              OVER (PARTITION BY "user_id", "grp") AS "heading"
  FROM "grouped"
),
"facts" AS (
  SELECT "user_id", "ord", "line",
         CASE WHEN "heading" IS NULL OR "heading" IN ('近况', '没办完的事', '决定', '其他') THEN '事实'
              ELSE "heading" END AS "section"
  FROM "headed"
  WHERE "line" !~ '^#{1,6}\s' AND btrim("line") <> ''
),
"sections" AS (
  SELECT "user_id", "section", min("ord") AS "first",
         CASE "section" WHEN '事实' THEN 1 WHEN '承诺' THEN 2 WHEN '偏好' THEN 3 ELSE 4 END AS "rank",
         '## ' || "section" || E'\n' || string_agg("line", E'\n' ORDER BY "ord") AS "part"
  FROM "facts"
  GROUP BY "user_id", "section"
),
"docs" AS (
  SELECT "user_id", string_agg("part", E'\n\n' ORDER BY "rank", "first") AS "body"
  FROM "sections"
  GROUP BY "user_id"
)
UPDATE "memories" m SET "body" = d."body"
FROM "docs" d
WHERE m."user_id" = d."user_id" AND m."name" = 'memory' AND m."body" <> d."body";
--> statement-breakpoint
UPDATE "memory_claims" SET "section" = '事实'
WHERE "file" = 'memory' AND ("section" IS NULL OR "section" IN ('近况', '没办完的事', '决定', '其他'));
