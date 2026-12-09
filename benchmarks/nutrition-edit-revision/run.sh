#!/usr/bin/env bash
# Disposable, synthetic-only validation of the DRAFT food_logs edit-revision migration.
# Never point this at production or a shared database. Run as a NON-ROOT user with no PG* variables.
#
#   HARNESS=<#186 checkout>/benchmarks/nutrition-db APP=<nutrition checkout> \
#     PGBIN=/usr/lib/postgresql/17/bin bash benchmarks/nutrition-edit-revision/run.sh [--pg16]
#
# 1) Through the #186 harness: preseed -> migration -> tests -> rollback -> rollback check ->
#    migration again, then the harness's full nutrition persistence/RLS suite on the migrated table.
# 2) A separate disposable cluster: two concurrent sessions on one row, plus a stale-token check.
set -euo pipefail
[ "$(id -u)" != 0 ] || { echo 'run as a non-root user'; exit 2; }
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
HARNESS=${HARNESS:?set HARNESS to the #186 benchmarks/nutrition-db directory}
APP=${APP:?set APP to the nutrition checkout}
PGBIN=${PGBIN:?set PGBIN}
MODE=${1:-}
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
MIG="$ROOT/supabase/pending/nutrition_food_logs_edit_revision.sql"
REC="$ROOT/supabase/pending/nutrition_food_logs_edit_revision_recovery.sql"
cat "$HERE/preseed.sql" "$MIG" "$HERE/tests.sql" "$REC" "$HERE/rollback-check.sql" "$MIG" >"$OUT/combined.sql"
echo "combined_sql_sha256=$(sha256sum "$OUT/combined.sql" | cut -d' ' -f1)"
echo "migration_sha256=$(sha256sum "$MIG" | cut -d' ' -f1)"
WORK="$OUT/harness" APP="$APP" PGBIN="$PGBIN" EXTRA_SQL="$OUT/combined.sql" \
  bash "$HARNESS/run-isolated.sh" $MODE >"$OUT/harness.out" 2>&1 || true
LOG="$OUT/harness/evidence/nutrition-db.log"
[ -f "$LOG" ] || { tail -20 "$OUT/harness.out"; echo 'FAIL harness did not reach the nutrition suite'; exit 1; }
# Exactly one expected difference: #186 T14 asserts the baseline has no user triggers on the
# nutrition tables, which this migration deliberately adds. Anything else is a real failure.
fails=$(grep -c '^not ok ' "$LOG" || true)
if [ "$fails" != 0 ]; then
  [ "$fails" = 1 ] && grep -q '^not ok [0-9]* - T14 ' "$LOG" && grep -q 'no user triggers on nutrition tables' "$LOG" \
    || { grep -E '^not ok|error:' "$LOG" | head; echo 'FAIL unexpected nutrition suite failure'; exit 1; }
  echo 'EXPECTED #186 T14 baseline "no user triggers" assertion differs (trigger added); provenance covered by T7'
fi
grep -oE 'PASS [TR][0-9][^"]*' "$OUT/harness.out" | sort -u
grep -E '^# (tests|pass|fail|skipped)' "$LOG"
[ "$(grep -oE 'PASS [TR][0-9]' "$OUT/harness.out" | sort -u | wc -l)" = 8 ] || { echo 'FAIL missing SQL checks'; exit 1; }

# Concurrency on its own cluster.
W="$OUT/conc"; mkdir -p "$W/sock"; export PATH="$PGBIN:$PATH"
initdb -D "$W/data" -U mmsuper --auth-local=trust -E UTF8 --no-locale >/dev/null
printf 'local all all trust\n' >"$W/data/pg_hba.conf"
pg_ctl -D "$W/data" -o "-c listen_addresses='' -c unix_socket_directories=$W/sock -p 5435" -l "$W/server.log" -w start >/dev/null
trap 'pg_ctl -D "$W/data" -m fast stop >/dev/null 2>&1 || true; rm -rf "$OUT"' EXIT
P="psql -X -q -v ON_ERROR_STOP=1 -h $W/sock -p 5435 -U mmsuper -d postgres"
node "$HARNESS/extract-schema.js" "$APP/supabase/schema/current-schema.sql" $MODE | $P >/dev/null
$P -f "$MIG" >/dev/null
$P -c "INSERT INTO auth.users VALUES ('a0000000-0000-4000-8000-00000000000a');
       INSERT INTO public.food_logs (id,user_id,name,meal) VALUES ('cccccccc-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','Conc','snack');"
held=$($P -Atc "SELECT edit_revision FROM public.food_logs WHERE id='cccccccc-0000-4000-8000-000000000001'")
claims='{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}'
session() { $P -c "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claims','$claims',true);
  UPDATE public.food_logs SET servings = servings + 1 WHERE id='cccccccc-0000-4000-8000-000000000001'; SELECT pg_sleep($1); COMMIT;" >/dev/null; }
session 2 & first=$!; sleep 0.5; session 0 & second=$!
wait "$first"; wait "$second"
final=$($P -Atc "SELECT edit_revision || ',' || servings FROM public.food_logs WHERE id='cccccccc-0000-4000-8000-000000000001'")
[ "$held" = 1 ] && [ "$final" = 3,3 ] || { echo "FAIL C1 concurrent updates: held=$held final=$final"; exit 1; }
echo 'PASS C1 two concurrent sessions serialize to revisions 2 then 3; no lost increment'
stale=$($P -Atc "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claims','$claims',true);
  WITH u AS (UPDATE public.food_logs SET servings = 1 WHERE id='cccccccc-0000-4000-8000-000000000001' AND edit_revision = $held RETURNING 1)
  SELECT count(*) FROM u; COMMIT;" | grep -E '^[0-9]+$')
[ "$stale" = 0 ] || { echo "FAIL C2 stale token updated $stale rows"; exit 1; }
echo 'PASS C2 an update conditioned on the stale revision changes nothing'
echo "server_version=$($P -Atc 'show server_version')"
