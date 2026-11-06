#!/usr/bin/env bash
# One-command deploy on a fresh Ubuntu VM: installs Docker if missing, creates deploy/.env on first run
# (random database passwords, address <public-ip>.sslip.io), builds and starts everything.
# Secrets are written only to deploy/.env (untracked) and never printed.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh -s -- --mirror Aliyun
fi

if [ ! -f .env ]; then
  ip="$(curl -fsS https://ifconfig.me || curl -fsS https://api.ipify.org)"
  {
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)"
    echo "PA_APP_PASSWORD=$(openssl rand -hex 16)"
    echo "PA_SYSTEM_PASSWORD=$(openssl rand -hex 16)"
    echo "SITE_ADDRESS=${ip//./-}.sslip.io"
    echo "MODEL_API_KEY="
    echo 'MODEL_EXTRA_BODY={"enable_thinking":false}'
  } > .env
  chmod 600 .env
  echo "Created deploy/.env. Put your model key on the MODEL_API_KEY line (nano deploy/.env), then run this script again."
  [ -n "${SKIP_KEY_PAUSE:-}" ] || exit 0
fi

docker compose up -d --build
docker compose ps
echo
echo "Site: https://$(grep '^SITE_ADDRESS=' .env | cut -d= -f2)"
echo "First invite code: docker compose run --rm api pnpm admin invite"
