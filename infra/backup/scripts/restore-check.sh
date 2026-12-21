#!/usr/bin/env bash
# Restore the newest dump into an EMPTY database and prove it matches (PRD M.11, B.1 criterion 10):
# file checksums, per-table row counts and content checksums, then verify-restore.sql.
# Runs off the VPS only. Needs AGE_IDENTITY_FILE and PG* for the empty target. Never prints row data.
set -euo pipefail
cd "$(dirname "$0")"
. ./common.sh
: "${AGE_IDENTITY_FILE:?}" "${PGHOST:?}" "${PGUSER:?}" "${PGDATABASE:?}"

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
SRC="r2:$BUCKET/dumps/daily"
NAME=$(rclone lsf "$SRC" --include 'hsc-*.dump.age' | LC_ALL=C sort | tail -n 1)
[ -n "$NAME" ] || { echo 'restore-check: no dump found' >&2; exit 1; }
AGE_HOURS=$(( ($(date -u +%s) - $(date -u -d "$(echo "$NAME" | sed -E 's/hsc-(....)(..)(..)T(..)(..)(..)Z.*/\1-\2-\3 \4:\5:\6/')" +%s)) / 3600 ))
[ "$AGE_HOURS" -le "${MAX_DUMP_AGE_HOURS:-26}" ] ||
  { echo "restore-check: newest dump $NAME is ${AGE_HOURS} h old" >&2; exit 1; }

for f in "$NAME" "$NAME.manifest.age" "$NAME.sha256"; do rclone copyto "$SRC/$f" "$WORK/$f"; done
(cd "$WORK" && sha256sum -c --quiet "$NAME.sha256")

[ "$(psql -X -qAt -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")" = 0 ] ||
  { echo 'restore-check: the target database is not empty' >&2; exit 1; }
# Roles do not exist in a scratch database, so ownership and grants are skipped here.
# A real recovery keeps them: DEPLOYMENT §9.
age -d -i "$AGE_IDENTITY_FILE" "$WORK/$NAME" |
  pg_restore -d "$PGDATABASE" --no-owner --no-privileges --exit-on-error

age -d -i "$AGE_IDENTITY_FILE" "$WORK/$NAME.manifest.age" >"$WORK/expected"
psql -X -qAt -v ON_ERROR_STOP=1 -f manifest.sql >"$WORK/actual"
if ! diff <(cut -f1-3 "$WORK/expected") <(cut -f1-3 "$WORK/actual") >"$WORK/diff"; then
  echo 'restore-check: tables differ from the manifest:' >&2
  sed -n 's/^[<>] \([^\t]*\)\t.*/\1/p' "$WORK/diff" | sort -u >&2
  exit 1
fi
psql -X -qAt -v ON_ERROR_STOP=1 -f verify-restore.sql
echo "restore-check: $NAME restored; $(wc -l <"$WORK/actual") tables match the manifest"
