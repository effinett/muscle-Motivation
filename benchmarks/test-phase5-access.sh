#!/bin/bash
# Phase 5 storage (roadmap 4.3.9H): runs the UNMODIFIED pending migrations p5_1..p5_4
# and their recoveries against an isolated local PostgreSQL database, then checks
# who can read what. Never touches production. Exit 1 on any failed check.
#
# Base: a local cluster on /tmp:5433 with database `d8` holding the exact 177-row
# exercise catalog replica (see benchmarks/dry-run-catalog-release-2.sh).
export PGTZ=UTC
REPO=${REPO:-$(cd "$(dirname "$0")/.." && pwd)}
PEND=$REPO/supabase/pending
DB=p5test
P="psql -h /tmp -p 5433 -v ON_ERROR_STOP=1 -Atq"
FAIL=0
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }
expect() { [ "$2" = "$3" ] && pass "$1 ($2)" || fail "$1: got '$2', expected '$3'"; }
# Run SQL as a role with a JWT subject (in a rolled-back transaction).
as() { $P -d $DB -c "begin; set local role $1; select set_config('request.jwt.claims','{\"sub\":\"$2\",\"role\":\"$1\"}',true) is null; $3; rollback;" | tail -1; }
run() { $P -d $DB -f "$PEND/$1" 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //' | head -3; }
# A refusal must be an ERROR naming the reason, and must leave the database unchanged.
STATE="select md5(coalesce((select string_agg(row_to_json(w)::text,'|' order by id::text collate \"C\") from workout_templates w),'') || coalesce((select string_agg(polrelid::regclass::text||polname||polcmd::text||polpermissive::text||polroles::regrole[]::text||coalesce(pg_get_expr(polqual, polrelid),''), '|' order by 1) from pg_policy),'') || coalesce((select string_agg(table_name||column_name||udt_name, ',' order by table_name, column_name) from information_schema.columns where table_schema='public'),'') || coalesce((select string_agg(table_name||grantee||privilege_type, ',' order by 1) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),'') || coalesce((select string_agg(relname||relrowsecurity::text, ',' order by relname) from pg_class where relnamespace='public'::regnamespace and relkind='r'),'') || coalesce(to_regprocedure('mm_private.platform_routine_published(uuid)')::text,'-') || coalesce(to_regnamespace('mm_private')::text,'-') || coalesce((select string_agg(row_to_json(pf)::text, ',' order by id) from profiles pf),''))"
refuse() {
  local before after out; before=$($P -d $DB -c "$STATE"); out=$(run "$2"); after=$($P -d $DB -c "$STATE")
  if [ ${#before} = 32 ] && echo "$out" | grep -q "ERROR" && echo "$out" | grep -qF "$3" && [ "$before" = "$after" ]; then pass "$1 refused, nothing changed"
  else fail "$1: expected an ERROR containing '$3' and no change; got: $out"; fi
}

AUTHOR=bc970eca-a522-44b3-b405-a6357ddebade
MEMBER=11111111-1111-4111-8111-111111111111
BUYER=22222222-2222-4222-8222-222222222222
OTHER=33333333-3333-4333-8333-333333333333
FREE=44444444-4444-4444-8444-444444444444
LAPSED=55555555-5555-4555-8555-555555555555
HOME="w.description like 'Home version of the Muscle Gain session%'"
NHOME="select count(*) from workout_templates w where $HOME"
NGYM="select count(*) from workout_templates w join program_routines pr on pr.routine_id = w.id"
NVAR="select count(*) from program_routine_variants"
GYMFP="select md5(string_agg(row_to_json(pr)::text||'|'||row_to_json(w)::text, '||' order by pr.id::text collate \"C\")) from program_routines pr join workout_templates w on w.id = pr.routine_id"

dropdb -h /tmp -p 5433 --if-exists $DB; createdb -h /tmp -p 5433 $DB
# Catalog restore (owner-approved 2026-12-07): create the live catalog's two dependencies
# first, fail on ANY restore error (no silently dropped trigger or policy), then verify the
# restored catalog against the reference manifest and exercise its policy and trigger.
$P -d $DB -f "$REPO/benchmarks/phase5-catalog/prerestore.sql" >/dev/null || { echo "FAIL  catalog pre-restore"; exit 1; }
set -o pipefail
pg_dump -h /tmp -p 5433 -d d8 -t public.exercises --no-owner --no-acl | $P -d $DB >/dev/null || { echo "FAIL  catalog restore (pg_dump or psql exited non-zero)"; exit 1; }
set +o pipefail
CATALOG_CHECK=$($P -d $DB -f "$REPO/benchmarks/phase5-catalog/postrestore.sql" 2>&1) || { echo "$CATALOG_CHECK"; echo "FAIL  catalog restore checks"; exit 1; }
echo "$CATALOG_CHECK" | sed -n 's/^.*NOTICE:  //p'
$P -d $DB -f "$REPO/benchmarks/phase5-test-schema.sql" >/dev/null
$P -d $DB -f "$REPO/benchmarks/phase5-test-rows.sql" >/dev/null
echo "== files"; (cd "$PEND" && sha256sum phase_439h_p5_*.sql)
expect "exercise catalog" "$($P -d $DB -c 'select count(*) from exercises')" 177
GYM0=$($P -d $DB -c "$GYMFP"); OTHERWT0=$($P -d $DB -c "select md5(string_agg(row_to_json(w)::text,'|' order by id::text collate \"C\")) from workout_templates w")
expect "policy text equals the reviewed production text" \
  "$($P -d $DB -c "select pg_get_expr(polqual, polrelid) = \$q\$$(node -e "process.stdout.write(require('$REPO/benchmarks/muscle-gain-home-phase5.js').SELECT_POLICY_BEFORE)")\$q\$ from pg_policy where polname='workout_templates_select'")" t

echo "== negative: out of order"
refuse "p5_3 before p5_1" phase_439h_p5_3_routine_read_policy.sql "apply p5_1 first"
refuse "p5_4 before p5_1" phase_439h_p5_4_muscle_gain_home_variants.sql "apply p5_1 first"
$P -d $DB -f "$PEND/phase_439h_p5_1_program_routine_variants.sql" >/dev/null 2>&1
refuse "p5_4 before p5_3" phase_439h_p5_4_muscle_gain_home_variants.sql "apply p5_3 first"
$P -d $DB -f "$PEND/phase_439h_p5_1_program_routine_variants_recovery.sql" >/dev/null 2>&1

echo "== apply p5_1..p5_4 (FRESH), then each again (REPLAY)"
for f in p5_1_program_routine_variants p5_2_profiles_equipment p5_3_routine_read_policy p5_4_muscle_gain_home_variants; do
  echo "$f: $(run phase_439h_$f.sql)"; done
for f in p5_1_program_routine_variants p5_2_profiles_equipment p5_3_routine_read_policy p5_4_muscle_gain_home_variants; do
  b=$($P -d $DB -c "$STATE"); o=$(run phase_439h_$f.sql); a=$($P -d $DB -c "$STATE")
  if ! echo "$o" | grep -q ERROR && [ "$b" = "$a" ]; then pass "$f again changes nothing"; else fail "$f again: $o"; fi; done
expect "p5_3 replay says REPLAY" "$(run phase_439h_p5_3_routine_read_policy.sql | grep -c 'p5_3 REPLAY')" 1
expect "p5_4 replay says REPLAY" "$(run phase_439h_p5_4_muscle_gain_home_variants.sql | grep -c 'p5_4 REPLAY')" 1
expect "home Routines inserted" "$($P -d $DB -c "$NHOME")" 13
expect "variant rows" "$($P -d $DB -c "$NVAR")" 13
expect "home Routines private" "$($P -d $DB -c "select count(*) from workout_templates w where $HOME and visibility='private'")" 13
expect "gym sessions + Routines unchanged" "$($P -d $DB -c "$GYMFP")" "$GYM0"
expect "profiles.equipment all NULL" "$($P -d $DB -c 'select count(*) from profiles where equipment is not null')" 0

echo "== access while PRIVATE (as inserted)"
expect "author sees home Routines (own rows)" "$(as authenticated $AUTHOR "$NHOME")" 13
for who in MEMBER BUYER OTHER FREE LAPSED; do
  expect "$who sees no home Routine" "$(as authenticated ${!who} "$NHOME")" 0; done
expect "anon sees no home Routine" "$(as anon 00000000-0000-0000-0000-000000000000 "$NHOME")" 0
expect "member sees gym Routines (unchanged)" "$(as authenticated $MEMBER "$NGYM")" 16
expect "buyer sees gym Routines (unchanged)" "$(as authenticated $BUYER "$NGYM")" 16
expect "other-Program buyer sees no gym Routine" "$(as authenticated $OTHER "$NGYM")" 0
expect "free user sees no gym Routine" "$(as authenticated $FREE "$NGYM")" 0
expect "lapsed member sees no gym Routine" "$(as authenticated $LAPSED "$NGYM")" 0
expect "anon sees no gym Routine" "$(as anon 00000000-0000-0000-0000-000000000000 "$NGYM")" 0
# Owner review 2026-12-06: entitled access to the mapping must not publish unpublished content.
expect "member reads no variant row while the Routines are private" "$(as authenticated $MEMBER "$NVAR")" 0
expect "buyer reads no variant row while the Routines are private" "$(as authenticated $BUYER "$NVAR")" 0
expect "member reads no slot_spec/length_plan while private" "$(as authenticated $MEMBER "select count(*) from program_routine_variants where slot_spec <> '{}'::jsonb or length_plan is not null")" 0
expect "author reads no variant row either (no own-row path on variants)" "$(as authenticated $AUTHOR "$NVAR")" 0
expect "anon cannot call the published helper" "$(as anon 00000000-0000-0000-0000-000000000000 "select mm_private.platform_routine_published(gen_random_uuid())" 2>&1 | grep -c denied)" 1
for who in OTHER FREE LAPSED; do expect "$who reads no variant row" "$(as authenticated ${!who} "$NVAR")" 0; done
expect "anon reads no variant row" "$(as anon 00000000-0000-0000-0000-000000000000 "$NVAR" 2>&1 | grep -c denied)" 1
expect "member cannot write variant rows" "$(as authenticated $MEMBER "delete from program_routine_variants" 2>&1 | grep -c denied)" 1

echo "== TEST DATABASE ONLY: simulate a later, approved publication"
$P -d $DB -c "update workout_templates w set visibility='published' where $HOME" >/dev/null
expect "member sees 13 home Routines via the variant path" "$(as authenticated $MEMBER "$NHOME")" 13
expect "buyer sees 13 home Routines via the variant path" "$(as authenticated $BUYER "$NHOME")" 13
for who in OTHER FREE LAPSED; do expect "$who still sees no home Routine" "$(as authenticated ${!who} "$NHOME")" 0; done
expect "anon still sees no home Routine" "$(as anon 00000000-0000-0000-0000-000000000000 "$NHOME")" 0
expect "member still sees 16 gym Routines" "$(as authenticated $MEMBER "$NGYM")" 16
expect "member reads 13 variant rows once published" "$(as authenticated $MEMBER "$NVAR")" 13
expect "buyer reads 13 variant rows once published" "$(as authenticated $BUYER "$NVAR")" 13
expect "member reads the slot specs once published" "$(as authenticated $MEMBER "select count(*) from program_routine_variants where slot_spec <> '{}'::jsonb")" 13
for who in OTHER FREE LAPSED; do expect "$who still reads no variant row" "$(as authenticated ${!who} "$NVAR")" 0; done
refuse "p5_4 recovery while published" phase_439h_p5_4_muscle_gain_home_variants_recovery.sql "no longer private"
$P -d $DB -c "update workout_templates w set visibility='private' where $HOME" >/dev/null

echo "== recoveries, in order 4 -> 3 -> 2 -> 1 (out-of-order first)"
refuse "p5_1 recovery before p5_4 recovery" phase_439h_p5_1_program_routine_variants_recovery.sql "recover p5_4 first"
$P -d $DB -c "insert into workouts (user_id, template_id) select '$MEMBER', id from workout_templates w where $HOME limit 1" >/dev/null
refuse "p5_4 recovery after a workout used a home Routine" phase_439h_p5_4_muscle_gain_home_variants_recovery.sql "workouts were started from a home Routine"
$P -d $DB -c "delete from workouts" >/dev/null
for f in p5_4_muscle_gain_home_variants p5_3_routine_read_policy p5_2_profiles_equipment p5_1_program_routine_variants; do
  o=$(run phase_439h_${f}_recovery.sql); echo "$o" | grep -q ERROR && fail "$f recovery: $o" || pass "$f recovery ran"
  b=$($P -d $DB -c "$STATE"); o=$(run phase_439h_${f}_recovery.sql); a=$($P -d $DB -c "$STATE")
  if echo "$o" | grep -q "No change" && [ "$b" = "$a" ]; then pass "$f recovery again changes nothing"; else fail "$f recovery again: $o"; fi; done
expect "after recovery: policy text back to the reviewed text" \
  "$($P -d $DB -c "select pg_get_expr(polqual, polrelid) = \$q\$$(node -e "process.stdout.write(require('$REPO/benchmarks/muscle-gain-home-phase5.js').SELECT_POLICY_BEFORE)")\$q\$ from pg_policy where polname='workout_templates_select'")" t
expect "after recovery: all Routines byte-identical to before" "$($P -d $DB -c "select md5(string_agg(row_to_json(w)::text,'|' order by id::text collate \"C\")) from workout_templates w")" "$OTHERWT0"
expect "after recovery: gym unchanged" "$($P -d $DB -c "$GYMFP")" "$GYM0"
expect "after recovery: no variants table" "$($P -d $DB -c "select to_regclass('public.program_routine_variants') is null")" t

echo "== negative: drifted variant path (published condition removed)"
$P -d $DB -f "$PEND/phase_439h_p5_1_program_routine_variants.sql" >/dev/null 2>&1
$P -d $DB -f "$PEND/phase_439h_p5_2_profiles_equipment.sql" >/dev/null 2>&1
$P -d $DB -f "$PEND/phase_439h_p5_3_routine_read_policy.sql" >/dev/null 2>&1
$P -d $DB -c "alter policy workout_templates_select on workout_templates using ((auth.uid() = user_id) OR (is_platform AND exists (select 1 from program_routine_variants v where v.routine_id = workout_templates.id)))" >/dev/null
refuse "p5_3 replay on a drifted policy" phase_439h_p5_3_routine_read_policy.sql "differs from the reviewed text"
refuse "p5_4 on a drifted policy" phase_439h_p5_4_muscle_gain_home_variants.sql "not the reviewed post-p5_3 policy"
refuse "p5_3 recovery on a drifted policy" phase_439h_p5_3_routine_read_policy_recovery.sql "neither the original nor"
$P -d $DB -c "alter policy workout_templates_select on workout_templates using (true)" >/dev/null
$P -d $DB -f "$PEND/phase_439h_p5_2_profiles_equipment_recovery.sql" >/dev/null 2>&1
echo "== negative: diverged policy"
$P -d $DB -f "$PEND/phase_439h_p5_1_program_routine_variants.sql" >/dev/null 2>&1
$P -d $DB -c "alter policy workout_templates_select on workout_templates using (auth.uid() = user_id)" >/dev/null
refuse "p5_3 on a changed policy" phase_439h_p5_3_routine_read_policy.sql "differs from the reviewed text"

echo "== negative: neighbouring policies, roles, mode and grants (owner review 2026-12-06)"
ORIG=$(node -e "process.stdout.write(require('$REPO/benchmarks/muscle-gain-home-phase5.js').SELECT_POLICY_ORIGINAL_SQL)")
$P -d $DB -c "alter policy workout_templates_select on workout_templates using ($ORIG)" >/dev/null
P53=phase_439h_p5_3_routine_read_policy.sql
$P -d $DB -c "create policy wt_extra on workout_templates for select to authenticated using (true)" >/dev/null
refuse "p5_3 with an extra permissive Routine policy" $P53 "workout_templates policies differ from the reviewed set"
$P -d $DB -c "drop policy wt_extra on workout_templates; create policy wt_extra on workout_templates as restrictive for select to authenticated using (true)" >/dev/null
refuse "p5_3 with an extra restrictive Routine policy" $P53 "workout_templates policies differ from the reviewed set"
$P -d $DB -c "drop policy wt_extra on workout_templates; alter policy workout_templates_select on workout_templates to authenticated, anon" >/dev/null
refuse "p5_3 with the read policy re-targeted to anon" $P53 "workout_templates policies differ from the reviewed set"
$P -d $DB -c "alter policy workout_templates_select on workout_templates to authenticated; create policy pr_extra on program_routines for select to anon using (true)" >/dev/null
refuse "p5_3 with an extra program_routines policy" $P53 "program_routines policies differ from the reviewed set"
$P -d $DB -c "drop policy pr_extra on program_routines; alter table workout_templates disable row level security" >/dev/null
refuse "p5_3 with RLS off on workout_templates" $P53 "RLS is not enabled"
$P -d $DB -c "alter table workout_templates enable row level security; grant insert on program_routine_variants to authenticated" >/dev/null
refuse "p5_3 with a write grant on the variant table" $P53 "expected authenticated:SELECT only"
refuse "p5_1 replay with a write grant on the variant table" phase_439h_p5_1_program_routine_variants.sql "expected authenticated:SELECT only"
$P -d $DB -c "revoke insert on program_routine_variants from authenticated; grant select on program_routine_variants to anon" >/dev/null
refuse "p5_3 with anon read on the variant table" $P53 "expected authenticated:SELECT only"
$P -d $DB -c "revoke select on program_routine_variants from anon; grant execute on function mm_private.platform_routine_published(uuid) to anon" >/dev/null
refuse "p5_3 with the helper executable by anon" $P53 "exposed to anon"
$P -d $DB -c "revoke execute on function mm_private.platform_routine_published(uuid) from anon; create policy v_extra on program_routine_variants for select to authenticated using (true)" >/dev/null
refuse "p5_3 with an extra variant policy" $P53 "exactly the reviewed read policy"
refuse "p5_4 with an extra variant policy" phase_439h_p5_4_muscle_gain_home_variants.sql "exactly the reviewed read policy"
$P -d $DB -c "drop policy v_extra on program_routine_variants" >/dev/null
o=$(run $P53); echo "$o" | grep -q "p5_3 FRESH" && pass "p5_3 applies once every guard holds" || fail "p5_3 after restoring the guards: $o"
$P -d $DB -f "$PEND/phase_439h_p5_3_routine_read_policy_recovery.sql" >/dev/null 2>&1

echo "== transactional: a failure part-way leaves nothing behind"
$P -d $DB -f "$PEND/phase_439h_p5_1_program_routine_variants_recovery.sql" >/dev/null 2>&1
expect "variant table and helper removed by recovery" "$($P -d $DB -c "select to_regclass('public.program_routine_variants') is null and to_regnamespace('mm_private') is null")" t
$P -d $DB -c "create table zz_block (x int); create index program_routine_variants_routine_id_idx on zz_block (x)" >/dev/null
refuse "p5_1 failing at its index (after creating schema, helper and table)" phase_439h_p5_1_program_routine_variants.sql "already exists"
expect "no table, helper or schema left behind" "$($P -d $DB -c "select to_regclass('public.program_routine_variants') is null and to_regnamespace('mm_private') is null")" t
$P -d $DB -c "drop table zz_block; alter function public.set_updated_at() rename to set_updated_at_x" >/dev/null
refuse "p5_1 without set_updated_at()" phase_439h_p5_1_program_routine_variants.sql "set_updated_at() is missing"
$P -d $DB -c "alter function public.set_updated_at_x() rename to set_updated_at" >/dev/null
o=$(run phase_439h_p5_1_program_routine_variants.sql); echo "$o" | grep -q "p5_1 FRESH" && pass "p5_1 applies after the dependency returns" || fail "p5_1 re-apply: $o"
$P -d $DB -c "alter table profiles add column equipment text" >/dev/null
refuse "p5_2 over a wrongly typed column" phase_439h_p5_2_profiles_equipment.sql "expected nullable text[]"
$P -d $DB -c "alter table profiles drop column equipment" >/dev/null

echo "== NULL vs empty array (owner review 2026-12-06)"
$P -d $DB -f "$PEND/phase_439h_p5_2_profiles_equipment.sql" >/dev/null 2>&1
expect "column comment states NULL = gym_access fallback, {} = no equipment" "$($P -d $DB -c "select col_description('public.profiles'::regclass, (select attnum from pg_attribute where attrelid='public.profiles'::regclass and attname='equipment')) like '%NULL = not set: keep deriving from gym_access%{} = the person has said they own no equipment%'")" t
$P -d $DB -c "update profiles set equipment = '{}' where id = '$FREE'" >/dev/null
expect "an empty array is stored as an answer, not as NULL" "$($P -d $DB -c "select count(*) filter (where equipment is null)||'/'||count(*) filter (where equipment = '{}') from profiles")" "$(( $($P -d $DB -c 'select count(*) from profiles') - 1 ))/1"
refuse "p5_2 recovery while someone answered 'no equipment'" phase_439h_p5_2_profiles_equipment_recovery.sql "including empty"
$P -d $DB -c "update profiles set equipment = null" >/dev/null
o=$(run phase_439h_p5_2_profiles_equipment_recovery.sql); echo "$o" | grep -q "column dropped" && pass "p5_2 recovery once every value is NULL" || fail "p5_2 recovery: $o"
$P -d $DB -f "$PEND/phase_439h_p5_1_program_routine_variants_recovery.sql" >/dev/null 2>&1
o=$(run phase_439h_p5_4_muscle_gain_home_variants_recovery.sql); echo "$o" | grep -q "nothing to remove" && pass "p5_4 recovery with no variant table and no home Routine" || fail "p5_4 recovery dependency: $o"

[ $FAIL = 0 ] && echo "ALL CHECKS PASSED" || { echo "SOME CHECKS FAILED"; exit 1; }
