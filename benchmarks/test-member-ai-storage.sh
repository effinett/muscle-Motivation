#!/bin/bash
# Runs the UNMODIFIED pending member AI storage migration and its recovery on a throwaway local
# PostgreSQL cluster created here (mktemp; never production, never a shared server), with synthetic
# accounts and Supabase-like roles. public.ai_usage and its policy come from current-schema.sql.
# Exit 1 on any failed check. Needs initdb/pg_ctl/psql (PostgreSQL 16+).
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
MIG=${MIG:-$REPO/supabase/pending/member_ai_budget_and_history.sql}
REC=$REPO/supabase/pending/member_ai_budget_and_history_recovery.sql
SCHEMA=$REPO/supabase/schema/current-schema.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55464}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
FAIL=0; COUNT=0
expect() { COUNT=$((COUNT+1)); if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1: got '$2', expected '$3'"; FAIL=1; fi; }
# One statement as a role and JWT subject, committed. Errors print as ERROR:<sqlstate>.
as() {
  local out; out=$($P -v VERBOSITY=sqlstate -c "begin; set local role $1; select set_config('request.jwt.claims','{\"sub\":\"$2\"}',true) is null; $3; commit;" 2>&1)
  echo "$out" | sed -n 's/^ERROR:  \([0-9A-Z]*\).*/ERROR:\1/p' | grep . || echo "$out" | tail -1
}
q() { $P -c "$1" 2>&1 | tail -1; }
A=11111111-1111-4111-8111-111111111111; B=22222222-2222-4222-8222-222222222222; C=33333333-3333-4333-8333-333333333333
# reserve <user> <request> <feature> <max> <daily> <member month> <month> [price of one Quick Log]
reserve() { as service_role "" "select public.reserve_member_ai('$1','$2','$3','fixture',$4,$5,$6,$7,${8:-1})"; }
invite() { q "insert into public.member_ai_pilot(user_id,slot) values('$1',$2) returning 'invited'"; }
settle() { as service_role "" "select public.settle_member_ai('$1','$2',$3,$4,$5)"; }
total() { q "select coalesce(sum(reserved_micros),0) from public.member_ai_month"; }
reset() { q "delete from public.member_ai_reservations; delete from public.member_ai_month; delete from public.ai_usage; select 1" >/dev/null; }

$P >/dev/null <<SQL || { echo "FAIL  base schema"; exit 1; }
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
-- Supabase grants every new public table and function to its API roles by default.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
$(sed -n '/^CREATE TABLE public."ai_usage"/,/^);/p' "$SCHEMA")
$(grep '^ALTER TABLE public."ai_usage" ADD CONSTRAINT' "$SCHEMA")
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
$(sed -n '/^CREATE POLICY "read own usage" ON public."ai_usage"/,/;$/p' "$SCHEMA")
INSERT INTO auth.users VALUES ('$A'), ('$B'), ('$C');
SQL
$P -1 -f "$MIG" >/dev/null || { echo "FAIL  migration"; exit 1; }
invite $A 1 >/dev/null; invite $B 2 >/dev/null; invite $C 3 >/dev/null

echo "== access =="
for role in anon authenticated; do
  for t in member_ai_pilot member_ai_month member_ai_reservations member_coach_turns; do
    expect "$role cannot read $t" "$(as $role $A "select count(*) from public.$t")" "ERROR:42501"
  done
  expect "$role cannot reserve" "$(as $role $A "select public.reserve_member_ai('$A','request-aaaaaaaa-1','coach','m',1,1,1,1,1)")" "ERROR:42501"
  expect "$role cannot settle" "$(as $role $A "select public.settle_member_ai('$A','request-aaaaaaaa-1',0,0,0)")" "ERROR:42501"
  expect "$role cannot write a turn" "$(as $role $A "insert into public.member_coach_turns(user_id,request_id,conversation_id,question,answer) values('$A','r','$A','q','a')")" "ERROR:42501"
done
expect "only service_role may execute the functions" "$(q "select string_agg(r||'='||(has_function_privilege(r,f,'execute'))::text, ',' order by f,r) from unnest(array['anon','authenticated','service_role']) r, unnest(array['public.reserve_member_ai(uuid,text,text,text,bigint,integer,bigint,bigint,bigint)','public.settle_member_ai(uuid,text,bigint,bigint,bigint)']) f")" "anon=false,authenticated=false,service_role=true,anon=false,authenticated=false,service_role=true"
expect "service_role cannot delete spending records" "$(as service_role "" "delete from public.member_ai_reservations")" "ERROR:42501"
expect "service_role cannot rewrite a reserved amount" "$(as service_role "" "update public.member_ai_reservations set reserved_micros=1")" "ERROR:42501"
expect "service_role cannot invite anyone" "$(as service_role "" "insert into public.member_ai_pilot(user_id,slot) values('$A',4)")" "ERROR:42501"
expect "service_role cannot move a reservation to another account" "$(as service_role "" "update public.member_ai_reservations set user_id='$B'")" "ERROR:42501"

echo "== reservation and limits =="
expect "first request reserves" "$(reserve $A request-000000001 coach 40 5 100 1000)" "reserved"
expect "same request id is a duplicate" "$(reserve $A request-000000001 coach 40 5 100 1000)" "duplicate"
expect "same id under the other feature is still a duplicate" "$(reserve $A request-000000001 photo 40 5 100 1000)" "duplicate"
expect "a duplicate adds nothing" "$(total)" "40"
expect "another account may use the same id" "$(reserve $B request-000000001 photo 40 5 100 1000)" "reserved"
expect "photo and Coach share the member limit" "$(reserve $A request-000000002 photo 61 5 100 1000)" "exhausted"
expect "a request may use exactly what is left" "$(reserve $A request-000000003 photo 60 5 100 1000)" "reserved"
expect "all accounts share the global limit" "$(reserve $C request-000000001 coach 11 5 100 150)" "exhausted"
expect "daily count applies per feature" "$(reserve $B request-000000002 photo 1 1 100 1000)|$(reserve $B request-000000003 coach 1 1 100 1000)" "exhausted|reserved"
expect "refusals record no spending or usage" "$(total)|$(q 'select count(*) from public.ai_usage')" "141|4"
expect "usage rows name only the feature" "$(q "select string_agg(distinct route, ',' order by route) from public.ai_usage")" "member-coach,member-photo"
expect "a member reads only their own usage" "$(as authenticated $A 'select count(*) from public.ai_usage')" "2"
for bad in "null,'request-000000009','coach','m',1,1,1,1,1" "'$A','short','coach','m',1,1,1,1,1" "'$A','request-000000009','text','m',1,1,1,1,1" \
  "'$A','request-000000009','coach',' ',1,1,1,1,1" "'$A','request-000000009','coach','m',0,1,1,1,1" "'$A','request-000000009','coach','m',1,1,1,null,1" "'$A','request-000000009','coach','m',1,1,1,1,null" "'$A','request-000000009','coach','m',1,1,1,1,0"; do
  expect "refuses reserve($bad)" "$(as service_role "" "select public.reserve_member_ai($bad)")" "ERROR:P0001"
done

echo "== concurrency =="
burst() { # $1 file, then one request per line on stdin: user request feature max daily member month
  local n=0; : > "$1"
  while read -r args; do n=$((n+1)); ( reserve $args > "$1.$n" ) & done; wait; cat "$1".* | sort | uniq -c | awk '{printf "%s%s=%s", sep, $2, $1; sep=","}'; rm -f "$1".*
}
reset
expect "24 parallel requests across accounts and features fill 7 slots exactly" "$(for i in $(seq 1 24); do
  u=$A; f=coach; [ $((i%3)) = 1 ] && u=$B; [ $((i%3)) = 2 ] && u=$C; [ $((i%2)) = 0 ] && f=photo
  echo "$u request-parallel-$i $f 10 50 1000 79"; done | burst "$WORK/b1")" "exhausted=17,reserved=7"
expect "the month total equals the reservations" "$(total)|$(q 'select sum(reserved_micros) from public.member_ai_reservations')" "70|70"
reset; reserve $B request-warm-00001 coach 90 5 100 100 >/dev/null
expect "12 parallel requests for the last slot: one succeeds" "$(for i in $(seq 1 12); do echo "$A request-last-000$i photo 10 50 100 100"; done | burst "$WORK/b2")" "exhausted=11,reserved=1"
reset
expect "12 parallel copies of one request: one succeeds" "$(for i in $(seq 1 12); do echo "$A request-replay-0001 coach 10 50 1000 1000"; done | burst "$WORK/b3")" "duplicate=11,reserved=1"
expect "the replayed request is charged once" "$(total)" "10"

echo "== invitations and typed Quick Log =="
reset
D=44444444-4444-4444-8444-444444444444; q "insert into auth.users values('$D'); select 1" >/dev/null
quick_logs() { q "insert into public.ai_usage(user_id,route,created_at) select '$1','ai-food-parse',$3 from generate_series(1,$2); select 1" >/dev/null; }
expect "an account that is not invited cannot reserve" "$(reserve $D request-uninvited-1 coach 1 5 100 1000)|$(total)|$(q 'select count(*) from public.ai_usage')" "not_invited|0|0"
quick_logs $D 6 'clock_timestamp()'
expect "typed Quick Log by anyone this month fills the shared ceiling" "$(reserve $A request-quicklog-1 coach 41 5 1000 100 10)|$(reserve $A request-quicklog-2 coach 40 5 1000 100 10)" "exhausted|reserved"
expect "it never uses a member's daily count or personal budget" "$(q "delete from public.member_ai_reservations; delete from public.member_ai_month; delete from public.ai_usage where route<>'ai-food-parse'; update public.ai_usage set user_id='$A'; select 1")|$(reserve $A request-quicklog-3 coach 10 1 10 1000 10)" "1|reserved"
reset; quick_logs $D 50 "date_trunc('month',clock_timestamp() at time zone 'UTC') at time zone 'UTC' - interval '1 second'"
expect "last month's Quick Logs do not count" "$(reserve $A request-quicklog-4 coach 100 5 1000 100 10)" "reserved"
expect "a full ceiling never blocks typed Quick Log" "$(as service_role "" "insert into public.ai_usage(user_id,route) values('$D','ai-food-parse') returning 'logged'")|$(reserve $A request-quicklog-5 coach 1 5 1000 100 10)" "logged|exhausted"
expect "the pilot has ten places and no more" "$(q "insert into auth.users select ('55555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid from generate_series(4,10) i; insert into public.member_ai_pilot(user_id,slot) select ('55555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid, i from generate_series(4,10) i; select count(*) from public.member_ai_pilot")|$(as postgres "" "insert into public.member_ai_pilot(user_id,slot) values('$D',11)")|$(as postgres "" "insert into public.member_ai_pilot(user_id,slot) values('$D',10)")" "10|ERROR:23514|ERROR:23505"

echo "== proposed pilot limits, all members at once =="
# 10 members, 10 Coach + 3 photo a day, \$25 a month, 2 Quick Logs already used at an example price of 6,300 micros.
reset; quick_logs $D 2 'clock_timestamp()'
q "insert into public.member_ai_month values (date_trunc('month',clock_timestamp() at time zone 'UTC')::date, 24000000); select 1" >/dev/null 2>&1
people="$A $B $C $(for i in 4 5 6 7 8 9 10; do printf '55555555-5555-4555-8555-%012d ' $i; done)"
expect "100 simultaneous Coach requests stop at the last affordable one" "$(for i in 1 2 3 4 5 6 7 8 9 10; do for u in $people; do echo "$u request-pilot-c-$i coach 20000 10 2500000 25000000 6300"; done; done | burst "$WORK/b4")" "exhausted=51,reserved=49"
expect "ceiling holds with Quick Log included" "$(q "select (reserved_micros + 2*6300) <= 25000000 and (reserved_micros + 20000 + 2*6300) > 25000000 from public.member_ai_month")" "t"
reset
expect "one member's daily limits hold when tapped 26 times at once" "$(for i in $(seq 1 13); do echo "$A request-daily-c-$i coach 1 10 1000 100000 1"; echo "$A request-daily-p-$i photo 1 3 1000 100000 1"; done | burst "$WORK/b5")" "exhausted=13,reserved=13"
expect "ten Coach and three photo" "$(q "select string_agg(feature||'='||n, ',' order by feature) from (select feature, count(*) n from public.member_ai_reservations group by 1) x")" "coach=10,photo=3"

echo "== settlement =="
reset; reserve $A request-settle-001 coach 100 5 100 1000 >/dev/null
expect "before settlement the member limit is full" "$(reserve $A request-settle-002 coach 1 5 100 1000)" "exhausted"
expect "another account cannot settle it" "$(settle $B request-settle-001 1 1 1)" "missing"
expect "8 parallel settlements: one applies" "$(for i in $(seq 1 8); do ( settle $A request-settle-001 500 60 30 > "$WORK/s.$i" ) & done; wait; cat "$WORK"/s.* | sort | uniq -c | awk '{printf "%s%s=%s", sep, $2, $1; sep=","}')" "already=7,settled=1"
expect "unused budget returns once" "$(total)" "30"
expect "the member can use the returned budget" "$(reserve $A request-settle-003 photo 70 5 100 1000)" "reserved"
expect "a charge above the reservation is recorded and reported" "$(settle $A request-settle-003 900 90 75)|$(total)" "overrun|105"
expect "an overrun counts against the member" "$(reserve $A request-settle-004 coach 1 5 105 1000)" "exhausted"
expect "an unknown outcome keeps its full reservation" "$(reserve $B request-unknown-01 coach 50 5 50 1000)|$(reserve $B request-unknown-02 coach 1 5 50 1000)" "reserved|exhausted"
expect "refuses negative usage" "$(settle $B request-unknown-01 -1 0 0)" "ERROR:P0001"
expect "partial settlement rows are impossible" "$(as service_role "" "update public.member_ai_reservations set charged_micros=0 where request_id='request-unknown-01'")" "ERROR:23514"

echo "== rollback =="
reset
q "create function public.fail_usage() returns trigger language plpgsql as \$\$ begin raise exception 'injected'; end \$\$; create trigger fail_usage before insert on public.ai_usage for each row execute function public.fail_usage(); select 1" >/dev/null
expect "a failed usage insert refuses the reservation" "$(reserve $A request-rollback-1 coach 10 5 100 1000)" "ERROR:P0001"
expect "and leaves no balance or reservation" "$(total)|$(q 'select count(*) from public.member_ai_reservations')" "0|0"
q "drop trigger fail_usage on public.ai_usage; drop function public.fail_usage(); select 1" >/dev/null
expect "the same request can then succeed" "$(reserve $A request-rollback-1 coach 10 5 100 1000)" "reserved"

echo "== history =="
turn() { as service_role "" "insert into public.member_coach_turns(user_id,request_id,feature,conversation_id,question,answer) values('$1','$2','$3','$4','q','a') returning 'stored'"; }
reserve $A request-photo-0001 photo 10 5 100 1000 >/dev/null
expect "a Coach turn needs its own reservation" "$(turn $A request-rollback-1 coach $A)" "stored"
expect "a photo reservation cannot own a turn" "$(turn $A request-photo-0001 coach $A)" "ERROR:23503"
expect "a turn cannot be labelled photo" "$(turn $A request-photo-0001 photo $A)" "ERROR:23514"
expect "another account cannot use the reservation" "$(turn $B request-rollback-1 coach $A)" "ERROR:23503"
expect "a turn cannot be stored without a reservation" "$(turn $A request-missing-01 coach $A)" "ERROR:23503"
expect "a turn is stored once" "$(turn $A request-rollback-1 coach $A)" "ERROR:23505"
expect "stored answers cannot be edited" "$(as service_role "" "update public.member_coach_turns set answer='x'")" "ERROR:42501"
expect "history is indexed by owner first" "$(q "select indexdef like '%(user_id, conversation_id, created_at, request_id)%' from pg_indexes where indexname='member_coach_history'")" "t"
expect "erasing a conversation keeps its cost" "$(as service_role "" "delete from public.member_coach_turns where user_id='$A' and conversation_id='$A' returning 'erased'")|$(total)" "erased|20"
turn $A request-rollback-1 coach $A >/dev/null

echo "== account deletion =="
q "delete from auth.users where id='$A'; select 1" >/dev/null
expect "deleting an account removes its rows and keeps the month total" "$(q "select (select count(*) from public.member_coach_turns)||'|'||(select count(*) from public.member_ai_reservations)")|$(total)" "0|0|20"
expect "a deleted account loses its place and cannot reserve" "$(reserve $A request-deleted-01 coach 1 5 100 1000)" "not_invited"
expect "settling a deleted account's request changes nothing" "$(settle $A request-photo-0001 1 1 1)|$(total)" "missing|20"

echo "== day and month rollover =="
# The same function body with a settable clock, because clock_timestamp() cannot be moved. Two reads
# per call: the first is the request's stamp, the second is checked after the lock is held.
reset
q "create table public.test_clock(n serial primary key, at timestamptz); create function public.test_now() returns timestamptz language plpgsql as \$\$ declare t timestamptz; k int; begin delete from public.test_clock where n=(select min(n) from public.test_clock) returning at into t; return t; end \$\$; select 1" >/dev/null
sed -n '/^create function public.reserve_member_ai/,/^\$\$;/p' "$MIG" | sed 's/reserve_member_ai/reserve_at/; s/clock_timestamp()/public.test_now()/g' > "$WORK/clock.sql"
[ "$(grep -c 'public.test_now()' "$WORK/clock.sql")" = 2 ] || { echo "FAIL  clock substitution"; FAIL=1; }
chmod 644 "$WORK/clock.sql"; $P -f "$WORK/clock.sql" >/dev/null
at() { q "insert into public.test_clock(at) values ('$1'),('$2'); select public.reserve_at('$B','$3','coach','m',$4,$5,$6,$7,1)"; }
expect "last minute of the day" "$(at '2026-01-30 23:59:00Z' '2026-01-30 23:59:01Z' request-clock-0001 40 1 100 1000)" "reserved"
expect "the daily limit holds until UTC midnight" "$(at '2026-01-30 23:59:30Z' '2026-01-30 23:59:31Z' request-clock-0002 40 1 100 1000)" "exhausted"
expect "a new UTC day resets the daily count only" "$(at '2026-01-31 00:00:01Z' '2026-01-31 00:00:02Z' request-clock-0003 40 1 100 1000)|$(at '2026-01-31 09:00:00Z' '2026-01-31 09:00:01Z' request-clock-0004 40 9 100 1000)" "reserved|exhausted"
late=$($P -c "insert into public.test_clock(at) values ('2026-01-31 23:59:59Z'),('2026-02-01 00:00:01Z'); select public.reserve_at('$B','request-clock-0005','coach','m',1,9,100,1000,1)" 2>&1 | grep -c 'Reservation day changed')
expect "waiting for the lock past midnight refuses" "$late" "1"
q "delete from public.test_clock; select 1" >/dev/null
expect "a new month starts a new balance" "$(at '2026-02-01 00:00:02Z' '2026-02-01 00:00:03Z' request-clock-0006 100 9 100 100)" "reserved"
expect "late settlement credits the month that reserved it" "$(settle $B request-clock-0001 1 1 5)|$(q "select string_agg(month_start||'='||reserved_micros, ',' order by month_start) from public.member_ai_month")" "settled|2026-01-01=45,2026-02-01=100"

echo "== recovery =="
q "drop function public.reserve_at; drop function public.test_now; drop table public.test_clock; select 1" >/dev/null
$P -f "$REC" >/dev/null 2>&1
expect "recovery stops reservations and keeps records" "$(q "select (to_regprocedure('public.reserve_member_ai(uuid,text,text,text,bigint,integer,bigint,bigint,bigint)') is null)::text||'|'||(select count(*) from public.member_ai_reservations)")" "true|3"
reset; $P -f "$REC" >/dev/null 2>&1
expect "recovery removes empty tables" "$(q "select count(*) from information_schema.tables where table_schema='public' and table_name like 'member\\_%'")" "0"
$P -f "$REC" >/dev/null 2>&1 && $P -1 -f "$MIG" >/dev/null 2>&1
invite $B 1 >/dev/null
expect "recovery is repeatable and the migration reapplies" "$(reserve $B request-reapply-01 coach 1 1 1 1)" "reserved"
expect "ai_usage and its policy are unchanged" "$(q "select count(*) from pg_policies where tablename='ai_usage' and policyname='read own usage'")" "1"
echo; [ $FAIL = 0 ] && echo "ALL $COUNT CHECKS PASSED" || echo "FAILED"
exit $FAIL
