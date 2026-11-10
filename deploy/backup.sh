#!/usr/bin/env bash
# Nightly backup of PostgreSQL and uploads to ~/backups (keeps 7 days). Cron: 30 3 * * * /path/deploy/backup.sh
# Restore drill: deploy/restore-check.sh (restores into a scratch database; live data is only read).
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${BACKUP_DIR:-$HOME/backups}"; mkdir -p "$dest"; d=$(date +%F)
c="docker compose -f deploy/compose.yaml --env-file deploy/.env"
$c exec -T postgres pg_dump -U pa pa | gzip > "$dest/db-$d.sql.gz"
$c run --rm --no-deps --user root -v "$dest":/backup api sh -c "tar czf /backup/uploads-$d.tgz -C /data/uploads ." 
find "$dest" -type f -mtime +7 -delete
