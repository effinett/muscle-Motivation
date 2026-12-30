#!/bin/bash
# Second, independent check of 20261229231550_progress_measurements_and_custom_muscles. Where
# test-progress-migration.sh tests the two tables on their own, this one loads the WHOLE recorded schema
# (supabase/schema/current-schema.sql, which holds the change), goes back to the structure before it with the
# recovery file, fills it with invented accounts, and compares the database before
# the migration, after it, and after the recovery: every definition (pg_dump), every old value in every
# table, and what each kind of visitor may do. Throwaway local PostgreSQL only. Exit 1 on any failure.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
MIG=$REPO/supabase/migrations/20261229231550_progress_measurements_and_custom_muscles.sql
REC=$REPO/supabase/pending/progress_measurements_and_custom_muscles_recovery.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55473}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --no-locale >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
C="-h $WORK -p $PORT -U postgres -d postgres"; P="$BIN/psql -X $C -v ON_ERROR_STOP=1 -Atq"
FAIL=0; N=0
VER=$($P -c "show server_version_num"); echo "== PostgreSQL $($P -c "show server_version")"
OLDER=""; [ "$VER" -ge 170000 ] || OLDER="s/MAINTAIN, //g"      # a right that only exists from 17 on, as in production
pass() { N=$((N+1)); echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
same() { if diff "$2" "$3" > "$WORK/diff"; then pass "$1"; else fail "$1"; head -20 "$WORK/diff"; fi; }
run() { $P -f "$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -2; }
A=11111111-1111-4111-8111-111111111111; B=22222222-2222-4222-8222-222222222222

{ cat <<SQL
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'role' \$\$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
SQL
sed "$OLDER" "$REPO/supabase/schema/current-schema.sql"      # the real grants on 17
} > "$WORK/schema.sql"
{ cat <<SQL
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('$A','a@example.test','{}'), ('$B','b@example.test','{}');
SELECT setseed(0.42);
INSERT INTO public.measurement_logs (user_id, logged_on, waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in, note)
  SELECT u, date '2020-01-01' + g, 30 + (random()*10)::numeric(6,4), CASE WHEN g%3=0 THEN 15.25 END, CASE WHEN g%7=0 THEN 50.1 END, CASE WHEN g%2=0 THEN (random()*50+1)::numeric(8,4) END,
         CASE WHEN g%5=0 THEN 38 END, CASE WHEN g%4=0 THEN (random()*20+1)::numeric(8,4) END, CASE WHEN g%6=0 THEN 23.5 END, CASE WHEN g%9=0 THEN 'note ' || g END
  FROM unnest(ARRAY['$A','$B']::uuid[]) u, generate_series(1, 1500) g;
INSERT INTO public.user_exercises (user_id, name, archived_at) SELECT u, 'Custom ' || g, CASE WHEN g%5=0 THEN now() END FROM unnest(ARRAY['$A','$B']::uuid[]) u, generate_series(1, 40) g;
INSERT INTO public.workouts (user_id, name, date, completed) SELECT u, 'W' || g, date '2026-01-01' + g, true FROM unnest(ARRAY['$A','$B']::uuid[]) u, generate_series(1, 60) g;
INSERT INTO public.workout_exercises (workout_id, exercise_name, user_exercise_id)
  SELECT w.id, e.name, e.id FROM public.workouts w JOIN public.user_exercises e ON e.user_id = w.user_id WHERE e.name IN ('Custom 1','Custom 2','Custom 5');
INSERT INTO public.workout_sets (workout_exercise_id, set_number, reps, weight_lbs, completed) SELECT id, n, 8, 50, true FROM public.workout_exercises, generate_series(1,3) n;
SQL
} > "$WORK/base.sql"

NEW="'forearm_in','calf_in','arm_left_in','arm_right_in','forearm_left_in','forearm_right_in','thigh_left_in','thigh_right_in','calf_left_in','calf_right_in','muscle_kind','primary_muscle','secondary_muscles'"
definitions() { $SUDO "$BIN/pg_dump" $C --schema-only -n public | grep -vE '^(\\(un)?restrict|--|$)'; }
$P -f "$WORK/schema.sql" > "$WORK/base.out" 2>&1 || { echo "FAIL  loading the full schema"; tail -5 "$WORK/base.out"; exit 1; }
definitions > "$WORK/recorded.def"
out=$(run "$REC"); echo "$out" | grep -q "removed" && pass "V0 back to the structure before the change" || { fail "V0: $out"; exit 1; }
$P -f "$WORK/base.sql" > "$WORK/base.out" 2>&1 || { echo "FAIL  filling it"; tail -5 "$WORK/base.out"; exit 1; }
# Every row of every public table, without the thirteen new columns.
values() { for t in $($P -c "select tablename from pg_tables where schemaname='public' order by 1"); do
  local drop=""; case $t in measurement_logs|user_exercises) drop=" - ARRAY[$NEW]";; esac
  echo "$t $($P -c "select count(*)||' '||coalesce(md5(string_agg(j,'|' order by j)),'') from (select (to_jsonb(x)$drop)::text j from public.\"$t\" x) q")"; done; }
# What each visitor may do, on both tables. Every line runs in its own transaction and is undone.
try() { $P -c "begin; set local role $1; select set_config('request.jwt.claims','$2',true) is null; $3; rollback;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY|STATEMENT): |^ +\^?' | tail -1; }
rights() {
  local who claims role
  for who in signed_out A B; do
    case $who in signed_out) role=anon; claims='{}';; A) role=authenticated; claims="{\"sub\":\"$A\",\"role\":\"authenticated\"}";; B) role=authenticated; claims="{\"sub\":\"$B\",\"role\":\"authenticated\"}";; esac
    r() { echo "$who | $1 | $(try $role "$claims" "$2")"; }
    for t in measurement_logs user_exercises; do
      r "$t: rows it can see" "select count(*) || ' of A ' || count(*) filter (where user_id='$A') from public.$t"
      if [ $t = measurement_logs ]; then ins="logged_on, waist_in"; vals="'2030-01-01', 33"; upd="waist_in = 1"; else ins="name"; vals="'Made up'"; upd="name = name || ' x'"; fi
      r "$t: add for A" "with i as (insert into public.$t (user_id, $ins) values ('$A', $vals) returning 1) select count(*) from i"
      r "$t: change A's" "with u as (update public.$t set $upd where user_id='$A' returning 1) select count(*) from u"
      r "$t: give own to B" "with u as (update public.$t set user_id='$B' where user_id=auth.uid() returning 1) select count(*) from u"
      r "$t: delete A's" "with d as (delete from public.$t where user_id='$A' returning 1) select count(*) from d"
    done
  done
}
# The statements the live app sends (main, weight-history.html and workout.html), naming only old columns.
liveapp() { local j="{\"sub\":\"$A\",\"role\":\"authenticated\"}"; t() { echo "$1 | $(try authenticated "$j" "$2")"; }
  t "read the log" "select md5(string_agg(concat_ws(',',id,logged_on,waist_in,neck_in,shoulders_in,chest_in,hips_in,arm_in,thigh_in,note),'|' order by logged_on)) from public.measurement_logs"
  t "save a new day" "with i as (insert into public.measurement_logs (user_id,logged_on,note,updated_at,waist_in,neck_in,shoulders_in,chest_in,hips_in,arm_in,thigh_in) values ('$A','2030-01-01',null,now(),34,null,null,null,null,null,null) on conflict (user_id,logged_on) do update set waist_in=excluded.waist_in returning waist_in) select * from i"
  t "save over a day" "with i as (insert into public.measurement_logs (user_id,logged_on,note,updated_at,waist_in,neck_in,shoulders_in,chest_in,hips_in,arm_in,thigh_in) values ('$A','2020-01-02',null,now(),34,null,null,null,null,null,null) on conflict (user_id,logged_on) do update set note=excluded.note,waist_in=excluded.waist_in,neck_in=excluded.neck_in,shoulders_in=excluded.shoulders_in,chest_in=excluded.chest_in,hips_in=excluded.hips_in,arm_in=excluded.arm_in,thigh_in=excluded.thigh_in returning waist_in,arm_in) select * from i"
  t "save an empty day" "insert into public.measurement_logs (user_id,logged_on,note) values ('$A','2030-01-02','only a note')" | sed 's/measurement_logs_[a-z_]*_check/<the at-least-one check>/'
  t "delete a day" "with d as (delete from public.measurement_logs where user_id='$A' and logged_on='2020-01-02' returning 1) select count(*) from d"
  t "add a custom exercise" "with i as (insert into public.user_exercises (user_id,name) values ('$A','Tyre Flip') returning name,archived_at) select * from i"
  t "same name twice" "insert into public.user_exercises (user_id,name) values ('$A','custom 1')"
  t "rename and archive" "with u as (update public.user_exercises set name='Renamed', archived_at=now() where user_id='$A' and name='Custom 1' returning name) select * from u"
  t "log someone else's exercise" "insert into public.workout_exercises (workout_id,exercise_name,user_exercise_id) select (select id from public.workouts where user_id='$A' limit 1),'x',(select id from public.user_exercises where user_id='$A' limit 1) returning exercise_name"
}
snap() { definitions > "$WORK/$1.def"; values > "$WORK/$1.val"; rights > "$WORK/$1.acl"; liveapp > "$WORK/$1.app"; }
snap before
echo "== the database before: $(wc -l < "$WORK/before.val") tables, $($P -c "select count(*) from public.measurement_logs") measurement entries"

# A visitor's open transaction must not turn into an outage: the migration gives up and changes nothing.
($P -c "begin; select count(*) from public.measurement_logs; select pg_sleep(7); commit" >/dev/null 2>&1) & HOLD=$!
sleep 1; T0=$(date +%s); out=$(run "$MIG"); T1=$(($(date +%s)-T0))
echo "$out" | grep -q "lock timeout" && [ $T1 -le 6 ] && pass "V1 a busy table: gives up after ${T1}s" || fail "V1 lock: $out after ${T1}s"
wait $HOLD; definitions > "$WORK/busy.def"; same "V1 and changed nothing" "$WORK/before.def" "$WORK/busy.def"
$P -c "begin" -f "$MIG" -c "rollback" >/dev/null 2>&1; definitions > "$WORK/undone.def"; same "V1 undone inside a transaction, nothing stays" "$WORK/before.def" "$WORK/undone.def"

out=$(run "$MIG"); echo "$out" | grep -q "applied" && pass "V2 applies to the full schema" || fail "V2: $out"
snap after
same "V2 and gives exactly the recorded schema" "$WORK/recorded.def" "$WORK/after.def"
same "V3 every old value in every table is the same" "$WORK/before.val" "$WORK/after.val"
same "V4 every visitor may do exactly what they could before" "$WORK/before.acl" "$WORK/after.acl"
same "V5 the live app's own statements give the same answers" "$WORK/before.app" "$WORK/after.app"
grep -q "^A | measurement_logs: rows it can see | 1500 of A 1500$" "$WORK/after.acl" && grep -q "^B | measurement_logs: change A's | 0$" "$WORK/after.acl" &&
  grep -q "^B | user_exercises: delete A's | 0$" "$WORK/after.acl" && grep -q "^B | measurement_logs: add for A | ERROR.*row-level security" "$WORK/after.acl" &&
  grep -q "^A | measurement_logs: give own to B | ERROR.*row-level security" "$WORK/after.acl" && grep -q "^signed_out | measurement_logs: rows it can see | 0 of A 0$" "$WORK/after.acl" &&
  grep -q "^signed_out | user_exercises: add for A | ERROR.*row-level security" "$WORK/after.acl" && pass "V4 and that is the right answer: own rows only, nothing signed out" || { fail "V4 rights are not what they should be"; cat "$WORK/after.acl"; }
# Definitions: the two functions and the trigger as a block each, then only the two tables, only the listed lines.
sed -E "/^CREATE FUNCTION public\.(keep_unseen_measurements|delete_measurement_log)\(/,/END [$]+[;]/d; /ON FUNCTION public\.(keep_unseen_measurements|delete_measurement_log)\(/d; /^CREATE TRIGGER measurement_logs_keep_unseen /d; /^ALTER FUNCTION public\.(keep_unseen_measurements|delete_measurement_log)\(/d" "$WORK/after.def" > "$WORK/after.rest"
[ "$(grep -cE '^CREATE FUNCTION' "$WORK/after.def")" = $(( $(grep -cE '^CREATE FUNCTION' "$WORK/before.def") + 2 )) ] && [ "$(grep -cE '^CREATE TRIGGER' "$WORK/after.def")" = $(( $(grep -cE '^CREATE TRIGGER' "$WORK/before.def") + 1 )) ] && pass "V6 exactly two functions and one trigger are new" || fail "V6 functions or triggers"
diff "$WORK/before.def" "$WORK/after.rest" | grep '^[<>]' | sed 's/,$//; s/^\([<>]\) */\1 /' | sort > "$WORK/changed"
EXTRA=$(grep -vE "^> (forearm|calf|arm_left|arm_right|forearm_left|forearm_right|thigh_left|thigh_right|calf_left|calf_right)_in numeric$|^> CONSTRAINT measurement_logs_((forearm|calf|arm_left|arm_right|forearm_left|forearm_right|thigh_left|thigh_right|calf_left|calf_right)_in|has_value)_check CHECK |^< CONSTRAINT measurement_logs_any_site_check CHECK |^> (muscle_kind|primary_muscle) text$|^> secondary_muscles text\[\] DEFAULT '\{\}'::text\[\] NOT NULL$|^> CONSTRAINT user_exercises_muscles_check CHECK |^> (CASE|ELSE false|END\)\)|WHEN \(muscle_kind .*)$" "$WORK/changed" | awk '{k=substr($0,3); n[k]+=($1==">")?1:-1} END {for (k in n) if (n[k]) print n[k], k}')
[ -z "$EXTRA" ] && [ "$(grep -c '^>.* numeric$' "$WORK/changed")" = 10 ] && pass "V6 no other definition in the whole schema changed" || { fail "V6 unexpected change"; echo "$EXTRA"; }

# The two app versions side by side, while phones update at different times.
q() { try authenticated "{\"sub\":\"$A\",\"role\":\"authenticated\"}" "$1"; }
$P -c "insert into public.measurement_logs (user_id,logged_on,calf_left_in) values ('$A','2030-02-01',15.1); update public.measurement_logs set arm_left_in=14.9 where user_id='$A' and logged_on='2020-01-05'" >/dev/null
[ "$(q "with i as (insert into public.measurement_logs (user_id,logged_on,note,waist_in,neck_in,shoulders_in,chest_in,hips_in,arm_in,thigh_in) values ('$A','2030-02-01',null,34,null,null,null,null,null,null) on conflict (user_id,logged_on) do update set note=excluded.note,waist_in=excluded.waist_in,arm_in=excluded.arm_in returning concat_ws(',',waist_in,calf_left_in)) select * from i")" = "34,15.1" ] && pass "V7 the old app saving over a new entry keeps its calf" || fail "V7 old app lost a new value"
q "insert into public.measurement_logs (user_id,logged_on,note,waist_in) values ('$A','2030-02-01','x',null) on conflict (user_id,logged_on) do update set waist_in=excluded.waist_in" | grep -q has_value_check && pass "V7 the old app saving an all-empty form is refused, so it cannot wipe one" || fail "V7 emptying"
[ "$(q "delete from public.measurement_logs where user_id='$A' and logged_on='2020-01-05'; select concat_ws(',',arm_left_in,waist_in) from public.measurement_logs where user_id='$A' and logged_on='2020-01-05'")" = 14.9 ] && pass "V7 the old app deleting a day keeps the left arm it never showed" || fail "V7 old delete"
[ "$(q "select public.delete_measurement_log(id, to_jsonb(m)) from public.measurement_logs m where user_id='$A' and logged_on='2020-01-05'")" = deleted ] && pass "V7 the new app deletes the whole day" || fail "V7 new delete"
out=$(run "$REC"); echo "$out" | grep -q "refused: 2 measurement entries" && pass "V8 recovery refuses once anyone used it" || fail "V8: $out"
values > "$WORK/refused.val"; [ "$(grep -c . "$WORK/refused.val")" = "$(grep -c . "$WORK/before.val")" ] && [ "$($P -c "select count(*) from public.measurement_logs where calf_left_in=15.1 or arm_left_in=14.9")" = 2 ] && pass "V8 and the new entries are still there" || fail "V8 lost an entry"
$P -c "delete from public.measurement_logs where logged_on='2030-02-01'; update public.measurement_logs set arm_left_in=null where arm_left_in is not null" >/dev/null

out=$(run "$REC"); echo "$out" | grep -q "removed" && pass "V9 recovery while nobody has used it" || fail "V9: $out"
snap recovered
for x in def:definition val:value acl:permission app:"live app answer"; do same "V9 every ${x#*:} is as before the migration" "$WORK/before.${x%%:*}" "$WORK/recovered.${x%%:*}"; done
out=$(run "$MIG"); echo "$out" | grep -q "applied" && pass "V9 and it can be applied again" || fail "V9 reapply: $out"
$P -c "delete from auth.users where id='$B'" >/dev/null
[ "$($P -c "select (select count(*) from public.measurement_logs where user_id='$B') + (select count(*) from public.user_exercises where user_id='$B') || ' ' || (select count(*) from public.measurement_logs)")" = "0 1500" ] && pass "V10 deleting an account still removes exactly its own data" || fail "V10 cascade"
[ $FAIL = 0 ] && echo "ALL $N CHECKS PASS" || echo "FAILED"; exit $FAIL
