#!/usr/bin/env bash
# Tests deploy/update.sh without Docker: a fake `docker` and `curl` on PATH, a fake host folder in a temp dir.
# Run: bash scripts/pack-host/update.test.sh   (exits non-zero on the first failed check)
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
export HOME="$t/home" BACKUP_DIR="$t/home/backups" PA_ARCHIVE_DIR="$t/home" PA_SKIP_DISK_CHECK=1 PA_VERIFY_TIMEOUT=3
mkdir -p "$HOME" "$t/bin"
pass=0
check() { if eval "$2"; then pass=$((pass + 1)); else echo "FAIL: $1"; echo "--- output"; cat "$t/out"; exit 1; fi; }

# Fake docker: records calls; FAKE_BUILD_FAIL / FAKE_UP_FAIL make build / up fail.
cat > "$t/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "docker $*" >> "$HOME/docker-calls"
case "$*" in
  info*) exit 0 ;;
  *" build"*) [ -z "${FAKE_BUILD_FAIL:-}" ] ;;
  *" up "*) [ -z "${FAKE_UP_FAIL:-}" ] ;;
  *"ps --status running"*) [ -n "${FAKE_DOWN:-}" ] || printf 'api\npostgres\nproxy\nworker\n' ;;
  *) exit 0 ;;
esac
EOF
cat > "$t/bin/curl" <<'EOF'
#!/usr/bin/env bash
case "$*" in
  *healthz*) printf '{"status":"ok","db":"ok","worker":{"status":"ok","lastBeatAt":"%s"}}' "$(date -u +%FT%T.000Z)" ;;
  *) echo '<div id="root"></div>' ;;
esac
EOF
chmod +x "$t/bin/docker" "$t/bin/curl"
export PATH="$t/bin:$PATH"

# A host folder with the "old" version: no update.sh yet (as on the real host), a stub backup.sh.
make_host() {
  rm -rf "$HOME/personal-agent" "$HOME/personal-agent.prev" "$HOME/personal-agent.new" "$HOME"/pa-*.tar.gz
  mkdir -p "$HOME/personal-agent/deploy"
  echo "old 1" > "$HOME/personal-agent/deploy/VERSION"
  echo "stale" > "$HOME/personal-agent/stale-file.ts"
  printf '#!/usr/bin/env bash\nmkdir -p "$BACKUP_DIR"; echo x | gzip > "$BACKUP_DIR/db-test.sql.gz"\n' > "$HOME/personal-agent/deploy/backup.sh"
  chmod +x "$HOME/personal-agent/deploy/backup.sh"
  printf '%s\r\n' "POSTGRES_PASSWORD=pgsecret111" "PA_APP_PASSWORD=app222" "PA_SYSTEM_PASSWORD=sys333" \
    "SITE_ADDRESS=1-2-3-4.sslip.io" "PUBLIC_BASE_URL=https://1-2-3-4.sslip.io" "MODEL_API_KEY=sk-topsecret999" \
    > "$HOME/personal-agent/deploy/.env"
}
# The "new" package, built from the working tree the way git archive would (version "new 2").
make_archive() {
  local s="$t/src"; rm -rf "$s"; mkdir -p "$s/deploy"
  cp "$repo/package.json" "$s/"; cp "$repo"/deploy/{compose.yaml,update.sh,backup.sh,.env.example,Caddyfile} "$s/deploy/"
  echo "new 2" > "$s/deploy/VERSION"
  # FAKE_REHEARSAL=ok|fail: the package carries a stand-in migration rehearsal that passes or fails.
  if [ -n "${FAKE_REHEARSAL:-}" ]; then
    printf '#!/usr/bin/env bash\necho "rehearsal on $1 with $2" >> "$HOME/rehearsal-calls"\necho "FAIL:    0022: every line kept (3)"\n[ "%s" = ok ]\n' \
      "$FAKE_REHEARSAL" > "$s/deploy/migration-rehearsal.sh"
  fi
  # git archive lists entries without ./; mirror that.
  (cd "$s" && tar czf "$HOME/pa-20261112-0000-abc1234.tar.gz" package.json deploy)
}
run() { set +e; "$@" > "$t/out" 2>&1 < /dev/null; code=$?; set -e; }
upd="$repo/deploy/update.sh"

# 1. Happy path, with an older package lying beside the new one.
make_host; make_archive
cp "$HOME/pa-20261112-0000-abc1234.tar.gz" "$HOME/pa-20261101-0000-0ld0000.tar.gz"
touch -d '2026-11-01' "$HOME/pa-20261101-0000-0ld0000.tar.gz"
PA_DIR="$HOME/personal-agent" run "$upd"
check "happy path exits 0" '[ $code = 0 ]'
check "older package deleted, installed one kept" '[ ! -e "$HOME/pa-20261101-0000-0ld0000.tar.gz" ] && [ -f "$HOME/pa-20261112-0000-abc1234.tar.gz" ] && grep -q "删掉了 1 个旧代码包" "$t/out"'
check "new version installed" 'grep -q "new 2" "$HOME/personal-agent/deploy/VERSION"'
check "old version kept for rollback" 'grep -q "old 1" "$HOME/personal-agent.prev/deploy/VERSION"'
check "stale files from the old version are gone" '[ ! -e "$HOME/personal-agent/stale-file.ts" ]'
check "settings carried over" 'grep -q "^MODEL_API_KEY=sk-topsecret999$" "$HOME/personal-agent/deploy/.env"'
check "Windows line ends removed" '! grep -q $'"'"'\r'"'"' "$HOME/personal-agent/deploy/.env"'
check "new settings appended with defaults" 'grep -q "^LLM_MONTHLY_BUDGET_FEN=30000$" "$HOME/personal-agent/deploy/.env"'
check "existing settings not duplicated" '[ "$(grep -c "^MODEL_API_KEY=" "$HOME/personal-agent/deploy/.env")" = 1 ]'
check ".env stays private" '[ "$(stat -c %a "$HOME/personal-agent/deploy/.env")" = 600 ]'
check "backup ran" '[ -f "$BACKUP_DIR/db-test.sql.gz" ]'
check "built and started" 'grep -q " build" "$HOME/docker-calls" && grep -q " up -d --remove-orphans" "$HOME/docker-calls"'
[ -z "${SHOW:-}" ] || cat "$t/out"  # SHOW=1 prints what the owner sees
check "says done" 'grep -q "完成：old 1 → new 2" "$t/out"'
check "no secret in output" '! grep -qE "topsecret|pgsecret" "$t/out"'
check "log written, no secret" 'ls "$BACKUP_DIR"/update-logs/update-*.log >/dev/null && ! grep -qr topsecret "$BACKUP_DIR/update-logs"'

# 2. Same version again: nothing to do.
PA_DIR="$HOME/personal-agent" run "$upd"
check "same version exits 0 without work" '[ $code = 0 ] && grep -q "已经是这个版本" "$t/out"'

# 3. Rollback.
PA_DIR="$HOME/personal-agent" PA_ASSUME_YES=y run "$upd" --rollback
check "rollback exits 0" '[ $code = 0 ]'
check "rollback restores old version" 'grep -q "old 1" "$HOME/personal-agent/deploy/VERSION"'
check "rollback keeps the new one for undo" 'grep -q "new 2" "$HOME/personal-agent.prev/deploy/VERSION"'

# 4. Build fails: old folder back, nothing live changed.
make_host; make_archive
FAKE_BUILD_FAIL=1 PA_DIR="$HOME/personal-agent" run "$upd"
check "build failure exits 1" '[ $code = 1 ]'
check "build failure restores old code" 'grep -q "old 1" "$HOME/personal-agent/deploy/VERSION"'
check "build failure explains" 'grep -q "已放回旧代码" "$t/out"'

# 5. Broken settings file: stop before anything changes, without printing values.
make_host; make_archive
printf 'MODEL_NAME = qwen-secret-model\n' >> "$HOME/personal-agent/deploy/.env"
PA_DIR="$HOME/personal-agent" run "$upd"
check "bad .env exits 1" '[ $code = 1 ]'
check "bad .env names the line" 'grep -q "第 7 行" "$t/out"'
check "bad .env does not print the value" '! grep -q "qwen-secret-model" "$t/out"'
check "bad .env leaves the live folder alone" 'grep -q "old 1" "$HOME/personal-agent/deploy/VERSION" && [ ! -d "$HOME/personal-agent.prev" ]'

# 6. Missing model key, no terminal to ask in: stop and say how to fix.
make_host; make_archive
sed -i 's/^MODEL_API_KEY=.*/MODEL_API_KEY=/' "$HOME/personal-agent/deploy/.env"
PA_DIR="$HOME/personal-agent" run "$upd"
check "missing key without terminal exits 1" '[ $code = 1 ] && grep -q "缺少设置 MODEL_API_KEY" "$t/out"'

# 7. Missing PUBLIC_BASE_URL is derived from SITE_ADDRESS.
make_host; make_archive
sed -i '/^PUBLIC_BASE_URL=/d' "$HOME/personal-agent/deploy/.env"
PA_DIR="$HOME/personal-agent" run "$upd"
check "PUBLIC_BASE_URL derived" '[ $code = 0 ] && grep -q "^PUBLIC_BASE_URL=https://1-2-3-4.sslip.io$" "$HOME/personal-agent/deploy/.env"'

# 8. New version does not come up: non-interactive, no automatic rollback, clear message.
make_host; make_archive
FAKE_DOWN=1 PA_DIR="$HOME/personal-agent" run "$upd"
check "failed check exits 1" '[ $code = 1 ] && grep -q "没有通过检查" "$t/out" && grep -q -- "--rollback" "$t/out"'

# 9. Damaged archive.
make_host; echo broken > "$HOME/pa-20261112-0000-abc1234.tar.gz"
PA_DIR="$HOME/personal-agent" run "$upd"
check "damaged archive stops at step 1" '[ $code = 1 ] && grep -q "代码包损坏" "$t/out"'

# 10. Migration rehearsal fails: stop before the swap, nothing live changed, output shown.
make_host; FAKE_REHEARSAL=fail make_archive
PA_DIR="$HOME/personal-agent" run "$upd"
check "failed rehearsal exits 1" '[ $code = 1 ] && grep -q "数据库升级预演没通过" "$t/out" && grep -q "every line kept" "$t/out"'
check "failed rehearsal leaves the live folder alone" 'grep -q "old 1" "$HOME/personal-agent/deploy/VERSION" && [ ! -d "$HOME/personal-agent.prev" ] && [ ! -d "$HOME/personal-agent.new" ]'
check "rehearsal got the new migrations" 'grep -q "personal-agent.new/app/server/db/migrations" "$HOME/rehearsal-calls"'

# 11. Rehearsal passes: the update goes on.
make_host; FAKE_REHEARSAL=ok make_archive
PA_DIR="$HOME/personal-agent" run "$upd"
check "passed rehearsal updates" '[ $code = 0 ] && grep -q "数据库升级预演通过" "$t/out" && grep -q "new 2" "$HOME/personal-agent/deploy/VERSION"'

# 12. No backup, no rehearsal: said plainly.
make_host; FAKE_REHEARSAL=fail make_archive
PA_DIR="$HOME/personal-agent" run "$upd" --no-backup
check "skipped rehearsal is said" '[ $code = 0 ] && grep -q "没有做数据库升级预演" "$t/out"'

echo "update.sh: $pass checks passed"
