#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mode="${1:-}"
shift || true
export CHAT_RUNTIME_CONFIG="./private/librechat.$mode.yaml"
if [[ "${1:-}" == up ]]; then
  python3 render.py "$mode"
fi
if [[ "$mode" != smoke && "${1:-}" == up ]]; then
  python3 preflight.py "$mode"
fi
case "$mode" in
  smoke) exec docker compose --env-file private/smoke.env -p personal-agent-chat-smoke -f compose.yaml -f compose.smoke.yaml "$@" ;;
  local) exec docker compose --env-file .env -p personal-agent-chat -f compose.yaml "$@" ;;
  cloud) exec docker compose --env-file .env -p personal-agent-chat -f compose.yaml -f compose.cloud.yaml "$@" ;;
  *) echo 'Usage: bash run.sh smoke|local|cloud <compose command>'; exit 2 ;;
esac
