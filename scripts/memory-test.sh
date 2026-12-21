#!/usr/bin/env bash
# PRD B.1 criterion 11: all project containers stay under 4 GB while importing 2,000 questions.
# Runs the production Compose file (infra/docker-compose.memtest.yml swaps images and secrets), the
# real wizard, the real host sampler and then a nightly dump, sampling `docker stats` throughout.
#   memory-test.sh <app-image> <db-image> <backup-image> [records]
# Needs Docker and `pnpm --filter @hsc/web exec playwright install chromium`. Uses port 3100.
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
export MEM_APP_IMAGE=$1 MEM_DB_IMAGE=$2 MEM_BACKUP_IMAGE=$3
records=${4:-2000}
BASE=http://localhost:3100
PROJECT=hsc-mem
PASS=memtest_password
EMAIL=memtest-admin@example.com
USER_PASS=correct-horse-battery
work=$(mktemp -d)
hostwork=$work
command -v cygpath >/dev/null && hostwork=$(cygpath -m "$work")
export MEM_DIR=$hostwork IMAGE_TAG=local DB_TAG=local BACKUP_TAG=local
compose() {
  docker compose -p $PROJECT -f infra/docker-compose.yml -f infra/docker-compose.memtest.yml "$@"
}
SAMPLER_PID=
cleanup() {
  status=$?
  [ -n "$SAMPLER_PID" ] && kill "$SAMPLER_PID" 2>/dev/null
  [ $status -ne 0 ] && compose logs --tail 40 web worker db 2>&1
  compose --profile deploy --profile ops down -v >/dev/null 2>&1
  [ -d "$work" ] && rm -r -- "$work"
  exit $status
}
trap cleanup EXIT

echo "$PASS" >"$work/pg_owner_password"
docker run --rm "$MEM_BACKUP_IMAGE" age-keygen -pq=false >"$work/identity" 2>/dev/null
cat >"$work/walg.env" <<EOF
WALG_S3_PREFIX=s3://hsc-backups/wal
AWS_ENDPOINT=http://minio:9000
AWS_REGION=us-east-1
AWS_S3_FORCE_PATH_STYLE=true
AWS_ACCESS_KEY_ID=memadmin
AWS_SECRET_ACCESS_KEY=$PASS
WALG_LIBSODIUM_KEY=$(head -c 32 /dev/urandom | base64)
WALG_LIBSODIUM_KEY_TRANSFORM=base64
WALG_COMPRESSION_METHOD=brotli
BACKUP_S3_PROVIDER=Minio
EOF
printf 'AGE_PUBLIC_KEY=%s\nPGPASSWORD=%s\n' \
  "$(sed -n 's/^# public key: //p' "$work/identity")" "$PASS" >"$work/backup.env"
printf 'MINIO_ROOT_USER=memadmin\nMINIO_ROOT_PASSWORD=%s\n' "$PASS" >"$work/minio.env"
r2="R2_ENDPOINT=http://minio:9000
R2_ACCESS_KEY_ID=memadmin
R2_SECRET_ACCESS_KEY=$PASS
R2_MEDIA_BUCKET=media
R2_PRIVATE_BUCKET=private
R2_REGION=us-east-1"
echo "DATABASE_URL=postgresql://hsc_owner:$PASS@db:5432/hsc" >"$work/migrate.env"
cat >"$work/web.env" <<EOF
DATABASE_URL=postgresql://app_web:$PASS@db:5432/hsc
BETTER_AUTH_URL=$BASE
BETTER_AUTH_SECRET=memtest-secret-memtest-secret-memtest
BETTER_AUTH_TRUSTED_ORIGINS=$BASE
AUDIT_IP_HASH_SECRET=memtest-hash-memtest-hash-memtest-hash
SUPPORT_CONTACT=support@example.com
$r2
EOF
# Alerts go nowhere (port 9): this measures memory, not delivery.
cat >"$work/worker.env" <<EOF
DATABASE_URL=postgresql://app_worker:$PASS@db:5432/hsc
EMAIL_PROVIDER=resend
EMAIL_API_KEY=memtest-never-used
TELEGRAM_API_BASE=http://127.0.0.1:9
TELEGRAM_BOT_TOKEN=x
TELEGRAM_CHAT_ID=x
$r2
EOF

echo '── start database, MinIO and buckets; migrate'
compose up -d --wait db minio
compose run --rm -T --no-deps backup bash -c "
  export RCLONE_CONFIG=/dev/null RCLONE_CONFIG_M_TYPE=s3 RCLONE_CONFIG_M_PROVIDER=Minio \
    RCLONE_CONFIG_M_ENDPOINT=http://minio:9000 RCLONE_CONFIG_M_ACCESS_KEY_ID=memadmin \
    RCLONE_CONFIG_M_SECRET_ACCESS_KEY=$PASS
  for b in hsc-backups media private; do rclone mkdir --retries 20 m:\$b; done"
compose --profile deploy run --rm -T migrate >/dev/null
for r in app_web app_worker backup; do
  compose exec -T db psql -X -q -U hsc_owner -d hsc -c "ALTER ROLE $r PASSWORD '$PASS'"
done
# The named volumes start root-owned; on the VPS these directories are created with these owners.
compose run --rm -T --no-deps --user root web chown 1001:1001 /srv/hsc/staging/imports
compose run --rm -T --no-deps --user root backup chown postgres:postgres /staging
compose up -d --wait worker web
compose exec -T worker node apps/worker/dist/scripts/seed-academic.js >/dev/null

echo '── create the Content Admin'
curl -fsS "$BASE/api/auth/sign-up/email" -H 'content-type: application/json' \
  -H "origin: $BASE" -d "{\"email\":\"$EMAIL\",\"password\":\"$USER_PASS\",\"name\":\"Memory test\"}" >/dev/null
# Direct insert, as the E2E suite does: grant-role.js would force a password reset on this account.
compose exec -T db psql -X -q -v ON_ERROR_STOP=1 -U hsc_owner -d hsc -c \
  "INSERT INTO \"UserRole\" (\"userId\", role) SELECT id, 'CONTENT_ADMIN' FROM \"User\" WHERE email = '$EMAIL'"

# Every project container except MinIO, which stands in for R2 (outside the allocation).
sample() {
  local ids
  mapfile -t ids < <(docker ps -q --filter label=com.docker.compose.project=$PROJECT)
  docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' "${ids[@]}" | grep -v -- '-minio-' || true
  echo ---
}
(
  n=0
  while true; do
    sample >>"$work/samples" 2>/dev/null || true
    n=$((n + 1))
    # The host's per-minute job runs inside the worker's limit: exercise it under load.
    if [ $((n % 6)) = 1 ]; then
      HSC_PROJECT=$PROJECT HSC_VOLUME=$work HSC_STATE=$work HSC_ALERT_ENV=/nonexistent \
        bash infra/host/sample.sh >>"$work/sampler.log" 2>&1 || echo FAILED >>"$work/sampler.log"
    fi
    sleep 3
  done
) &
SAMPLER_PID=$!

echo "── import $records questions through the wizard"
(cd apps/web && node e2e/memory-import.mjs "$BASE" $EMAIL $USER_PASS "$records")
count=$(compose exec -T db psql -X -qAt -U hsc_owner -d hsc -c 'SELECT count(*) FROM "Question"')
[ "$count" = "$records" ] || { echo "only $count questions were saved" >&2; exit 1; }

echo '── nightly dump on the imported data'
compose --profile ops run --rm -T backup

kill $SAMPLER_PID
wait $SAMPLER_PID 2>/dev/null || true
SAMPLER_PID=

echo '── results'
[ -z "${MEM_SAMPLES_OUT:-}" ] || cp "$work/samples" "$MEM_SAMPLES_OUT"
! grep -q FAILED "$work/sampler.log" || { cat "$work/sampler.log" >&2; exit 1; }
for c in $(compose ps -aq db web worker); do
  [ "$(docker inspect --format '{{.State.OOMKilled}} {{.RestartCount}}' "$c")" = 'false 0' ] ||
    { docker inspect --format '{{.Name}} OOM={{.State.OOMKilled}} restarts={{.RestartCount}}' "$c" >&2; exit 1; }
done
awk '
  function mib(s,  n) { n = s + 0; if (s ~ /GiB/) return n * 1024; if (s ~ /KiB/) return n / 1024; return n }
  $0 == "---" { samples++; if (sum > peakSum) peakSum = sum; sum = 0; next }
  {
    name = $1; used = mib($2); limit = mib($4)
    sum += used
    if (used > peak[name]) { peak[name] = used; cap[name] = limit }
  }
  END {
    for (name in peak) {
      printf "%-26s peak %7.0f MiB of %5.0f MiB (%2.0f%%)\n", name, peak[name], cap[name], 100 * peak[name] / cap[name]
      if (peak[name] > 0.9 * cap[name]) bad = 1
    }
    printf "%d samples; peak of the sum %.0f MiB (limit 4096)\n", samples, peakSum
    exit bad || peakSum > 4096 || samples < 3
  }' "$work/samples"
echo 'memory test passed'
