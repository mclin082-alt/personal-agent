#!/usr/bin/env bash
# Restore drill (ADR 0021, A1). Proves the latest backup can be restored, without touching live data:
#   1. restores the database dump into a scratch database (pa_restore_check) next to the live one,
#   2. compares row counts per table with the live database (live may have more: newer data),
#   3. checks that the uploads archive is readable and holds a file for every attachment row,
#   4. drops the scratch database.
# The live database is only read. Safe to run while the app is up.
#
# On the host:   deploy/restore-check.sh                 (newest backup in ~/backups)
#                deploy/restore-check.sh ~/backups/db-2026-11-11.sql.gz
# Locally/tests: PSQL="psql -h localhost -U pa" LIVE_DB=pa deploy/restore-check.sh <file>
set -euo pipefail
cd "$(dirname "$0")/.."

dest="${BACKUP_DIR:-$HOME/backups}"
file="${1:-$(ls -1t "$dest"/db-*.sql.gz 2>/dev/null | head -1 || true)}"
[ -n "$file" ] && [ -f "$file" ] || { echo "FAIL: no backup file found (looked in $dest)"; exit 1; }
uploads="${file/db-/uploads-}"; uploads="${uploads%.sql.gz}.tgz"
live="${LIVE_DB:-pa}"
scratch=pa_restore_check

if [ -n "${PSQL:-}" ]; then
  read -r -a psql <<<"$PSQL"
else
  psql=(docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres psql -U pa)
fi
q() { "${psql[@]}" -X -q -v ON_ERROR_STOP=1 "$@"; }
cleanup() { q -d postgres -c "drop database if exists $scratch" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "backup:  $file ($(du -h "$file" | cut -f1))"
gzip -t "$file" || { echo "FAIL: database dump is not a valid gzip file"; exit 1; }

cleanup
q -d postgres -c "create database $scratch" >/dev/null
start=$(date +%s)
gunzip -c "$file" | q -d "$scratch" >/dev/null
echo "restore: ok in $(($(date +%s) - start)) s into scratch database $scratch"

tables=$(q -At -d "$scratch" -c "select table_schema || '.' || table_name from information_schema.tables
  where table_schema in ('public', 'pgboss') and table_type = 'BASE TABLE' order by 1")
[ -n "$tables" ] || { echo "FAIL: restored database has no tables"; exit 1; }

fail=0
printf '%-32s %10s %10s\n' table backup live
for t in $tables; do
  b=$(q -At -d "$scratch" -c "select count(*) from $t")
  l=$(q -At -d "$live" -c "select count(*) from $t" 2>/dev/null || echo missing)
  note=""
  if [ "$l" = missing ]; then note="  <- not in live database"; fail=1
  elif [ "$b" -gt "$l" ]; then note="  (live has fewer rows: deletions since the backup?)"; fi
  printf '%-32s %10s %10s%s\n' "$t" "$b" "$l" "$note"
done
users=$(q -At -d "$scratch" -c "select count(*) from public.users")
[ "$users" -gt 0 ] || { echo "FAIL: restored database has no users"; fail=1; }

if [ -f "$uploads" ]; then
  listing=$(tar tzf "$uploads") || { echo "FAIL: uploads archive is not readable"; exit 1; }
  files=$(grep -vc '/$' <<<"$listing" || true)
  missing=0
  for key in $(q -At -d "$scratch" -c "select storage_key from public.attachments"); do
    grep -qx "./${key:0:2}/$key" <<<"$listing" || missing=$((missing + 1))
  done
  echo "uploads: $uploads holds $files files; attachment rows without a file: $missing"
  [ "$missing" -eq 0 ] || fail=1
else
  echo "uploads: no archive $uploads (FAIL if any attachments exist)"
  [ "$(q -At -d "$scratch" -c "select count(*) from public.attachments")" -eq 0 ] || fail=1
fi

if [ "$fail" -eq 0 ]; then echo "RESULT: PASS (scratch database dropped; live data untouched)"
else echo "RESULT: FAIL (see lines above)"; exit 1; fi
