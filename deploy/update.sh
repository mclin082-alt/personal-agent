#!/usr/bin/env bash
# One-command host update (B12). Run on the pilot host:
#
#   ~/personal-agent/deploy/update.sh              newest ~/pa-*.tar.gz (made by scripts/pack-host.sh)
#   ~/personal-agent/deploy/update.sh <archive>    a given archive
#   ~/personal-agent/deploy/update.sh --rollback   put the previous code back and restart
#
# Steps: check -> back up -> unpack into a new folder, rehearse its database migrations on a copy of the backup
# -> check and fill settings -> swap folders, build, restart -> verify. Until the swap nothing live changes. If the build fails, the old folder is put back and the old
# containers keep running. Messages are in Chinese for the owner (docs/delivery/stage1-s7a.md).
# Secrets are read hidden and never printed. Output is also written to ~/backups/update-logs/.
#
# Test hooks (scripts/pack-host/update.test.sh): PA_DIR, PA_ARCHIVE_DIR, BACKUP_DIR, PA_VERIFY_TIMEOUT,
# PA_SKIP_DISK_CHECK, PA_ASSUME_YES.
set -euo pipefail

say()  { printf '%s\n' "$*"; }
step() { printf '\n== [%s/6] %s ==\n' "$1" "$2"; }
ok()   { printf '   好 %s\n' "$*"; }
warn() { printf '   注意 %s\n' "$*"; }
die()  { printf '\n!! 失败：%s\n' "$1"; [ -n "${2:-}" ] && printf '   怎么办：%s\n' "$2"; exit 1; }

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mode=update; archive=""; skip_backup=0; skip_rehearsal=0; force=0
for a in "$@"; do
  case "$a" in
    --rollback) mode=rollback ;;
    --no-backup) skip_backup=1 ;;
    --no-rehearsal) skip_rehearsal=1 ;;
    --force) force=1 ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    -*) die "不认识的选项 $a" "可用：--rollback、--no-backup、--no-rehearsal、--force，或者直接给压缩包路径" ;;
    *) archive="$a" ;;
  esac
done

# The deploy folder: the one holding deploy/.env. Usually the folder this script sits in.
if [ -n "${PA_DIR:-}" ]; then dir="$PA_DIR"
elif [ -f "$script_dir/.env" ]; then dir="$(dirname "$script_dir")"
else
  found=$(ls -d "$HOME"/*/deploy/.env 2>/dev/null | head -1 || true)
  [ -n "$found" ] || die "找不到部署文件夹（含 deploy/.env 的文件夹）" "第一次安装请用 deploy/deploy.sh"
  dir="$(dirname "$(dirname "$found")")"
fi
dir="$(cd "$dir" && pwd)"
prev="$dir.prev"; staging="$dir.new"
backups="${BACKUP_DIR:-$HOME/backups}"
logdir="$backups/update-logs"; mkdir -p "$logdir"
log="$logdir/update-$(date +%F-%H%M%S).log"
exec > >(tee -a "$log") 2>&1
started=$(date +%s)

compose() { docker compose -f "$1/deploy/compose.yaml" --env-file "$1/deploy/.env" "${@:2}"; }
version_of() { [ -f "$1/deploy/VERSION" ] && head -1 "$1/deploy/VERSION" || echo "未知"; }
interactive() { [ -t 0 ] && [ -z "${PA_ASSUME_YES:-}" ]; }
confirm() { # confirm "question" default(y|n)
  if ! interactive; then [ "${PA_ASSUME_YES:-$2}" = y ]; return; fi
  local ans; read -r -p "   $1 [$([ "$2" = y ] && echo Y/n || echo y/N)] " ans
  ans="${ans:-$2}"; [[ "$ans" =~ ^[Yy] ]]
}
env_get() { grep -E "^$2=" "$1" | tail -1 | cut -d= -f2- || true; }
env_set() { # env_set file KEY value: replace the last KEY= line, or append one
  local f="$1" k="$2" v="$3" tmp
  tmp=$(mktemp)
  if grep -qE "^$k=" "$f"; then
    K="$k" V="$v" awk '{if (index($0, ENVIRON["K"] "=") == 1) last = NR; lines[NR] = $0}
      END {for (i = 1; i <= NR; i++) print (i == last ? ENVIRON["K"] "=" ENVIRON["V"] : lines[i])}' "$f" > "$tmp"
  else cat "$f" > "$tmp"; printf '%s=%s\n' "$k" "$v" >> "$tmp"; fi
  cat "$tmp" > "$f"; rm -f "$tmp"
}

# ---------------------------------------------------------------- verify (shared by update and rollback)
verify() {
  local since="$1" site deadline body
  site=$(env_get "$dir/deploy/.env" SITE_ADDRESS)
  deadline=$(( $(date +%s) + ${PA_VERIFY_TIMEOUT:-180} ))
  local need="postgres api worker proxy" running
  while :; do
    running=$(compose "$dir" ps --status running --format '{{.Service}}' 2>/dev/null | sort | tr '\n' ' ')
    body=$(curl -fsS --max-time 5 --resolve "$site:443:127.0.0.1" "https://$site/api/healthz" 2>/dev/null || true)
    local all=1
    for s in $need; do [[ " $running " == *" $s "* ]] || all=0; done
    if [ "$all" = 1 ] && [[ "$body" == *'"db":"ok"'* ]] && worker_fresh "$body" "$since"; then break; fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      say "   正在运行的服务：${running:-无}（需要：$need）"
      say "   健康检查返回：${body:-没有回应}"
      return 1
    fi
    sleep 5
  done
  ok "四个服务都在运行；数据库正常；后台 worker 重启后已报到"
  if curl -fsS --max-time 5 --resolve "$site:443:127.0.0.1" "https://$site/" 2>/dev/null | grep -q '<div id="root"'; then
    ok "网页能打开：https://$site"
  else
    warn "网页首页没读到（证书可能还在申请）。用手机打开 https://$site 看一下"
  fi
}
worker_fresh() { # the worker beats once at start, so a beat after `since` means the new worker runs
  local beat t; beat=$(sed -n 's/.*"lastBeatAt":"\([^"]*\)".*/\1/p' <<<"$1")
  [ -n "$beat" ] && t=$(date -d "$beat" +%s 2>/dev/null) || return 1
  [ "$t" -ge $(( $2 - 5 )) ]
}

# ---------------------------------------------------------------- rollback
if [ "$mode" = rollback ]; then
  say "回滚：把上一版代码放回去并重启。数据库不回滚（新加的表留着，旧代码不用它们）。"
  [ -d "$prev" ] || die "没有上一版代码（$prev 不存在）" "只能在更新过一次以后回滚"
  say "   现在：$(version_of "$dir")；回滚到：$(version_of "$prev")"
  confirm "确定回滚吗？" y || die "已取消，什么都没改"
  cp -p "$dir/deploy/.env" "$prev/deploy/.env"   # keep settings typed since the update
  mv "$dir" "$dir.swap" && mv "$prev" "$dir" && mv "$dir.swap" "$prev"
  t=$(date +%s)
  compose "$dir" up -d --build --remove-orphans || die "旧版本也没能启动" "把这个日志发给 agent：$log"
  verify "$t" || die "回滚后检查没通过" "把这个日志发给 agent：$log"
  say ""; say "完成：已回滚到 $(version_of "$dir")。再执行一次 --rollback 可以回到刚才的版本。日志：$log"
  exit 0
fi

# ---------------------------------------------------------------- 1. check
step 1 "检查"
say "   部署文件夹：$dir"
[ -f "$dir/deploy/.env" ] || die "$dir/deploy/.env 不存在" "第一次安装请用 deploy/deploy.sh"
[ ! -d "$dir/.git" ] || die "$dir 是 git 仓库" "git 仓库请用 deploy/deploy.sh（它会 git pull）"
command -v docker >/dev/null || die "没装 Docker" "先运行 deploy/deploy.sh 安装"
docker info >/dev/null 2>&1 || die "Docker 没在运行" "运行 systemctl start docker，然后再试"
if [ -z "$archive" ]; then
  archive=$(ls -1t "${PA_ARCHIVE_DIR:-$HOME}"/pa-*.tar.gz "${PA_ARCHIVE_DIR:-$HOME}"/pa.tar.gz 2>/dev/null | head -1 || true)
  [ -n "$archive" ] || die "在 ${PA_ARCHIVE_DIR:-$HOME} 找不到代码包 pa-*.tar.gz" "把 agent 发的 pa-….tar.gz 上传到这个文件夹，再运行一次"
fi
[ -f "$archive" ] || die "代码包不存在：$archive"
gzip -t "$archive" 2>/dev/null || die "代码包损坏（可能没传完）：$archive" "重新上传，再运行一次"
listing=$(tar tzf "$archive")
for f in package.json deploy/compose.yaml deploy/update.sh deploy/.env.example; do
  grep -qxF "$f" <<<"$listing" || die "代码包里没有 $f，不是本项目的代码包：$archive"
done
! grep -qxF deploy/.env <<<"$listing" || die "代码包里带了 deploy/.env（不应该有），为安全起见停下" "让 agent 重新打包"
new_version=$(tar xzf "$archive" -O deploy/VERSION 2>/dev/null | head -1 || echo 未知)
old_version=$(version_of "$dir")
ok "代码包：$(basename "$archive")"
say "   当前版本：$old_version"
say "   新版本：  $new_version"
if [ "$new_version" = "$old_version" ] && [ "$new_version" != 未知 ] && [ "$force" = 0 ]; then
  say ""; say "已经是这个版本，不用更新。要重新构建请加 --force。"; exit 0
fi
if [ -z "${PA_SKIP_DISK_CHECK:-}" ]; then
  free_kb=$(df -Pk "$HOME" | awk 'NR==2{print $4}')
  [ "$free_kb" -ge 2000000 ] || die "磁盘剩余不到 2 GB（$((free_kb / 1024)) MB）" \
    "清理旧镜像：docker image prune -f，然后再试"
fi
ok "Docker 在运行，磁盘够用"

# ---------------------------------------------------------------- 2. back up
step 2 "备份数据库和上传的文件"
if [ "$skip_backup" = 1 ]; then warn "按 --no-backup 跳过了备份"
else
  BACKUP_DIR="$backups" "$dir/deploy/backup.sh" || die "备份失败，什么都没改，网站照常运行" \
    "看上面的错误。数据库没在运行时，可以先 docker compose -f deploy/compose.yaml --env-file deploy/.env up -d postgres；实在不行加 --no-backup（不推荐）"
  ok "备份在 $backups：$(ls -1t "$backups"/db-*.sql.gz 2>/dev/null | head -1 | xargs -r basename)"
fi

# ---------------------------------------------------------------- 3. unpack
step 3 "解包到新文件夹（网站还在跑旧版本）"
rm -rf "$staging"; mkdir -p "$staging"
tar xzf "$archive" -C "$staging"
cp -p "$dir/deploy/.env" "$staging/deploy/.env"; chmod 600 "$staging/deploy/.env"
ok "解包到 $staging，设置文件已带过去"
# Migration rehearsal (ADR 0048 amendment): the new version's database migrations run first on a copy of the
# backup just made, in a scratch database, and every row and memory line is counted. A failure stops here.
if [ -f "$staging/deploy/migration-rehearsal.sh" ]; then
  if [ "$skip_backup" = 1 ] || [ "$skip_rehearsal" = 1 ]; then warn "没有做数据库升级预演（跳过了备份或加了 --no-rehearsal）"
  else
    say "   数据库升级预演：在备份的副本上先跑一遍新版本的数据库升级，核对数据一条没少"
    if ! BACKUP_DIR="$backups" bash "$staging/deploy/migration-rehearsal.sh" "" "$staging/app/server/db/migrations" 2>&1 |
      sed 's/^/   /'; then
      rm -rf "$staging"
      die "数据库升级预演没通过。什么都没改，网站照常运行" "把这个日志发给 agent：$log"
    fi
    ok "数据库升级预演通过"
  fi
fi

# ---------------------------------------------------------------- 4. settings
step 4 "检查设置文件 deploy/.env"
envf="$staging/deploy/.env"
if grep -q $'\r' "$envf"; then sed -i 's/\r$//' "$envf"; ok "去掉了 Windows 换行符"; fi
[ -z "$(tail -c1 "$envf")" ] || echo >> "$envf"
bad=0; n=0
while IFS= read -r line; do
  n=$((n + 1))
  [[ -z "${line//[[:space:]]/}" || "$line" =~ ^[[:space:]]*# ]] && continue
  key="${line%%=*}"
  if [[ "$line" != *=* ]]; then say "   第 $n 行没有等号（应写成 名字=值）"; bad=1
  elif [[ "$key" =~ [[:space:]] ]]; then say "   第 $n 行：等号前不能有空格（${key//[[:space:]]/}）"; bad=1
  elif [[ ! "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then say "   第 $n 行：名字不对（只能有字母、数字、下划线）"; bad=1
  elif [[ "${line#*=}" =~ ^[[:space:]] ]]; then say "   第 $n 行（$key）：等号后不能有空格"; bad=1
  fi
done < "$envf"
[ "$bad" = 0 ] || die "设置文件有格式错误（见上面，值没有显示）" "nano $dir/deploy/.env 改好这几行，再运行一次。网站照常运行"
dups=$(grep -oE '^[A-Za-z_][A-Za-z0-9_]*=' "$envf" | sort | uniq -d | tr -d = | tr '\n' ' ')
[ -z "$dups" ] || warn "这些设置写了两次，以最后一行为准：$dups"

ask() { # ask KEY "说明" secret|plain [default]
  local k="$1" v=""
  interactive || [ -n "${4:-}" ] || die "缺少设置 $k（$2）" "在终端里直接运行本脚本，它会问你；或 nano $dir/deploy/.env 填好"
  if interactive; then
    say "   缺少 $k：$2"
    while [ -z "$v" ]; do
      if [ "$3" = secret ]; then read -r -s -p "   请输入（输入时不显示）: " v; echo
      else read -r -p "   请输入${4:+（直接回车用 $4）}: " v; v="${v:-${4:-}}"; fi
      [[ "$v" =~ [[:space:]] && "$3" = secret ]] && { say "   不能有空格，请重输"; v=""; }
    done
  else v="$4"; fi
  env_set "$envf" "$k" "$v"; ok "$k 已写入"
}
for k in POSTGRES_PASSWORD PA_APP_PASSWORD PA_SYSTEM_PASSWORD; do
  [ -n "$(env_get "$envf" "$k")" ] || die "数据库密码 $k 是空的。不能新生成：数据库里已经存着旧密码" \
    "从旧备份里的 deploy/.env 找回这一行，填进 $dir/deploy/.env"
done
site=$(env_get "$envf" SITE_ADDRESS)
if [ -z "$site" ]; then
  ip=$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
  ask SITE_ADDRESS "网站地址，不带 https://" plain "${ip:+${ip//./-}.sslip.io}"
  site=$(env_get "$envf" SITE_ADDRESS)
fi
[[ "$site" != http* ]] || die "SITE_ADDRESS 不要带 http:// 或 https://" "nano $dir/deploy/.env 改成只写地址"
[ -n "$(env_get "$envf" PUBLIC_BASE_URL)" ] || { env_set "$envf" PUBLIC_BASE_URL "https://$site"; ok "PUBLIC_BASE_URL 设为 https://$site"; }
[ -n "$(env_get "$envf" MODEL_API_KEY)" ] || ask MODEL_API_KEY "模型 key（百炼）" secret
# Model switch (2026-11-16): the quota of deepseek-v4.1-flash ran out; a host that names it moves on.
if [ "$(env_get "$envf" MODEL_NAME)" = "deepseek-v4.1-flash" ]; then
  env_set "$envf" MODEL_NAME deepseek-v4.1-flash-1017; ok "模型换成 deepseek-v4.1-flash-1017（原模型额度用完）"
fi
# Settings that are new in this version: add them with the example's default (empty = feature off).
added=""
while IFS= read -r line; do
  [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)= ]] || continue
  k="${BASH_REMATCH[1]}"
  grep -qE "^$k=" "$envf" && continue
  [ -n "$added" ] || printf '\n# Added by deploy/update.sh on %s (defaults from deploy/.env.example)\n' "$(date +%F)" >> "$envf"
  printf '%s\n' "$line" >> "$envf"; added="$added $k"
done < "$staging/deploy/.env.example"
[ -z "$added" ] || ok "新版本新增的设置，已按默认值加上（空 = 功能关闭）：$added"
# Web Push test key (RM01 C): any 32 random bytes; not tied to stored data, so safe to create here.
[ -n "$(env_get "$envf" VAPID_PRIVATE_KEY)" ] || {
  env_set "$envf" VAPID_PRIVATE_KEY "$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n')"
  ok "VAPID_PRIVATE_KEY 已生成（任务提醒用）"
}
[ -n "$(env_get "$envf" SUPPORT_CONTACT)" ] || warn "SUPPORT_CONTACT 是空的：登录页不显示联系方式"
compose "$staging" config -q 2>"$staging/compose-error.txt" || {
  sed 's/^/   /' "$staging/compose-error.txt"
  die "设置文件和新版本对不上（见上面）" "nano $staging/deploy/.env 改好，复制回 $dir/deploy/.env，再运行一次。网站照常运行"
}
rm -f "$staging/compose-error.txt"
ok "设置文件检查通过"

# ---------------------------------------------------------------- 5. swap, build, restart
step 5 "换上新代码，构建并重启（约 2 到 10 分钟）"
rm -rf "$prev"
mv "$dir" "$prev" && mv "$staging" "$dir"
ok "旧代码留在 $prev（回滚用）"
restart_at=$(date +%s)
if ! compose "$dir" build; then
  mv "$dir" "$staging" && mv "$prev" "$dir"
  die "构建失败。已放回旧代码，网站还在跑旧版本，什么都没坏" "把这个日志发给 agent：$log"
fi
ok "构建完成"
restart_at=$(date +%s)
if ! compose "$dir" up -d --remove-orphans; then
  compose "$dir" logs --tail 30 migrate 2>/dev/null | sed 's/^/   /' || true
  say ""; say "!! 启动失败（常见原因：数据库升级 migrate 出错，见上面）。网站可能打不开。"
  if confirm "现在回滚到旧版本 $old_version 吗？" y; then exec "$dir/deploy/update.sh" --rollback; fi
  die "没有回滚" "回滚：$dir/deploy/update.sh --rollback；日志发给 agent：$log"
fi
# The proxy mounts deploy/Caddyfile by path; recreate it so it reads the file in the new folder.
compose "$dir" up -d --no-deps --force-recreate proxy >/dev/null 2>&1 || warn "代理 proxy 没能重建"
migrate_exit=$(compose "$dir" ps -a --format '{{.Service}} {{.ExitCode}}' 2>/dev/null | awk '$1=="migrate"{print $2}')
[ "${migrate_exit:-0}" = 0 ] || warn "migrate 退出码 $migrate_exit"
compose "$dir" logs migrate 2>/dev/null | grep -iE 'migrations? applied|applied' | tail -2 | sed 's/^/   /' || true
ok "已重启"

# ---------------------------------------------------------------- 6. verify
step 6 "检查新版本是否正常（最多等 ${PA_VERIFY_TIMEOUT:-180} 秒）"
if ! verify "$restart_at"; then
  compose "$dir" logs --tail 20 api worker 2>/dev/null | sed 's/^/   /' || true
  say ""; say "!! 新版本没有通过检查（见上面）。"
  if confirm "现在回滚到旧版本 $old_version 吗？" n; then exec "$dir/deploy/update.sh" --rollback; fi
  die "没有回滚" "回滚：$dir/deploy/update.sh --rollback；日志发给 agent：$log"
fi
docker image prune -f >/dev/null 2>&1 || true
# Old packages (owner, 2026-11-16): several pa-*.tar.gz in one folder broke the "tar xzf ~/pa-*.tar.gz"
# command. Keep only the one just installed; rollback uses the .prev folder, not a package.
old_pkgs=$(ls -1 "$(dirname "$archive")"/pa-*.tar.gz "$(dirname "$archive")"/pa.tar.gz 2>/dev/null | grep -vxF "$archive" || true)
if [ -n "$old_pkgs" ]; then
  n=$(wc -l <<<"$old_pkgs" | tr -d ' ')
  xargs -d '\n' rm -f <<<"$old_pkgs"
  ok "删掉了 $n 个旧代码包，只留 $(basename "$archive")"
fi
say ""
say "完成：$old_version → $new_version，用时 $(( ($(date +%s) - started) / 60 )) 分钟。"
say "   下一步：用手机打开 https://$site 发一条消息试试。"
say "   出问题可以回滚：$dir/deploy/update.sh --rollback"
say "   日志：$log"
