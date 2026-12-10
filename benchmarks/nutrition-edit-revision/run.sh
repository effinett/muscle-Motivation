#!/usr/bin/env bash
# Disposable, synthetic-only validation of the DRAFT food_logs edit-revision migration.
# Never point this at production or a shared database. Run as a NON-ROOT user with no PG* variables.
#
#   HARNESS=<#193 checkout>/benchmarks/nutrition-db APP=<nutrition checkout> \
#     PGBIN=/usr/lib/postgresql/17/bin bash benchmarks/nutrition-edit-revision/run.sh [--pg16]
#
# 1) Through the #186 harness: preseed -> migration -> tests -> rollback -> rollback check ->
#    migration again, then the harness's full nutrition persistence/RLS suite on the migrated table,
#    which must pass completely with the migration's trigger named as the exact expected set.
# 2) A separate disposable cluster: two concurrent sessions on one row, plus a stale-token check.
set -euo pipefail
[ "$(id -u)" != 0 ] || { echo 'run as a non-root user'; exit 2; }
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
HARNESS=${HARNESS:?set HARNESS to the #193 benchmarks/nutrition-db directory}
grep -q MM_EXPECTED_USER_TRIGGERS "$HARNESS/run.js" || { echo 'harness lacks explicit trigger expectations (#193)'; exit 2; }
APP=${APP:?set APP to the nutrition checkout}
PGBIN=${PGBIN:?set PGBIN}
MODE=${1:-}
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
MIG="$ROOT/supabase/pending/nutrition_food_logs_edit_revision.sql"
REC="$ROOT/supabase/pending/nutrition_food_logs_edit_revision_recovery.sql"
MIG2="$ROOT/supabase/pending/nutrition_write_boundary_v1.sql"
REC2="$ROOT/supabase/pending/nutrition_write_boundary_v1_recovery.sql"
MON="$ROOT/supabase/pending/nutrition_legacy_write_monitor.sql"
MONREC="$ROOT/supabase/pending/nutrition_legacy_write_monitor_recovery.sql"
ENF="$ROOT/supabase/pending/nutrition_write_boundary_enforce.sql"
ENFREC="$ROOT/supabase/pending/nutrition_write_boundary_enforce_recovery.sql"
cat "$HERE/preseed.sql" "$MIG" "$HERE/tests.sql" "$REC" "$HERE/rollback-check.sql" "$MIG" \
  "$MIG2" "$HERE/boundary-tests.sql" "$HERE/order-guard-pre.sql" "$REC" "$HERE/order-guard-post.sql" "$REC2" "$HERE/boundary-rollback-check.sql" "$MIG2" \
  "$MON" "$HERE/rollout-monitor-tests.sql" "$ENF" "$HERE/rollout-enforce-tests.sql" \
  "$HERE/order-guard-pre.sql" "$REC2" "$HERE/order-guard-enforce-post.sql" "$ENFREC" \
  "$HERE/rollout-recovery-tests.sql" "$MONREC" "$HERE/rollout-final-check.sql" >"$OUT/combined.sql"
echo "combined_sql_sha256=$(sha256sum "$OUT/combined.sql" | cut -d' ' -f1)"
echo "migration_sha256=$(sha256sum "$MIG" | cut -d' ' -f1)"
echo "boundary_migration_sha256=$(sha256sum "$MIG2" | cut -d' ' -f1)"
MM_EXPECTED_USER_TRIGGERS=food_logs.food_logs_set_edit_revision,foods.foods_set_edit_revision WORK="$OUT/harness" APP="$APP" PGBIN="$PGBIN" EXTRA_SQL="$OUT/combined.sql" \
  bash "$HARNESS/run-isolated.sh" $MODE >"$OUT/harness.out" 2>&1 || hrc=$?
# The harness's exit status is not authoritative on its own (its final summary grep expects one
# reporter format), so the suite's verdict is read from what the harness records in its log:
# Node's own exit status ("exit=N", written right after node --test) and the summary counts, in
# either reporter format (TAP "# pass N" or spec "ℹ pass N"). All must agree (review 2026-12-09).
LOG="$OUT/harness/evidence/nutrition-db.log"
[ -f "$LOG" ] || { tail -20 "$OUT/harness.out"; echo 'FAIL harness did not reach the nutrition suite'; exit 1; }
count() { grep -E "^(# |ℹ )$1 [0-9]+$" "$LOG" | tail -1 | grep -oE '[0-9]+$' || echo missing; }
s_exit=$(grep -E '^exit=[0-9]+$' "$LOG" | tail -1 | cut -d= -f2); s_tests=$(count tests); s_pass=$(count pass); s_fail=$(count fail)
echo "suite exit=${s_exit:-missing} tests=$s_tests pass=$s_pass fail=$s_fail harness_rc=${hrc:-0}"
[ "${s_exit:-}" = 0 ] && [ "$s_tests" = 16 ] && [ "$s_pass" = 16 ] && [ "$s_fail" = 0 ] \
  || { grep -E '^not ok|^✖|error:' "$LOG" | head; echo 'FAIL nutrition suite'; exit 1; }
# A check counts only from the server's own NOTICE line, never from echoed SQL source in an error context.
grep -oE 'NOTICE:  PASS [TRBNEMF][0-9][^"]*' "$OUT/harness.out" | sed 's/^NOTICE:  //' | sort -u
[ "$(grep -oE 'NOTICE:  PASS [TRBNEMF][0-9]+c?' "$OUT/harness.out" | sort -u | wc -l)" = 38 ] || { echo 'FAIL missing SQL checks'; exit 1; }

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
if $P -f "$ENF" >"$W/c0.out" 2>&1; then echo 'FAIL C0 enforcement applied without the boundary'; exit 1; fi
grep -q 'Apply nutrition_write_boundary_v1 before enforcement' "$W/c0.out" || { echo 'FAIL C0 refused for another reason'; exit 1; }
echo 'PASS C0 enforcement refuses to apply before the boundary exists'
$P -f "$MIG2" >/dev/null
$P -c "INSERT INTO public.food_logs (id,user_id,name,meal,date) VALUES
  ('cccccccc-0000-4000-8000-000000000002','a0000000-0000-4000-8000-00000000000a','Shake','snack','2026-12-01'),
  ('cccccccc-0000-4000-8000-000000000003','a0000000-0000-4000-8000-00000000000a','Shake','snack','2026-12-01');" >/dev/null
edit() {  # $1 log id, $2 expected log revision, $3 sleep after the call (inside the transaction), $4 output file
  $P -Atc "BEGIN; SET LOCAL ROLE service_role;
    SELECT public.nutrition_apply_log_edit_v1('a0000000-0000-4000-8000-00000000000a', '$1', $2,
      '{\"name\":\"Shake\",\"date\":\"2026-12-01\",\"meal\":\"snack\",\"servings\":1,\"calories\":200,\"protein\":30,\"carbs\":5,\"fat\":3,\"food_link\":\"reusable\"}',
      '{\"name\":\"Shake\",\"mode\":\"same_name\",\"expected_revision\":null,\"default_calories\":200,\"default_protein\":30,\"default_carbs\":5,\"default_fat\":3}');
    SELECT pg_sleep($3); COMMIT;" | grep -E '^[{]' >"$4"; }
edit cccccccc-0000-4000-8000-000000000002 1 2 "$W/c3a" & a=$!; sleep 0.5
edit cccccccc-0000-4000-8000-000000000003 1 0 "$W/c3b" & b=$!; wait "$a"; wait "$b"
c3b_rev=$($P -Atc "SELECT edit_revision FROM public.food_logs WHERE id='cccccccc-0000-4000-8000-000000000003'")
grep -q '"status": "saved"' "$W/c3a" && grep -qx '{"kind": "food", "status": "conflict"}' "$W/c3b" && [ "$c3b_rev" = 1 ] \
  && [ "$($P -Atc "SELECT count(*) FROM public.foods WHERE name='Shake'")" = 1 ] \
  || { echo "FAIL C3 $(cat "$W/c3a") $(cat "$W/c3b") rev=$c3b_rev"; exit 1; }
echo 'PASS C3 concurrent creation of one reusable food: first wins, second conflicts with no write'
$P -c "DELETE FROM public.foods WHERE name='Shake'" >/dev/null
edit cccccccc-0000-4000-8000-000000000003 1 2 "$W/c4a" & a=$!; sleep 0.5
edit cccccccc-0000-4000-8000-000000000003 1 0 "$W/c4b" & b=$!; wait "$a"; wait "$b"
grep -q '"status": "saved"' "$W/c4a" && grep -qx '{"kind": "log", "status": "conflict"}' "$W/c4b" \
  && [ "$($P -Atc "SELECT edit_revision FROM public.food_logs WHERE id='cccccccc-0000-4000-8000-000000000003'")" = 2 ] \
  || { echo "FAIL C4 $(cat "$W/c4a") $(cat "$W/c4b")"; exit 1; }
echo 'PASS C4 concurrent edits of one log with the same revision: first wins, second conflicts'
ins() {  # concurrent retries of ONE new entry (same client id)
  $P -Atc "BEGIN; SET LOCAL ROLE service_role;
    SELECT public.nutrition_insert_log_v1('a0000000-0000-4000-8000-00000000000a', 'cccccccc-0000-4000-8000-0000000000c5',
      '{\"name\":\"Bar\",\"date\":\"2026-12-01\",\"meal\":\"snack\",\"servings\":1,\"calories\":200,\"protein\":10,\"carbs\":20,\"fat\":8}',
      '{\"name\":\"Bar\",\"mode\":\"same_name\",\"expected_revision\":null,\"default_calories\":200,\"default_protein\":10,\"default_carbs\":20,\"default_fat\":8}',
      '{\"source\":\"manual\"}');
    SELECT pg_sleep($1); COMMIT;" | grep -E '^[{]' >"$2"; }
ins 2 "$W/c5a" & a=$!; sleep 0.5; ins 0 "$W/c5b" & b=$!; wait "$a"; wait "$b"
grep -q '"status": "saved"' "$W/c5a" && grep -q '"status": "already_saved"' "$W/c5b" \
  && [ "$($P -Atc "SELECT count(*) FROM public.food_logs WHERE id='cccccccc-0000-4000-8000-0000000000c5'")" = 1 ] \
  && [ "$($P -Atc "SELECT count(*) FROM public.foods WHERE name='Bar'")" = 1 ] \
  || { echo "FAIL C5 $(cat "$W/c5a") $(cat "$W/c5b")"; exit 1; }
echo 'PASS C5 concurrent retries of one new entry: one saved, the other already_saved, nothing duplicated'
node "$HERE/core-integration.js" "$W/sock" 5435 mmsuper postgres
echo "server_version=$($P -Atc 'show server_version')"
