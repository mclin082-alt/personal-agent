#!/bin/sh
# Operate only the isolated LIA spike stack.
set -eu
task_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$task_root/work/LIA-Assistant"
exec docker compose -p personal-agent-lia -f docker-compose.prod.yml -f .local-spike/compose.override.yml "$@"
