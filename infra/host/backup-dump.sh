#!/usr/bin/env bash
# Nightly encrypted dump (PRD M.9). Success is recorded; the worker alerts after 26 hours without one.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
docker compose --project-directory "$HSC_DIR" -f "$HSC_DIR/docker-compose.yml" --profile ops \
  run --rm -T backup
echo 'BACKUP dump ok' | ingest
