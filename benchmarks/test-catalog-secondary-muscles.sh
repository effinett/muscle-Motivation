#!/bin/bash
# Runs the pending catalog_secondary_muscles migration and its recovery on a throwaway local PostgreSQL
# cluster (mktemp; never production) holding a synthetic catalog: ids, names and labels from
# benchmarks/exercise-fixtures.js, placeholder texts, the real table definition, trigger and policy.
# The recorded production fingerprint cannot match placeholder texts, so the unmodified file must refuse
# (C2) and every other run uses a scratch copy pointed at the synthetic fingerprint. Exit 1 on any failure.
set -u
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
MIG=$REPO/supabase/pending/catalog_secondary_muscles.sql; REC=$REPO/supabase/pending/catalog_secondary_muscles_recovery.sql
SCHEMA=$REPO/supabase/schema/current-schema.sql; PROD=ae39e8d34880b94dda2c34c6d9843113
BIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}
WORK=$(mktemp -d); PORT=${PGPORT_TEST:-55471}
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
run() { $P -f "$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -2; }
FP="select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e"
says() { local out; out=$(run "$2"); echo "$out" | grep -qF "$3" && pass "$1" || fail "$1: $out"; }
refuse() { local a out; a=$($P -c "$FP"); out=$(run "$2"); echo "$out" | grep ERROR | grep -qF "$3" && [ "$a" = "$($P -c "$FP")" ] && pass "$1 refused, nothing changed" || fail "$1: $out"; }

{
echo "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;"
echo "CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid'; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS 'SELECT current_user::text';"
sed -n '/^CREATE OR REPLACE FUNCTION public.set_updated_at()/,/^\$function\$;/p' "$SCHEMA"
sed -n '/^CREATE TABLE public."exercises"/,/^);/p' "$SCHEMA"
grep '^ALTER TABLE public."exercises" ' "$SCHEMA"
grep -E '^(REVOKE|GRANT) .* ON TABLE public."exercises" ' "$SCHEMA" | sed "$OLDER"   # the real grants on 17
sed -n '/^CREATE POLICY .* ON public."exercises"/,/;$/p' "$SCHEMA"
node -e "
const C=require('$REPO/benchmarks/exercise-fixtures.js').EXERCISE_CATALOG,q=(s)=>s==null?'NULL':\"'\"+String(s).replace(/'/g,\"''\")+\"'\",a=(x)=>'ARRAY['+(x||[]).map(q).join(',')+']::text[]';
for(const e of C)console.log('insert into public.exercises (id,name,category,equipment,aliases,primary_muscle,secondary_muscles,movement_pattern,force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,instructions,tips,is_assisted,created_at,updated_at) values ('+[q(e.id),q(e.name),q(e.category),q(e.equipment),a(e.aliases),q(e.primary_muscle),a(e.secondary_muscles),q(e.movement_pattern),q(e.force_type),q(e.difficulty),!!e.is_bodyweight,!!e.is_unilateral,q(e.default_unit||'lb'),q(e.tracking_type||'weight_reps'),q('Synthetic '+e.name),q('Tips'),!!e.is_assisted,\"'2026-06-01','2026-06-01'\"].join(',')+');');"
grep '^CREATE TRIGGER exercises_set_updated_at' "$SCHEMA"
} > "$WORK/base.sql"
$P -f "$WORK/base.sql" >/dev/null || { echo "FAIL  base schema"; exit 1; }
F0=$($P -c "$FP")
sed "s/$PROD/$F0/" "$MIG" > "$WORK/mig.sql"
node -e "process.stdout.write(require('$REPO/benchmarks/build-home-catalog-migration-4.js').build({ fullFp: '$F0' }))" > "$WORK/r4.sql"

echo "== files"; sha256sum "$MIG" "$REC" | sed "s|$REPO/||"
refuse "C1 before Release 4" "$WORK/mig.sql" "as Release 4 leaves it"
says "C1 and Release 4 still applies afterwards" "$WORK/r4.sql" "h6 FRESH"
F1=$($P -c "$FP"); LABELS="select md5(string_agg(id::text||coalesce(secondary_muscles::text,''), ',' order by id)) from public.exercises"; L1=$($P -c "$LABELS")
REST="select md5(string_agg((to_jsonb(e) - 'secondary_muscles' - 'updated_at')::text, '|' order by id)) from public.exercises e"; R1=$($P -c "$REST")
refuse "C2 the unmodified file on a catalog that was never reviewed" "$MIG" "changed since the reviewed read"
$P -c "update public.exercises set tips='x' where name='Bench Press'" >/dev/null; refuse "C2 another exercise edited since" "$WORK/mig.sql" "changed since the reviewed read"
$P -c "alter table public.exercises disable trigger exercises_set_updated_at; update public.exercises set tips='Tips', updated_at='2026-06-01' where name='Bench Press'; update public.exercises set secondary_muscles='{Chest,Shoulders}' where name='Dips'; alter table public.exercises enable trigger exercises_set_updated_at" >/dev/null
refuse "C2 one of the five already changed by hand" "$WORK/mig.sql" "4 of the 5 rows"
$P -c "alter table public.exercises disable trigger exercises_set_updated_at; update public.exercises set secondary_muscles='{Chest}', updated_at='2026-06-01' where name='Dips'; alter table public.exercises enable trigger exercises_set_updated_at" >/dev/null
expect "C2 back to the state after Release 4" "$($P -c "$FP")" "$F1"
$P -c "create function boom() returns trigger language plpgsql as \$\$begin if new.name='Dips' then raise exception 'synthetic failure'; end if; return new; end\$\$; create trigger boom before update on public.exercises for each row execute function boom()" >/dev/null
refuse "C3 a failure half way" "$WORK/mig.sql" "synthetic failure"
$P -c "drop trigger boom on public.exercises; drop function boom()" >/dev/null

says "C4 applies after Release 4" "$WORK/mig.sql" "corrected the helper muscles of 5"
expect "C4 the five rows" "$($P -c "select string_agg(name||'='||array_to_string(secondary_muscles,'+'), ', ' order by name) from public.exercises where updated_at > '2026-06-02' and name not like '%Front Raise' and name not like '%Upright Row'")" \
  "Bench Dip=Chest+Shoulders, Close-Grip Bench Press=Chest+Shoulders, Dips=Chest+Shoulders, Hip Thrust=Hamstrings, Single-Leg Hip Thrust=Hamstrings+Core"
expect "C4 nothing but those helper lists differs in 193 rows" "$($P -c "$REST")" "$R1"
F2=$($P -c "$FP"); says "C4 a second run writes nothing" "$WORK/mig.sql" "already applied"; expect "C4 byte for byte" "$($P -c "$FP")" "$F2"
refuse "C5 Release 4 afterwards (documented: roll forward)" "$WORK/r4.sql" "original exercise row changed"
as() { $P -c "begin; set local role $1; $2; rollback;" 2>&1 | tail -1; }
expect "C6 signed in: reads the catalog as before" "$(as authenticated "select count(*) from public.exercises")" 193
expect "C6 signed out: reads nothing, as before" "$(as anon "select count(*) from public.exercises")" 0
for r in anon authenticated; do
  expect "C6 $r still cannot change it" "$(as $r "with u as (update public.exercises set secondary_muscles='{}' returning 1) select count(*) from u")" 0
done
$P -c "update public.exercises set secondary_muscles='{Chest}' where name='Dips'" >/dev/null; refuse "C7 recovery after one of the five was edited" "$REC" "4 of the 5 rows"
$P -c "update public.exercises set secondary_muscles='{Chest,Shoulders}' where name='Dips'" >/dev/null
$P -c "insert into public.exercises (id,name,category,equipment,primary_muscle) values ('00000000-0000-4000-8000-000000000001','Wrist Curl','Isolation','Dumbbell','Forearms')" >/dev/null
says "C7 recovery restores, even after a later release added an exercise" "$REC" "restored the helper muscles of 5"
$P -c "delete from public.exercises where name='Wrist Curl'" >/dev/null
expect "C7 every label as before" "$($P -c "$LABELS")" "$L1"; expect "C7 every other value as before" "$($P -c "$REST")" "$R1"
says "C7 recovery twice is harmless" "$REC" "already at the original labels"
[ $FAIL = 0 ] && echo "ALL $N CHECKS PASS" || echo "FAILED"; exit $FAIL
