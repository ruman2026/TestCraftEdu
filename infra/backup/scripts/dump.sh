#!/usr/bin/env bash
# Nightly logical dump (PRD M.9, M.10): pg_dump | age, plus a manifest taken from the same snapshot.
# Weekly (Sunday) and monthly (1st) copies are decided in Asia/Dhaka time. Retention is R2 lifecycle.
set -euo pipefail
cd "$(dirname "$0")"
. ./common.sh
: "${AGE_PUBLIC_KEY:?}" "${PGPASSWORD:?}"
export PGHOST="${PGHOST:-db}" PGUSER="${PGUSER:-backup}" PGDATABASE="${PGDATABASE:-hsc}"

WORK=$(mktemp -d "${STAGING_DIR:-/staging}/dump.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
TS=$(date -u +%Y%m%dT%H%M%SZ)
NAME="hsc-$TS.dump.age"

# One REPEATABLE READ transaction stays open: pg_dump reads its snapshot, then the manifest does.
coproc SNAP { psql -X -qAt -v ON_ERROR_STOP=1; }
SNAP_PID=$SNAP_PID
printf '%s\n' \
  'SET idle_in_transaction_session_timeout = 0;' \
  'SET statement_timeout = 0;' \
  'BEGIN ISOLATION LEVEL REPEATABLE READ;' \
  'SELECT pg_export_snapshot();' >&"${SNAP[1]}"
read -r SNAPSHOT <&"${SNAP[0]}"

pg_dump -Fc --snapshot="$SNAPSHOT" | age -r "$AGE_PUBLIC_KEY" >"$WORK/$NAME"

printf '%s\n' "\\i $PWD/manifest.sql" '\echo __END__' >&"${SNAP[1]}"
: >"$WORK/manifest"
while IFS= read -r line <&"${SNAP[0]}"; do
  [ "$line" = __END__ ] && break
  printf '%s\n' "$line" >>"$WORK/manifest"
done
printf '%s\n' 'COMMIT;' '\q' >&"${SNAP[1]}"
wait "$SNAP_PID"
[ -s "$WORK/manifest" ] || { echo 'dump.sh: empty manifest' >&2; exit 1; }

age -r "$AGE_PUBLIC_KEY" <"$WORK/manifest" >"$WORK/$NAME.manifest.age"
(cd "$WORK" && sha256sum "$NAME" "$NAME.manifest.age" >"$NAME.sha256")

# Upload, then verify by re-reading the checksum file and comparing sizes (PRD M.10).
upload() {
  local dest="r2:$BUCKET/dumps/$1" f
  for f in "$NAME" "$NAME.manifest.age" "$NAME.sha256"; do
    rclone copyto "$WORK/$f" "$dest/$f"
    [ "$(rclone lsf --format s "$dest/$f")" = "$(stat -c %s "$WORK/$f")" ] ||
      { echo "dump.sh: size mismatch for $1/$f" >&2; exit 1; }
  done
  [ "$(rclone cat "$dest/$NAME.sha256")" = "$(cat "$WORK/$NAME.sha256")" ] ||
    { echo "dump.sh: checksum file mismatch in $1" >&2; exit 1; }
}
upload daily
[ "$(TZ=Asia/Dhaka date +%u)" = 7 ] && upload weekly
[ "$(TZ=Asia/Dhaka date +%d)" = 01 ] && upload monthly
echo "dump.sh: uploaded $NAME ($(stat -c %s "$WORK/$NAME") bytes, $(wc -l <"$WORK/manifest") tables)"
