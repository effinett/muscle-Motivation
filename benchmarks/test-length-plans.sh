#!/bin/bash
# Runs the UNMODIFIED pending length-plan migrations and recoveries against a throwaway local
# PostgreSQL cluster created here (mktemp; never production, never a shared server) holding the
# Programs' current workouts. Exit 1 on any failed check. Needs initdb/pg_ctl/psql (PostgreSQL 16+).
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
PEND=$REPO/supabase/pending
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55471}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
FAIL=0
expect() { [ "$2" = "$3" ] && echo "PASS  $1" || { echo "FAIL  $1: got '$2', expected '$3'"; FAIL=1; }; }
run() { $P -f "$1" 2>&1 | grep -oE "ERROR:.*" | head -1; }
STATE="select md5(string_agg(p.slug||pr.session_key||coalesce(pr.length_plan::text,'-')||wt.exercises::text, '|' order by p.slug, pr.session_key))
  from program_routines pr join programs p on p.id = pr.program_id join workout_templates wt on wt.id = pr.routine_id"
PLANS="select count(*) from program_routines pr join programs p on p.id=pr.program_id where length_plan is not null and p.slug in"
LIVE="('home_strength','bodyweight_foundations','advanced_muscle','advanced_fat_loss')"
DRAFTS="('bodyweight_fat_loss','advanced_home_strength')"
OTHERS="select md5(string_agg(coalesce(length_plan::text,'-')||wt.exercises::text,'|' order by p.slug, session_key)) from program_routines pr
  join programs p on p.id=pr.program_id join workout_templates wt on wt.id=pr.routine_id where p.slug in ('muscle_gain','fat_loss_blueprint','glute_builder')"
NOTE="select e->>'notes' from program_routines pr join programs p on p.id=pr.program_id join workout_templates wt on wt.id=pr.routine_id,
  jsonb_array_elements(wt.exercises) e where p.slug='advanced_fat_loss' and session_key='conditioning_core' and e->>'name'='Hanging Leg Raise'"

node "$REPO/benchmarks/length-plans-seed.js" > "$WORK/seed.sql" && $P -f "$WORK/seed.sql" >/dev/null || { echo "FAIL  seed"; exit 1; }
START=$($P -c "$STATE"); OTHER=$($P -c "$OTHERS")

expect "live plans apply" "$(run "$PEND/training_2_length_plans_live.sql")" ""
expect "live: 21 sessions have a plan" "$($P -c "$PLANS $LIVE")" "21"
expect "live: drafts untouched" "$($P -c "$PLANS $DRAFTS")" "0"
expect "the uncounted walk note is gone" "$($P -c "$NOTE")" ""
expect "Programs that already had plans are unchanged" "$($P -c "$OTHERS")" "$OTHER"
AFTER=$($P -c "$STATE")
expect "a second run refuses" "$(run "$PEND/training_2_length_plans_live.sql" | cut -c1-26)" "ERROR:  length plans: home"
expect "a refused run changes nothing" "$($P -c "$STATE")" "$AFTER"
expect "draft plans apply" "$(run "$PEND/training_2_length_plans_drafts.sql")" ""
expect "drafts: 8 sessions have a plan" "$($P -c "$PLANS $DRAFTS")" "8"
expect "drafts recover" "$(run "$PEND/training_2_length_plans_drafts_recovery.sql")" ""
expect "live recovers" "$(run "$PEND/training_2_length_plans_live_recovery.sql")" ""
expect "recovery restores the exact starting state" "$($P -c "$STATE")" "$START"

# Muscle Gain at 30 minutes.
expect "Muscle Gain 30 applies" "$(run "$PEND/training_2_muscle_gain_30.sql")" ""
expect "six rows have a 30-minute entry" "$($P -c "select count(*) from program_routines where length_plan ? 'atLength'")" "6"
expect "the rest of every plan is unchanged" "$($P -c "update program_routines set length_plan = length_plan - 'atLength' where length_plan ? 'atLength'; $STATE")" "$START"
expect "recovery refuses a plan it does not know" "$(run "$PEND/training_2_muscle_gain_30_recovery.sql")" "ERROR:  muscle gain 30: full_a is not in the expected state"
expect "it applies again" "$(run "$PEND/training_2_muscle_gain_30.sql")" ""
AGAIN=$($P -c "$STATE")
expect "a second run refuses" "$(run "$PEND/training_2_muscle_gain_30.sql")" "ERROR:  muscle gain 30: full_a is not in the expected state"
expect "a refused run changes nothing" "$($P -c "$STATE")" "$AGAIN"
expect "Muscle Gain 30 recovers" "$(run "$PEND/training_2_muscle_gain_30_recovery.sql")" ""
expect "and restores the exact starting state" "$($P -c "$STATE")" "$START"

# A workout edited since the plan was written must stop the whole migration.
$P -c "update workout_templates set exercises = jsonb_set(exercises,'{0,sets}','5') where id = (select routine_id from program_routines pr join programs p on p.id=pr.program_id where p.slug='advanced_fat_loss' and session_key='upper')"
DRIFT=$($P -c "$STATE")
expect "a changed workout is refused" "$(run "$PEND/training_2_length_plans_live.sql")" "ERROR:  length plans: advanced_fat_loss / upper is not in the expected state"
expect "and nothing is written" "$($P -c "$STATE")" "$DRIFT"
exit $FAIL
