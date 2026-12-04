#!/bin/bash
P="psql -h /tmp -p 5433 -v ON_ERROR_STOP=1 -At"
fresh() { dropdb -h /tmp -p 5433 --if-exists $1; createdb -h /tmp -p 5433 -T r2base $1; }
state() { $P -d $1 -c "select count(*)||' rows, '||count(*) filter (where equipment='Bodyweight')||' bw, md5 '||md5(string_agg(id::text, ',' order by id::text collate \"C\"))||', DR aliases '||(select array_length(aliases,1) from public.exercises where id='c06a8a91-151b-428d-9144-9e9730ca4652')||', alias on '||(select string_agg(name, '+') from public.exercises where 'bent over dumbbell row' = any(aliases)) from public.exercises"; }
run() { echo "--- $2 on $1"; $P -d $1 -f /tmp/pgdry/$2 2>&1 | grep -E "NOTICE|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //'; state $1; }
echo "== S1 the exact pending file on the replica (instructions/tips differ from production) =="
fresh d1; run d1 phase_439h_home_catalog_additions_2.sql
echo "== S2 FRESH then REPLAY (fingerprint constant set to the replica) =="
fresh d2; run d2 r2_patched.sql; run d2 r2_patched.sql
echo "   other rows unchanged except Dumbbell Row:"; $P -d d2 -c "select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e where id not in (select unnest(array['a654e83f-dc8a-43d9-a860-2faa0ba9872b','76be692e-a88b-45c2-aaae-7f3d8e27d3ca','5a710af9-c11c-4ab3-91b9-7e12354d8260','c12c6fa0-e0cd-442f-8115-6ce0b8983ec2','1cd73169-7ed1-4a13-b07d-b664f2b97201','6debc9ed-70d0-4bc2-ae12-819d7c1a90de','b2993bba-0903-45e1-8754-f0cca728f47d','c06a8a91-151b-428d-9144-9e9730ca4652']::uuid[]))"
$P -d r2base -c "select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e where id <> 'c06a8a91-151b-428d-9144-9e9730ca4652'"
echo "== S3 recovery, then recovery again =="
run d2 phase_439h_home_catalog_additions_2_recovery.sql; run d2 phase_439h_home_catalog_additions_2_recovery.sql
echo "   content (no timestamps) equals the replica again:"; $P -d d2 -c "select md5(string_agg((to_jsonb(e)-'updated_at')::text, '|' order by e.id::text collate \"C\")) from public.exercises e"; $P -d r2base -c "select md5(string_agg((to_jsonb(e)-'updated_at')::text, '|' order by e.id::text collate \"C\")) from public.exercises e"
echo "   re-applying after a recovery (Dumbbell Row's updated_at moved):"; run d2 r2_patched.sql
echo "== S4 PARTIAL: one of the seven already present =="
fresh d4; $P -d d4 -c "insert into public.exercises (id,name,category,equipment,primary_muscle) values ('a654e83f-dc8a-43d9-a860-2faa0ba9872b','Dumbbell Bent-Over Row','Horizontal Pull','Dumbbell','Back')" >/dev/null; run d4 r2_patched.sql
echo "== S5 DIVERGED: Dumbbell Row aliases changed since the read =="
fresh d5; $P -d d5 -c "update public.exercises set aliases = aliases || '{x}' where id='c06a8a91-151b-428d-9144-9e9730ca4652'" >/dev/null; run d5 r2_patched.sql
echo "== S6 DIVERGED: an unrelated row edited since the read =="
fresh d6; $P -d d6 -c "update public.exercises set tips = tips || '.' where name='Bench Press'" >/dev/null; run d6 r2_patched.sql
echo "== S7 collision: an existing row already uses a proposed alias =="
fresh d7; $P -d d7 -c "update public.exercises set aliases = aliases || '{narrow push up}' where name='Push-Up'" >/dev/null; sed "s/k_fp_before  CONSTANT text := '[0-9a-f]*';/k_fp_before  CONSTANT text := '$($P -d d7 -c "select md5(string_agg(row_to_json(e)::text, '|' order by e.id::text collate \"C\")) from public.exercises e")';/" /tmp/pgdry/r2_patched.sql > /tmp/pgdry/r2_d7.sql; run d7 r2_d7.sql
echo "== S8 recovery refused while an addition is in use =="
fresh d8; run d8 r2_patched.sql; $P -d d8 -c "insert into public.workout_exercises (exercise_id) values ('b2993bba-0903-45e1-8754-f0cca728f47d')" >/dev/null; run d8 phase_439h_home_catalog_additions_2_recovery.sql
echo "== S9 recovery refused on the 170 state with the alias already moved by hand =="
fresh d9; $P -d d9 -c "update public.exercises set aliases = array_remove(aliases,'bent over dumbbell row') where id='c06a8a91-151b-428d-9144-9e9730ca4652'" >/dev/null; run d9 phase_439h_home_catalog_additions_2_recovery.sql
