#!/usr/bin/env bash
# The restore test (PRD M.11): newest dump -> empty scratch database -> manifest, integrity queries and
# versionHash recomputation. Used by CI (against MinIO) and by the monthly workflow (against R2).
#   restore-test.sh <backup-image> <docker-network>
# Environment: the WAL-G style bucket settings, AGE_IDENTITY_FILE, and PGHOST/PGPORT/PGUSER/PGPASSWORD/
# PGDATABASE of the empty database as seen from a container on that network, plus DATABASE_URL for the
# same database as seen from here. Off the VPS only.
set -euo pipefail
export MSYS_NO_PATHCONV=1
image=$1
network=$2
identity=$AGE_IDENTITY_FILE
command -v cygpath >/dev/null && identity=$(cygpath -m "$identity")

docker run --rm --network "$network" \
  -e WALG_S3_PREFIX -e AWS_ENDPOINT -e AWS_REGION -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY \
  -e BACKUP_S3_PROVIDER -e MAX_DUMP_AGE_HOURS \
  -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE \
  -e AGE_IDENTITY_FILE=/identity -v "$identity:/identity:ro" \
  "$image" /scripts/restore-check.sh

pnpm --filter @hsc/worker exec tsx src/scripts/verify-version-hashes.ts
