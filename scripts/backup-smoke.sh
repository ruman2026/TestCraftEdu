#!/usr/bin/env bash
# The whole backup chain with the real images, MinIO standing in for R2 (PRD M.9-M.11, fix #17):
#   WAL archiving -> base backup -> point-in-time restore -> encrypted dump -> restore test ->
#   recovery with roles -> a broken archive raises the alert within 2 minutes.
#   backup-smoke.sh <db-image> <backup-image>
# Needs Docker, `pnpm db:generate` and `pnpm --filter @hsc/worker build`. Proves nothing about R2 itself.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
DB_IMAGE=$1
BACKUP_IMAGE=$2
MINIO=cgr.dev/chainguard/minio@sha256:c20251e189233dc49ed79646784d8ffa01ce5571f9a77754d2a53af0447ab904
NET=hsc-backup-smoke
P=hsc-smoke # container and volume prefix
DB_PORT=55432
STUB_PORT=55480
PASS=smoke_password
work=$(mktemp -d)
WORKER_PID= STUB_PID=

hostpath() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi; }
cleanup() {
  status=$?
  [ -n "$WORKER_PID" ] && kill "$WORKER_PID" 2>/dev/null || true
  [ -n "$STUB_PID" ] && kill "$STUB_PID" 2>/dev/null || true
  [ $status -ne 0 ] && docker logs --tail 40 $P-db 2>&1 || true
  docker rm -f $P-db $P-minio $P-pitr $P-scratch >/dev/null 2>&1 || true
  docker volume rm $P-pgdata $P-pitr >/dev/null 2>&1 || true
  docker network rm $NET >/dev/null 2>&1 || true
  rm -rf "$work"
  exit $status
}
trap cleanup EXIT
step() { echo "── $*"; }

export WALG_S3_PREFIX=s3://hsc-backups/wal AWS_ENDPOINT=http://$P-minio:9000 AWS_REGION=us-east-1 \
  AWS_ACCESS_KEY_ID=smokeadmin AWS_SECRET_ACCESS_KEY=$PASS AWS_S3_FORCE_PATH_STYLE=true \
  WALG_LIBSODIUM_KEY_TRANSFORM=base64 WALG_COMPRESSION_METHOD=brotli BACKUP_S3_PROVIDER=Minio
WALG_LIBSODIUM_KEY=$(head -c 32 /dev/urandom | base64)
export WALG_LIBSODIUM_KEY
walg_env=(-e WALG_S3_PREFIX -e AWS_ENDPOINT -e AWS_REGION -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY
  -e AWS_S3_FORCE_PATH_STYLE -e WALG_LIBSODIUM_KEY -e WALG_LIBSODIUM_KEY_TRANSFORM
  -e WALG_COMPRESSION_METHOD -e BACKUP_S3_PROVIDER)

docker run --rm "$BACKUP_IMAGE" age-keygen >"$work/identity"
chmod 644 "$work/identity" # read by the postgres user inside the restore container
AGE_PUBLIC_KEY=$(sed -n 's/^# public key: //p' "$work/identity")

step 'start MinIO and the database image with the production postgresql.conf'
docker network create $NET >/dev/null
docker run -d --name $P-minio --network $NET -e MINIO_ROOT_USER=$AWS_ACCESS_KEY_ID \
  -e MINIO_ROOT_PASSWORD=$PASS $MINIO server /data >/dev/null
rclone_env=(-e RCLONE_CONFIG=/dev/null -e RCLONE_CONFIG_R2_TYPE=s3 -e RCLONE_CONFIG_R2_PROVIDER=Minio
  -e RCLONE_CONFIG_R2_ENDPOINT=$AWS_ENDPOINT -e RCLONE_CONFIG_R2_ACCESS_KEY_ID=$AWS_ACCESS_KEY_ID
  -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=$PASS)
docker run --rm --network $NET "${rclone_env[@]}" "$BACKUP_IMAGE" \
  rclone mkdir --retries 20 --low-level-retries 20 r2:hsc-backups
start_db() {
  docker run -d --name $P-db --network $NET -p 127.0.0.1:$DB_PORT:5432 --shm-size 256m \
    -e POSTGRES_DB=hsc -e POSTGRES_USER=hsc_owner -e POSTGRES_PASSWORD=$PASS "${walg_env[@]}" \
    -v $P-pgdata:/var/lib/postgresql/data \
    -v "$(hostpath "$PWD/infra/postgres/postgresql.conf"):/etc/postgresql/postgresql.conf:ro" \
    "$DB_IMAGE" postgres -c config_file=/etc/postgresql/postgresql.conf >/dev/null
  # -h: the image's first-start server listens on the socket only, so this waits for the real one.
  for _ in $(seq 1 60); do
    docker exec $P-db pg_isready -q -h 127.0.0.1 -U hsc_owner -d hsc && return
    sleep 1
  done
  echo 'database did not start' >&2
  return 1
}
start_db
psql_db() { docker exec -i $P-db psql -X -qAt -v ON_ERROR_STOP=1 -U hsc_owner -d "${DB:-hsc}" "$@"; }

step 'migrate, set role passwords and import the Golden Dataset'
export DATABASE_URL=postgresql://hsc_owner:$PASS@127.0.0.1:$DB_PORT/hsc
pnpm --filter @hsc/db migrate:deploy >/dev/null
for r in app_web app_worker backup; do psql_db -c "ALTER ROLE $r PASSWORD '$PASS'"; done
TEST_DATABASE_URL=$DATABASE_URL ASSET_STORE_DIR=$(hostpath "$work/assets") \
  pnpm --filter @hsc/worker exec tsx src/scripts/seed-backup-smoke.ts
versions=$(psql_db -c 'SELECT count(*) FROM "QuestionVersion"')
[ "$versions" -gt 0 ]

step 'base backup, as infra/host/backup-base.sh runs it'
docker exec -u postgres -e PGHOST=/var/run/postgresql -e PGUSER=hsc_owner -e PGDATABASE=hsc $P-db \
  wal-g backup-push /var/lib/postgresql/data

step 'a change after the base backup must survive through the archived WAL'
psql_db -c 'CREATE TABLE pitr_marker (at text); INSERT INTO pitr_marker VALUES ($$after-base$$)'
segment=$(psql_db -c 'SELECT pg_walfile_name(pg_switch_wal())')
for _ in $(seq 1 60); do
  [ "$(psql_db -c "SELECT last_archived_wal >= '$segment' FROM pg_stat_archiver")" = t ] && break
  sleep 1
done
[ "$(psql_db -c "SELECT last_archived_wal >= '$segment' AND failed_count = 0 FROM pg_stat_archiver")" = t ]

step 'point-in-time restore from the bucket alone'
docker run --rm --network $NET "${walg_env[@]}" -v $P-pitr:/var/lib/postgresql/data "$DB_IMAGE" bash -c '
  set -e
  d=/var/lib/postgresql/data
  chown postgres:postgres $d && chmod 700 $d
  gosu postgres wal-g backup-fetch $d LATEST
  echo "restore_command = '\''wal-g wal-fetch %f %p'\''" >>$d/postgresql.auto.conf
  gosu postgres touch $d/recovery.signal'
docker run -d --name $P-pitr --network $NET "${walg_env[@]}" -v $P-pitr:/var/lib/postgresql/data \
  "$DB_IMAGE" >/dev/null
for _ in $(seq 1 90); do
  [ "$(docker exec $P-pitr psql -X -qAt -U hsc_owner -d hsc -c 'SELECT pg_is_in_recovery()' 2>/dev/null)" = f ] && break
  sleep 1
done
[ "$(docker exec $P-pitr psql -X -qAt -U hsc_owner -d hsc -c 'SELECT at FROM pitr_marker')" = after-base ]
[ "$(docker exec $P-pitr psql -X -qAt -U hsc_owner -d hsc -c 'SELECT count(*) FROM "QuestionVersion"')" = "$versions" ]
docker rm -f $P-pitr >/dev/null
psql_db -c 'DROP TABLE pitr_marker'

step 'encrypted dump as the backup role, as the nightly job runs it'
docker run --rm --network $NET --user postgres --tmpfs /staging:mode=1777 "${walg_env[@]}" \
  -e AGE_PUBLIC_KEY="$AGE_PUBLIC_KEY" -e PGPASSWORD=$PASS -e PGHOST=$P-db "$BACKUP_IMAGE" /scripts/dump.sh

step 'restore test into an empty database'
psql_db -c 'CREATE DATABASE restore_scratch'
AGE_IDENTITY_FILE="$work/identity" PGHOST=$P-db PGPORT=5432 PGUSER=hsc_owner PGPASSWORD=$PASS \
  PGDATABASE=restore_scratch DATABASE_URL=postgresql://hsc_owner:$PASS@127.0.0.1:$DB_PORT/restore_scratch \
  bash scripts/restore-test.sh "$BACKUP_IMAGE" $NET

step 'recovery onto a new cluster keeps ownership and grants (DEPLOYMENT §9)'
docker run -d --name $P-scratch --network $NET -e POSTGRES_DB=hsc -e POSTGRES_USER=hsc_owner \
  -e POSTGRES_PASSWORD=$PASS postgres:17 >/dev/null
for _ in $(seq 1 60); do
  docker exec $P-scratch pg_isready -q -h 127.0.0.1 -U hsc_owner -d hsc && break
  sleep 1
done
docker run --rm --network $NET "${walg_env[@]}" -e PGHOST=$P-scratch -e PGUSER=hsc_owner -e PGDATABASE=hsc \
  -e PGPASSWORD=$PASS -v "$(hostpath "$work/identity"):/identity:ro" "$BACKUP_IMAGE" bash -c '
  set -euo pipefail
  cd /scripts && . ./common.sh
  name=$(rclone lsf r2:$BUCKET/dumps/daily --include "hsc-*.dump.age" | sort | tail -n 1)
  psql -X -q -v ON_ERROR_STOP=1 -f restore-roles.sql
  rclone cat r2:$BUCKET/dumps/daily/$name | age -d -i /identity | pg_restore -d hsc --exit-on-error'
scratch() { docker exec $P-scratch psql -X -qAt -U hsc_owner -d hsc -c "$1"; }
[ "$(scratch "SELECT has_table_privilege('app_web', '\"QuestionVersion\"', 'SELECT') AND NOT has_table_privilege('app_web', '\"QuestionVersion\"', 'DELETE') AND has_table_privilege('app_worker', 'resource_sample', 'INSERT')")" = t ]
[ "$(scratch "SELECT nspowner::regrole::text FROM pg_namespace WHERE nspname = 'pgboss'")" = app_worker ]

step 'a failing archive_command alerts within 2 minutes (fix #17)'
node scripts/telegram-stub.mjs $STUB_PORT >"$work/alerts" &
STUB_PID=$!
NODE_ENV=development DATABASE_URL=postgresql://app_worker:$PASS@127.0.0.1:$DB_PORT/hsc \
  ASSET_STORE_DIR=$(hostpath "$work/assets") TELEGRAM_API_BASE=http://127.0.0.1:$STUB_PORT \
  TELEGRAM_BOT_TOKEN=smoke TELEGRAM_CHAT_ID=smoke \
  node apps/worker/dist/worker.js >"$work/worker.log" 2>&1 &
WORKER_PID=$!
for _ in $(seq 1 60); do
  psql_db -c "SELECT 1 FROM system_health WHERE key = 'monitor.state'" | grep -q 1 && break
  sleep 1
done
docker rm -f $P-db >/dev/null
export WALG_S3_PREFIX=s3://no-such-bucket/wal
start_db
psql_db -c 'CREATE TABLE wal_probe (id int); SELECT pg_switch_wal()' >/dev/null
broken_at=$(date +%s)
until grep -q 'WAL archiving is failing' "$work/alerts"; do
  if [ $(($(date +%s) - broken_at)) -gt 120 ]; then
    cat "$work/alerts" "$work/worker.log" >&2
    echo 'no WAL alert within 2 minutes' >&2
    exit 1
  fi
  sleep 2
done
echo "alert after $(($(date +%s) - broken_at)) s"
echo 'backup smoke test passed'
