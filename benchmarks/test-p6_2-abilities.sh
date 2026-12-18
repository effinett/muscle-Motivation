#!/bin/bash
# p6_2 (roadmap 4.3.9H phase 6): runs the UNMODIFIED pending proposal and its recovery against a
# throwaway local PostgreSQL cluster created here (mktemp; never production, never a shared server),
# with synthetic accounts and Supabase-like roles. public.profiles and its own-row policies are
# copied from supabase/schema/current-schema.sql. It also checks that every record the database
# accepts is read by session-loader.js abilitiesOf exactly as stored. Exit 1 on any failed check.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
MIG=$REPO/supabase/pending/phase_439h_p6_2_profiles_movement_abilities.sql
REC=$REPO/supabase/pending/phase_439h_p6_2_profiles_movement_abilities_recovery.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55462}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
FAIL=0
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
expect() { [ "$2" = "$3" ] && pass "$1 ($2)" || fail "$1: got '$2', expected '$3'"; }
run() { $P -f "$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -3; }
as() { $P -c "begin; set local role $1; select set_config('request.jwt.claims','{\"sub\":\"$2\",\"role\":\"$1\"}',true) is null; $3; rollback;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?$|^ +\^' | tail -1; }
STATE="select md5(coalesce((select string_agg(row_to_json(p)::text,'|' order by id::text collate \"C\") from public.profiles p),'')
  || coalesce((select string_agg(table_name||column_name||udt_name, ',' order by 1) from information_schema.columns where table_schema in ('public','mm_private')),'')
  || coalesce((select string_agg(conname::text||pg_get_constraintdef(oid), ',' order by conname) from pg_constraint where conrelid='public.profiles'::regclass),'')
  || coalesce((select string_agg(proname::text||md5(prosrc), ',' order by proname) from pg_proc where pronamespace=to_regnamespace('mm_private')),''))"
refuse() {
  local before after out; before=$($P -c "$STATE"); out=$(run "$2"); after=$($P -c "$STATE")
  if echo "$out" | grep -q "ERROR" && echo "$out" | grep -qF "$3" && [ "$before" = "$after" ]; then pass "$1 refused, nothing changed"
  else fail "$1: expected an ERROR containing '$3' and no change; got: $out"; fi
}
A=11111111-1111-4111-8111-111111111111; B=22222222-2222-4222-8222-222222222222

$P >/dev/null <<SQL || { echo "FAIL  base schema"; exit 1; }
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE SCHEMA mm_private; REVOKE ALL ON SCHEMA mm_private FROM PUBLIC, anon; GRANT USAGE ON SCHEMA mm_private TO authenticated;
$(sed -n '/^CREATE TABLE public."profiles"/,/^);/p' "$REPO/supabase/schema/current-schema.sql")
$(grep '^ALTER TABLE public."profiles" ADD CONSTRAINT' "$REPO/supabase/schema/current-schema.sql" | grep -v FOREIGN)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.profiles TO anon, authenticated, service_role;
$(sed -n '/^CREATE POLICY "Users can [a-z]* own profile"/,/;$/p' "$REPO/supabase/schema/current-schema.sql")
INSERT INTO auth.users VALUES ('$A'), ('$B');
INSERT INTO public.profiles (id, training_experience) VALUES ('$A', 'intermediate'), ('$B', 'beginner');
SQL
expect "base: three own-row profile policies" "$($P -c "select count(*) from pg_policy where polrelid='public.profiles'::regclass")" 3

echo "== files"; sha256sum "$MIG" "$REC" | sed "s|$REPO/||"
$P -c "ALTER SCHEMA mm_private RENAME TO mm_private_off" >/dev/null
refuse "S0 without p5_1 (mm_private)" "$MIG" "apply p5_1 first"
$P -c "ALTER SCHEMA mm_private_off RENAME TO mm_private" >/dev/null
$P -c "CREATE FUNCTION mm_private.movement_abilities_valid(p jsonb) RETURNS boolean LANGUAGE sql AS 'select true'" >/dev/null
refuse "S1 partial state (a helper without the column)" "$MIG" "partial state"
$P -c "DROP FUNCTION mm_private.movement_abilities_valid(jsonb)" >/dev/null

out=$(run "$MIG"); echo "$out" | grep -q "p6_2 FRESH" && ! echo "$out" | grep -q ERROR && pass "S2 FRESH applies" || fail "S2 FRESH: $out"
expect "S2 every existing profile stays NULL (unchanged behaviour)" "$($P -c "select count(*) from public.profiles where movement_abilities is null")" 2
S_AFTER=$($P -c "$STATE")
out=$(run "$MIG"); echo "$out" | grep -q "p6_2 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S3 REPLAY is a verified no-op" || fail "S3 REPLAY: $out"
expect "S3 REPLAY changed nothing" "$($P -c "$STATE")" "$S_AFTER"

GOOD='{"v":1,"items":[{"code":"chin_up","can":true},{"code":"dip","can":false}]}'
expect "S4 A states abilities on A's own profile" "$(as authenticated $A "update public.profiles set movement_abilities = '$GOOD' where id = '$A' returning movement_abilities->'items'->0->>'code'")" chin_up
expect "S4 an empty answer list is allowed" "$(as authenticated $A "update public.profiles set movement_abilities = '{\"v\":1,\"items\":[]}' where id = '$A' returning 1")" 1
for bad in '{}' '[]' '"chin_up"' '{"v":2,"items":[]}' '{"v":"1","items":[]}' '{"v":1}' '{"v":1,"items":[],"x":1}' \
  '{"v":1,"items":[{"code":"chin_up"}]}' '{"v":1,"items":[{"code":"chin_up","can":"yes"}]}' '{"v":1,"items":[{"code":"muscle_up","can":true}]}' \
  '{"v":1,"items":[{"code":"CHIN_UP","can":true}]}' '{"v":1,"items":[{"code":"chin_up","can":true,"at":"x"}]}' '{"v":1,"items":[null]}' \
  '{"v":1,"items":[{"code":"chin_up","can":true},{"code":"chin_up","can":false}]}' '{"v":1,"items":[{"code":"chin_up","can":true},{"code":"chin_up","can":true}]}'; do
  r=$(as authenticated $A "update public.profiles set movement_abilities = '$bad' where id = '$A'")
  echo "$r" | grep -q "profiles_movement_abilities_shape" && pass "S5 refused by the check: $bad" || fail "S5 accepted: $bad → $r"
done
expect "S6 B's update of A's abilities touches nothing" "$(as authenticated $B "with u as (update public.profiles set movement_abilities = '$GOOD' where id = '$A' returning 1) select count(*) from u")" 0
expect "S6 B reads only B's profile" "$(as authenticated $B "select count(*) from public.profiles")" 1
expect "S7 signed out reads nothing" "$(as anon "" "select count(*) from public.profiles")" 0
r=$(as anon "" "select mm_private.movement_abilities_valid('{}')")
echo "$r" | grep -q "permission denied" && pass "S7 anon cannot call the helper" || fail "S7 anon helper: $r"

# Tampering is caught on REPLAY.
SRC=$($P -c "select prosrc from pg_proc where proname='movement_abilities_valid'")
$P -c "CREATE OR REPLACE FUNCTION mm_private.movement_abilities_valid(p jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = '' AS \$f\$BEGIN RETURN true; END\$f\$" >/dev/null
refuse "S8 REPLAY with a weakened check" "$MIG" "not the reviewed function"
$P -c "CREATE OR REPLACE FUNCTION mm_private.movement_abilities_valid(p jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = '' AS \$q\$$SRC\$q\$" >/dev/null
out=$(run "$MIG"); echo "$out" | grep -q "p6_2 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S8 restored state REPLAYs cleanly" || fail "S8 restore: $out"
F="mm_private.movement_abilities_valid(jsonb)"
tamper() { $P -c "$2" >/dev/null; refuse "S8 REPLAY with $1" "$MIG" "$4"; $P -c "$3" >/dev/null; }
tamper "SECURITY DEFINER" "ALTER FUNCTION $F SECURITY DEFINER" "ALTER FUNCTION $F SECURITY INVOKER" "language, security"
tamper "a changed search_path" "ALTER FUNCTION $F SET search_path = public" "ALTER FUNCTION $F SET search_path = ''" "language, security"
tamper "VOLATILE" "ALTER FUNCTION $F VOLATILE" "ALTER FUNCTION $F IMMUTABLE" "language, security"
$P -c "CREATE ROLE intruder NOLOGIN" >/dev/null
tamper "a different owner" "ALTER FUNCTION $F OWNER TO intruder" "ALTER FUNCTION $F OWNER TO postgres" "language, security"
tamper "EXECUTE granted to another role" "GRANT EXECUTE ON FUNCTION $F TO intruder" "REVOKE EXECUTE ON FUNCTION $F FROM intruder" "EXECUTE grantees"
$P -c "DROP ROLE intruder" >/dev/null
tamper "row-level security off" "ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY" "ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY" "row-level security"
out=$(run "$MIG"); echo "$out" | grep -q "p6_2 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S8 every tamper undone REPLAYs cleanly" || fail "S8 after tampers: $out"

# Every record the database accepts is read by the loader exactly as stored; the loader's codes are the check's codes.
CORPUS=$(node -e "
const SL=require('$REPO/session-loader.js');const C=SL.ABILITY_CODES;const out=[];
out.push({v:1,items:[]});for(const c of C){out.push({v:1,items:[{code:c,can:true}]});out.push({v:1,items:[{code:c,can:false}]});}
out.push({v:1,items:C.map((c,i)=>({code:c,can:i%2===0}))});out.push({v:1,items:C.map((c)=>({code:c,can:true}))});
out.push({v:1,items:[{code:'muscle_up',can:true}]});out.push({v:1,items:[{code:'chin_up',can:true},{code:'chin_up',can:false}]});
process.stdout.write(out.map((x)=>JSON.stringify(x)).join('\n'));")
DB=$(echo "$CORPUS" | while IFS= read -r l; do $P -c "select case when mm_private.movement_abilities_valid('$l'::jsonb) then 't' else 'f' end"; done | paste -sd, -)
EXPECTED=$(echo "$CORPUS" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const L=s.split('\n').filter(Boolean);process.stdout.write(L.map((l,i)=>i<L.length-2?'t':'f').join(','))})")
expect "S9 the check accepts every loader code, either way, and refuses unknown or repeated codes" "$DB" "$EXPECTED"
READ=$(echo "$CORPUS" | node -e "const SL=require('$REPO/session-loader.js');let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const L=s.split('\n').filter(Boolean).slice(0,-2);
 process.stdout.write(L.every((l)=>{const m=JSON.parse(l);return JSON.stringify([...SL.abilitiesOf({movement_abilities:m})])===JSON.stringify(m.items.filter((i)=>i.can).map((i)=>i.code).sort());})?'t':'f')})")
expect "S9 every accepted record is read by abilitiesOf exactly as stated" "$READ" t

# Recovery.
$P -c "UPDATE public.profiles SET movement_abilities = '$GOOD' WHERE id = '$A'" >/dev/null
refuse "S10 recovery while a profile has stated abilities" "$REC" "have stated abilities"
grep -q "LOCK TABLE public.profiles IN ACCESS EXCLUSIVE MODE" "$REC" && pass "S10 recovery locks profiles before its in-use check" || fail "S10 recovery has no lock"
$P -c "UPDATE public.profiles SET movement_abilities = NULL" >/dev/null
out=$(run "$REC"); echo "$out" | grep -q "removed" && ! echo "$out" | grep -q ERROR && pass "S11 recovery removes everything" || fail "S11: $out"
expect "S11 no column, check or helper left" "$($P -c "select count(*) from information_schema.columns where table_name='profiles' and column_name='movement_abilities'")$($P -c "select count(*) from pg_proc where proname='movement_abilities_valid'")" 00
out=$(run "$REC"); ! echo "$out" | grep -q ERROR && pass "S12 recovery is safe to run twice" || fail "S12: $out"
out=$(run "$MIG"); echo "$out" | grep -q "p6_2 FRESH" && ! echo "$out" | grep -q ERROR && pass "S13 FRESH again after recovery" || fail "S13: $out"
[ $FAIL = 0 ] && echo "ALL PASS" || echo "SOME CHECKS FAILED"
exit $FAIL
