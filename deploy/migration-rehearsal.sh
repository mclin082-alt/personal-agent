#!/usr/bin/env bash
# Migration rehearsal (ADR 0048 amendment, Muse's review P5). Before a new version touches live data,
# its new database migrations are run on a copy of the backup just made, and the result is checked:
#   1. restores the backup into a scratch database (pa_migration_rehearsal) next to the live one,
#   2. finds the migrations the backup has not had yet (drizzle's journal against its table),
#   3. keeps a copy of what they will change, applies them, each in one transaction,
#   4. reconciles: no table lost, no rows lost outside memory; for 0022 (memory layers) every line
#      of MEMORY.md is still there exactly once (MEMORY.md and USER.md together), USER.md holds only
#      the 关于我 section, one claim per line of MEMORY.md and AGENTS.md, other files untouched; for
#      0023 (three sections) the same line check: every line of MEMORY.md kept exactly once,
#      for 0024 (memory index, ADR 0051) every claim kept and marked legacy, and every content line of
#      MEMORY.md, USER.md, AGENTS.md, the pages, notes, dreams and the synthesis indexed exactly once,
#   5. drops the scratch database. The live database is only read. Prints counts, never contents.
#
# On the host (update.sh runs it after the backup):   deploy/migration-rehearsal.sh [backup] [migrations dir]
# Locally/tests: PSQL="psql -h localhost -U pa" deploy/migration-rehearsal.sh <file.sql.gz> app/server/db/migrations
set -euo pipefail
cd "$(dirname "$0")/.."

dest="${BACKUP_DIR:-$HOME/backups}"
file="${1:-$(ls -1t "$dest"/db-*.sql.gz 2>/dev/null | head -1 || true)}"
migrations="${2:-app/server/db/migrations}"
[ -n "$file" ] && [ -f "$file" ] || { echo "FAIL: no backup file found (looked in $dest)"; exit 1; }
journal="$migrations/meta/_journal.json"
[ -f "$journal" ] || { echo "FAIL: no migration journal at $journal"; exit 1; }
scratch=pa_migration_rehearsal

if [ -n "${PSQL:-}" ]; then
  read -r -a psql <<<"$PSQL"
else
  psql=(docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres psql -U pa)
fi
q() { "${psql[@]}" -X -q -v ON_ERROR_STOP=1 "$@"; }
s() { q -At -d "$scratch" -c "$1"; }
cleanup() { q -d postgres -c "drop database if exists $scratch" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "backup:  $file"
gzip -t "$file" || { echo "FAIL: backup is not a valid gzip file"; exit 1; }
cleanup
q -d postgres -c "create database $scratch" >/dev/null
gunzip -c "$file" | q -d "$scratch" >/dev/null
echo "restore: ok into scratch database $scratch"

# Pending = journal entries newer than the newest applied one (how drizzle's migrator decides).
last=$(s "select coalesce(max(created_at), 0) from drizzle.__drizzle_migrations" 2>/dev/null || echo 0)
pending=$(tr -d '\n' <"$journal" | grep -o '"when": *[0-9]*, *"tag": *"[^"]*"' |
  sed -E 's/"when": *([0-9]*), *"tag": *"([^"]*)"/\1 \2/' | awk -v last="$last" '$1 > last {print $2}')
if [ -z "$pending" ]; then echo "pending: none; nothing to rehearse"; exit 0; fi
echo "pending: $(echo $pending)"

# What the migrations may change, kept aside in the scratch database itself.
s "create schema rehearsal;
   create table rehearsal.counts as select 'x'::text as t, 0::bigint as n where false;
   create table rehearsal.memories as select * from public.memories;" >/dev/null
for t in $(s "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'"); do
  s "insert into rehearsal.counts values ('$t', (select count(*) from public.\"$t\"))" >/dev/null
done

for tag in $pending; do
  f="$migrations/$tag.sql"
  [ -f "$f" ] || { echo "FAIL: $f is missing"; exit 1; }
  # Before 0022 (memory layers), what it starts from: for its claim and USER.md checks.
  [ "$tag" != 0022_memory_layers ] || s "create table rehearsal.before_0022 as select * from public.memories" >/dev/null
  # Before 0024 (memory index): the claims it marks legacy.
  [ "$tag" != 0024_memory_index_and_claims ] || s "create table rehearsal.claims_before_0024 as select id, user_id from public.memory_claims" >/dev/null
  # On stdin: on the host psql runs inside the postgres container, which cannot see this file.
  q -d "$scratch" --single-transaction -f - <"$f" >/dev/null || { echo "FAIL: migration $tag did not apply"; exit 1; }
  echo "applied: $tag"
done

fail=0
check() { # check "what" <query returning the number of problems>
  local n; n=$(s "$2")
  if [ "$n" = 0 ]; then echo "ok:      $1"; else echo "FAIL:    $1 ($n)"; fail=1; fi
}
check "no table lost" "select count(*) from rehearsal.counts c where not exists (
  select 1 from information_schema.tables t where t.table_schema = 'public' and t.table_name = c.t)"
for t in $(s "select t from rehearsal.counts where t not in ('memories')"); do
  before=$(s "select n from rehearsal.counts where t = '$t'")
  now=$(s "select count(*) from public.\"$t\"")
  [ "$now" -ge "$before" ] || { echo "FAIL:    $t has $now rows, had $before"; fail=1; }
done
[ "$fail" = 1 ] || echo "ok:      no rows lost outside memories"


# 0022 (memory layers) and 0023 (MEMORY.md's three sections, ADR 0049) move memory lines around.
if grep -qxE '0022_memory_layers|0023_memory_three_sections' <<<"$pending"; then
  lines="regexp_split_to_table(body, E'\\n') as line"
  # Memory before: the memory document and, after 0022, USER.md; or before 0020 its four files
  # (关于我, 近况, 没办完的事, 偏好).
  docs="'memory', 'user', 'about', 'status', 'open_loops', 'preferences'"
  # A content line: not blank, not a heading; compared without its list mark (0020 turns 「1. 」 into
  # 「- 」) and without trailing spaces (a moved section's last line is trimmed). An empty heading is not content.
  content="btrim(line) <> '' and line !~ '^#{1,6}\\s'"
  norm="btrim(regexp_replace(line, '^\\s*([-*•]|[0-9]+[.、])\\s*', ''))"
  old="select user_id, $norm from (select user_id, $lines from rehearsal.memories where name in ($docs)) a where $content"
  new="select user_id, $norm from (select user_id, $lines from public.memories where name in ('memory', 'user')) b where $content"
  # Every content line of memory before, exactly as many times, in MEMORY.md or USER.md now.
  check "memory: every line kept once (now in MEMORY.md + USER.md)" "select count(*) from (
    ($old except all $new) union all ($new except all $old)) d"
  check "memory: everyone who had memory still has it" "select count(*) from (select distinct user_id from rehearsal.memories
    where name in ($docs) and body ~ '(^|\\n)[ \\t]*[^#\\s]') r where not exists (
      select 1 from public.memories m where m.user_id = r.user_id and m.name in ('memory', 'user'))"
  check "memory: other files untouched (AGENTS, SOUL, IDENTITY, coffee…)" "select count(*) from rehearsal.memories r
    left join public.memories m on m.user_id = r.user_id and m.name = r.name
    where r.name not in ($docs) and (m.body is distinct from r.body)"
fi
if grep -qx '0022_memory_layers' <<<"$pending"; then
  lines="regexp_split_to_table(body, E'\\n') as line"
  check "0022: USER.md is the 关于我 section only" "select count(*) from public.memories
    where name = 'user' and btrim(split_part(body, E'\\n', 1)) !~ '^#{1,6}\\s+关于我$'"
  check "0022: no 关于我 heading left in MEMORY.md" "select count(*) from public.memories
    where name = 'memory' and body ~ '(^|\\n)#{1,6}\\s+关于我\\s*(\\n|$)'"
  check "0022: one claim per line of MEMORY.md and AGENTS.md" "select count(*) from (
    select coalesce(b.user_id, c.user_id) from
      (select user_id, count(*) n from (select user_id, $lines from rehearsal.before_0022 where name in ('memory', 'agents')) x
        where $content group by user_id) b
      full join (select user_id, count(*) n from public.memory_claims group by user_id) c on c.user_id = b.user_id
    where coalesce(b.n, 0) <> coalesce(c.n, 0)) d"
  echo "counts:  $(s "select count(distinct user_id) from rehearsal.memories where name in ($docs)") people with memory before;" \
    "$(s "select count(*) from public.memories where name = 'memory'") MEMORY.md and" \
    "$(s "select count(*) from public.memories where name = 'user'") USER.md after;" \
    "$(s "select count(*) from public.memory_claims") claims"
fi
if grep -qx '0023_memory_three_sections' <<<"$pending"; then
  check "0023: no 近况 / 没办完的事 / 决定 heading left in MEMORY.md" "select count(*) from public.memories
    where name = 'memory' and body ~ '(^|\\n)#{1,6}\\s+(近况|没办完的事|决定)\\s*(\\n|$)'"
  echo "counts:  $(s "select count(*) from public.memories where name = 'memory'") MEMORY.md;" \
    "$(s "select count(*) from public.memories where name = 'memory' and body ~ '(^|\\n)## 事实'") with 事实"
fi

if grep -qx '0024_memory_index_and_claims' <<<"$pending"; then
  check "0024: every claim kept, every one legacy" "select count(*) from rehearsal.claims_before_0024 b
    left join public.memory_claims c on c.id = b.id where c.id is null or not c.legacy"
  check "0024: no claim that is not legacy" "select count(*) from public.memory_claims where not legacy"
  # The files as indexLines (packages/domain) sees them, by path as System files shows it.
  files="select user_id, case name when 'memory' then 'MEMORY.md' when 'user' then 'USER.md' else 'AGENTS.md' end as path, body
      from public.memories where name in ('memory', 'user', 'agents')
    union all
    select user_id, case kind when 'person' then 'memory/people/' || name || '.md' when 'group' then 'memory/groups/' || name || '.md'
      when 'daily' then 'memory/' || name || '.md' when 'dream' then 'dreams/' || name || '.md'
      else 'dreams/alignment/ALIGNMENT_SYNTHESIS.md' end, body from public.memory_pages"
  want="select f.user_id, f.path, t.n::int as line, t.line as body from ($files) f,
      regexp_split_to_table(f.body, E'\\n') with ordinality as t(line, n)
    where t.line !~ '^\\s*\$' and t.line !~ '^#{1,6}\\s' and t.line !~ '^\\s*<!--'"
  have="select user_id, path, line, body from public.memory_entries"
  check "0024: every content line indexed exactly once, nothing else" "select count(*) from (
    ($want except all $have) union all ($have except all $want)) d"
  echo "counts:  $(s "select count(*) from public.memory_claims") claims (legacy);" \
    "$(s "select count(*) from public.memory_entries") entries for" \
    "$(s "select count(distinct user_id) from public.memory_entries") people"
fi

if [ "$fail" = 0 ]; then echo "REHEARSAL OK: the new migrations keep every row and every memory line"; else
  echo "REHEARSAL FAILED: do not update; send this output to the agent"; exit 1; fi
