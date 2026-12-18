#!/bin/bash
# p6_1 (roadmap 4.3.9H phase 6): runs the UNMODIFIED pending migration and its recovery against a
# throwaway local PostgreSQL cluster created here (mktemp; never production, never a shared server),
# with synthetic accounts and Supabase-like roles (anon, authenticated, service_role, auth.uid()).
# public.workouts and its own-row policy are copied from supabase/schema/current-schema.sql.
# It also checks that the database shape check accepts exactly what ramp-exposure.js reads.
# Exit 1 on any failed check. Needs initdb/pg_ctl/psql (PostgreSQL 16+) and node.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
PEND=$REPO/supabase/pending
MIG=$PEND/phase_439h_p6_1_workouts_prescription.sql
REC=$PEND/phase_439h_p6_1_workouts_prescription_recovery.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55461}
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
# One statement as a role and JWT subject, in a rolled-back transaction; prints the last line or ERROR.
as() { $P -c "begin; set local role $1; select set_config('request.jwt.claims','{\"sub\":\"$2\",\"role\":\"$1\"}',true) is null; $3; rollback;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?$|^ +\^' | tail -1; }
# The same, committed (for rows other steps read).
as_commit() { $P -c "begin; set local role $1; select set_config('request.jwt.claims','{\"sub\":\"$2\",\"role\":\"$1\"}',true) is null; $3; commit;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?$|^ +\^' | tail -1; }
STATE="select md5(coalesce((select string_agg(row_to_json(w)::text,'|' order by id::text collate \"C\") from public.workouts w),'')
  || coalesce((select string_agg(table_name||column_name||udt_name, ',' order by 1) from information_schema.columns where table_schema in ('public','mm_private')),'')
  || coalesce((select string_agg(conname::text||pg_get_constraintdef(oid), ',' order by conname) from pg_constraint where conrelid='public.workouts'::regclass),'')
  || coalesce((select string_agg(tgname::text||tgenabled::text, ',' order by tgname) from pg_trigger where tgrelid='public.workouts'::regclass and not tgisinternal),'')
  || coalesce((select string_agg(proname::text||md5(prosrc), ',' order by proname) from pg_proc where pronamespace=to_regnamespace('mm_private')),''))"
refuse() {   # $1 label, $2 file, $3 expected message fragment
  local before after out; before=$($P -c "$STATE"); out=$(run "$2"); after=$($P -c "$STATE")
  if echo "$out" | grep -q "ERROR" && echo "$out" | grep -qF "$3" && [ "$before" = "$after" ]; then pass "$1 refused, nothing changed"
  else fail "$1: expected an ERROR containing '$3' and no change; got: $out"; fi
}

A=11111111-1111-4111-8111-111111111111     # synthetic account A
B=22222222-2222-4222-8222-222222222222     # synthetic account B
SQ=72f1d568-5da2-4351-8bac-9656c99f3557    # Goblet Squat (catalog id)
GOOD="{\"v\":1,\"items\":[{\"exercise_id\":\"$SQ\",\"name\":\"Goblet Squat\",\"sets\":3}]}"

# ── A Supabase-like base: roles, auth.uid(), mm_private as p5_1 creates it, public.workouts as live ──
$P >/dev/null <<SQL || { echo "FAIL  base schema"; exit 1; }
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE SCHEMA mm_private; REVOKE ALL ON SCHEMA mm_private FROM PUBLIC, anon; GRANT USAGE ON SCHEMA mm_private TO authenticated;
CREATE TABLE public.workout_templates (id uuid PRIMARY KEY);
$(sed -n '/^CREATE TABLE public."workouts"/,/^);/p' "$REPO/supabase/schema/current-schema.sql")
$(grep '^ALTER TABLE public."workouts" ADD CONSTRAINT' "$REPO/supabase/schema/current-schema.sql")
$(grep -E '^(ALTER TABLE public."workouts" ENABLE|REVOKE ALL ON TABLE public."workouts")' "$REPO/supabase/schema/current-schema.sql")
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.workouts TO anon, authenticated, service_role;
$(sed -n '/^CREATE POLICY "workouts_own"/,/;$/p' "$REPO/supabase/schema/current-schema.sql")
INSERT INTO auth.users VALUES ('$A'), ('$B');
SQL
expect "base: workouts_own is the live own-row policy" "$($P -c "select pg_get_expr(polqual, polrelid) from pg_policy where polname='workouts_own'")" "(auth.uid() = user_id)"
# A legacy workout from before p6_1, committed as A.
as_commit authenticated $A "insert into public.workouts (id, user_id, name, program_slug, session_key, completed) values ('aaaaaaaa-0000-4000-8000-000000000001', '$A', 'Legacy', 'muscle_gain', 'full_a', true)" >/dev/null

echo "== files"; sha256sum "$MIG" "$REC" | sed "s|$REPO/||"
# ── Order and partial-state guards ──
$P -c "ALTER SCHEMA mm_private RENAME TO mm_private_off" >/dev/null
refuse "S0 without p5_1 (mm_private)" "$MIG" "apply p5_1 first"
$P -c "ALTER SCHEMA mm_private_off RENAME TO mm_private" >/dev/null
$P -c "CREATE FUNCTION mm_private.workout_prescription_valid(p jsonb) RETURNS boolean LANGUAGE sql AS 'select true'" >/dev/null
refuse "S1 partial state (a helper without the column)" "$MIG" "partial state"
$P -c "DROP FUNCTION mm_private.workout_prescription_valid(jsonb)" >/dev/null

# ── FRESH and REPLAY ──
out=$(run "$MIG"); echo "$out" | grep -q "p6_1 FRESH" && ! echo "$out" | grep -q ERROR && pass "S2 FRESH applies" || fail "S2 FRESH: $out"
expect "S2 legacy row untouched (NULL snapshot)" "$($P -c "select count(*) from public.workouts where prescription is null")" 1
S_AFTER=$($P -c "$STATE")
out=$(run "$MIG"); echo "$out" | grep -q "p6_1 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S3 REPLAY is a verified no-op" || fail "S3 REPLAY: $out"
expect "S3 REPLAY changed nothing" "$($P -c "$STATE")" "$S_AFTER"

# ── Writes as a real authenticated role through the live policy ──
expect "S4 A inserts a workout with a valid snapshot" "$(as authenticated $A "insert into public.workouts (user_id, prescription) values ('$A', '$GOOD') returning (prescription->'v')::text")" 1
for bad in '{}' '[]' '"x"' '{"v":2,"items":[{"name":"a","sets":1}]}' '{"v":1,"items":[]}' '{"v":1,"items":[{"name":"a","sets":0}]}' \
  '{"v":1,"items":[{"name":"a","sets":21}]}' '{"v":1,"items":[{"name":"a","sets":2.5}]}' '{"v":1,"items":[{"name":"a","sets":"3"}]}' \
  '{"v":1,"items":[{"name":"a","sets":3,"reps":8}]}' '{"v":1,"items":[{"name":"a","sets":3}],"x":1}' '{"v":1,"items":[{"exercise_id":"not-a-uuid","sets":3}]}' \
  '{"v":1,"items":[{"exercise_id":null,"name":null,"sets":3}]}' '{"v":1,"items":[{"name":"","sets":3}]}' '{"v":1,"items":[null]}'; do
  r=$(as authenticated $A "insert into public.workouts (user_id, prescription) values ('$A', '$bad')")
  echo "$r" | grep -q "workouts_prescription_shape" && pass "S5 malformed refused by the check: $bad" || fail "S5 malformed accepted: $bad → $r"
done
r=$(as authenticated $A "insert into public.workouts (user_id, prescription) values ('$A', (select jsonb_build_object('v',1,'items',jsonb_agg(jsonb_build_object('name','a','sets',1))) from generate_series(1,41)))")
echo "$r" | grep -q "workouts_prescription_shape" && pass "S5 41 items refused" || fail "S5 41 items: $r"

# A real Start, committed: a snapshot row for the immutability checks.
as_commit authenticated $A "insert into public.workouts (id, user_id, program_slug, session_key, prescription) values ('aaaaaaaa-0000-4000-8000-000000000002', '$A', 'muscle_gain', 'full_a', '$GOOD')" >/dev/null
W2="id = 'aaaaaaaa-0000-4000-8000-000000000002'"
for change in "prescription = '{\"v\":1,\"items\":[{\"name\":\"x\",\"sets\":1}]}'" "prescription = null" "prescription = jsonb_set(prescription, '{items,0,sets}', '4'), name = 'x'"; do
  r=$(as authenticated $A "update public.workouts set $change where $W2")
  echo "$r" | grep -q "never changed" && pass "S6 A cannot alter the saved snapshot: $change" || fail "S6 accepted: $change → $r"
done
expect "S6 ordinary updates still work (completed, name, duration)" "$(as authenticated $A "update public.workouts set completed = true, name = 'Done', duration_minutes = 50 where $W2 returning completed")" t
r=$(as authenticated $A "update public.workouts set prescription = '$GOOD' where id = 'aaaaaaaa-0000-4000-8000-000000000001'")
echo "$r" | grep -q "never changed" && pass "S7 a legacy workout can never be given a snapshot later" || fail "S7 backfill accepted: $r"
r=$(as service_role $A "update public.workouts set prescription = null where $W2")
echo "$r" | grep -q "never changed" && pass "S8 the service role cannot alter it either" || fail "S8: $r"

# ── Cross-user and anonymous access (the existing policy) ──
expect "S9 B reads none of A's workouts" "$(as authenticated $B "select count(*) from public.workouts")" 0
expect "S9 B's update of A's row touches nothing" "$(as authenticated $B "with u as (update public.workouts set completed = false where $W2 returning 1) select count(*) from u")" 0
r=$(as authenticated $B "insert into public.workouts (user_id, prescription) values ('$A', '$GOOD')")
echo "$r" | grep -q "row-level security" && pass "S9 B cannot insert a workout (or snapshot) for A" || fail "S9 B insert for A: $r"
r=$(as anon "" "insert into public.workouts (user_id, prescription) values ('$A', '$GOOD')")
echo "$r" | grep -qE "row-level security|permission denied" && pass "S10 signed out cannot insert" || fail "S10 anon insert: $r"
expect "S10 signed out reads nothing" "$(as anon "" "select count(*) from public.workouts")" 0
r=$(as anon "" "select mm_private.workout_prescription_valid('{}')")
echo "$r" | grep -q "permission denied" && pass "S11 anon cannot call the helper" || fail "S11 anon helper: $r"
r=$(as authenticated $A "select mm_private.workout_prescription_immutable()")
echo "$r" | grep -qE "permission denied|trigger functions can only be called" && pass "S11 the trigger function is not callable" || fail "S11 trigger fn: $r"

# ── Duplicate Start (documented: the database keeps both; ramp-exposure counts a day once) ──
expect "S12 two Starts the same day are two rows (no silent merge)" "$(as authenticated $A "insert into public.workouts (user_id, prescription) values ('$A', '$GOOD'), ('$A', '$GOOD') returning 1" | wc -l | tr -d ' ')" 1

# ── Tampering is caught on REPLAY ──
$P -c "ALTER TABLE public.workouts DISABLE TRIGGER workouts_prescription_immutable" >/dev/null
refuse "S13 REPLAY with the trigger disabled" "$MIG" "workouts_prescription_immutable is missing, disabled"
$P -c "ALTER TABLE public.workouts ENABLE TRIGGER workouts_prescription_immutable" >/dev/null
SRC=$($P -c "select prosrc from pg_proc where proname='workout_prescription_valid'")
$P -c "CREATE OR REPLACE FUNCTION mm_private.workout_prescription_valid(p jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = '' AS \$f\$BEGIN RETURN true; END\$f\$" >/dev/null
refuse "S13 REPLAY with a weakened check" "$MIG" "not the reviewed function"
$P -c "CREATE OR REPLACE FUNCTION mm_private.workout_prescription_valid(p jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = '' AS \$q\$$SRC\$q\$" >/dev/null
out=$(run "$MIG"); echo "$out" | grep -q "p6_1 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S13 restored state REPLAYs cleanly" || fail "S13 restore: $out"

# Body digests alone are not enough: the security state is checked too (owner round 4).
tamper() {  # $1 label, $2 tamper SQL, $3 undo SQL, $4 expected fragment
  $P -c "$2" >/dev/null; refuse "S13 REPLAY with $1" "$MIG" "$4"; $P -c "$3" >/dev/null
}
tamper "the check made SECURITY DEFINER" "ALTER FUNCTION mm_private.workout_prescription_valid(jsonb) SECURITY DEFINER" "ALTER FUNCTION mm_private.workout_prescription_valid(jsonb) SECURITY INVOKER" "language, security"
tamper "the trigger fn made SECURITY DEFINER" "ALTER FUNCTION mm_private.workout_prescription_immutable() SECURITY DEFINER" "ALTER FUNCTION mm_private.workout_prescription_immutable() SECURITY INVOKER" "language, security"
tamper "a changed search_path" "ALTER FUNCTION mm_private.workout_prescription_valid(jsonb) SET search_path = public" "ALTER FUNCTION mm_private.workout_prescription_valid(jsonb) SET search_path = ''" "language, security"
tamper "the check made VOLATILE" "ALTER FUNCTION mm_private.workout_prescription_valid(jsonb) VOLATILE" "ALTER FUNCTION mm_private.workout_prescription_valid(jsonb) IMMUTABLE" "language, security"
$P -c "CREATE ROLE intruder NOLOGIN" >/dev/null
tamper "a different owner" "ALTER FUNCTION mm_private.workout_prescription_immutable() OWNER TO intruder" "ALTER FUNCTION mm_private.workout_prescription_immutable() OWNER TO postgres" "language, security"
tamper "EXECUTE granted to anon" "GRANT EXECUTE ON FUNCTION mm_private.workout_prescription_valid(jsonb) TO anon" "REVOKE EXECUTE ON FUNCTION mm_private.workout_prescription_valid(jsonb) FROM anon" "EXECUTE grantees"
tamper "the trigger fn executable by authenticated" "GRANT EXECUTE ON FUNCTION mm_private.workout_prescription_immutable() TO authenticated" "REVOKE EXECUTE ON FUNCTION mm_private.workout_prescription_immutable() FROM authenticated" "EXECUTE grantees"
tamper "row-level security off" "ALTER TABLE public.workouts DISABLE ROW LEVEL SECURITY" "ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY" "row-level security"
tamper "a trigger WHEN condition" "DROP TRIGGER workouts_prescription_immutable ON public.workouts; CREATE TRIGGER workouts_prescription_immutable BEFORE UPDATE ON public.workouts FOR EACH ROW WHEN (false) EXECUTE FUNCTION mm_private.workout_prescription_immutable()" "DROP TRIGGER workouts_prescription_immutable ON public.workouts; CREATE TRIGGER workouts_prescription_immutable BEFORE UPDATE ON public.workouts FOR EACH ROW EXECUTE FUNCTION mm_private.workout_prescription_immutable()" "WHEN condition"
$P -c "DROP ROLE intruder" >/dev/null
out=$(run "$MIG"); echo "$out" | grep -q "p6_1 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S13 every tamper undone REPLAYs cleanly" || fail "S13 after tampers: $out"

# ── The database accepts exactly what the app reads (ramp-exposure.js validSnapshot) ──
CORPUS=$(node -e "
const id='$SQ'; const it=(o)=>({v:1,items:[o]});
const c=[{v:1,items:[{exercise_id:id,name:'Goblet Squat',sets:3}]}, it({name:'Custom',sets:1}), it({exercise_id:id,sets:20}),
 it({name:'n'.repeat(200),sets:1}), it({name:'n'.repeat(201),sets:1}), it({name:'é'.repeat(200),sets:2}), it({name:'💪'.repeat(200),sets:2}),
 it({name:'💪'.repeat(201),sets:2}), it({exercise_id:id.toUpperCase(),sets:3}), it({exercise_id:'',name:'a',sets:3}), it({exercise_id:7,sets:3}),
 it({name:5,sets:3}), it({sets:3}), it({name:'a',sets:1e1}), it({name:'a',sets:3.0}), it({name:'a',sets:-1}), it({name:'a',sets:true}),
 {v:1.0,items:[{name:'a',sets:1}]}, {v:'1',items:[{name:'a',sets:1}]}, {items:[{name:'a',sets:1}]}, {v:1}, [], null,
 {v:1,items:Array.from({length:40},()=>({name:'a',sets:1}))}, {v:1,items:[{name:'a',sets:1},'x']}];
process.stdout.write(c.map((x)=>JSON.stringify(x)).join('\n'));")
# Raw request bodies JSON.stringify cannot produce: overflow, duplicate keys (both readers keep the last),
# exponent forms and a decimal that JavaScript rounds to an integer but PostgreSQL keeps exact.
CORPUS="$CORPUS"$'\n''{"v":1,"items":[{"name":"a","sets":1e400}]}'$'\n''{"v":1,"items":[{"name":"a","sets":25,"sets":3}]}'$'\n''{"v":1,"items":[{"name":"a","sets":3,"sets":25}]}'
CORPUS="$CORPUS"$'\n''{"v":2,"v":1,"items":[{"name":"a","sets":2}]}'$'\n''{"v":1,"items":[{"name":"a","sets":1e0}]}'$'\n''{"v":1,"items":[{"name":"a","sets":30e-1}]}'
CORPUS="$CORPUS"$'\n''{"v":1,"items":[{"name":"a","sets":2.0000000000000001}]}'$'\n''{"v":1,"items":[{"name":"a","sets":-0}]}'
JS=$(echo "$CORPUS" | node -e "const R=require('$REPO/ramp-exposure.js');let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(s.split('\n').filter(Boolean).map(l=>R.validSnapshot(JSON.parse(l))?'t':'f').join(',')))")
DB=$(echo "$CORPUS" | while IFS= read -r l; do q=${l//\'/\'\'}; $P -c "select case when mm_private.workout_prescription_valid('$q'::jsonb) then 't' else 'f' end"; done | paste -sd, -)
# One documented divergence, in the safe direction only: 2.0000000000000001 is the integer 2 to JavaScript but an
# exact non-integer to PostgreSQL, so the database refuses it (the app's own JSON.stringify of an integer never
# produces it). The database never stores a snapshot the app cannot read.
N=$(echo "$CORPUS" | wc -l); IDX=$(echo "$CORPUS" | grep -n '2.0000000000000001' | cut -d: -f1)
JS_ADJ=$(echo "$JS" | awk -F, -v i="$IDX" 'BEGIN{OFS=","} {$i="f"; print}')
expect "S14 database check and app reader agree on all $N corpus cases (one documented stricter case)" "$DB" "$JS_ADJ"
expect "S14 the documented case: the app reader accepts it, the database refuses it" "$(echo "$JS" | cut -d, -f$IDX)$(echo "$DB" | cut -d, -f$IDX)" tf
SAFE=t; for i in $(seq 1 $N); do [ "$(echo "$DB" | cut -d, -f$i)" = t ] && [ "$(echo "$JS" | cut -d, -f$i)" != t ] && SAFE=f; done
expect "S14 the database never accepts a snapshot the app cannot read" "$SAFE" t

# ── Recovery ──
refuse "S15 recovery while snapshots exist" "$REC" "have a saved prescription snapshot"
grep -q "LOCK TABLE public.workouts IN ACCESS EXCLUSIVE MODE" "$REC" && pass "S15 recovery locks workouts before its in-use check" || fail "S15 recovery has no lock"
$P -c "DELETE FROM public.workouts WHERE prescription IS NOT NULL" >/dev/null
out=$(run "$REC"); echo "$out" | grep -q "removed" && ! echo "$out" | grep -q ERROR && pass "S16 recovery removes everything once no snapshot exists" || fail "S16: $out"
expect "S16 nothing left behind" "$($P -c "select count(*) from pg_proc where pronamespace='mm_private'::regnamespace") $($P -c "select count(*) from information_schema.columns where table_name='workouts' and column_name='prescription'")" "0 0"
expect "S16 legacy history kept" "$($P -c "select count(*) from public.workouts")" 1
out=$(run "$REC"); echo "$out" | grep -q "already absent" && pass "S17 recovery replay is a no-op" || fail "S17: $out"
out=$(run "$MIG"); echo "$out" | grep -q "p6_1 FRESH" && ! echo "$out" | grep -q ERROR && pass "S18 FRESH again after recovery" || fail "S18: $out"

[ $FAIL = 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $FAIL
