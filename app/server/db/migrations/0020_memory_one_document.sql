-- ADR 0043: 关于我 and the three judgment files (近况, 没办完的事, 偏好) become one memory document.
-- Each part keeps its text under a heading; numbered judgment lines become list lines, their days
-- kept. Coffee is not touched. Runs as the table owner (RLS does not apply), like 0018.
INSERT INTO "memories" ("user_id", "name", "body", "data", "created_at", "updated_at")
SELECT "user_id",
       'memory',
       string_agg("part", E'\n\n' ORDER BY "ord"),
       '{}'::jsonb,
       min("created_at"),
       max("updated_at")
FROM (
  SELECT "user_id",
         "created_at",
         "updated_at",
         CASE "name" WHEN 'about' THEN 1 WHEN 'status' THEN 2 WHEN 'open_loops' THEN 3 ELSE 4 END AS "ord",
         '## ' || CASE "name" WHEN 'about' THEN '关于我' WHEN 'status' THEN '近况'
                              WHEN 'open_loops' THEN '没办完的事' ELSE '偏好' END
           || E'\n'
           || CASE WHEN "name" = 'about' THEN btrim("body")
                   ELSE regexp_replace(btrim("body"), '^[0-9]+\. ', '- ', 'gn') END AS "part"
  FROM "memories"
  WHERE "name" IN ('about', 'status', 'open_loops', 'preferences') AND btrim("body") <> ''
) AS "parts"
GROUP BY "user_id"
ON CONFLICT ("user_id", "name") DO NOTHING;
--> statement-breakpoint
DELETE FROM "memories" WHERE "name" IN ('about', 'status', 'open_loops', 'preferences');
