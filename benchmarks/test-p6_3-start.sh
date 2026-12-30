#!/bin/bash
# p6_3 (roadmap 4.3.9H phase 6, owner round 4): runs the UNMODIFIED pending p6_1 and p6_3 migrations
# and the p6_3 recovery against a throwaway local PostgreSQL cluster created here (mktemp; never
# production, never a shared server), with synthetic accounts and Supabase-like roles. workouts,
# workout_exercises, workout_sets, their own-row policies and the custom-owner trigger are copied from
# supabase/schema/current-schema.sql. Every interruption boundary of a Start is exercised:
# before/after the parent row, during the child rows, after commit but before the response, duplicate
# retries, two devices at once, cross-user, signed out, resume, migration absent, historical rows, a
# reused key with a different request, snapshot/exercise/target consistency, bounds, and an old client's
# direct insert racing an atomic Start.
# Exit 1 on any failed check. Needs initdb/pg_ctl/psql (PostgreSQL 16+).
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
PEND=$REPO/supabase/pending
P61=$PEND/phase_439h_p6_1_workouts_prescription.sql
MIG=$PEND/phase_439h_p6_3_atomic_workout_start.sql
REC=$PEND/phase_439h_p6_3_atomic_workout_start_recovery.sql
SESSION=$PEND/workout_session_inactivity.sql   # workouts.parked_at, which p6_3 reads (2026-12-29)
SCHEMA=$REPO/supabase/schema/current-schema.sql
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55463}
SUDO=""; [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; SUDO="runuser -u postgres --"; }
cleanup() { $SUDO "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1; rm -rf "$WORK"; }
trap cleanup EXIT
$SUDO "$BIN/initdb" -D "$WORK/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null || exit 1
$SUDO "$BIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null || exit 1
P="$BIN/psql -h $WORK -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq"
TODAY=$($P -c "select current_date")   # the request date must be within two days of the server's today
OLD=$($P -c "select current_date - 3")
FAIL=0
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
expect() { [ "$2" = "$3" ] && pass "$1 ($2)" || fail "$1: got '$2', expected '$3'"; }
run() { $P -f "$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -3; }
CLAIMS() { echo "select set_config('request.jwt.claims','{\"sub\":\"$1\",\"role\":\"authenticated\"}',true) is null"; }
# One statement as a role and JWT subject; rolled back (as) or committed (as_commit). Last line or ERROR.
as() { $P -c "begin; set local role $1; $(CLAIMS "$2"); $3; rollback;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?$|^ +\^|^PL/pgSQL' | tail -1; }
as_commit() { $P -c "begin; set local role $1; $(CLAIMS "$2"); $3; commit;" 2>&1 | grep -vE '^(CONTEXT|HINT|DETAIL|LINE [0-9]+|QUERY): |^ +\^?$|^ +\^|^PL/pgSQL' | tail -1; }
ROWS="select (select count(*) from public.workouts)||'/'||(select count(*) from public.workout_exercises)||'/'||(select count(*) from public.workout_sets)"
STATE="select md5(coalesce((select string_agg(row_to_json(w)::text,'|' order by id::text collate \"C\") from public.workouts w),'')
  || coalesce((select string_agg(table_name||column_name||udt_name, ',' order by 1) from information_schema.columns where table_schema in ('public','mm_private')),'')
  || coalesce((select string_agg(conname::text||pg_get_constraintdef(oid), ',' order by conname) from pg_constraint where conrelid='public.workouts'::regclass),'')
  || coalesce((select string_agg(tgname::text||tgenabled::text, ',' order by tgname) from pg_trigger where tgrelid='public.workouts'::regclass and not tgisinternal),'')
  || coalesce((select string_agg(proname::text||md5(prosrc)||prosecdef::text||coalesce(proacl::text,''), ',' order by proname) from pg_proc where pronamespace in (to_regnamespace('mm_private'), 'public'::regnamespace)),''))"
refuse() {   # $1 label, $2 file, $3 expected message fragment
  local before after out; before=$($P -c "$STATE"); out=$(run "$2"); after=$($P -c "$STATE")
  if echo "$out" | grep -q "ERROR" && echo "$out" | grep -qF "$3" && [ "$before" = "$after" ]; then pass "$1 refused, nothing changed"
  else fail "$1: expected an ERROR containing '$3' and no change; got: $out"; fi
}

A=11111111-1111-4111-8111-111111111111     # synthetic account A
B=22222222-2222-4222-8222-222222222222     # synthetic account B
SQ=72f1d568-5da2-4351-8bac-9656c99f3557    # Goblet Squat (catalog id)
RW=0d2c7a4e-5d0f-4c55-9b67-3f0f7a1a2b10    # a second synthetic catalog id
CUSTA=aaaaaaaa-cccc-4ccc-8ccc-000000000001 # A's custom exercise
CUSTB=bbbbbbbb-cccc-4ccc-8ccc-000000000001 # B's custom exercise
K1=0a000000-0000-4000-8000-000000000001; K2=0a000000-0000-4000-8000-000000000002; K3=0a000000-0000-4000-8000-000000000003
SNAP="{\"v\":1,\"items\":[{\"exercise_id\":\"$SQ\",\"name\":\"Goblet Squat\",\"sets\":3},{\"exercise_id\":\"$RW\",\"name\":\"Row\",\"sets\":2}]}"
# The prescription with extra items appended (for requests that append exercises): $1 = ',{item},…'
snap_plus() { echo "${SNAP%]\}}$1]}"; }
payload() {  # $1 start_key, [$2 extra exercises json, appended], [$3 prescription json]
  echo "{\"start_key\":\"$1\",\"workout\":{\"name\":\"Full A — Mon\",\"date\":\"$TODAY\",\"program_slug\":\"muscle_gain\",\"session_key\":\"full_a\",\"mode\":\"progression\",\"prescription\":${3:-$SNAP}},\"exercises\":[{\"exercise_name\":\"Goblet Squat\",\"exercise_id\":\"$SQ\",\"reps_low\":8,\"reps_high\":12,\"target_sets\":3,\"sets\":[{\"set_number\":1,\"weight_lbs\":40},{\"set_number\":2,\"weight_lbs\":40},{\"set_number\":3,\"weight_lbs\":40}]},{\"exercise_name\":\"Row\",\"exercise_id\":\"$RW\",\"reps_low\":10,\"reps_high\":15,\"target_sets\":2,\"sets\":[{\"set_number\":1,\"weight_lbs\":null},{\"set_number\":2,\"weight_lbs\":null}]}${2:-}]}"
}
call() { echo "select public.start_workout('$1'::jsonb)"; }

# ── A Supabase-like base: roles, auth.uid(), mm_private (p5_1), the three workout tables as live ──
$P >/dev/null <<SQL || { echo "FAIL  base schema"; exit 1; }
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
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
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.workouts, public.workout_exercises, public.workout_sets TO anon, authenticated, service_role;
$(sed -n '/^CREATE POLICY "workouts_own"/,/;$/p' "$SCHEMA")
$(sed -n '/^CREATE POLICY "workout_exercises_own"/,/;$/p' "$SCHEMA")
$(sed -n '/^CREATE POLICY "workout_sets_own"/,/;$/p' "$SCHEMA")
$(sed -n '/^CREATE OR REPLACE FUNCTION public.enforce_we_custom_owner()/,/^end \$function\$;/p' "$SCHEMA")
$(grep -E '^(REVOKE|GRANT) .* ON FUNCTION public.enforce_we_custom_owner\(\)' "$SCHEMA")
$(grep '^CREATE TRIGGER workout_exercises_custom_owner' "$SCHEMA")
INSERT INTO auth.users VALUES ('$A'), ('$B');
INSERT INTO public.exercises VALUES ('$SQ'), ('$RW');
INSERT INTO public.user_exercises VALUES ('$CUSTA', '$A'), ('$CUSTB', '$B');
SQL
expect "base: the three own-row policies and the custom-owner trigger are the live ones" \
  "$($P -c "select count(*) from pg_policy where polname in ('workouts_own','workout_exercises_own','workout_sets_own')")$($P -c "select count(*) from pg_trigger where tgname='workout_exercises_custom_owner'")" 31
# A historical workout from before p6_3 (direct inserts, as the app does today), committed as A, then finished.
as_commit authenticated $A "insert into public.workouts (id, user_id, name, program_slug, session_key, completed) values ('aaaaaaaa-0000-4000-8000-000000000001', '$A', 'Legacy', 'muscle_gain', 'full_a', true)" >/dev/null
as_commit authenticated $A "insert into public.workout_exercises (workout_id, exercise_name, order_index, exercise_id) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Goblet Squat', 0, '$SQ')" >/dev/null

echo "== files"; sha256sum "$P61" "$MIG" "$REC" | sed "s|$REPO/||"
# ── Order and partial-state guards ──
refuse "S0 without p6_1 (workouts.prescription)" "$MIG" "apply p6_1 (workouts.prescription) first"
out=$(run "$P61"); echo "$out" | grep -q "p6_1 FRESH" && ! echo "$out" | grep -q ERROR && pass "S0 p6_1 applies first" || fail "S0 p6_1: $out"
refuse "S0 without workout_session_inactivity (workouts.parked_at)" "$MIG" "apply workout_session_inactivity"
out=$(run "$SESSION"); echo "$out" | grep -q "workout_session FRESH" && ! echo "$out" | grep -q ERROR && pass "S0 workout_session_inactivity applies" || fail "S0 session: $out"
$P -c "CREATE FUNCTION public.start_workout(p jsonb) RETURNS jsonb LANGUAGE sql AS 'select p'" >/dev/null
refuse "S1 partial state (start_workout without the column)" "$MIG" "partial state"
$P -c "DROP FUNCTION public.start_workout(jsonb)" >/dev/null

# ── FRESH and REPLAY ──
out=$(run "$MIG"); echo "$out" | grep -q "p6_3 FRESH" && ! echo "$out" | grep -q ERROR && pass "S2 FRESH applies" || fail "S2 FRESH: $out"
expect "S2 the historical workout is untouched (NULL start_key)" "$($P -c "select count(*) from public.workouts where start_key is null and name = 'Legacy'")" 1
S_AFTER=$($P -c "$STATE")
out=$(run "$MIG"); echo "$out" | grep -q "p6_3 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S3 REPLAY is a verified no-op" || fail "S3 REPLAY: $out"
expect "S3 REPLAY changed nothing" "$($P -c "$STATE")" "$S_AFTER"
expect "S3 search_path is stored as the reviewed empty value" "$($P -c "select proconfig::text from pg_proc where oid='public.start_workout(jsonb)'::regprocedure")" '{"search_path=\"\""}'

# ── Signed out, no subject, anon ──
r=$(as anon "" "$(call "$(payload $K1)")"); echo "$r" | grep -q "permission denied" && pass "S4 signed out cannot call start_workout" || fail "S4 anon: $r"
r=$(as authenticated "" "$(call "$(payload $K1)")"); echo "$r" | grep -q "not signed in" && pass "S4 a token without a subject is refused" || fail "S4 no sub: $r"

# ── Interruption before the parent row: malformed requests write nothing ──
BASE_ROWS=$($P -c "$ROWS")
bad_case() {  # $1 label, $2 payload
  local r; r=$($P -c "begin; set local role authenticated; $(CLAIMS $A); $(call "$2"); commit;" 2>&1 | grep -m1 ERROR)
  if echo "$r" | grep -qE "ERROR" && [ "$($P -c "$ROWS")" = "$BASE_ROWS" ]; then pass "S5 refused, nothing written: $1"; else fail "S5 $1 → $r"; fi
}
bad_case "user_id smuggled into the workout" "$(payload $K1 | sed "s/\"name\":\"Full A — Mon\"/\"user_id\":\"$B\",\"name\":\"x\"/")"
bad_case "completed smuggled into the workout" "$(payload $K1 | sed 's/"name":"Full A — Mon"/"completed":true,"name":"x"/')"
bad_case "an unknown top-level key" "$(payload $K1 | sed 's/^{/{"x":1,/')"
bad_case "no start_key" "$(payload $K1 | sed "s/\"start_key\":\"$K1\",//")"
bad_case "an upper-case start_key" "$(payload ${K1^^})"
bad_case "a non-uuid start_key" "$(payload not-a-uuid)"
bad_case "no exercises" "{\"start_key\":\"$K1\",\"workout\":{},\"exercises\":[]}"
bad_case "41 exercises" "{\"start_key\":\"$K1\",\"workout\":{},\"exercises\":[$(printf '{"exercise_name":"a","sets":[]},%.0s' $(seq 41) | sed 's/,$//')]}"
bad_case "21 sets" "{\"start_key\":\"$K1\",\"workout\":{},\"exercises\":[{\"exercise_name\":\"a\",\"sets\":[$(for i in $(seq 21); do printf '{"set_number":%d},' $i; done | sed 's/,$//')]}]}"
X1=',{"name":"x","sets":1}'                     # a prescription item for one appended custom-or-unknown exercise
P3=$(snap_plus "$X1")
bad_case "workout_id smuggled into an exercise" "$(payload $K1 ",{\"exercise_name\":\"x\",\"workout_id\":\"aaaaaaaa-0000-4000-8000-000000000001\",\"target_sets\":1,\"sets\":[{\"set_number\":1}]}" "$P3")"
bad_case "reps or completed smuggled into a set" "$(payload $K1 ",{\"exercise_name\":\"x\",\"target_sets\":1,\"sets\":[{\"set_number\":1,\"reps\":10,\"completed\":true}]}" "$P3")"
bad_case "an exercise without a name" "$(payload $K1 ",{\"target_sets\":1,\"sets\":[{\"set_number\":1}]}" "$P3")"
bad_case "a malformed prescription (p6_1 shape check)" "$(payload $K1 "" '{"v":2}')"
# Bounds and integers: refused before any row exists.
bad_case "reps_low 0 (rep range starts at 1)" "$(payload $K1 | sed 's/"reps_low":8/"reps_low":0/')"
bad_case "reps_high 3601" "$(payload $K1 | sed 's/"reps_high":12/"reps_high":3601/')"
bad_case "fractional reps" "$(payload $K1 | sed 's/"reps_low":8/"reps_low":8.5/')"
bad_case "half a rep range" "$(payload $K1 | sed 's/,"reps_high":12//')"
bad_case "reps low above high" "$(payload $K1 | sed 's/"reps_low":8,"reps_high":12/"reps_low":12,"reps_high":8/')"
bad_case "a string where an integer belongs" "$(payload $K1 | sed 's/"target_sets":3/"target_sets":"3"/')"
bad_case "an unreadable weight" "$(payload $K1 | sed 's/"weight_lbs":40}/"weight_lbs":"heavy"}/')"
bad_case "a negative weight" "$(payload $K1 | sed '0,/"weight_lbs":40/s//"weight_lbs":-5/')"
bad_case "a weight above 2000 lb" "$(payload $K1 | sed '0,/"weight_lbs":40/s//"weight_lbs":2001/')"
bad_case "sets not numbered 1..n (starts at 2)" "$(payload $K1 | sed 's/{"set_number":1,"weight_lbs":40},{"set_number":2,/{"set_number":2,"weight_lbs":40},{"set_number":1,/')"
bad_case "a fractional set number" "$(payload $K1 | sed '0,/"set_number":1,/s//"set_number":1.5,/')"
bad_case "an upper-case catalog id" "$(payload $K1 | sed "s/\"exercise_id\":\"$SQ\",\"reps_low\"/\"exercise_id\":\"${SQ^^}\",\"reps_low\"/")"
bad_case "a non-uuid template_id" "$(payload $K1 | sed 's/"mode":"progression"/"mode":"progression","template_id":"routine-1"/')"
bad_case "both identity columns at once" "$(payload $K1 | sed "s/\"exercise_id\":\"$RW\",\"reps_low\"/\"exercise_id\":\"$RW\",\"user_exercise_id\":\"$CUSTA\",\"reps_low\"/")"
# The workout row: required, bounded, near today.
bad_case "an empty workout name" "$(payload $K1 | sed 's/"name":"Full A — Mon"/"name":""/')"
bad_case "a session key over 64 characters" "$(payload $K1 | sed "s/\"session_key\":\"full_a\"/\"session_key\":\"$(printf 'k%.0s' $(seq 65))\"/")"
bad_case "no mode" "$(payload $K1 | sed 's/,"mode":"progression"//')"
bad_case "a date three days ago" "$(payload $K1 | sed "s/\"date\":\"$TODAY\"/\"date\":\"$OLD\"/")"
bad_case "an impossible date" "$(payload $K1 | sed "s/\"date\":\"$TODAY\"/\"date\":\"2026-02-30\"/")"
bad_case "no prescription" "$(payload $K1 | sed 's/,"prescription":{"v":1,"items":\[[^]]*\]}//')"
# Snapshot ↔ exercise ↔ target: position by position, or nothing.
bad_case "a prescription shorter than the exercises" "$(payload $K1 ",{\"exercise_name\":\"x\",\"target_sets\":1,\"sets\":[{\"set_number\":1}]}")"
bad_case "a prescription longer than the exercises" "$(payload $K1 "" "$P3")"
bad_case "the snapshot names another exercise" "$(payload $K1 "" "$(echo "$SNAP" | sed "s/$SQ/$RW/")")"
bad_case "the snapshot has another name" "$(payload $K1 "" "$(echo "$SNAP" | sed 's/"name":"Row"/"name":"Seated Row"/')")"
bad_case "the snapshot has another set count" "$(payload $K1 "" "$(echo "$SNAP" | sed 's/"sets":3/"sets":4/')")"
bad_case "target_sets missing" "$(payload $K1 | sed 's/"target_sets":2,//')"

# ── Set-count invariant (owner correction 2026-12-18): target_sets = the snapshot's sets = the original
# target; the set ROWS are today's resolved plan, 1..20 on their own. Rolled back: nothing is kept. ──
GSETS3='"sets":[{"set_number":1,"weight_lbs":40},{"set_number":2,"weight_lbs":40},{"set_number":3,"weight_lbs":40}]'
gsets() { local i out=""; for i in $(seq "$1"); do out="$out{\"set_number\":$i,\"weight_lbs\":40},"; done; echo "\"sets\":[${out%,}]"; }
rows_n() { local p; p=$(payload $K1); echo "${p/"$GSETS3"/"$(gsets "$1")"}"; }
setcount_ok() {  # $1 label, $2 payload, $3 expected "target:rows"
  local r; r=$($P -c "begin; set local role authenticated; $(CLAIMS $A); select public.start_workout('$2'::jsonb)->>'status'; select e.target_sets||':'||count(s.id)||':'||(w.prescription->'items'->0->>'sets') from public.workouts w join public.workout_exercises e on e.workout_id = w.id and e.order_index = 0 left join public.workout_sets s on s.workout_exercise_id = e.id where w.start_key = '$K1' group by e.target_sets, w.prescription; rollback;" 2>&1 | tr '\n' ' ')
  if [ "$r" = "f created $3:${3%%:*} " ] && [ "$($P -c "$ROWS")" = "$BASE_ROWS" ]; then pass "S5c accepted, then rolled back: $1 ($3)"; else fail "S5c $1 → '$r'"; fi
}
setcount_ok "a recommendation adds a set (target 3, 4 rows)" "$(rows_n 4)" "3:4"
setcount_ok "a recommendation drops sets (target 3, 1 row)" "$(rows_n 1)" "3:1"
setcount_ok "the row maximum (target 3, 20 rows)" "$(rows_n 20)" "3:20"
# Timed work is stored in seconds: the optional walk is 600-900.
setcount_ok "a walk of 600-900 seconds" "$(payload $K1 | sed 's/"reps_low":8,"reps_high":12/"reps_low":600,"reps_high":900/')" "3:3"
setcount_ok "the target maximum, 3600" "$(payload $K1 | sed 's/"reps_high":12/"reps_high":3600/')" "3:3"
bad_msg() {  # $1 label, $2 payload, $3 expected message fragment: refused for THAT reason, nothing written
  local r; r=$($P -c "begin; set local role authenticated; $(CLAIMS $A); $(call "$2"); commit;" 2>&1 | grep -m1 ERROR)
  if echo "$r" | grep -qF "$3" && [ "$($P -c "$ROWS")" = "$BASE_ROWS" ]; then pass "S5c refused ($3), nothing written: $1"; else fail "S5c $1 → $r"; fi
}
bad_msg "set rows above 20 (target 3, 21 rows)" "$(rows_n 21)" "malformed exercise 1"
bad_msg "no set rows (target 3, 0 rows)" "$(p=$(payload $K1); echo "${p/"$GSETS3"/\"sets\":[]}")" "malformed exercise 1"
bad_msg "a target above 20 (target and snapshot 21, 4 rows; p6_1 bounds the snapshot)" "$(p=$(rows_n 4 | sed 's/"target_sets":3/"target_sets":21/'); echo "${p/'"Goblet Squat","sets":3'/'"Goblet Squat","sets":21'}")" "a valid prescription is required"
bad_msg "the snapshot follows the rows (snapshot 4, target 3, 4 rows)" "$(p=$(rows_n 4); echo "${p/'"Goblet Squat","sets":3'/'"Goblet Squat","sets":4'}")" "target_sets differs from the prescription"

# ── Interruption DURING the child rows: a row the database refuses rolls the whole Start back ──
bad_case "exercise 3 names an unknown catalog id (FK, after 2 exercises and 5 sets were inserted)" \
  "$(payload $K1 ",{\"exercise_name\":\"x\",\"exercise_id\":\"0f000000-0000-4000-8000-000000000000\",\"target_sets\":1,\"sets\":[{\"set_number\":1}]}" "$(snap_plus ',{"exercise_id":"0f000000-0000-4000-8000-000000000000","name":"x","sets":1}')")"
bad_case "exercise 3 uses B's custom exercise (owner trigger)" "$(payload $K1 ",{\"exercise_name\":\"x\",\"user_exercise_id\":\"$CUSTB\",\"target_sets\":1,\"sets\":[{\"set_number\":1}]}" "$P3")"
expect "S5 no orphan parent after any failure" "$($P -c "select count(*) from public.workouts w where not exists (select 1 from public.workout_exercises e where e.workout_id = w.id)")" 0

# ── A complete Start ──
P6=$(payload $K1 ",{\"exercise_name\":\"My Curl\",\"user_exercise_id\":\"$CUSTA\",\"target_sets\":1,\"sets\":[{\"set_number\":1,\"weight_lbs\":20}]}" "$(snap_plus ',{"name":"My Curl","sets":1}')")
OUT=$(as_commit authenticated $A "$(call "$P6")")
WID=$(echo "$OUT" | sed -n 's/.*"workout_id": "\([^"]*\)".*/\1/p')
expect "S6 created" "$(echo "$OUT" | sed -n 's/.*"status": "\([^"]*\)".*/\1/p')" created
expect "S6 one workout, three exercises, six sets, all in one commit" "$($P -c "select (select count(*) from public.workout_exercises where workout_id='$WID')||'/'||(select count(*) from public.workout_sets s join public.workout_exercises e on e.id=s.workout_exercise_id where e.workout_id='$WID')")" 3/6
expect "S6 the response returns every id in order" "$(echo "$OUT" | grep -o '"set_ids"' | wc -l | tr -d ' ')/$(echo "$OUT" | sed -n 's/.*"sets": \([0-9]*\).*/\1/p')" 3/6
expect "S6 order, identity and saved targets" "$($P -c "select string_agg(order_index||':'||exercise_name||':'||coalesce(exercise_id::text,'-')||':'||coalesce(user_exercise_id::text,'-')||':'||coalesce(reps_low||'-'||reps_high,'none')||':'||coalesce(target_sets::text,'-'), ' ' order by order_index) from public.workout_exercises where workout_id='$WID'")" \
  "0:Goblet Squat:$SQ:-:8-12:3 1:Row:$RW:-:10-15:2 2:My Curl:-:$CUSTA:none:1"
expect "S6 sets start empty (reps NULL, not completed), weights pre-filled" "$($P -c "select string_agg(coalesce(weight_lbs::text,'-')||':'||coalesce(reps::text,'null')||':'||completed, ' ' order by e.order_index, s.set_number) from public.workout_sets s join public.workout_exercises e on e.id=s.workout_exercise_id where e.workout_id='$WID'")" \
  "40:null:false 40:null:false 40:null:false -:null:false -:null:false 20:null:false"
expect "S6 the workout row: owner from the token, date, Program, session, snapshot, key" "$($P -c "select (user_id='$A')||':'||date||':'||program_slug||':'||session_key||':'||mode||':'||(prescription->'items'->0->>'sets')||':'||start_key||':'||completed from public.workouts where id='$WID'")" \
  "true:$TODAY:muscle_gain:full_a:progression:3:$K1:false"
expect "S6 the request digest is saved with the key (md5 of the request without start_key)" "$($P -c "select start_digest = md5(('$P6'::jsonb - 'start_key')::text) from public.workouts where id='$WID'")" t
r=$(as authenticated $A "update public.workouts set prescription = null where id = '$WID'"); echo "$r" | grep -q "never changed" && pass "S6 the saved snapshot stays immutable (p6_1)" || fail "S6 snapshot changed: $r"

# ── Committed, response lost: the retry with the same key returns the same workout and writes nothing ──
R_BEFORE=$($P -c "$ROWS")
OUT=$(as_commit authenticated $A "$(call "$P6")")
expect "S7 retry after a lost response → existing, same workout, not completed" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')|$(echo "$OUT" | grep -c "$WID")|$(echo "$OUT" | grep -o '"completed": [a-z]*')" '"status": "existing"|1|"completed": false'
expect "S7 the retry wrote nothing" "$($P -c "$ROWS")" "$R_BEFORE"
# ── The same key with a different request: never a silent stand-in, never a second workout ──
for change in 's/"weight_lbs":20/"weight_lbs":25/' 's/"name":"Full A — Mon"/"name":"Full A — Tue"/' 's/"reps_low":10,"reps_high":15/"reps_low":12,"reps_high":15/'; do
  OUT=$(as_commit authenticated $A "$(call "$(echo "$P6" | sed "$change")")")
  expect "S7b same key, changed request ($change) → key_conflict naming the original" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')|$(echo "$OUT" | grep -c "$WID")" '"status": "key_conflict"|1'
done
expect "S7b nothing written or changed" "$($P -c "$ROWS")|$($P -c "select name from public.workouts where id='$WID'")" "$R_BEFORE|Full A — Mon"
# ── A second device (or tab) starting a different session while this one is unfinished ──
OUT=$(as_commit authenticated $A "$(call "$(payload $K2)")")
expect "S8 another Start while one is unfinished → active_exists with that workout" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')|$(echo "$OUT" | grep -c "$WID")" '"status": "active_exists"|1'
expect "S8 it wrote nothing" "$($P -c "$ROWS")" "$R_BEFORE"
# ── Cross-user: B's keys are B's own; A's key reveals nothing to B ──
OUT=$(as authenticated $B "$(call "$(payload $K1 | sed "s/$SQ/$RW/g")")")
expect "S9 B using A's start_key creates B's own workout (no existing, no A id)" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')|$(echo "$OUT" | grep -c "$WID")" '"status": "created"|0'
expect "S9 B sees none of A's workouts" "$(as authenticated $B "select count(*) from public.workouts")" 0

# ── Two devices at once: serialized by the per-user lock; exactly one workout is created ──
$P -c "delete from public.workouts where id = '$WID'" >/dev/null
R_BEFORE=$($P -c "$ROWS")
( $P -c "begin; set local role authenticated; $(CLAIMS $A); $(call "$(payload $K2)"); select pg_sleep(1.5); commit;" > "$WORK/dev1" 2>&1 ) &
sleep 0.4
( $P -c "begin; set local role authenticated; $(CLAIMS $A); $(call "$(payload $K3)"); commit;" > "$WORK/dev2" 2>&1 ) &
( sleep 0.1; $P -c "begin; set local role authenticated; $(CLAIMS $A); $(call "$(payload $K2)"); commit;" > "$WORK/dev3" 2>&1 ) &
wait
expect "S10 device 1 created" "$(grep -o '"status": "[a-z_]*"' "$WORK/dev1")" '"status": "created"'
expect "S10 device 2 (other session, waited on the lock) → active_exists" "$(grep -o '"status": "[a-z_]*"' "$WORK/dev2")" '"status": "active_exists"'
expect "S10 a same-key duplicate in flight → existing" "$(grep -o '"status": "[a-z_]*"' "$WORK/dev3")" '"status": "existing"'
expect "S10 exactly one new workout with its full list" "$($P -c "select count(*) from public.workouts where user_id='$A' and not completed")|$($P -c "select count(*) from public.workout_exercises e join public.workouts w on w.id=e.workout_id where w.start_key='$K2'")" "1|2"

# ── Resume after interruption: the saved list is the whole list; finishing frees the key's slot ──
WID2=$($P -c "select id from public.workouts where start_key='$K2'")
expect "S11 resume reads the complete list (2 exercises, 5 sets)" "$(as authenticated $A "select count(distinct e.id)||'/'||count(s.id) from public.workout_exercises e join public.workout_sets s on s.workout_exercise_id=e.id where e.workout_id='$WID2'")" 2/5
as_commit authenticated $A "update public.workouts set completed = true, duration_minutes = 40 where id = '$WID2'" >/dev/null
OUT=$(as authenticated $A "$(call "$(payload $K2)")")
expect "S11 a stale key for a finished workout → existing + completed (the client then uses a new key)" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')|$(echo "$OUT" | grep -o '"completed": [a-z]*')" '"status": "existing"|"completed": true'
OUT=$(as authenticated $A "$(call "$(payload $K3)")")
expect "S11 a fresh key after finishing → created" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')" '"status": "created"'

# ── A workout parked as incomplete (auto-close, 2026-12-29) never blocks a Start, and is never replaced ──
K7=0a000000-0000-4000-8000-000000000007; K8=0a000000-0000-4000-8000-000000000008
$P -c "update public.workouts set completed = true where user_id = '$A' and not completed" >/dev/null
OUT=$(as_commit authenticated $A "$(call "$(payload $K7)")"); WID7=$(echo "$OUT" | sed -n 's/.*"workout_id": "\([^"]*\)".*/\1/p')
expect "S11b a retry of an open Start says parked: false" "$(as authenticated $A "$(call "$(payload $K7)")" | grep -o '"parked": [a-z]*')" '"parked": false'
P7=$($P -c "select md5(string_agg(row_to_json(s)::text, ',' order by s.id)) from public.workout_sets s join public.workout_exercises e on e.id = s.workout_exercise_id where e.workout_id = '$WID7'")
as_commit authenticated $A "select public.workout_session('save', '$WID7', (select session_rev from public.workouts where id = '$WID7'))" >/dev/null
OUT=$(as authenticated $A "$(call "$(payload $K7)")"); expect "S11b its key now answers existing, parked, not completed" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"\|"parked": [a-z]*\|"completed": [a-z]*' | sort | tr '\n' '|')" '"completed": false|"parked": true|"status": "existing"|'
r=$(as authenticated $A "insert into public.workouts (user_id, name) values ('$A', 'Old client') returning name"); expect "S11b an old client can start beside it" "$r" "Old client"
OUT=$(as_commit authenticated $A "$(call "$(payload $K8)")"); expect "S11b a new Start is created beside it" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')" '"status": "created"'
expect "S11b the parked workout and its sets are untouched" "$($P -c "select (parked_at is not null)||':'||completed from public.workouts where id = '$WID7'")|$($P -c "select md5(string_agg(row_to_json(s)::text, ',' order by s.id)) from public.workout_sets s join public.workout_exercises e on e.id = s.workout_exercise_id where e.workout_id = '$WID7'")" "true:false|$P7"
OUT=$(as authenticated $A "select public.workout_session('resume', '$WID7')"); expect "S11b and cannot reopen while the new one is open" "$(echo "$OUT" | grep -o '"status": "[a-z_]*"')" '"status": "active_exists"'
$P -c "update public.workouts set parked_at = null where start_key = '$K7'" -c "update public.workouts set completed = true where start_key in ('$K7', '$K8')" >/dev/null

# ── start_key is server evidence: never set or changed outside start_workout, by any role ──
r=$(as authenticated $A "insert into public.workouts (user_id, start_key) values ('$A', '0b000000-0000-4000-8000-000000000001')"); echo "$r" | grep -q "set only by public.start_workout" && pass "S12 a direct insert cannot claim a start_key" || fail "S12 direct: $r"
r=$(as service_role $A "insert into public.workouts (user_id, start_key) values ('$A', '0b000000-0000-4000-8000-000000000001')"); echo "$r" | grep -q "set only by public.start_workout" && pass "S12 neither can the service role" || fail "S12 service: $r"
r=$(as authenticated $A "update public.workouts set start_key = '0b000000-0000-4000-8000-000000000002' where id = '$WID2'"); echo "$r" | grep -q "never changed" && pass "S12 a saved start_key cannot be changed" || fail "S12 change: $r"
r=$(as authenticated $A "update public.workouts set start_key = '0b000000-0000-4000-8000-000000000002' where name = 'Legacy'"); echo "$r" | grep -q "never changed" && pass "S12 a historical workout cannot be given one later" || fail "S12 backfill: $r"
r=$(as authenticated $A "update public.workouts set start_key = null where id = '$WID2'"); echo "$r" | grep -q "never changed" && pass "S12 nor can a saved one be cleared" || fail "S12 clear: $r"
r=$(as authenticated $A "select mm_private.workout_start_key_guard()"); echo "$r" | grep -qE "permission denied|trigger functions can only be called" && pass "S12 the guard is not callable" || fail "S12 guard: $r"
# The flag is transaction-local. Raw SQL can set it, which is why it is evidence, not authorization:
# PostgREST exposes no set_config, and every row still passes the own-row policies (S9).
# LIMIT OF THIS EVIDENCE: any role that can run SQL directly (here: authenticated through psql, which
# PostgREST never allows) can set the flag and write a key, so start_key is not independent proof of
# atomic creation; it proves only that the API path wrote it. It is never authorization or entitlement.
r=$(as authenticated $A "select set_config('mm.start_workout','on',true); insert into public.workouts (user_id, start_key, start_digest) values ('$B', '0b000000-0000-4000-8000-000000000003', md5('x'))"); echo "$r" | grep -q "row-level security" && pass "S12 even with the flag set, RLS still decides the owner" || fail "S12 flag+rls: $r"
r=$(as authenticated $A "select set_config('mm.start_workout','on',true); insert into public.workouts (user_id, start_key, completed) values ('$A', '0b000000-0000-4000-8000-000000000004', true) returning start_key"); echo "$r" | grep -q "carry their key and digest" && pass "S12 with the flag, a key without a digest is still refused" || fail "S12 flag no digest: $r"
r=$(as authenticated $A "insert into public.workouts (user_id, start_digest) values ('$A', md5('x'))"); echo "$r" | grep -q "set only by public.start_workout" && pass "S12 a direct insert cannot claim a digest either" || fail "S12 digest: $r"
r=$(as authenticated $A "update public.workouts set start_digest = md5('y') where id = '$WID2'"); echo "$r" | grep -q "never changed" && pass "S12 a saved digest cannot be changed" || fail "S12 digest change: $r"
r=$($P -c "begin; alter table public.workouts disable trigger workouts_start_key_guard; insert into public.workouts (user_id, start_key) values ('$A', '0b000000-0000-4000-8000-000000000005'); rollback;" 2>&1 | grep -m1 ERROR); echo "$r" | grep -q "workouts_start_digest_pair" && pass "S12 the pair CHECK holds even with the guard trigger off" || fail "S12 pair: $r"
r=$($P -c "begin; alter table public.workouts disable trigger workouts_start_key_guard; insert into public.workouts (user_id, start_key, start_digest) values ('$A', '0b000000-0000-4000-8000-000000000006', 'NOT-A-DIGEST'); rollback;" 2>&1 | grep -m1 ERROR); echo "$r" | grep -q "workouts_start_digest_pair" && pass "S12 a malformed digest is refused by the CHECK" || fail "S12 pair shape: $r"

# ── An old client (direct inserts) beside an atomic Start ──
K4=0a000000-0000-4000-8000-000000000004; K5=0a000000-0000-4000-8000-000000000005
OUT=$(as_commit authenticated $A "$(call "$(payload $K4)")")
WID4=$(echo "$OUT" | sed -n 's/.*"workout_id": "\([^"]*\)".*/\1/p')
r=$(as authenticated $A "insert into public.workouts (user_id, name) values ('$A', 'Old client')"); echo "$r" | grep -q "started atomically exists" && pass "S12b an old client's unfinished direct insert is refused while an atomic workout is unfinished" || fail "S12b: $r"
r=$(as authenticated $A "insert into public.workouts (user_id, name, completed) values ('$A', 'Imported', true) returning name"); expect "S12b a finished direct insert (history) is still allowed" "$r" Imported
as_commit authenticated $A "update public.workouts set completed = true where id = '$WID4'" >/dev/null
r=$(as authenticated $A "insert into public.workouts (user_id, name) values ('$A', 'Old client') returning name"); expect "S12b once it is finished the old client starts as before" "$r" "Old client"
# The race: an atomic Start holds the lock; the old client's direct insert waits, then sees it and is refused.
( $P -c "begin; set local role authenticated; $(CLAIMS $A); $(call "$(payload $K5)"); select pg_sleep(1.5); commit;" > "$WORK/rpc1" 2>&1 ) &
sleep 0.5
( $P -c "begin; set local role authenticated; $(CLAIMS $A); insert into public.workouts (user_id, name) values ('$A', 'Old client'); commit;" > "$WORK/old1" 2>&1 ) &
wait
expect "S12b race: the atomic Start committed" "$(grep -o '"status": "[a-z_]*"' "$WORK/rpc1")" '"status": "created"'
grep -q "started atomically exists" "$WORK/old1" && pass "S12b race: the old client waited on the per-person lock and was refused" || fail "S12b race: $(cat "$WORK/old1")"
expect "S12b race: exactly one unfinished workout" "$($P -c "select count(*) from public.workouts where user_id='$A' and not completed")" 1
$P -c "update public.workouts set completed = true where start_key = '$K5'" >/dev/null

# ── Historical compatibility: the direct-insert Start (flags off) keeps working unchanged ──
DW=0d000000-0000-4000-8000-000000000001; DE=0e000000-0000-4000-8000-000000000001
OUT=$(as_commit authenticated $A "insert into public.workouts (id, user_id, name, program_slug, session_key, completed) values ('$DW', '$A', 'Direct', 'fat_loss_blueprint', 'day_1', true);
  insert into public.workout_exercises (id, workout_id, exercise_name, order_index) values ('$DE', '$DW', 'Squat', 0);
  insert into public.workout_sets (workout_exercise_id, set_number) values ('$DE', 1)" 2>&1)
OUT=$(as authenticated $A "select count(*) from public.workout_sets where workout_exercise_id = '$DE'")
expect "S13 the existing direct inserts still work (NULL start_key)" "$OUT" 1
expect "S13 ordinary updates on an atomic workout still work" "$(as authenticated $A "update public.workouts set name = 'Renamed', notes = 'ok' where id = '$WID2' returning name")" Renamed

# ── Tampering is caught on REPLAY (the full security state, not just body digests) ──
tamper() { $P -c "$2" >/dev/null; refuse "S14 REPLAY with $1" "$MIG" "$4"; $P -c "$3" >/dev/null; }
F="public.start_workout(jsonb)"; G="mm_private.workout_start_key_guard()"
tamper "start_workout made SECURITY DEFINER" "ALTER FUNCTION $F SECURITY DEFINER" "ALTER FUNCTION $F SECURITY INVOKER" "not the reviewed function"
tamper "a changed search_path" "ALTER FUNCTION $F SET search_path = public" "ALTER FUNCTION $F SET search_path = ''" "not the reviewed function"
tamper "EXECUTE granted to anon" "GRANT EXECUTE ON FUNCTION $F TO anon" "REVOKE EXECUTE ON FUNCTION $F FROM anon" "function privileges"
tamper "EXECUTE granted to PUBLIC" "GRANT EXECUTE ON FUNCTION $F TO PUBLIC" "REVOKE EXECUTE ON FUNCTION $F FROM PUBLIC" "function privileges"
tamper "the guard callable by authenticated" "GRANT EXECUTE ON FUNCTION $G TO authenticated" "REVOKE EXECUTE ON FUNCTION $G FROM authenticated" "function privileges"
tamper "the guard made SECURITY DEFINER" "ALTER FUNCTION $G SECURITY DEFINER" "ALTER FUNCTION $G SECURITY INVOKER" "not the reviewed function"
$P -c "CREATE ROLE intruder NOLOGIN" >/dev/null
tamper "the guard owned by another role" "ALTER FUNCTION $G OWNER TO intruder" "ALTER FUNCTION $G OWNER TO postgres" "not the reviewed function"
$P -c "DROP ROLE intruder" >/dev/null
tamper "the guard trigger disabled" "ALTER TABLE public.workouts DISABLE TRIGGER workouts_start_key_guard" "ALTER TABLE public.workouts ENABLE TRIGGER workouts_start_key_guard" "workouts_start_key_guard"
tamper "the guard trigger limited to INSERT" "DROP TRIGGER workouts_start_key_guard ON public.workouts; CREATE TRIGGER workouts_start_key_guard BEFORE INSERT ON public.workouts FOR EACH ROW EXECUTE FUNCTION $G" \
  "DROP TRIGGER workouts_start_key_guard ON public.workouts; CREATE TRIGGER workouts_start_key_guard BEFORE INSERT OR UPDATE ON public.workouts FOR EACH ROW EXECUTE FUNCTION $G" "workouts_start_key_guard"
tamper "the guard trigger given a column list" "DROP TRIGGER workouts_start_key_guard ON public.workouts; CREATE TRIGGER workouts_start_key_guard BEFORE INSERT OR UPDATE OF name ON public.workouts FOR EACH ROW EXECUTE FUNCTION $G" \
  "DROP TRIGGER workouts_start_key_guard ON public.workouts; CREATE TRIGGER workouts_start_key_guard BEFORE INSERT OR UPDATE ON public.workouts FOR EACH ROW EXECUTE FUNCTION $G" "workouts_start_key_guard"
tamper "a key unique per key only (not per user)" "ALTER TABLE public.workouts DROP CONSTRAINT workouts_start_key_key; ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_key_key UNIQUE (start_key)" \
  "ALTER TABLE public.workouts DROP CONSTRAINT workouts_start_key_key; ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_key_key UNIQUE (user_id, start_key)" "workouts_start_key_key"
tamper "a weaker digest CHECK" "ALTER TABLE public.workouts DROP CONSTRAINT workouts_start_digest_pair; ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_digest_pair CHECK (true)" \
  "ALTER TABLE public.workouts DROP CONSTRAINT workouts_start_digest_pair; ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_digest_pair CHECK ((start_key IS NULL) = (start_digest IS NULL) AND (start_digest IS NULL OR start_digest ~ '^[0-9a-f]{32}\$'))" "workouts_start_digest_pair"
tamper "row-level security off on workout_sets" "ALTER TABLE public.workout_sets DISABLE ROW LEVEL SECURITY" "ALTER TABLE public.workout_sets ENABLE ROW LEVEL SECURITY" "row-level security"
SRC=$($P -c "select prosrc from pg_proc where oid='$F'::regprocedure")
tamper "a weakened body" "CREATE OR REPLACE FUNCTION public.start_workout(p jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS \$x\$BEGIN RETURN '{}'; END\$x\$" \
  "CREATE OR REPLACE FUNCTION public.start_workout(p jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS \$q\$$SRC\$q\$" "not the reviewed function"
out=$(run "$MIG"); echo "$out" | grep -q "p6_3 REPLAY" && ! echo "$out" | grep -q ERROR && pass "S14 every tamper undone REPLAYs cleanly" || fail "S14 after tampers: $out"

# ── Recovery ──
grep -q "LOCK TABLE public.workouts IN ACCESS EXCLUSIVE MODE" "$REC" && pass "S15 recovery locks workouts before its in-use check" || fail "S15 recovery has no lock"
refuse "S15 recovery while atomic workouts exist" "$REC" "started atomically"
$P -c "DELETE FROM public.workouts WHERE start_key IS NOT NULL" >/dev/null
out=$(run "$REC"); echo "$out" | grep -q "removed" && ! echo "$out" | grep -q ERROR && pass "S16 recovery removes everything once no keyed workout exists" || fail "S16: $out"
expect "S16 nothing left (columns, function, guard); p6_1 untouched" "$($P -c "select count(*) from information_schema.columns where table_name='workouts' and column_name in ('start_key','start_digest')")$($P -c "select count(*) from pg_proc where proname in ('start_workout','workout_start_key_guard')")$($P -c "select count(*) from pg_proc where proname='workout_prescription_immutable'")" 001
expect "S16 historical workouts kept" "$($P -c "select count(*) from public.workouts where name in ('Legacy','Direct')")" 2
out=$($P -f "$REC" 2>&1); echo "$out" | grep -q "p6_3 recovery: removed" && ! echo "$out" | grep -q ERROR && pass "S17 recovery is safe to run twice" || fail "S17: $out"
out=$(run "$MIG"); echo "$out" | grep -q "p6_3 FRESH" && ! echo "$out" | grep -q ERROR && pass "S18 FRESH again after recovery" || fail "S18: $out"

[ $FAIL = 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $FAIL
