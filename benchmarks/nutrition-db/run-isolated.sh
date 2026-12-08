#!/usr/bin/env bash
# Disposable, socket-only PostgreSQL for the nutrition persistence + RLS run.
# Run as a NON-ROOT user with no production credentials and no PG* variables.
#
#   APP=/path/to/pr185-checkout PGBIN=/usr/lib/postgresql/17/bin [EXTRA_SQL=file.sql] \
#     bash benchmarks/nutrition-db/run-isolated.sh [--pg16]
#
# Creates $WORK (default ~/mmval-nutrition) with a fresh cluster on a private
# socket directory, port 5434 (never the Phase 5 harness's /tmp:5433), loads the
# reviewed schema, runs run.js, writes evidence to $WORK/evidence, then stops the
# server. Aborts if the work directory or socket already exists.
set -euo pipefail
[ "$(id -u)" != 0 ] || { echo "run as a non-root user"; exit 2; }
env | grep '^PG' | grep -qv '^PGBIN=' && { echo "unset PG* connection variables first"; exit 2; }
[ -e "$HOME/.psqlrc" ] && { echo "~/.psqlrc present; refusing"; exit 2; }
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${APP:?set APP to the #185 checkout}"
PGBIN="${PGBIN:?set PGBIN to the PostgreSQL bin directory}"
WORK="${WORK:-$HOME/mmval-nutrition}"
PORT=5434
MODE="${1:-}"
[ -e "$WORK" ] && { echo "$WORK exists; refusing to reuse"; exit 2; }
umask 077; mkdir -p "$WORK/sock" "$WORK/evidence"
export PATH="$PGBIN:$PATH"
initdb -D "$WORK/data" -U mmsuper --auth-local=trust -E UTF8 --no-locale >"$WORK/initdb.log"
printf 'local all all trust\n' >"$WORK/data/pg_hba.conf"
pg_ctl -D "$WORK/data" -o "-c listen_addresses='' -c unix_socket_directories=$WORK/sock -p $PORT" -l "$WORK/server.log" -w start
trap 'pg_ctl -D "$WORK/data" -m fast stop >/dev/null' EXIT
P="psql -X -q -v ON_ERROR_STOP=1 -h $WORK/sock -p $PORT -U mmsuper"
$P -d postgres -c "CREATE DATABASE nutr_val"
node "$HERE/extract-schema.js" "$APP/supabase/schema/current-schema.sql" $MODE >"$WORK/evidence/nutrition-schema.sql"
$P -d nutr_val -f "$WORK/evidence/nutrition-schema.sql"
# Optional reviewed SQL applied after the schema (e.g. a proposed privilege change),
# recorded with its hash so the evidence states exactly what ran.
if [ -n "${EXTRA_SQL:-}" ]; then
  cp "$EXTRA_SQL" "$WORK/evidence/extra.sql"; sha256sum "$EXTRA_SQL" >"$WORK/evidence/extra.sql.sha256"
  if [ "$MODE" = --pg16 ]; then $P -d nutr_val -v pg16=1 -f "$EXTRA_SQL"; else $P -d nutr_val -f "$EXTRA_SQL"; fi
fi
{ echo "app_head=$(git -c safe.directory="$APP" -C "$APP" rev-parse HEAD)"; echo "node=$(node --version)"; $P -d postgres -Atc 'select version()';
  echo "listen_addresses=$($P -d postgres -Atc "show listen_addresses")"; sha256sum "$APP/nutrition.js" "$APP/food-quarantine.js" "$APP/supabase/schema/current-schema.sql"; } >"$WORK/evidence/environment.txt"
$P -d nutr_val -At -f "$HERE/metadata-fingerprint.sql" >"$WORK/evidence/meta-fp-isolated.json"
set +e
MM_APP_DIR="$APP" MM_PGHOST="$WORK/sock" MM_PGPORT=$PORT MM_PGDB=nutr_val MM_PGSUPER=mmsuper \
  MM_EVIDENCE="$WORK/evidence/nutrition-db.jsonl" node --test "$HERE/run.js" >"$WORK/evidence/nutrition-db.log" 2>&1
STATUS=$?
set -e
echo "exit=$STATUS" >>"$WORK/evidence/nutrition-db.log"
grep -E '^ℹ (tests|pass|fail)' "$WORK/evidence/nutrition-db.log"
echo "evidence: $WORK/evidence"
exit $STATUS
