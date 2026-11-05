#!/usr/bin/env bash
# PE01-E01 run: two users, timer wake with no client, manager restarted before the timer is due.
# Needs a running Docker daemon. Creates and removes containers/volumes named pa-pe01-*.
set -euo pipefail
cd "$(dirname "$0")"
export PE01_STATE_DIR="${PE01_STATE_DIR:-$(mktemp -d)}"
mkdir -p "$PE01_STATE_DIR"
rm -f "$PE01_STATE_DIR/timers.json"
M="node manager.mjs"
watch_b() { # record user B's state once a second, in the background
  while true; do echo "$(date -u +%T) $(docker inspect -f '{{.State.Status}}' pa-pe01-b 2>/dev/null)"; sleep 1; done
}

for u in a b; do docker rm -f "pa-pe01-$u" >/dev/null 2>&1 || true; docker volume rm "pa-pe01-$u-data" >/dev/null 2>&1 || true; done
$M init a
$M init b
echo "--- asleep after init: a=$(docker inspect -f '{{.State.Status}}' pa-pe01-a) b=$(docker inspect -f '{{.State.Status}}' pa-pe01-b)"

watch_b > "$PE01_STATE_DIR/b-states.log" & WB=$!

echo "--- 1. cold wake (stop mode): timer due in 10 s; manager runs 3 s, is stopped, then started again"
$M schedule a +10 remind stop
$M run --for 3
echo "(manager stopped; no manager and no client for 4 s)"; sleep 4
$M run --for 8

echo "--- 2. second cold wake: output from run 1 must still be there"
$M schedule a +2 remind stop
$M run --for 5

echo "--- 3. warm wake (pause mode): three timers, environment frozen in memory between them"
docker start pa-pe01-a >/dev/null && docker pause pa-pe01-a
for s in 2 4 6; do $M schedule a +$s remind pause; done
$M run --for 8
echo "paused-state memory of a: $(docker stats --no-stream --format '{{.MemUsage}}' pa-pe01-a)"
docker unpause pa-pe01-a >/dev/null && docker stop -t 1 pa-pe01-a >/dev/null

kill $WB 2>/dev/null || true
echo "--- 4. isolation: mounts of a, and whether b's volume is visible from a"
docker inspect -f '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{"\n"}}{{end}}' pa-pe01-a
docker start pa-pe01-a >/dev/null
docker exec pa-pe01-a sh -c 'ls /data; cat /proc/mounts | grep -c pa-pe01-b || true'
echo "network interfaces in a: $(docker exec pa-pe01-a sh -c 'ls /sys/class/net | tr "\n" " "')"
docker stop -t 1 pa-pe01-a >/dev/null

echo "--- 5. sleeping cost: states, memory, disk"
echo "a=$(docker inspect -f '{{.State.Status}}' pa-pe01-a) b=$(docker inspect -f '{{.State.Status}}' pa-pe01-b)"
docker system df -v --format '{{json .Volumes}}' | tr ',' '\n' | grep -A3 -E 'pa-pe01' | grep -E 'Name|Size' || true
echo "distinct B states seen during the run: $(awk '{print $2}' "$PE01_STATE_DIR/b-states.log" | sort | uniq -c | tr '\n' ' ')"

echo "--- 6. timer table"
$M status | node -e 'const t=JSON.parse(require("fs").readFileSync(0));for(const x of t)console.log(x.user,x.mode,x.status,"late",x.lateMs,"ms wake",x.wakeMs,"job",x.jobMs,"sleep",x.sleepMs,"out",x.out,"before",x.before)'
