#!/usr/bin/env bash
# Every minute: container memory/CPU, disk use and OOM kills, piped into the worker (PRD M.12).
set -euo pipefail
. "$(dirname "$0")/lib.sh"

mapfile -t ids < <(docker ps -q --filter "label=com.docker.compose.project=$HSC_PROJECT")
# With no ids, `docker stats` would report every container on the host.
[ "${#ids[@]}" -gt 0 ] || { alert_direct 'No project containers are running.'; exit 1; }

now=$(date +%s)
since=$(cat "$HSC_STATE/oom.since" 2>/dev/null || echo $((now - 60)))
payload=$(
  docker stats --no-stream --format 'STAT {{json .}}' "${ids[@]}"
  df -B1 --output=used,size "$HSC_VOLUME" | tail -n 1 | awk '{print "DISK", $1, $2}'
  docker events --since "$since" --until "$now" --filter event=oom \
    --filter "label=com.docker.compose.project=$HSC_PROJECT" --format 'OOM {{.Time}} {{.Actor.Attributes.name}}'
)
if printf '%s\n' "$payload" | ingest; then
  echo "$now" >"$HSC_STATE/oom.since"
else
  alert_direct 'The resource sample could not be stored: check the worker and database containers.'
  exit 1
fi
