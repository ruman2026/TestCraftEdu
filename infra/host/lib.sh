# Shared by the host scripts (DEPLOYMENT §5, §7). Runs on the VPS as root from systemd timers.
HSC_DIR=${HSC_DIR:-/opt/hsc}           # Compose files and .env with IMAGE_TAG, DB_TAG, BACKUP_TAG
HSC_VOLUME=${HSC_VOLUME:-/srv/hsc}     # the 60 GB volume
HSC_STATE=${HSC_STATE:-/srv/hsc/staging}
HSC_PROJECT=${HSC_PROJECT:-hsc}        # changed only by scripts/memory-test.sh

# Container id of a running project service. Always filtered by the Compose project label: the host
# runs other sites whose containers must never be touched or sampled.
service_id() {
  docker ps -q --filter "label=com.docker.compose.project=$HSC_PROJECT" \
    --filter "label=com.docker.compose.service=$1" --filter status=running | head -n 1
}

# Line protocol on stdin -> worker (apps/worker/src/monitoring/host-input.ts). Status 2 means stored
# with unreadable lines.
ingest() {
  local worker status=0
  worker=$(service_id worker)
  [ -n "$worker" ] || { echo 'the worker is not running' >&2; return 1; }
  docker exec -i -e NODE_OPTIONS=--max-old-space-size=32 "$worker" \
    node apps/worker/dist/scripts/ingest.js || status=$?
  [ "$status" = 0 ] || [ "$status" = 2 ]
}

# For when the worker, which sends every other alert, cannot be reached. At most one an hour.
alert_direct() {
  local env=${HSC_ALERT_ENV:-/srv/hsc/env/alert.env} mark=$HSC_STATE/alert-direct.sent
  [ -r "$env" ] || return 0
  [ -z "$(find "$mark" -mmin -60 2>/dev/null)" ] || return 0
  local TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID
  . "$env"
  # The URL holds the bot token: pass it on stdin so it does not show in `ps`.
  printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$TELEGRAM_BOT_TOKEN" |
    curl -fsS -o /dev/null -K - --data-urlencode "chat_id=$TELEGRAM_CHAT_ID" \
      --data-urlencode "text=[TestCraftEdu host] $1" && touch "$mark"
}
