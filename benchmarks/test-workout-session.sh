#!/bin/bash
# Workout auto-close: runs the UNMODIFIED pending workout_session_inactivity migration and its recovery on a
# throwaway local PostgreSQL cluster (mktemp; never production), with synthetic accounts and Supabase-like
# roles. Tables, own-row policies and triggers are copied from supabase/schema/current-schema.sql. Idle time is
# simulated by moving timestamps back as the superuser. Exit 1 on any failed check. Needs PostgreSQL 16+.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
PEND=$REPO/supabase/pending; MIG=$PEND/workout_session_inactivity.sql; REC=$PEND/workout_session_inactivity_recovery.sql
SCHEMA=$REPO/supabase/schema/current-schema.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55464}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
FAIL=0; N=0
pass() { N=$((N+1)); echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
expect() { [ "$2" = "$3" ] && pass "$1 ($2)" || fail "$1: got '$2', expected '$3'"; }
has() { echo "$2" | grep -qF "$3" && pass "$1" || fail "$1: got '$2', expected '$3'"; }
run() { $P -f "$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -3; }
CLAIMS() { echo "select set_config('request.jwt.claims','{\"sub\":\"$1\",\"role\":\"authenticated\"}',true) is null"; }
as() { $P -c "begin; set local role ${3:-authenticated}; $(CLAIMS "$1"); $2; commit;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?$|^PL/pgSQL|^SQL ' | tail -1; }
A=11111111-1111-4111-8111-111111111111; B=22222222-2222-4222-8222-222222222222
id() { printf '%08d-0000-4000-8000-000000000001' "$1"; }
$P >/dev/null <<SQL || { echo "FAIL  base schema"; exit 1; }
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
CREATE SCHEMA mm_private; REVOKE ALL ON SCHEMA mm_private FROM PUBLIC, anon; GRANT USAGE ON SCHEMA mm_private TO authenticated;
CREATE TABLE public.workout_templates (id uuid PRIMARY KEY);
CREATE TABLE public.exercises (id uuid PRIMARY KEY);
CREATE TABLE public.user_exercises (id uuid PRIMARY KEY, user_id uuid NOT NULL);
$(sed -n '/^CREATE TABLE public."workout_exercises"/,/^);/p' "$SCHEMA")
$(sed -n '/^CREATE TABLE public."workout_sets"/,/^);/p' "$SCHEMA")
$(sed -n '/^CREATE TABLE public."workouts"/,/^);/p' "$SCHEMA")
$(grep -E '^ALTER TABLE public."(workouts|workout_exercises|workout_sets)" ADD CONSTRAINT' "$SCHEMA")
$(grep -E '^ALTER TABLE public."(workouts|workout_exercises|workout_sets)" ENABLE ROW LEVEL SECURITY' "$SCHEMA")
GRANT DELETE, INSERT, SELECT, UPDATE ON TABLE public.workouts, public.workout_exercises, public.workout_sets TO anon, authenticated, service_role;
$(sed -n '/^CREATE POLICY "workouts_own"/,/;$/p' "$SCHEMA")
$(sed -n '/^CREATE POLICY "workout_exercises_own"/,/;$/p' "$SCHEMA")
$(sed -n '/^CREATE POLICY "workout_sets_own"/,/;$/p' "$SCHEMA")
INSERT INTO auth.users VALUES ('$A'), ('$B');
SQL
# A workout with one exercise and $3 sets, the first $4 ticked: start <n> <user> <sets> <done>
start() { as "$2" "insert into public.workouts (id, user_id, name, mode, program_slug, session_key) values ('$(id $1)', '$2', 'W$1', 'progression', 'muscle_gain', 'push_a');
  insert into public.workout_exercises (id, workout_id, exercise_name, target_sets) values ('$(id $1)', '$(id $1)', 'Bench', $3);
  insert into public.workout_sets (workout_exercise_id, set_number, weight_lbs, reps, completed) select '$(id $1)', g, 50, case when g <= $4 then 8 end, g <= $4 from generate_series(1, $3) g" >/dev/null; }
idle() { $P -c "update public.workouts set created_at = created_at - interval '$2', last_activity_at = last_activity_at - interval '$2' where id = '$(id $1)'" >/dev/null; }
w() { $P -c "select $2 from public.workouts where id = '$(id $1)'"; }
call() { as "$1" "select public.workout_session('$2'${3:+, '$3'}${4:+, $4})"; }
seen() { echo "(select session_rev from public.workouts where id = '$(id $1)')"; }
sets() { $P -c "select count(*)||':'||count(*) filter (where completed) from public.workout_sets where workout_exercise_id = '$(id $1)'"; }
close_all() { $P -c "update public.workouts set parked_at = null where parked_at is not null" -c "update public.workouts set completed = true where not completed" >/dev/null; }

# ── Legacy rows exist before the migration ──
start 1 $A 4 3; $P -c "update public.workouts set created_at = now() - interval '5 days' where id = '$(id 1)'" >/dev/null
start 2 $B 2 2; $P -c "update public.workouts set completed = true, duration_minutes = 41 where id = '$(id 2)'" >/dev/null
BEFORE=$($P -c "select md5(string_agg(concat_ws('|', id, date, duration_minutes, completed, created_at, updated_at), ',' order by id)) from public.workouts")
out=$(run "$MIG"); has "M1 applies" "$out" "workout_session FRESH"
expect "M1 historical rows unchanged, new columns NULL and revision 0" "$($P -c "select md5(string_agg(concat_ws('|', id, date, duration_minutes, completed, created_at, updated_at), ',' order by id)) from public.workouts")|$($P -c "select count(*) from public.workouts where last_activity_at is not null or active_seconds is not null or parked_at is not null or session_rev <> 0")" "$BEFORE|0"
has "M2 a second run changes nothing" "$(run "$MIG")" "REPLAY"
$P -c "alter table public.workout_sets disable trigger workout_sets_session_tick" >/dev/null
has "M3 a disabled trigger is reported, not certified" "$(run "$MIG")" "partial state"
$P -c "alter table public.workout_sets enable trigger workout_sets_session_tick" >/dev/null

# ── Legacy workout: always asked, never parked by itself ──
r=$(call $A settle)
has "L1 a 5-day-old legacy workout stays open" "$r" '"parked": []'; has "L1 and is offered" "$r" '"offer": true'; has "L1 as untracked" "$r" '"tracked": false'
as $A "update public.workouts set completed = true, duration_minutes = 7200 where id = '$(id 1)'" >/dev/null
expect "L2 finished: unknown time is NULL, not 7200 minutes; sets kept" "$(w 1 "completed||':'||coalesce(duration_minutes::text,'null')")|$(sets 1)" "true:null|4:3"

# ── What counts as activity ──
start 3 $A 3 1; idle 3 "1 hour"; T0=$(w 3 last_activity_at)
as $A "update public.workouts set name = 'Renamed', notes = 'n' where id = '$(id 3)'; update public.workout_sets set set_number = set_number + 10, notes = 'x' where workout_exercise_id = '$(id 3)'; update public.workout_exercises set order_index = 5, notes = 'x' where id = '$(id 3)'" >/dev/null
expect "T1 rename, renumber, reorder and notes are not activity" "$(w 3 last_activity_at)" "$T0"
as $A "update public.workout_sets set completed = completed, reps = reps where workout_exercise_id = '$(id 3)'" >/dev/null
expect "T1 rewriting the same values is not activity" "$(w 3 last_activity_at)" "$T0"
as $A "update public.workout_sets set reps = 9 where workout_exercise_id = '$(id 3)' and set_number = 12" >/dev/null
expect "T2 entering reps is, and adds the hour" "$(w 3 "(last_activity_at > now() - interval '1 minute')||':'||active_seconds/60")" "true:60"
for c in "weight|update public.workout_sets set weight_lbs = 55 where workout_exercise_id = '$(id 3)' and set_number = 12" "ticking a set|update public.workout_sets set completed = true where workout_exercise_id = '$(id 3)' and set_number = 12" \
  "adding a set|insert into public.workout_sets (workout_exercise_id, set_number) values ('$(id 3)', 20)" "removing a set|delete from public.workout_sets where workout_exercise_id = '$(id 3)' and set_number = 20" \
  "swapping an exercise|update public.workout_exercises set exercise_name = 'Row' where id = '$(id 3)'" "adding an exercise|insert into public.workout_exercises (workout_id, exercise_name) values ('$(id 3)', 'Curl')" "removing an exercise|delete from public.workout_exercises where workout_id = '$(id 3)' and exercise_name = 'Curl'"; do
  idle 3 "10 minutes"; as $A "${c#*|}" >/dev/null; expect "T2 ${c%%|*} is activity" "$(w 3 "last_activity_at > now() - interval '1 minute'")" t
done
expect "T3 training time added up across them (60 + 7 x 10 min)" "$(w 3 'active_seconds/60')" 130

# ── 3 hours: offered, never closed ──
idle 3 "2 hours 58 minutes"; has "O1 under 3 hours: not offered" "$(call $A settle)" '"offer": false'
idle 3 "3 minutes"; r=$(call $A settle); has "O2 at 3 hours: offered" "$r" '"offer": true'; has "O2 still open" "$r" '"parked": []'
expect "O3 Resume keeps every set and adds no idle time" "$(call $A resume $(id 3))|$(w 3 "active_seconds/60||':'||(parked_at is null)||':'||completed")|$(sets 3)" '{"status": "resumed"}|130:true:false|3:2'
idle 3 "20 minutes"; as $A "update public.workouts set completed = true, duration_minutes = 999 where id = '$(id 3)'" >/dev/null
expect "O4 Finish after a resumed 3-hour gap: 130 + 20 minutes, whatever the page sent" "$(w 3 "completed||':'||duration_minutes")" "true:150"
# A long but continuous workout
start 4 $A 2 1; for i in 1 2 3 4 5 6; do idle 4 "50 minutes"; as $A "update public.workout_sets set reps = $((i+1)) where workout_exercise_id = '$(id 4)' and set_number = 1" >/dev/null; done
r=$(call $A settle); has "O5 5 hours of steady logging is never offered or parked" "$r" '"offer": false'; expect "O5 all of it counts" "$(w 4 'active_seconds/60')" 300

# ── 12 hours: parked as incomplete ──
idle 4 "11 hours 58 minutes"; has "P1 under 12 hours: open" "$(call $A settle)" '"parked": []'
idle 4 "3 minutes"; r=$(call $A settle); has "P2 at 12 hours: parked" "$r" "\"id\": \"$(id 4)\""; has "P2 nothing left open" "$r" '"active": null'
expect "P2 incomplete, sets and training time kept" "$(w 4 "completed||':'||(parked_at is not null)||':'||duration_minutes")|$(sets 4)" "false:true:300|2:1"
has "P3 reported once" "$(call $A settle)" '"parked": []'
# every set done is still not a finish
start 5 $A 3 3; idle 5 "13 hours"; call $A settle >/dev/null
expect "P4 3 of 3 sets done: still incomplete, never auto-finished" "$(w 5 "completed||':'||(parked_at is not null)")" "false:true"
expect "P5 credit readers (completed = true) see neither" "$($P -c "select count(*) from public.workouts where completed and id in ('$(id 4)', '$(id 5)')")" 0
start 6 $A 2 0; idle 6 "13 hours"; call $A settle >/dev/null
expect "P6 an empty workout is kept too, never deleted" "$(w 6 "(parked_at is not null)||':'||duration_minutes")" "true:0"

# ── Late sync, resume, start another ──
S=$(w 4 "last_activity_at::text||active_seconds")
as $A "update public.workout_sets set reps = 7, completed = true where workout_exercise_id = '$(id 4)' and set_number = 2" >/dev/null
expect "R1 a late set lands in the parked workout; it stays parked, its time unchanged" "$(sets 4)|$(w 4 "parked_at is not null")|$(w 4 "last_activity_at::text||active_seconds")" "2:2|t|$S"
start 7 $A 2 1; expect "R2 a new workout starts beside parked ones" "$(w 7 completed)" f
has "R3 a parked one cannot open beside it" "$(call $A resume $(id 4))" '"active_exists"'
expect "R3 and nothing moved" "$(w 4 'parked_at is not null')" t
has "R4 Save parks the open one" "$(call $A save $(id 7) "$(seen 7)")" '"saved"'
has "R4 Save twice is one save" "$(call $A save $(id 7) "$(seen 7)")" '"saved"'
has "R5 then the parked one resumes" "$(call $A resume $(id 4))" '"resumed"'
as $A "update public.workouts set completed = true where id = '$(id 4)'" >/dev/null
expect "R5 and finishes as a normal workout with its real time" "$(w 4 "completed||':'||(parked_at is null)||':'||duration_minutes")" "true:true:300"
has "R6 a finished workout cannot be resumed, saved or discarded" "$(call $A resume $(id 4))$(call $A save $(id 4))$(call $A discard $(id 4))" '{"status": "finished"}{"status": "finished"}{"status": "finished"}'
for q in "completed = true, duration_minutes = 5000" "completed = true, parked_at = null"; do
  has "R7 an old page cannot finish a parked workout ($q)" "$(as $A "update public.workouts set $q where id = '$(id 7)' and not completed")" "resume it before finishing"
done
has "R7 nor can the server role" "$(as $A "update public.workouts set completed = true where id = '$(id 7)'" service_role)" "resume it before finishing"
expect "R7 it is still parked, incomplete, sets kept" "$(w 7 "completed||':'||(parked_at is not null)")|$(sets 7)" "false:true|2:1"
call $A resume $(id 7) >/dev/null; as $A "update public.workouts set completed = true where id = '$(id 7)'" >/dev/null
expect "R7 after an explicit Resume it finishes" "$(w 7 "completed||':'||(parked_at is null)")" "true:true"
r=$($P -c "update public.workouts set parked_at = now() where id = '$(id 7)'" 2>&1); has "R8 finished and parked at once is impossible" "$r" "workouts_parked_not_completed"
as $A "update public.workout_sets set reps = 12 where workout_exercise_id = '$(id 4)'" >/dev/null
expect "R9 editing history changes no time" "$(w 4 "duration_minutes||':'||(parked_at is null)")" "300:true"

# ── Stale choices and discard ──
start 8 $A 3 2; idle 8 "4 hours"; OLD=$(w 8 session_rev)
as $A "update public.workout_sets set reps = 5, completed = true where workout_exercise_id = '$(id 8)' and set_number = 3" >/dev/null
has "D1 Save is refused when another device just logged a set" "$(call $A save $(id 8) "'$OLD'")" '"changed"'
has "D1 so is Discard" "$(call $A discard $(id 8) "'$OLD'")" '"changed"'
expect "D1 still open, every set kept" "$(w 8 'parked_at is null')|$(sets 8)" "t|3:3"
has "D2 Discard with no 'seen' never deletes a tracked workout" "$(call $A discard $(id 8))" '"changed"'
has "D3 a chosen Discard" "$(call $A discard $(id 8) "$(seen 8)")" '"discarded"'
expect "D3 removes the workout and its rows" "$($P -c "select (select count(*) from public.workouts where id='$(id 8)')::text||(select count(*) from public.workout_exercises where workout_id='$(id 8)')||(select count(*) from public.workout_sets where workout_exercise_id='$(id 8)')")" 000
has "D4 again: gone" "$(call $A discard $(id 8) 1)" '"not_found"'

start 14 $A 2 1; OLD=$(w 14 session_rev); as $A "update public.workout_sets set reps = 4 where workout_exercise_id = '$(id 14)' and set_number = 2" >/dev/null
has "D5 a set logged seconds ago is enough to refuse a stale Discard" "$(call $A discard $(id 14) "'$OLD'")" '"changed"'
call $A save $(id 14) "$(seen 14)" >/dev/null
SETS_ALL=$($P -c "select count(*) from public.workout_sets"); $P -c "update public.workouts set last_activity_at = last_activity_at - interval '90 days' where not completed" >/dev/null
call $A settle >/dev/null; call $B settle >/dev/null
expect "D6 settling after 90 days deletes no workout set" "$($P -c "select count(*) from public.workout_sets")" "$SETS_ALL"

# A parked workout: a late set is kept and still protects it from a stale Discard
OLD=$(w 14 session_rev); as $A "update public.workout_sets set reps = 6, completed = true where workout_exercise_id = '$(id 14)' and set_number = 2" >/dev/null
has "D7 a late set in a parked workout refuses a stale Discard from the list" "$(call $A discard $(id 14) $OLD)" '"changed"'
expect "D7 the set is kept, still parked" "$(sets 14)|$(w 14 'parked_at is not null')" "2:2|t"
has "D8 a direct DELETE of a parked workout is refused (old page)" "$(as $A "delete from public.workouts where id = '$(id 14)' and not completed")" "only through workout_session"
has "D9 the person's own Discard still works" "$(call $A discard $(id 14) "$(seen 14)")" '"discarded"'
start 15 $A 2 1; OLD=$(w 15 session_rev); call $A save $(id 15) $OLD >/dev/null
has "D10 parked meanwhile: a stale Discard is refused" "$(call $A discard $(id 15) $OLD)" '"changed"'
call $A resume $(id 15) >/dev/null; has "D10 resumed meanwhile: refused too" "$(call $A discard $(id 15) $((OLD+1)))" '"changed"'
$P -c "update public.workouts set last_activity_at = null, active_seconds = null, created_at = now() - interval '9 days', session_rev = 0 where id = '$(id 15)'" >/dev/null
as $A "update public.workout_sets set reps = 9 where workout_exercise_id = '$(id 15)' and set_number = 2" >/dev/null
has "D11 a legacy workout is protected the same way" "$(call $A discard $(id 15) 0)" '"changed"'; close_all

# ── Owners and roles ──
start 9 $B 2 1; idle 9 "20 hours"
call $A settle >/dev/null; expect "A1 A's settle never touches B's workout" "$(w 9 'parked_at is null')" t
has "A2 A cannot save, resume or discard it" "$(call $A save $(id 9))$(call $A resume $(id 9))$(call $A discard $(id 9))" '{"status": "not_found"}{"status": "not_found"}{"status": "not_found"}'
has "A3 signed out: refused" "$(as "" "select public.workout_session('settle')" anon)" "permission denied"
has "A3 a token without a subject: refused" "$(as "" "select public.workout_session('settle')")" "not signed in"
has "A4 unknown action refused" "$(call $A finish $(id 9))" "malformed"
has "A4 no workout refused" "$(call $A save)" "malformed"
$P -c "begin; set local role service_role; update public.workout_sets set reps = 3 where workout_exercise_id = '$(id 9)'; commit" >/dev/null 2>&1; expect "A5 server-side set writes still work" "$?" 0

# ── Two devices at once ──
close_all; start 10 $A 3 1; idle 10 "13 hours"
( $P -c "begin; set local role authenticated; $(CLAIMS $A); update public.workout_sets set reps = 6, completed = true where workout_exercise_id = '$(id 10)' and set_number = 2; select pg_sleep(1.2); commit;" >/dev/null 2>&1 ) &
sleep 0.4; r=$(call $A settle); wait
has "C1 a set logged while another device settles: the workout stays open" "$r" '"parked": []'
expect "C1 and the set is kept" "$(w 10 'parked_at is null')|$(sets 10)" "t|3:2"
idle 10 "13 hours"; for i in 1 2 3 4; do call $A settle > "$WORK/s$i" & done; wait
expect "C2 four devices settle at once: parked and reported once" "$(cat "$WORK"/s? | grep -c "$(id 10)")|$(w 10 'parked_at is not null')" "1|t"
start 11 $A 2 1; start 12 $A 2 1
r=$(call $A settle); idle 11 "13 hours"; idle 12 "13 hours"; call $A settle >/dev/null
expect "C3 two workouts opened by two devices are both kept, neither hidden" "$($P -c "select count(*) from public.workouts where parked_at is not null and id in ('$(id 11)', '$(id 12)')")" 2
( call $A resume $(id 11) > "$WORK/r1" ) & ( call $A resume $(id 12) > "$WORK/r2" ) & wait
expect "C4 two devices resume different ones: exactly one opens" "$(cat "$WORK/r1" "$WORK/r2" | grep -c resumed)|$($P -c "select count(*) from public.workouts where user_id='$A' and not completed and parked_at is null")" "1|1"
Q="update public.workouts set completed = true where parked_at is null and not completed returning 'finished'"; ( as $A "$Q" > "$WORK/f1" ) & ( as $A "$Q" > "$WORK/f2" ) & wait
expect "C5 two devices finish: one wins, so records and the Program run once" "$(cat "$WORK/f1" "$WORK/f2" | grep -c finished)" 1

# Each pair races for real: the first transaction is held open while the second one runs.
hold() { ( $P -c "begin; set local role authenticated; $(CLAIMS $A); $1; select pg_sleep(1); commit;" > "$WORK/h1" 2>&1 ) & sleep 0.35; as $A "$2" > "$WORK/h2" 2>&1; wait; H1=$(cat "$WORK/h1"); H2=$(cat "$WORK/h2"); }
SET() { echo "update public.workout_sets set reps = 7, completed = true where workout_exercise_id = '$(id $1)' and set_number = 2"; }
RPC() { echo "select public.workout_session('$1', '$(id $2)', ${3:-null})"; }
FIN() { echo "update public.workouts set completed = true where id = '$(id $1)' and not completed returning 'finished'"; }
n=20; fresh() { close_all; n=$((n+1)); start $n $A 3 1; V=$(w $n session_rev); }
fresh; hold "$(SET $n)" "$(RPC discard $n $V)"; has "C6 Discard waits for a set being saved, then refuses" "$H2" '"changed"'; expect "C6 set kept" "$(sets $n)" 3:2
fresh; hold "insert into public.workout_sets (workout_exercise_id, set_number, reps, completed) values ('$(id $n)', 4, 5, true)" "$(RPC discard $n $V)"; has "C6b the same for a set being added" "$H2" '"changed"'; expect "C6b set kept" "$(sets $n)" 4:2
fresh; hold "$(SET $n)" "$(RPC save $n $V)"; has "C7 Save waits for a set being saved, then refuses" "$H2" '"changed"'; expect "C7 set kept, still open" "$(sets $n)|$(w $n 'parked_at is null')" "3:2|t"
fresh; hold "$(RPC save $n $V)" "$(SET $n)"; expect "C8 a set arriving during Save lands in the parked workout" "$(sets $n)|$(w $n 'parked_at is not null')" "3:2|t"
fresh; hold "$(RPC discard $n $V)" "$(SET $n) returning id"; expect "C9 a set arriving during a chosen Discard reports no row" "$($P -c "select count(*) from public.workouts where id='$(id $n)'")|$(echo "$H2" | grep -c "$(id $n)")" "0|0"
fresh; hold "$(RPC save $n $V)" "$(FIN $n)"; has "C10 Finish during Save is refused" "$H2" "resume it before finishing"; expect "C10 parked, not completed" "$(w $n "completed||':'||(parked_at is not null)")" "false:true"
fresh; hold "$(FIN $n)" "$(RPC save $n $V)"; has "C11 Save during Finish: finished stays finished" "$H2" '"finished"'; expect "C11" "$(w $n "completed||':'||(parked_at is null)")" "true:true"
fresh; hold "$(FIN $n)" "$(RPC discard $n $V)"; has "C12 Discard during Finish deletes nothing" "$H2" '"finished"'; expect "C12 sets kept" "$(sets $n)" 3:1
fresh; hold "$(RPC discard $n $V)" "$(FIN $n)"; expect "C13 Finish during a chosen Discard finishes nothing" "$(echo "$H2" | grep -c finished)" 0
fresh; call $A save $(id $n) $V >/dev/null; V=$(w $n session_rev)
hold "$(RPC resume $n)" "$(RPC discard $n $V)"; has "C14 Discard during Resume is refused" "$H2" '"changed"'; expect "C14 open again, sets kept" "$(w $n 'parked_at is null')|$(sets $n)" "t|3:1"
fresh; call $A save $(id $n) $V >/dev/null
hold "$(RPC resume $n)" "$(FIN $n)"; expect "C15 Finish after a Resume on another device goes through once" "$(echo "$H2" | grep -c finished)|$(w $n completed)" "1|t"
fresh; for i in 1 2 3 4 5 6; do ( as $A "$(SET $n)" >/dev/null ) & ( as $A "$(RPC discard $n $V)" > "$WORK/m$i" ) & ( as $A "$(RPC save $n $V)" >> "$WORK/m$i" ) & done; wait
expect "C16 a crowd of set, Save and Discard: no deadlock, and a consistent end" "$(cat "$WORK"/m? | grep -ci deadlock)|$($P -c "select count(*) from public.workout_sets s left join public.workout_exercises e on e.id = s.workout_exercise_id where e.id is null")" "0|0"
start 62 $A 2 1; as $A "delete from public.workouts where id = '$(id 62)'" >/dev/null
expect "B1 the current app's Discard of an open workout still works after the migration" "$($P -c "select count(*) from public.workouts where id = '$(id 62)'")" 0
start 60 $A 2 1; as $A "$(FIN 60)" >/dev/null; as $A "update public.workout_sets set reps = 11 where workout_exercise_id = '$(id 60)' and set_number = 1" >/dev/null
expect "W1 a write to a finished workout changes that set only: not its time, revision or state" "$(w 60 "completed||':'||(parked_at is null)||':'||session_rev")" "true:true:$(w 60 session_rev)"

# ── A person deleted, recovery ──
start 13 $B 2 1; call $B save $(id 13) "$(seen 13)" >/dev/null; $P -c "delete from auth.users where id = '$B'" >/dev/null 2>&1; expect "X1 deleting an account still removes its workouts, parked ones too" "$?|$($P -c "select count(*) from public.workouts where user_id='$B'")" "0|0"
start 61 $A 2 1; call $A save $(id 61) "$(seen 61)" >/dev/null
has "X2 recovery refuses while workouts are parked" "$(run "$REC")" "recovery refused"
close_all; K=$($P -c "select md5(string_agg(row_to_json(s)::text, ',' order by id)) from public.workout_sets s")
has "X3 recovery removes everything" "$(run "$REC")" "recovery: removed"
expect "X3 columns, functions and triggers gone; sets untouched" "$($P -c "select (select count(*) from information_schema.columns where table_name='workouts' and column_name in ('parked_at','active_seconds','last_activity_at','session_rev'))::text||(select count(*) from pg_proc where proname like 'workout_session%')||(select count(*) from pg_trigger where tgname like '%session%' and not tgisinternal)")|$($P -c "select md5(string_agg(row_to_json(s)::text, ',' order by id)) from public.workout_sets s")" "000|$K"
has "X4 recovery twice is a no-op" "$(run "$REC")" "already absent"
has "X5 it can be applied again" "$(run "$MIG")" "FRESH"
[ $FAIL = 0 ] && echo "ALL PASS ($N checks)" || { echo "FAILED"; exit 1; }
