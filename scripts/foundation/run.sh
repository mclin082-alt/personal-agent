#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../work/LibreChat"
exec docker compose -p personal-agent-foundation \
  -f docker-compose.yml \
  -f ../../scripts/foundation/compose.override.yaml "$@"
