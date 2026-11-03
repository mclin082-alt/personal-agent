#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
docker compose --env-file app/chat/.env \
  --env-file scripts/runtime-m1/private/m1.env \
  --env-file scripts/personal-vm/private/chat.env \
  -f app/chat/compose.yaml -f app/chat/compose.cloud.yaml \
  -f scripts/runtime-m1/compose.yaml -f scripts/personal-vm/compose.chat.yaml "$@"
