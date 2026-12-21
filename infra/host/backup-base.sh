#!/usr/bin/env bash
# Weekly WAL-G base backup, run inside `db` (DEPLOYMENT §5 departure 2). Success is recorded; the
# worker alerts when the last success is older than 8 days.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
db=$(service_id db)
[ -n "$db" ] || { alert_direct 'Base backup: the database is not running.'; exit 1; }
docker exec -u postgres -e PGHOST=/var/run/postgresql -e PGUSER=hsc_owner -e PGDATABASE=hsc "$db" \
  wal-g backup-push /var/lib/postgresql/data
echo 'BACKUP base ok' | ingest
