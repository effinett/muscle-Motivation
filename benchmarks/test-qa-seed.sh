#!/usr/bin/env bash
# Builds the QA database (scripts/qa-seed.js) in a throwaway local PostgreSQL and uses it as real accounts would,
# through the real access rules. Never production, never a shared server.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; BIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
W="$(mktemp -d)"; chmod 755 "$W"; chown postgres "$W"
R() { runuser -u postgres -- "$@"; }
trap 'R "$BIN/pg_ctl" -D "$W/data" -m immediate stop >/dev/null 2>&1; rm -rf "$W"' EXIT
R "$BIN/initdb" -D "$W/data" -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
R "$BIN/pg_ctl" -D "$W/data" -o "-c listen_addresses='' -k $W -p 5441" -l "$W/log" -w start >/dev/null || exit 1
P() { R "$BIN/psql" -X -Atq -v ON_ERROR_STOP=1 -h "$W" -p 5441 -d postgres "$@" 2>&1; }
F=0; ok() { [ "$2" = "$3" ] && echo "PASS  $1" || { echo "FAIL  $1: got '$2', expected '$3'"; F=1; }; }
# Stand-ins for what Supabase provides.
P -c "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE SCHEMA auth;
CREATE TABLE auth.users (instance_id uuid, id uuid PRIMARY KEY, aud text, role text, email text, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub','')::uuid \$\$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$ SELECT current_user::text \$\$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;"
node "$ROOT/scripts/qa-seed.js" "$W/seed" >/dev/null; chown -R postgres "$W/seed"
[ "$("$BIN/postgres" --version | grep -oE '[0-9]+' | head -1)" -lt 17 ] && sed -i 's/\bMAINTAIN, //g' "$W"/seed/01-*.sql
run() { P -1 -f "$W/seed/$1" | grep -E "ERROR" | head -1; }
# The files go in through the temporary loader, called as a visitor calls it over the web.
node -e "
const L = require('$ROOT/scripts/qa-loader.js'), fs = require('fs'); let sql = L.loaderSql();
L.LOAD.forEach((f) => { const now = fs.readFileSync('$W/seed/' + f, 'utf8'); sql = sql.replace(L.sha(L.body(f)), L.sha(now));
  fs.writeFileSync('$W/seed/call-' + f, 'SET ROLE anon; SELECT qa_seed_load(\$qaseed\$' + now + '\$qaseed\$);'); });
fs.writeFileSync('$W/seed/loader.sql', sql);"
ok "the loader installs" "$(run loader.sql)" ""
call() { P -f "$W/seed/call-$1" | grep -oE "step [0-9] of 4 done|ERROR: .*" | head -1; }
ok "the loader refuses any other SQL" "$(P -c "SET ROLE anon; SELECT qa_seed_load('select 1')" | grep -c 'not one of the reviewed files')" "1"
ok "the loader refuses a step out of order" "$(call 02-catalog.sql | grep -c 'is not next')" "1"
ok "structure applies" "$(call 01-structure.sql)" "step 1 of 4 done"
ok "structure cannot run twice" "$(call 01-structure.sql | grep -c 'is not next')" "1"
ok "catalog applies" "$(call 02-catalog.sql)" "step 2 of 4 done"
ok "gym lengths apply" "$(call 03-gym-lengths.sql)" "step 3 of 4 done"
ok "other lengths apply" "$(call 04-other-lengths.sql)" "step 4 of 4 done"
ok "the loader is gone" "$(P -c "select count(*) from pg_proc where proname = 'qa_seed_load'")" "0"
A=11111111-0000-4000-8000-000000000001; B=11111111-0000-4000-8000-000000000002; C=11111111-0000-4000-8000-000000000003
P -c "INSERT INTO auth.users (id, email) VALUES ('$A','iphone@example.invalid'), ('$B','checker@example.invalid'), ('$C','other@example.invalid')"
ok "tester accounts get ready" "$(run 05-tester.sql)" ""
ok "a second run changes nothing" "$(run 05-tester.sql)$(P -c "select count(*) from purchases")" "2"
ok "the structure refuses a database in use" "$(run 01-structure.sql | grep -c 'not empty')" "1"
ok "the catalog refuses a database in use" "$(run 02-catalog.sql | grep -c 'already holds data')" "1"
as() { P -c "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = '{\"sub\":\"$1\"}'; $2; COMMIT;"; }
SEEN="select count(*) from program_routines r join workout_templates t on t.id = r.routine_id join programs p on p.id = r.program_id"
ok "a tester opens every published workout" "$(as $A "$SEEN")" "$(P -c "$SEEN where p.status='published' and t.visibility='published'")"
ok "seven Programs are visible" "$(as $A "select count(*) from programs")" "7"
ok "an account without membership opens none" "$(as $C "$SEEN")" "0"
ok "only the unscheduled older Glute Builder workouts have no lengths" "$(as $A "select string_agg(distinct p.slug, ',') || count(*) from program_routines r join programs p on p.id = r.program_id where length_plan is null")" "glute_builder4"
WK=22222222-0000-4000-8000-000000000001
as $A "insert into workouts (id,user_id,name,date,program_slug,session_key,mode) values ('$WK','$A','Full Body A',current_date,'muscle_gain','full_a','progression');
 insert into workout_exercises (id,workout_id,exercise_name,order_index) values ('$WK','$WK','Squat',0); insert into workout_sets (workout_exercise_id,set_number,weight_lbs,reps,completed) values ('$WK',1,100,8,true)" >/dev/null
ok "a workout is saved and read back" "$(as $A "select w.name, s.reps from workouts w join workout_exercises e on e.workout_id=w.id join workout_sets s on s.workout_exercise_id=e.id")" "Full Body A|8"
ok "another account cannot see it" "$(as $B "select count(*) from workouts")$(as $B "select count(*) from workout_sets")" "00"
ok "a tester cannot give itself anything" "$(as $C "insert into purchases (user_id,product) values ('$C','ai_membership')" | grep -c 'row-level security')" "1"
exit $F
