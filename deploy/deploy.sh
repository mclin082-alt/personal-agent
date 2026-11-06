#!/usr/bin/env bash
# Run on the pilot host from the repository root: ./deploy/deploy.sh
# First run: installs Docker if missing, writes deploy/.env with random database passwords and the address
# <public-ip>.sslip.io, then stops so the owner can enter MODEL_API_KEY. Second run: builds and starts everything.
# Secrets go only into deploy/.env (untracked) and are never printed.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh -s -- --mirror Aliyun
fi

if [ ! -f deploy/.env ]; then
  ip="$(curl -fsS https://ifconfig.me || curl -fsS https://api.ipify.org)"
  site="${ip//./-}.sslip.io"
  {
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)"
    echo "PA_APP_PASSWORD=$(openssl rand -hex 16)"
    echo "PA_SYSTEM_PASSWORD=$(openssl rand -hex 16)"
    echo "SITE_ADDRESS=$site"
    echo "PUBLIC_BASE_URL=https://$site"
    echo "MODEL_API_KEY="
  } > deploy/.env
  chmod 600 deploy/.env
  echo "Created deploy/.env. Enter your model key on the MODEL_API_KEY line (nano deploy/.env), then run this script again."
  exit 0
fi

# Update from git only when this is a checkout; an uploaded archive has no .git and is used as is.
[ -d .git ] && GIT_TERMINAL_PROMPT=0 git pull --ff-only || true
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d --build
docker compose -f deploy/compose.yaml --env-file deploy/.env ps
echo "Site: https://$(grep '^SITE_ADDRESS=' deploy/.env | cut -d= -f2)"
echo "Invite code: docker compose -f deploy/compose.yaml --env-file deploy/.env run --rm api pnpm admin invite"
