#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ "${1:-}" == up ]]; then
  python3 app/chat/preflight.py cloud
fi
# Never print merged config: it contains expanded secrets.
docker compose --env-file app/chat/.env --env-file scripts/runtime-m1/private/m1.env \
  -f app/chat/compose.yaml -f app/chat/compose.cloud.yaml \
  -f scripts/runtime-m1/compose.yaml "$@"
