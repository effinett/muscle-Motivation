#!/bin/bash
# Catalog release 2 (4.3.9H) — local dry run against an EXACT replica of the
# 170 production exercise rows.
#
# Base database `r2exact` (built outside the repo, never committed): the same
# table definition, trigger and referencing tables as production, holding the
# 170 catalog rows with every column equal to production — no customer data.
# Its full-row fingerprint is 4720d0db7d3fdce8213286612a8a5bec, the value the
# migration's preflight expects. Session TimeZone is UTC, as in production.
#
# Every scenario runs the UNMODIFIED files from supabase/pending/ (sha256 is
# printed first). S7 is the one exception and says so: once any existing row
# is edited the fingerprint check aborts first, so the collision guard behind
# it can only be reached with the fingerprint constant re-pointed.
export PGTZ=UTC
DIR=${PENDING_DIR:-/tmp/pgdry}
MIG=phase_439h_home_catalog_additions_2.sql
REC=phase_439h_home_catalog_additions_2_recovery.sql
P="psql -h /tmp -p 5433 -v ON_ERROR_STOP=1 -At"
FP="select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e"
fresh() { dropdb -h /tmp -p 5433 --if-exists $1; createdb -h /tmp -p 5433 -T r2exact $1; }
state() { $P -d $1 -c "select count(*)||' rows, '||count(*) filter (where equipment='Bodyweight')||' bw, md5 '||md5(string_agg(id::text, ',' order by id::text collate \"C\"))||', DR aliases '||(select array_length(aliases,1) from public.exercises where id='c06a8a91-151b-428d-9144-9e9730ca4652')||', alias on '||coalesce((select string_agg(name, '+') from public.exercises where 'bent over dumbbell row' = any(aliases)),'none') from public.exercises"; }
run() { echo "--- $2 on $1"; $P -d $1 -f $DIR/$2 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //'; state $1; }
echo "== files =="; (cd $DIR && sha256sum $MIG $REC)
echo "== S0 the replica =="; state r2exact; echo -n "full-row fingerprint "; $P -d r2exact -c "$FP"
echo "== S1 FRESH, then REPLAY =="
fresh d1; run d1 $MIG; run d1 $MIG
echo "   rows other than the seven and Dumbbell Row, before vs after:"
OTHERS="select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e where id not in ('a654e83f-dc8a-43d9-a860-2faa0ba9872b','76be692e-a88b-45c2-aaae-7f3d8e27d3ca','5a710af9-c11c-4ab3-91b9-7e12354d8260','c12c6fa0-e0cd-442f-8115-6ce0b8983ec2','1cd73169-7ed1-4a13-b07d-b664f2b97201','6debc9ed-70d0-4bc2-ae12-819d7c1a90de','b2993bba-0903-45e1-8754-f0cca728f47d','c06a8a91-151b-428d-9144-9e9730ca4652')"
$P -d r2exact -c "$OTHERS"; $P -d d1 -c "$OTHERS"
echo "   Dumbbell Row: every column but aliases/updated_at, before vs after:"
DR="select md5((to_jsonb(e)-'aliases'-'updated_at')::text) from public.exercises e where id='c06a8a91-151b-428d-9144-9e9730ca4652'"
$P -d r2exact -c "$DR"; $P -d d1 -c "$DR"
echo "== S2 recovery, then recovery again =="
run d1 $REC; run d1 $REC
echo "   content without updated_at equals the replica again:"
NOUPD="select md5(string_agg((to_jsonb(e)-'updated_at')::text, '|' order by e.id::text collate \"C\")) from public.exercises e"
$P -d d1 -c "$NOUPD"; $P -d r2exact -c "$NOUPD"
echo "   re-applying after a recovery (Dumbbell Row's updated_at moved, so the fingerprint differs):"; run d1 $MIG
echo "== S3 PARTIAL: one of the seven already present =="
fresh d3; $P -d d3 -c "insert into public.exercises (id,name,category,equipment,primary_muscle) values ('a654e83f-dc8a-43d9-a860-2faa0ba9872b','Dumbbell Bent-Over Row','Horizontal Pull','Dumbbell','Back')" >/dev/null; run d3 $MIG
echo "== S4 DIVERGED: Dumbbell Row aliases changed since the read =="
fresh d4; $P -d d4 -c "update public.exercises set aliases = aliases || '{x}' where id='c06a8a91-151b-428d-9144-9e9730ca4652'" >/dev/null; run d4 $MIG
echo "== S5 DIVERGED: an unrelated row edited since the read =="
fresh d5; $P -d d5 -c "update public.exercises set tips = tips || '.' where name='Bench Press'" >/dev/null; run d5 $MIG
echo "== S6 wrong session time zone (fails closed) =="
fresh d6; echo "--- $MIG on d6 with PGTZ=America/New_York"; PGTZ=America/New_York $P -d d6 -f $DIR/$MIG 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //'; state d6
echo "== S7 collision guard (fingerprint constant re-pointed: the only modified copy) =="
fresh d7; $P -d d7 -c "update public.exercises set aliases = aliases || '{narrow push up}' where name='Push-Up'" >/dev/null
sed "s/k_fp_before  CONSTANT text := '[0-9a-f]*';/k_fp_before  CONSTANT text := '$($P -d d7 -c "$FP")';/" $DIR/$MIG > $DIR/r2_d7.sql; run d7 r2_d7.sql
echo "== S8 recovery refused while an addition is in use =="
fresh d8; run d8 $MIG; $P -d d8 -c "insert into public.workout_exercises (exercise_id) values ('b2993bba-0903-45e1-8754-f0cca728f47d')" >/dev/null; run d8 $REC
echo "== S9 recovery refused on the 170 state with the alias already moved by hand =="
fresh d9; $P -d d9 -c "update public.exercises set aliases = array_remove(aliases,'bent over dumbbell row') where id='c06a8a91-151b-428d-9144-9e9730ca4652'" >/dev/null; run d9 $REC
echo "== S10 recovery on the untouched 170 replica =="
fresh d10; run d10 $REC
