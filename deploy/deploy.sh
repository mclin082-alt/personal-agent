#!/usr/bin/env bash
# Run on the pilot host from the repository root: ./deploy/deploy.sh
# Needs deploy/.env (untracked; see docs/delivery/stage1-s7a.md). Builds the image, migrates, starts everything.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f deploy/.env ] || { echo "deploy/.env is missing (copy deploy/.env.example)"; exit 1; }
git pull --ff-only
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d --build
docker compose -f deploy/compose.yaml --env-file deploy/.env ps
