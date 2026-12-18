#!/bin/bash
# Synthetic verification for the §6/§7 Routine migration PLANS (docs/advanced-routines-s6/s7-migration-plan.md).
# A throwaway local PostgreSQL cluster (mktemp; never production, never a shared server) with synthetic
# accounts only. Tables are copied from supabase/schema/current-schema.sql. The guarded blocks come from
# benchmarks/s6s7-synthetic.js, which is test material, not a migration draft. Exit 1 on any failed check.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
SCHEMA=$REPO/supabase/schema/current-schema.sql
GEN="node $REPO/benchmarks/s6s7-synthetic.js"
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55471}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
FAIL=0
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
expect() { [ "$2" = "$3" ] && pass "$1" || fail "$1: got '$2', expected '$3'"; }
run() { $GEN "$1" "$2" > "$WORK/b.sql"; chmod 644 "$WORK/b.sql"; $P -f "$WORK/b.sql" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -2; }
TBL() { sed -n "/^CREATE TABLE public.\"$1\"/,/^);/p" "$SCHEMA"; }
CON() { grep -E "^ALTER TABLE public.\"$1\" ADD CONSTRAINT \"[a-z_]+\" (PRIMARY KEY|UNIQUE|CHECK)" "$SCHEMA"; }
# Everything except the named rows' exercises/updated_at: other templates, every link, Program, variant,
# catalog row, the named rows' metadata, and all workout history (synthetic DB only).
OTHER="select md5(concat_ws('|',
 (select string_agg(row_to_json(w)::text,'|' order by id) from public.workout_templates w where id not in (select id from _ids)),
 (select string_agg(concat_ws(',',id,user_id,name,is_platform,visibility,created_at),'|' order by id) from public.workout_templates where id in (select id from _ids)),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.program_routines t),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.programs t),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.program_routine_variants t),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.exercises t),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.workouts t),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.workout_exercises t),
 (select string_agg(row_to_json(t)::text,'|' order by id) from public.workout_sets t)))"
FP="select string_agg(md5(exercises::text),' ' order by id) from public.workout_templates where id in (select id from _ids)"
ALL="select md5(string_agg(row_to_json(w)::text,'|' order by id)) from public.workout_templates w"
plan_ids() { node -e 'console.log(require(process.argv[1]).migrationRows().filter(x=>x.plan===process.argv[2]).map(x=>x.id).join(" "))' "$REPO/benchmarks/advanced-day-splits-review.js" "$1"; }

$P >/dev/null <<SQL || { echo "FAIL  base schema"; exit 1; }
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
$(TBL exercises) $(CON exercises)
$(TBL programs) $(CON programs)
$(TBL workout_templates) $(CON workout_templates)
$(TBL program_routines) $(CON program_routines)
$(TBL program_routine_variants) $(CON program_routine_variants)
$(TBL workouts) $(CON workouts)
$(TBL workout_exercises) $(CON workout_exercises)
$(TBL workout_sets) $(CON workout_sets)
$(grep -E '^ALTER TABLE public."(program_routines|program_routine_variants|workout_templates|workouts|workout_exercises|workout_sets)" ADD CONSTRAINT "[a-z_]+" FOREIGN KEY' "$SCHEMA" | grep -vE 'legacy_program_workout_id|user_exercise_id')
SQL
$GEN seed > "$WORK/seed.sql"; chmod 644 "$WORK/seed.sql"
$P -f "$WORK/seed.sql" >/dev/null || { echo "FAIL  synthetic seed"; exit 1; }
pass "synthetic schema and seed (17 platform Routines, 3 unrelated templates, 3 logged workouts)"

for PLAN in s6 s7; do
  echo "== $PLAN"
  IDS=$(plan_ids $PLAN | sed "s/ /','/g")
  $P -c "drop table if exists _ids; create table _ids as select unnest(array['$IDS'])::uuid id" >/dev/null
  N=$($P -c "select count(*) from _ids")
  FP0=$($P -c "$FP"); O0=$($P -c "$OTHER")
  # Abort cases first: each leaves the database byte-identical.
  for CASE in published owner renamed link variant program catalog mixed; do
    S0=$($P -c "$ALL")
    case $CASE in
      published) SETUP="update public.workout_templates set visibility='published' where id=(select min(id::text)::uuid from _ids)"; UNDO="update public.workout_templates set visibility='private' where id=(select min(id::text)::uuid from _ids)";;
      owner)     SETUP="update public.workout_templates set user_id='11111111-1111-4111-8111-111111111111' where id=(select min(id::text)::uuid from _ids)"; UNDO="update public.workout_templates set user_id='00000000-0000-4000-8000-0000000000aa' where id=(select min(id::text)::uuid from _ids)";;
      renamed)   SETUP="update public.workout_templates set name=name||'x' where id=(select min(id::text)::uuid from _ids)"; UNDO="update public.workout_templates set name=left(name,-1) where id=(select min(id::text)::uuid from _ids)";;
      link)      SETUP="insert into public.program_routines (id,program_id,routine_id,session_key) select '0000eeee-0000-4000-8000-00000000eeee', program_id, routine_id, 'extra' from public.program_routines where routine_id=(select min(id::text)::uuid from _ids)"; UNDO="delete from public.program_routines where id='0000eeee-0000-4000-8000-00000000eeee'";;
      variant)   SETUP="insert into public.program_routine_variants (id,program_routine_id,setup,routine_id) select '0000ffff-0000-4000-8000-00000000ffff', id, 'home', routine_id from public.program_routines where routine_id=(select min(id::text)::uuid from _ids)"; UNDO="delete from public.program_routine_variants";;
      program)   SETUP="update public.programs set status='retired' where slug='advanced_home_strength'"; UNDO="update public.programs set status='draft' where slug='advanced_home_strength'";;
      catalog)   SETUP="update public.exercises set name=name||'x' where name='Standing Dumbbell Calf Raise'"; UNDO="update public.exercises set name=left(name,-1) where name='Standing Dumbbell Calf Raisex'";;
      mixed)     SETUP="update public.workout_templates set exercises=exercises-0 where id=(select min(id::text)::uuid from _ids)"; UNDO="";;
    esac
    $P -c "$SETUP" >/dev/null; S1=$($P -c "$ALL")
    out=$(run apply $PLAN)
    if echo "$out" | grep -q "ERROR" && echo "$out" | grep -q "abort" && [ "$($P -c "$ALL")" = "$S1" ]; then pass "$PLAN abort ($CASE): refused, nothing written"; else fail "$PLAN abort ($CASE): $out"; fi
    [ -n "$UNDO" ] && $P -c "$UNDO" >/dev/null
    [ "$($P -c "$ALL")" = "$S0" ] || [ "$CASE" = mixed ] || fail "$PLAN ($CASE): setup not undone"
  done
  # The mixed case edited one row: put the exact before JSON back from the plan data.
  node -e '
const r=require(process.argv[1]).migrationRows().filter(x=>x.plan===process.argv[2]);
for (const x of r) console.log("update public.workout_templates set exercises="+"\x27"+JSON.stringify(x.before).replace(/\x27/g,"\x27\x27")+"\x27::jsonb where id=\x27"+x.id+"\x27 and exercises <> \x27"+JSON.stringify(x.before).replace(/\x27/g,"\x27\x27")+"\x27::jsonb;");' "$REPO/benchmarks/advanced-day-splits-review.js" $PLAN > "$WORK/restore.sql"; chmod 644 "$WORK/restore.sql"
  $P -f "$WORK/restore.sql" >/dev/null
  expect "$PLAN before fingerprints restored after the abort cases" "$($P -c "$FP")" "$FP0"
  expect "$PLAN unrelated rows and history unchanged by the abort cases" "$($P -c "$OTHER")" "$O0"

  # Row locks only: a member's open transaction on an unrelated template does not block the plan.
  $P -c "begin; select 1 from public.workout_templates where user_id='11111111-1111-4111-8111-111111111111' for update; insert into public.workouts (id,user_id,name) values ('0000abcd-0000-4000-8000-00000000abcd','11111111-1111-4111-8111-111111111111','concurrent'); select pg_sleep(6); rollback;" >/dev/null 2>&1 &
  BG=$!; sleep 1
  T0=$(date +%s); out=$(run apply $PLAN); T1=$(date +%s)
  echo "$out" | grep -q "$PLAN apply FRESH: $N rows" && [ $((T1-T0)) -lt 4 ] && pass "$PLAN FRESH applies $N rows while a member holds locks on their own rows ($((T1-T0))s)" || fail "$PLAN FRESH: $out ($((T1-T0))s)"
  wait $BG 2>/dev/null
  # md5 of each row's exercises jsonb text must equal the plan document's after fingerprints.
  DOCFP=$(grep -oE '\| `[0-9a-f]{32}` \| `[0-9a-f]{32}` \|' "$REPO/docs/advanced-routines-$PLAN-migration-plan.md" | awk '{print $4}' | tr -d '`')
  WANT=$(node -e '
const r=require(process.argv[1]).migrationRows().filter(x=>x.plan===process.argv[2]);
console.log(r.map(x=>x.id).join("\n"));' "$REPO/benchmarks/advanced-day-splits-review.js" $PLAN | paste -d' ' - <(echo "$DOCFP") | sort | awk '{print $2}' | tr '\n' ' ' | sed 's/ $//')
  expect "$PLAN after fingerprints equal the plan document" "$($P -c "$FP")" "$WANT"
  expect "$PLAN unrelated rows, link/Program/catalog metadata and all history unchanged" "$($P -c "$OTHER")" "$O0"
  W=$([ "$PLAN" = s6 ] && echo 3 || echo 0)   # the seed logs 3 workouts of §6 Routines, none of §7
  expect "$PLAN logged workouts still point at their Routines ($W)" "$($P -c "select count(*) from public.workouts where template_id in (select id from _ids)")" "$W"
  S1=$($P -c "$ALL")
  out=$(run apply $PLAN); echo "$out" | grep -q "REPLAY" && [ "$($P -c "$ALL")" = "$S1" ] && pass "$PLAN REPLAY writes nothing (updated_at unchanged)" || fail "$PLAN REPLAY: $out"

  # A lock held on a NAMED row: bounded wait, then abort with nothing written.
  $P -c "begin; select 1 from public.workout_templates where id=(select min(id::text)::uuid from _ids) for update; select pg_sleep(6); commit;" >/dev/null 2>&1 &
  BG=$!; sleep 1
  T0=$(date +%s); out=$(run rollback $PLAN); T1=$(date +%s)
  echo "$out" | grep -q "lock timeout" && [ "$($P -c "$ALL")" = "$S1" ] && [ $((T1-T0)) -lt 5 ] && pass "$PLAN a held named row: lock_timeout after $((T1-T0))s, nothing written" || fail "$PLAN lock_timeout: $out ($((T1-T0))s)"
  wait $BG 2>/dev/null

  # Metadata-aware rollback: refused once a row is published or edited after apply.
  $P -c "update public.workout_templates set visibility='published' where id=(select min(id::text)::uuid from _ids)" >/dev/null
  out=$(run rollback $PLAN); echo "$out" | grep -q "abort" && pass "$PLAN rollback refused after publication" || fail "$PLAN rollback after publication: $out"
  $P -c "update public.workout_templates set visibility='private' where id=(select min(id::text)::uuid from _ids)" >/dev/null
  $P -c "update public.workout_templates set exercises=jsonb_set(exercises,'{0,sets}','9') where id=(select min(id::text)::uuid from _ids)" >/dev/null
  out=$(run rollback $PLAN); echo "$out" | grep -q "abort" && pass "$PLAN rollback refused after a later edit (that row is never overwritten)" || fail "$PLAN rollback after edit: $out"
  node -e '
const r=require(process.argv[1]).migrationRows().filter(x=>x.plan===process.argv[2]);
for (const x of r) console.log("update public.workout_templates set exercises=\x27"+JSON.stringify(x.after).replace(/\x27/g,"\x27\x27")+"\x27::jsonb where id=\x27"+x.id+"\x27 and exercises <> \x27"+JSON.stringify(x.after).replace(/\x27/g,"\x27\x27")+"\x27::jsonb;");' "$REPO/benchmarks/advanced-day-splits-review.js" $PLAN > "$WORK/after.sql"; chmod 644 "$WORK/after.sql"
  $P -f "$WORK/after.sql" >/dev/null
  out=$(run rollback $PLAN)
  echo "$out" | grep -q "$PLAN rollback FRESH: $N rows" && pass "$PLAN rollback restores $N rows" || fail "$PLAN rollback: $out"
  expect "$PLAN rollback: before fingerprints back" "$($P -c "$FP")" "$FP0"
  expect "$PLAN rollback: unrelated rows and history unchanged" "$($P -c "$OTHER")" "$O0"
done

# The generated blocks never take a table lock or touch a member table.
for PLAN in s6 s7; do for M in apply rollback; do
  $GEN $M $PLAN > "$WORK/c.sql"
  if grep -qiE 'LOCK TABLE|public\.(purchases|workout_sets|workout_exercises|workouts)\b' "$WORK/c.sql"; then fail "$PLAN $M block references a table lock or a member table"; else pass "$PLAN $M: row locks only, no member table"; fi
done; done
exit $FAIL
