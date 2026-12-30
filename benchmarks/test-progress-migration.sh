#!/bin/bash
# Runs the UNMODIFIED 20261229231550_progress_measurements_and_custom_muscles migration and its recovery on a
# throwaway local PostgreSQL cluster created here (mktemp; never production, never a shared server), with
# synthetic accounts. Both tables, their checks, policies and the delete guard come from
# supabase/schema/current-schema.sql; the recovery file then takes them back to before the change.
# Exit 1 on any failed check.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
MIG=$REPO/supabase/migrations/20261229231550_progress_measurements_and_custom_muscles.sql
REC=$REPO/supabase/pending/progress_measurements_and_custom_muscles_recovery.sql
SCHEMA=$REPO/supabase/schema/current-schema.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55467}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
FAIL=0; N=0
VER=$($P -c "show server_version_num"); echo "== PostgreSQL $($P -c "show server_version")"
OLDER=""; [ "$VER" -ge 170000 ] || OLDER="s/MAINTAIN, //g"      # a right that only exists from 17 on, as in production
pass() { N=$((N+1)); echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
expect() { [ "$2" = "$3" ] && pass "$1 ($2)" || fail "$1: got '$2', expected '$3'"; }
run() { $P -f "$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -3; }
as() { $P -c "begin; set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"$1\"}',true) is null; $2; ${3:-rollback};" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?' | tail -1; }
STATE="select md5(
     coalesce((select string_agg(row_to_json(m)::text,'|' order by id) from public.measurement_logs m),'')
  || coalesce((select string_agg(row_to_json(e)::text,'|' order by id) from public.user_exercises e),'')
  || (select string_agg(table_name||column_name||udt_name||is_nullable||coalesce(column_default,''), ',' order by table_name, column_name) from information_schema.columns where table_schema='public')
  || (select string_agg(conrelid::regclass::text||conname||pg_get_constraintdef(oid), ',' order by conrelid::regclass::text, conname) from pg_constraint where connamespace='public'::regnamespace)
  || (select string_agg(polname||coalesce(pg_get_expr(polqual,polrelid),'')||coalesce(pg_get_expr(polwithcheck,polrelid),''), ',' order by polname) from pg_policy)
  || (select string_agg(relname||coalesce(relacl::text,''), ',' order by relname) from pg_class where relnamespace='public'::regnamespace)
  || coalesce((select string_agg(pg_get_functiondef(oid)||coalesce(proacl::text,''), ',' order by proname) from pg_proc where pronamespace='public'::regnamespace),'')
  || coalesce((select string_agg(pg_get_triggerdef(oid)||tgenabled::text, ',' order by tgname) from pg_trigger where not tgisinternal),''))"
OLD="select md5(coalesce((select string_agg(concat_ws('~',id,user_id,logged_on,waist_in,neck_in,shoulders_in,chest_in,hips_in,arm_in,thigh_in,note,created_at,updated_at),'|' order by id) from public.measurement_logs),'')
  || coalesce((select string_agg(concat_ws('~',id,user_id,name,category,created_at,normalized_name,archived_at,updated_at),'|' order by id) from public.user_exercises),''))"
refuse() {
  local before after out; before=$($P -c "$STATE"); out=$(run "$2"); after=$($P -c "$STATE")
  if echo "$out" | grep -q ERROR && echo "$out" | grep -qF "$3" && [ "$before" = "$after" ]; then pass "$1 refused, nothing changed"
  else fail "$1: expected an ERROR containing '$3' and no change; got: $out"; fi
}
me() { echo "select set_config('request.jwt.claims','{\"sub\":\"$A\"}',false); set role authenticated;"; }
holds() { for _ in $(seq 100); do [ "$($P -c "select count(*) from pg_stat_activity where state='active' and query like '%pg_sleep%' and pid<>pg_backend_pid()")" -ge 1 ] && return 0; sleep .05; done; return 1; }
A=11111111-1111-4111-8111-111111111111; B=22222222-2222-4222-8222-222222222222

{
cat <<SQL
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;   -- as Supabase does
SQL
for t in measurement_logs user_exercises; do
  sed -n "/^CREATE TABLE public.\"$t\"/,/^);/p" "$SCHEMA"
  grep "^ALTER TABLE public.\"$t\" " "$SCHEMA"
  grep -E "^(REVOKE|GRANT) .* ON TABLE public.\"$t\" " "$SCHEMA" | sed "$OLDER"   # the real grants on 17
  sed -n "/^CREATE POLICY .* ON public.\"$t\"/,/;\$/p" "$SCHEMA"
done
grep -E "^CREATE (UNIQUE )?INDEX (measurement_logs|user_exercises)" "$SCHEMA"
for f in keep_unseen_measurements delete_measurement_log; do
  sed -n "/^CREATE OR REPLACE FUNCTION public.$f(/,/[$]function[$];\$/p" "$SCHEMA"
  grep -E "^(REVOKE|GRANT) .* ON FUNCTION public.$f\(" "$SCHEMA"
done
grep "^CREATE TRIGGER measurement_logs_" "$SCHEMA"
} > "$WORK/schema.sql"
$P -f "$WORK/schema.sql" >/dev/null && run "$REC" | grep -q removed || { echo "FAIL  the structure before the change"; exit 1; }
{
cat <<SQL
INSERT INTO auth.users VALUES ('$A'), ('$B');
INSERT INTO public.measurement_logs (user_id, logged_on, waist_in, arm_in, thigh_in, note) VALUES
  ('$A','2026-01-05',36.5,14.25,23.5,'morning'), ('$A','2026-06-05',35,14.6,null,null), ('$B','2026-06-05',30,null,21,null);
INSERT INTO public.measurement_logs (user_id, logged_on, shoulders_in) VALUES ('$A','2026-07-01',50.5);
INSERT INTO public.user_exercises (user_id, name, archived_at) VALUES ('$A','Landmine Twist',null), ('$A','Old Thing',now()), ('$B','Sled Push',null);
SQL
} > "$WORK/base.sql"
$P -f "$WORK/base.sql" >/dev/null || { echo "FAIL  base schema"; exit 1; }
O0=$($P -c "$OLD"); S0=$($P -c "$STATE")

# Saving, correcting and clearing send the number the person was shown as a filter on the write. Two real sessions: the
# other device's change is not committed yet when this one arrives. Run on the schema of today and on the new one.
W1=44444444-4444-4444-8444-444444444444
race() { # label, column, columns and values of the entry, the other device's change, what this one sets, still what was shown?, the entry afterwards
  local got w; $P -c "delete from public.measurement_logs where id='$W1'; insert into public.measurement_logs (id,user_id,logged_on,$3) values ('$W1','$A','2026-08-04',$4)" >/dev/null
  $P -c "$(me)" -c "begin; update public.measurement_logs set $5 where id='$W1'; select pg_sleep(.4); commit" >/dev/null 2>&1 & w=$!
  holds; got=$($P -c "$(me)" -c "with w as ($6 where id='$W1' and user_id='$A' and $7 returning 1) select count(*) from w" 2>&1 | tail -1); wait $w
  expect "$RACE $1" "$got, $($P -c "select concat_ws(',',coalesce($2::text,'-'),coalesce(neck_in::text,'-'),coalesce(note,'-')) from public.measurement_logs where id='$W1'")" "$8"
}
races() { # column
  local c=$1 u="update public.measurement_logs set" same="$1 >= 33.999999 and $1 <= 34.000001"
  race "$c: clearing it after it was corrected does nothing" $c "$c,neck_in,note" "34,15,'am'" "$c=33" "$u $c=null" "$same" "0, 33,15,am"
  race "$c: the only number, corrected: not deleted" $c $c 34 "$c=33" "delete from public.measurement_logs" "$same and neck_in is null and note is null" "0, 33,-,-"
  race "$c: correcting it after it was corrected does nothing" $c "$c,neck_in" 34,15 "$c=33" "$u $c=35" "$same" "0, 33,15,-"
  race "$c: a number that was added is not overwritten" $c neck_in 15 "$c=33" "$u $c=35" "$c is null" "0, 33,15,-"
  race "$c: something else changed: cleared, and that stays" $c "$c,neck_in" 34,15 "neck_in=16,note='pm'" "$u $c=null" "$same" "1, -,16,pm"
  race "$c: without the comparison the correction is lost" $c "$c,neck_in" 34,15 "$c=33" "$u $c=null" true "1, -,15,-"
  expect "$RACE $c: another account clears nothing" "$(as $B "with w as ($u neck_in=null where id='$W1' returning 1) select count(*) from w")" 0
  $P -c "delete from public.measurement_logs where id='$W1'" >/dev/null
}
RACE=W1; races waist_in
expect "W1 an entry made meanwhile is not replaced" "$(as $A "with w as (insert into public.measurement_logs (user_id,logged_on,waist_in) values ('$A','2026-06-05',33) on conflict (user_id,logged_on) do nothing returning 1) select (select count(*) from w)||','||waist_in from public.measurement_logs where logged_on='2026-06-05'")" "0,35"

echo "== files"; sha256sum "$MIG" "$REC" | sed "s|$REPO/||"
$P -c "alter table public.measurement_logs add column calf_in numeric" >/dev/null
refuse "S1 a partly changed database" "$MIG" "partial state"
$P -c "alter table public.measurement_logs drop column calf_in" >/dev/null
$P -c "alter table public.measurement_logs rename constraint measurement_logs_any_site_check to gone" >/dev/null
refuse "S1 a database without the shoulders change" "$MIG" "must be applied first"
$P -c "alter table public.measurement_logs rename constraint gone to measurement_logs_any_site_check" >/dev/null
expect "S1 back to the starting state" "$($P -c "$STATE")" "$S0"

out=$(run "$MIG"); echo "$out" | grep -q "applied" && ! echo "$out" | grep -q ERROR && pass "S2 applies" || fail "S2: $out"
expect "S2 every old value is byte for byte the same" "$($P -c "$OLD")" "$O0"
expect "S2 no history was given a side, a forearm or a calf" "$($P -c "select count(*) from public.measurement_logs where coalesce(forearm_in,calf_in,arm_left_in,arm_right_in,forearm_left_in,forearm_right_in,thigh_left_in,thigh_right_in,calf_left_in,calf_right_in) is not null")" 0
expect "S2 every custom exercise stays unclassified" "$($P -c "select count(*) from public.user_exercises where muscle_kind is null and primary_muscle is null and secondary_muscles='{}'")" 3
S1=$($P -c "$STATE"); out=$(run "$MIG")
echo "$out" | grep -q "already applied" && [ "$($P -c "$STATE")" = "$S1" ] && pass "S3 a second run changes nothing" || fail "S3: $out"
$P -c "alter table public.measurement_logs drop constraint measurement_logs_calf_in_check" >/dev/null
refuse "S3 a missing check" "$MIG" "partial state"
$P -c "alter table public.measurement_logs add constraint measurement_logs_calf_in_check check (calf_in is null or (calf_in > 0 and calf_in < 200))" >/dev/null
$P -c "alter table public.measurement_logs disable trigger measurement_logs_keep_unseen" >/dev/null
refuse "S3 a delete guard that was switched off" "$MIG" "partial state"
$P -c "alter table public.measurement_logs enable trigger measurement_logs_keep_unseen" >/dev/null

echo "== measurements"
for c in forearm_in calf_in arm_left_in arm_right_in forearm_left_in forearm_right_in thigh_left_in thigh_right_in calf_left_in calf_right_in; do
  expect "S4 $c alone is a valid entry" "$(as $A "insert into public.measurement_logs (user_id,logged_on,$c) values ('$A','2026-08-01',12.5) returning $c")" 12.5
  for v in 0 -1 200; do as $A "insert into public.measurement_logs (user_id,logged_on,$c) values ('$A','2026-08-01',$v)" | grep -q "measurement_logs_${c}_check" && pass "S4 $c = $v refused" || fail "S4 $c = $v accepted"; done
done
as $A "insert into public.measurement_logs (user_id,logged_on,note) values ('$A','2026-08-01','x')" | grep -q has_value_check && pass "S4 an entry with no number refused" || fail "S4 empty entry accepted"
as $A "update public.measurement_logs set shoulders_in = null where logged_on='2026-07-01' and user_id='$A'" | grep -q has_value_check && pass "S4 clearing the last number refused" || fail "S4 last number cleared"
expect "S4 centimetres survive the round trip (38.1 cm)" "$(as $A "insert into public.measurement_logs (user_id,logged_on,calf_in) values ('$A','2026-08-01',15) returning round(calf_in*2.54,1)")" 38.1

# The app that is live today: an upsert that names only the seven old sites.
$P -c "insert into public.measurement_logs (user_id,logged_on,arm_in,arm_left_in,arm_right_in) values ('$A','2026-08-02',15,14.9,15.2)" >/dev/null
expect "S5 today's app keeps the sides it does not know" "$(as $A "insert into public.measurement_logs (user_id,logged_on,note,updated_at,waist_in,neck_in,shoulders_in,chest_in,hips_in,arm_in,thigh_in) values ('$A','2026-08-02',null,now(),34,null,null,null,null,null,null)
  on conflict (user_id,logged_on) do update set note=excluded.note,updated_at=excluded.updated_at,waist_in=excluded.waist_in,neck_in=excluded.neck_in,shoulders_in=excluded.shoulders_in,chest_in=excluded.chest_in,hips_in=excluded.hips_in,arm_in=excluded.arm_in,thigh_in=excluded.thigh_in returning concat_ws(',',waist_in,arm_left_in,arm_right_in)")" "34,14.9,15.2"
expect "S5 the new app writes one site and leaves the rest" "$(as $A "insert into public.measurement_logs (user_id,logged_on,calf_left_in) values ('$A','2026-08-02',15.1) on conflict (user_id,logged_on) do update set calf_left_in=excluded.calf_left_in returning concat_ws(',',arm_in,arm_left_in,arm_right_in,calf_left_in)")" "15,14.9,15.2,15.1"
expect "S5 another account's entries stay hidden" "$(as $B "select count(*) from public.measurement_logs where user_id='$A'")" 0
expect "S5 and cannot be changed" "$(as $B "with u as (update public.measurement_logs set calf_in=1 where user_id='$A' returning 1) select count(*) from u")" 0

echo "== deleting, old app and new"
# Every case runs in one transaction as one person and is undone. The live app sends exactly: delete … where id = …
seed() { echo "insert into public.measurement_logs (id,user_id,logged_on,$1) values ('$I','$A','2026-08-03',$2)"; }
I=33333333-3333-4333-8333-333333333333; LEFT="select coalesce((select concat_ws(',',coalesce(waist_in::text,'-'),coalesce(arm_in::text,'-'),coalesce(calf_in::text,'-'),coalesce(thigh_left_in::text,'-'),coalesce(note,'-')) from public.measurement_logs where id='$I'),'gone')"
DEL="delete from public.measurement_logs where id='$I'"; RPC="select public.delete_measurement_log('$I'"
saw() { echo ",jsonb_build_object($1)"; }     # what the person was shown
expect "D1 old app, a day with only what it shows: deleted" "$(as $A "$(seed waist_in,note "34,'am'"); $DEL; $LEFT")" gone
expect "D2 old app, a day that also has a calf and a left thigh: those stay" "$(as $A "$(seed waist_in,arm_in,note,calf_in,thigh_left_in "34,15,'am',15.1,23"); $DEL; $LEFT")" "-,-,15.1,23,-"
expect "D3 old app, a day it shows without numbers: kept" "$(as $A "$(seed calf_in 15.1); $DEL; $LEFT")" "-,-,15.1,-,-"
expect "D3 and pressing delete again is harmless" "$(as $A "$(seed calf_in 15.1); $DEL; $DEL; $LEFT")" "-,-,15.1,-,-"
for c in forearm_in arm_left_in arm_right_in forearm_left_in forearm_right_in thigh_right_in calf_left_in calf_right_in; do
  expect "D3 $c survives the old app too" "$(as $A "$(seed waist_in,$c "34,12.5"); $DEL; select $c from public.measurement_logs where id='$I'")" 12.5
done
expect "D4 new app, the whole day: deleted" "$(as $A "$(seed waist_in,calf_in "34,15.1"); $RPC$(saw "'waist_in',34,'calf_in',15.1")); $LEFT")" gone
expect "D4 and it says so" "$(as $A "$(seed waist_in,calf_in "34,15.1"); $RPC$(saw "'waist_in',34,'calf_in',15.1"))")" deleted
expect "D5 the last value of a day, corrected meanwhile: kept" "$(as $A "$(seed calf_in 15.2); $RPC$(saw "'calf_in',15.1")); $LEFT")" "-,-,15.2,-,-"
expect "D6 the permission covers one delete, not the next one" "$(as $A "$(seed calf_in 15.1); $RPC$(saw "'waist_in',34")); $DEL; $LEFT")" "-,-,15.1,-,-"
expect "D7 another account cannot delete it with the function" "$($P -c "begin; $(seed calf_in 15.1); set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"$B\"}',true) is null; $RPC$(saw "'calf_in',15.1")); reset role; $LEFT; rollback" | tail -1)" "-,-,15.1,-,-"
expect "D7 nor with a plain delete" "$($P -c "begin; $(seed calf_in 15.1); set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"$B\"}',true) is null; $DEL; reset role; $LEFT; rollback" | tail -1)" "-,-,15.1,-,-"
expect "D7 and is told only that it is not there" "$($P -c "begin; $(seed calf_in 15.1); set local role authenticated; select set_config('request.jwt.claims','{\"sub\":\"$B\"}',true) is null; $RPC$(saw "'calf_in',15.1")); rollback" | tail -1)" missing
expect "D8 who may call the function" "$($P -c "select string_agg(r, ',') from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'public.delete_measurement_log(uuid,jsonb)','execute')")" authenticated
expect "D8 nobody calls the trigger function directly" "$($P -c "select count(*) from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'public.keep_unseen_measurements()','execute')")" 0
expect "D8 both run with the caller's own rights" "$($P -c "select count(*) from pg_proc where proname in ('keep_unseen_measurements','delete_measurement_log') and not prosecdef and array_to_string(proconfig,',')='search_path=\"\"'")" 2
expect "D9 the server can still delete any entry" "$($P -c "begin; $(seed calf_in 15.1); set local role service_role; $DEL; $LEFT; rollback" | tail -1)" gone
expect "D9 deleting an account still removes its entries" "$($P -c "begin; $(seed calf_in 15.1); delete from auth.users where id='$A'; select count(*) from public.measurement_logs where user_id='$A'; rollback" | tail -1)" 0

echo "== deleting a day that changed since it was shown"
SHOWN="'waist_in',34,'note','am'"; KEEP="select md5(row_to_json(m)::text) from public.measurement_logs m where id='$I'"
while IFS='|' read -r label change; do
  expect "D10 $label: says so" "$(as $A "$(seed waist_in,note "34,'am'"); update public.measurement_logs set $change where id='$I'; $RPC$(saw "$SHOWN"))")" changed
  expect "D10 $label: untouched" "$(as $A "$(seed waist_in,note "34,'am'"); update public.measurement_logs set $change where id='$I'; create temp table k on commit drop as $KEEP; $RPC$(saw "$SHOWN")); select count(*) from k where md5=($KEEP)")" 1
done <<'CASES'
a calf was added|calf_in=15.1
a left arm was added|arm_left_in=14
an old site was added|neck_in=15
the waist was changed|waist_in=33.9
the waist was replaced|waist_in=null,hips_in=38
the note was changed|note='pm'
the note was removed|note=null
CASES
expect "D10 the same day, unchanged: deleted" "$(as $A "$(seed waist_in,note "34,'am'"); $RPC$(saw "$SHOWN"))")" deleted
expect "D10 a day that is already gone" "$(as $A "$RPC$(saw "$SHOWN"))")" missing
expect "D10 more digits than a browser keeps still match" "$(as $A "$(seed calf_in "38.1/2.54::numeric(30,20)+0.12345678901234567890"); select public.delete_measurement_log('$I',jsonb_build_object('calf_in',(select calf_in::float8 from public.measurement_logs where id='$I')))")" deleted
expect "D10 a call that shows nothing deletes nothing" "$(as $A "$(seed waist_in 34); $RPC,null)")" changed

# Two real sessions. The first one runs up to its own wait, the second acts, then the first goes on.
chmod 755 "$WORK"
fresh() { $P -c "delete from public.measurement_logs where id='$I'; $(seed "$1" "$2")" >/dev/null; }
fresh waist_in 34
$P -c "$(me)" -c "begin; update public.measurement_logs set calf_in=15.1 where id='$I'; select pg_sleep(1.2); commit" >/dev/null 2>&1 & W=$!
holds; expect "D11 a calf saved while the delete is on its way: not deleted" "$($P -c "$(me)" -c "$RPC$(saw "'waist_in',34"))" | tail -1)" changed; wait $W
expect "D11 and both numbers are there" "$($P -c "$LEFT")" "34,-,15.1,-,-"
fresh waist_in 34
$P -c "$(me)" -c "begin; $RPC$(saw "'waist_in',34")); select pg_sleep(1.2); commit" >/dev/null 2>&1 & W=$!
holds; expect "D11 a change that comes just after the delete finds nothing" "$($P -c "$(me)" -c "with u as (update public.measurement_logs set calf_in=15.1 where id='$I' returning 1) select count(*) from u" | tail -1)" 0; wait $W
fresh waist_in 34
$P -c "$(me)" -c "begin; update public.measurement_logs set calf_in=15.1 where id='$I'; select pg_sleep(1.2); commit" >/dev/null 2>&1 & W=$!
holds; $P -c "$(me)" -c "$DEL" >/dev/null; wait $W
expect "D11 the old app's delete at the same moment keeps the calf" "$($P -c "$LEFT")" "-,-,15.1,-,-"
$P -c "delete from public.measurement_logs where id='$I'" >/dev/null

RACE=W2
for c in waist_in calf_in arm_left_in thigh_right_in; do races $c; done

echo "== custom exercises"
E=$($P -c "select id from public.user_exercises where name='Landmine Twist'")
set_ex() { as $A "update public.user_exercises set muscle_kind=$1, primary_muscle=$2, secondary_muscles=$3 where id='$E' returning coalesce(muscle_kind,'none')"; }
while IFS='|' read -r label k p s want; do
  r=$(set_ex "$k" "$p" "$s"); if [ "$want" = no ]; then echo "$r" | grep -qE "muscles_check|not-null" && pass "S6 refused: $label" || fail "S6 accepted: $label → $r"; else expect "S6 $label" "$r" "$want"; fi
done <<'CASES'
one primary|'muscle'|'Chest'|'{}'|muscle
primary and secondary|'muscle'|'Quads'|'{Glutes,Core}'|muscle
full body, no list|'full_body'|null|'{}'|full_body
full body with muscles worked|'full_body'|null|'{Quads,Shoulders}'|full_body
mobility|'mobility'|null|'{}'|mobility
cardio|'cardio'|null|'{}'|cardio
none of the twelve|'other'|null|'{}'|other
back to not chosen|null|null|'{}'|none
muscle without a primary|'muscle'|null|'{}'|no
the primary listed again as secondary|'muscle'|'Chest'|'{Chest}'|no
an unknown muscle|'muscle'|'Pecs'|'{}'|no
an unknown secondary|'muscle'|'Chest'|'{Pecs}'|no
a lower-case muscle|'muscle'|'chest'|'{}'|no
full body with a primary|'full_body'|'Chest'|'{}'|no
cardio with a muscle|'cardio'|null|'{Calves}'|no
a muscle with no kind|null|'Chest'|'{}'|no
an unknown kind|'legs'|null|'{}'|no
an empty element|'full_body'|null|'{NULL}'|no
a missing list|'mobility'|null|null|no
CASES
expect "S6 today's app still creates a custom exercise" "$(as $A "insert into public.user_exercises (user_id,name) values ('$A','Tyre Flip') returning coalesce(muscle_kind,'none')||cardinality(secondary_muscles)")" none0
expect "S6 another account cannot classify it" "$(as $B "with u as (update public.user_exercises set muscle_kind='cardio' where id='$E' returning 1) select count(*) from u")" 0

echo "== recovery"
refuse "S7 recovery while a new value exists" "$REC" "1 measurement entries"
$P -c "delete from public.measurement_logs where logged_on='2026-08-02'; update public.user_exercises set muscle_kind='cardio' where id='$E'" >/dev/null
refuse "S7 recovery while an exercise is classified" "$REC" "1 custom exercises"
$P -c "update public.user_exercises set muscle_kind=null where id='$E'" >/dev/null
# A value another session saved after this one took its snapshot, at every isolation level.
snapshot() { # level, statement of the other session → the recovery's answer
  { echo "begin isolation level $1; select count(*) from public.measurement_logs;"; echo "\\! $BIN/psql -h $WORK -p $PORT -U postgres -d postgres -Atqc \"$2\""; cat "$REC"; echo "commit;"; } > "$WORK/s.sql"
  $P -f "$WORK/s.sql" 2>&1 | grep -E "NOTICE|ERROR" | head -1
}
for L in "read uncommitted" "read committed" "repeatable read" "serializable"; do
  for case in "measurement|insert into public.measurement_logs (user_id,logged_on,waist_in,calf_in) values ('$A','2026-08-04',34,15.1)|calf_in=15.1|measurement_logs" "exercise|update public.user_exercises set muscle_kind='cardio' where id='$E'|muscle_kind='cardio'|user_exercises"; do
    IFS='|' read -r what sql where t <<< "$case"
    out=$(snapshot "$L" "$sql"); left=$($P -c "select count(*) from public.$t where $where" 2>&1 | tail -1)
    echo "$out" | grep -q "refused" && [ "$left" = 1 ] && pass "S7 $L: a $what saved a moment ago is never removed" || fail "S7 $L, $what: $out; left: $left"
    [ "$left" = 1 ] || run "$MIG" >/dev/null
    $P -c "delete from public.measurement_logs where logged_on='2026-08-04'; update public.user_exercises set muscle_kind=null where id='$E'" >/dev/null
  done
done
for L in "repeatable read" "serializable"; do { echo "begin isolation level $L;"; cat "$REC"; echo "commit;"; } > "$WORK/iso.sql"; refuse "S7 $L, with nothing at stake" "$WORK/iso.sql" "READ COMMITTED"; done
$P -c "begin; insert into public.measurement_logs (user_id,logged_on,waist_in,calf_in) values ('$A','2026-08-04',34,15.1); select pg_sleep(1.2); commit" >/dev/null 2>&1 & W=$!
holds; out=$(run "$REC"); wait $W
echo "$out" | grep -q "refused: 1 measurement" && pass "S7 a save still in progress: recovery waits for it, then refuses" || fail "S7 in progress: $out"
$P -c "delete from public.measurement_logs where logged_on='2026-08-04'" >/dev/null
out=$(run "$REC"); echo "$out" | grep -q "removed" && ! echo "$out" | grep -q ERROR && pass "S7 recovery removes it" || fail "S7: $out"
expect "S7 exactly the starting state again" "$($P -c "$STATE")" "$S0"
out=$(run "$REC"); echo "$out" | grep -q "already absent" && pass "S7 recovery twice is harmless" || fail "S7 twice: $out"
out=$(run "$MIG"); echo "$out" | grep -q "applied" && pass "S7 and it can be applied again" || fail "S7 reapply: $out"

echo "== a large table"
$P -c "insert into public.measurement_logs (user_id,logged_on,waist_in) select '$B', date '1900-01-01'+g, 30 from generate_series(1,40000) g" >/dev/null
run "$REC" >/dev/null; T0=$(date +%s%N); run "$MIG" >/dev/null; MS=$(( ($(date +%s%N)-T0)/1000000 ))
[ $MS -lt 3000 ] && pass "S8 40,000 entries migrate in $MS ms" || fail "S8 took $MS ms"
[ $FAIL = 0 ] && echo "ALL $N CHECKS PASS" || echo "FAILED"; exit $FAIL
