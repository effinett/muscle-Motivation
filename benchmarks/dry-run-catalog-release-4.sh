#!/bin/bash
# Catalog release 4 (4.3.9H) — local dry run on a DISPOSABLE PostgreSQL cluster with a SYNTHETIC
# 187-row replica built from benchmarks/exercise-fixtures.js (the fixture's ids, names, aliases and
# classification; placeholder instructions/tips, since the fixture has none). No production data,
# no customer data, nothing remote. The replica has the production table definition, the referencing
# tables, program_routine_variants and the proposed workouts.prescription column.
#
# S0 runs the UNMODIFIED pending migration: it carries the production fingerprint (2026-12-17), which the
# synthetic replica cannot match, so it must abort on the full-row fingerprint guard — a stale or foreign
# fingerprint always fails closed, before any write. Every other
# migration scenario runs a scratch copy generated with build({ fullFp }) re-pointed at the replica's
# fingerprint (written outside the repository). The recovery carries the same recorded fingerprint (owner
# round 4), so S0 also runs it UNMODIFIED (must abort) and every other recovery scenario runs a scratch copy
# from buildRecovery({ fullFp }) re-pointed the same way.
#
#   PG_BIN=/usr/lib/postgresql/16/bin bash benchmarks/dry-run-catalog-release-4.sh
set -u
export PGTZ=UTC
BIN=${PG_BIN:-/usr/lib/postgresql/16/bin}
REPO=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d /tmp/r4dry.XXXXXX); chmod 777 "$WORK"
PORT=55433
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
as_pg "$BIN/initdb -D $WORK/data -A trust >/dev/null && $BIN/pg_ctl -D $WORK/data -o '-p $PORT -k $WORK' -l $WORK/log start >/dev/null"
sleep 2
P="psql -h $WORK -p $PORT -U postgres -v ON_ERROR_STOP=1 -At"
MIG=$REPO/supabase/pending/phase_439h_home_catalog_additions_4.sql
REC=$REPO/supabase/pending/phase_439h_home_catalog_additions_4_recovery.sql
FP="select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e"
state() { $P -d $1 -c "select count(*)||' rows, '||count(*) filter (where equipment='Bodyweight')||' bw, md5 '||md5(string_agg(id::text, ',' order by id::text collate \"C\")) from public.exercises"; }
run() { echo "--- $(basename $2) on $1"; $P -d $1 -f $2 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //'; state $1; }
copy() { $P -d postgres -c "drop database if exists $1" >/dev/null; $P -d postgres -c "create database $1 template base" >/dev/null; }

echo "== files =="; sha256sum "$MIG" "$REC"
$P -d postgres -c "create database base" >/dev/null
node -e "
const C=require('$REPO/benchmarks/exercise-fixtures.js').EXERCISE_CATALOG;
const q=(s)=>s==null?'NULL':\"'\"+String(s).replace(/'/g,\"''\")+\"'\";
const a=(x)=>'ARRAY['+(x||[]).map(q).join(',')+']::text[]';
console.log(\`create table public.exercises (id uuid default gen_random_uuid() not null primary key, name text not null unique,
 category text not null, equipment text not null, created_at timestamptz default '2026-06-01T00:00:00Z', aliases text[] default '{}',
 primary_muscle text not null, secondary_muscles text[] default '{}', movement_pattern text, force_type text, difficulty text,
 is_bodyweight boolean default false, is_unilateral boolean default false, default_unit text default 'lb',
 tracking_type text default 'weight_reps', instructions text, tips text, is_active boolean default true,
 updated_at timestamptz default '2026-06-01T00:00:00Z', is_assisted boolean default false not null);
create table public.workouts (id uuid primary key default gen_random_uuid(), prescription jsonb);
create table public.workout_exercises (id uuid primary key default gen_random_uuid(), exercise_id uuid references public.exercises(id) on delete set null);
create table public.personal_records (id uuid primary key default gen_random_uuid(), exercise_id uuid references public.exercises(id) on delete set null);
create table public.user_exercise_favorites (id uuid primary key default gen_random_uuid(), exercise_id uuid references public.exercises(id) on delete cascade);
create table public.user_exercise_progressions (id uuid primary key default gen_random_uuid(), from_exercise_id uuid, to_exercise_id uuid);
create table public.workout_templates (id uuid primary key default gen_random_uuid(), exercises jsonb default '[]');
create table public.program_workouts (id uuid primary key default gen_random_uuid(), exercises jsonb default '[]');
create table public.program_routines (id uuid primary key default gen_random_uuid(), length_plan jsonb);
create table public.program_routine_variants (id uuid primary key default gen_random_uuid(), length_plan jsonb, slot_spec jsonb);\`);
for (const e of C) console.log('insert into public.exercises (id,name,category,equipment,aliases,primary_muscle,secondary_muscles,movement_pattern,force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,instructions,tips) values ('+
 [q(e.id),q(e.name),q(e.category),q(e.equipment),a(e.aliases),q(e.primary_muscle),a(e.secondary_muscles),q(e.movement_pattern),q(e.force_type),q(e.difficulty),e.is_bodyweight?'true':'false',e.is_unilateral?'true':'false',q(e.default_unit||'lb'),q(e.tracking_type||'weight_reps'),q('Synthetic instructions for '+e.name+'.'),q('Synthetic tips.')].join(',')+');');
" > $WORK/base.sql
$P -d base -q -f $WORK/base.sql >/dev/null
BASEFP=$($P -d base -c "$FP")
node -e "process.stdout.write(require('$REPO/benchmarks/build-home-catalog-migration-4.js').build({ fullFp: '$BASEFP' }))" > $WORK/mig-test.sql
node -e "process.stdout.write(require('$REPO/benchmarks/build-home-catalog-migration-4.js').buildRecovery({ fullFp: '$BASEFP' }))" > $WORK/rec-test.sql
RECT=$WORK/rec-test.sql
echo "== S0 the synthetic replica, and the UNMODIFIED file (must abort: the recorded production fingerprint is not this catalog) =="
state base; echo "full-row fingerprint $BASEFP"
copy d0; run d0 $MIG
echo "   …and the UNMODIFIED recovery on the replica (must abort on the same guard, writing nothing):"
run d0 $REC
echo "== S1 FRESH, then REPLAY (scratch copy re-pointed at the replica fingerprint) =="
copy d1; run d1 $WORK/mig-test.sql; run d1 $WORK/mig-test.sql
echo "   existing rows before vs after:"
OLD="select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e where id not in ('f4fcf6d6-20ef-4f51-9fb4-4d2536f83862','8c09ef4f-58ae-48d4-b7c9-35072a8fdf32','fe22fec1-b670-48ee-872f-f02cff7fc30e','c9a5b3a7-5ad5-4f53-bbb6-c991fd72bb37','922aec08-32a9-4bb7-a89b-4984e5e99e08','364b98f9-64fa-44d9-b56e-446ddb63282d')"
$P -d base -c "$OLD"; $P -d d1 -c "$OLD"
echo "== S2 PARTIAL: one of the six already present =="
copy d2; $P -d d2 -c "insert into public.exercises (id,name,category,equipment,primary_muscle) values ('f4fcf6d6-20ef-4f51-9fb4-4d2536f83862','Cable Front Raise','Vertical Push','Cable','Front Delts')" >/dev/null
run d2 $WORK/mig-test.sql
echo "== S3 an existing row edited since the read =="
copy d3; $P -d d3 -c "update public.exercises set tips = tips || ' edited' where name = 'Front Raise'" >/dev/null
run d3 $WORK/mig-test.sql
echo "== S4 recovery refused while referenced (workout history, then a prescription snapshot) =="
$P -d d1 -c "insert into public.workout_exercises (exercise_id) values ('922aec08-32a9-4bb7-a89b-4984e5e99e08')" >/dev/null
run d1 $RECT
$P -d d1 -c "delete from public.workout_exercises; insert into public.workouts (prescription) values ('{\"v\":1,\"items\":[{\"exercise_id\":\"364b98f9-64fa-44d9-b56e-446ddb63282d\",\"sets\":3}]}')" >/dev/null
run d1 $RECT
echo "== S5 recovery refused for an edited addition =="
$P -d d1 -c "delete from public.workouts; update public.exercises set tips = tips || ' edited' where name = 'Band Upright Row'" >/dev/null
run d1 $RECT
$P -d d1 -c "update public.exercises set tips = replace(tips, ' edited', '') where name = 'Band Upright Row'" >/dev/null
echo "== S6 recovery, then recovery again =="
run d1 $RECT; run d1 $RECT
echo "   content equals the replica again:"; $P -d d1 -c "$FP"
echo "== S7 an existing alias collides with a new alias (fingerprint re-pointed, so the collision check is reached) =="
copy d7; $P -d d7 -c "update public.exercises set aliases = aliases || '{band front raises}' where name = 'Front Raise'" >/dev/null
node -e "process.stdout.write(require('$REPO/benchmarks/build-home-catalog-migration-4.js').build({ fullFp: '$($P -d d7 -c "$FP")' }))" > $WORK/mig-d7.sql
run d7 $WORK/mig-d7.sql
echo "== S8 atomic: a failure on the last insert leaves nothing behind =="
copy d8; $P -d d8 -c "create function fail6() returns trigger language plpgsql as \$\$begin if new.name = 'Band Upright Row' then raise exception 'synthetic failure'; end if; return new; end\$\$; create trigger fail6 before insert on public.exercises for each row execute function fail6()" >/dev/null
run d8 $WORK/mig-test.sql
echo "== S9 recovery refused while a Phase 5 variant references an addition =="
copy d9; run d9 $WORK/mig-test.sql >/dev/null
$P -d d9 -c "insert into public.program_routine_variants (slot_spec) values ('{\"x\":{\"options\":[{\"exercise_id\":\"8c09ef4f-58ae-48d4-b7c9-35072a8fdf32\"}]}}')" >/dev/null
run d9 $RECT
echo "== S10 REPLAY with an ORIGINAL row edited after the release (counts, ids, md5 and the six all still match) =="
copy d10; run d10 $WORK/mig-test.sql >/dev/null
$P -d d10 -c "update public.exercises set tips = tips || ' edited' where name = 'Front Raise'" >/dev/null
run d10 $WORK/mig-test.sql
echo "== S11 recovery RELEASED with an original row edited (must refuse; nothing deleted) =="
run d10 $RECT
echo "== S12 recovery no-op on a baseline whose original row was edited (must refuse, not certify it) =="
copy d12; $P -d d12 -c "update public.exercises set tips = tips || ' edited' where name = 'Front Raise'" >/dev/null
run d12 $RECT
echo "== S13 the recovery with no recorded fingerprint fails closed in every state =="
node -e "process.stdout.write(require('$REPO/benchmarks/build-home-catalog-migration-4.js').buildRecovery({ fullFp: 'UNREAD' }))" > $WORK/rec-unread.sql
copy d13; run d13 $WORK/rec-unread.sql; run d13 $WORK/mig-test.sql >/dev/null; run d13 $WORK/rec-unread.sql
as_pg "$BIN/pg_ctl -D $WORK/data stop >/dev/null"; rm -rf "$WORK"
