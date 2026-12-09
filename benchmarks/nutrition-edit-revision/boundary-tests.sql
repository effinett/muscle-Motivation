-- Assertions for supabase/pending/nutrition_write_boundary_v1.sql (synthetic, disposable DB only).
\set ON_ERROR_STOP 1
\set A 'a0000000-0000-4000-8000-00000000000a'
\set B 'b0000000-0000-4000-8000-00000000000b'
INSERT INTO auth.users (id) VALUES (:'A'), (:'B');
INSERT INTO public.food_logs (id, user_id, name, meal, date, servings, calories, protein, carbs, fat, grams, fiber, sugar, source)
VALUES ('dddddddd-0000-4000-8000-000000000001', :'A', 'Oats', 'breakfast', '2026-12-01', 1, 150, 5, 27, 3, 40, NULL, 0, 'manual'),
       ('dddddddd-0000-4000-8000-000000000002', :'A', 'Rice', 'lunch',     '2026-12-01', 1, 200, 4, 45, 0.4, 158, 0.6, NULL, 'usda'),
       ('dddddddd-0000-4000-8000-000000000003', :'B', 'B toast', 'breakfast', '2026-12-01', 1, 80, 3, 15, 1, NULL, NULL, NULL, 'manual');
INSERT INTO public.foods (id, user_id, name, source, usda_fdc_id, default_calories, default_protein, default_carbs, default_fat)
VALUES ('eeeeeeee-0000-4000-8000-000000000001', :'A', 'Rice', 'usda', '169756', 200, 4, 45, 0.4);
CREATE TEMP TABLE r (k text PRIMARY KEY, v jsonb);
GRANT ALL ON r TO service_role;
CREATE TEMP TABLE snap AS SELECT 'x'::text AS k, ''::text AS d LIMIT 0;
CREATE FUNCTION pg_temp.digest() RETURNS text LANGUAGE sql AS $$
  SELECT md5(coalesce((SELECT string_agg(row_to_json(l)::text, '|' ORDER BY id) FROM public.food_logs l), '') ||
             coalesce((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f), '')) $$;

-- Client roles cannot call the boundary function.
DO $$ BEGIN
  IF has_function_privilege('authenticated', 'public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb)', 'EXECUTE')
  THEN RAISE EXCEPTION 'B1 grants'; END IF;
  RAISE NOTICE 'PASS B1 only service_role may execute';
END $$;

-- B2 saved: values written, supplemental absent = unchanged, explicit null = unknown, new reusable food linked.
SET ROLE service_role;
INSERT INTO r SELECT 'b2', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 1,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":2,"calories":300,"protein":10,"carbs":54,"fat":6,"grams":null,"sugar":0,"values_modified":true,"food_link":"reusable"}',
  '{"name":"Oats","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ DECLARE l record; BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b2') <> 'saved' OR (SELECT v->>'revision' FROM r WHERE k='b2') <> '2'
     OR (SELECT v->>'food_revision' FROM r WHERE k='b2') <> '1' THEN RAISE EXCEPTION 'B2 result %', (SELECT v FROM r WHERE k='b2'); END IF;
  SELECT * INTO l FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000001';
  IF l.servings <> 2 OR l.calories <> 300 OR l.date <> '2026-12-02' OR l.grams IS NOT NULL OR l.fiber IS NOT NULL
     OR l.sugar <> 0 OR l.edit_revision <> 2 OR l.source <> 'manual' OR l.values_modified IS NOT TRUE THEN RAISE EXCEPTION 'B2 log values'; END IF;
  IF l.food_id IS DISTINCT FROM (SELECT id FROM public.foods WHERE user_id=l.user_id AND name='Oats') THEN RAISE EXCEPTION 'B2 link'; END IF;
  RAISE NOTICE 'PASS B2 saved; absent key unchanged, null unknown, zero kept; reusable food created and linked';
END $$;

-- B3 stale log revision → conflict, nothing written anywhere.
INSERT INTO snap SELECT 'b3', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b3', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 1,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":450,"protein":15,"carbs":81,"fat":9,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","expected_revision":1,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b3') <> '{"status":"conflict","kind":"log"}' OR pg_temp.digest() <> (SELECT d FROM snap WHERE k='b3')
  THEN RAISE EXCEPTION 'B3'; END IF;
  RAISE NOTICE 'PASS B3 stale log revision: conflict, no write';
END $$;

-- B4 stale food revision (another edit changed the definition first) → conflict; the log is NOT updated.
UPDATE public.foods SET default_calories = 151 WHERE user_id = :'A' AND name = 'Oats';  -- food revision 1 -> 2
INSERT INTO snap SELECT 'b4', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b4', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 2,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":450,"protein":15,"carbs":81,"fat":9,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","expected_revision":1,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b4') <> '{"status":"conflict","kind":"food"}' OR pg_temp.digest() <> (SELECT d FROM snap WHERE k='b4')
  THEN RAISE EXCEPTION 'B4'; END IF;
  RAISE NOTICE 'PASS B4 stale food revision: conflict, log and food unchanged';
END $$;

-- B5 client expected no definition but one exists → conflict, no write.
INSERT INTO snap SELECT 'b5', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b5', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 2,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":450,"protein":15,"carbs":81,"fat":9,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b5') <> '{"status":"conflict","kind":"food"}' OR pg_temp.digest() <> (SELECT d FROM snap WHERE k='b5')
  THEN RAISE EXCEPTION 'B5'; END IF;
  RAISE NOTICE 'PASS B5 unexpected existing definition: conflict, no write';
END $$;

-- B6 another user's log and a missing log give the same not_found, no write.
INSERT INTO snap SELECT 'b6', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b6a', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000003', 1,
  '{"name":"x","date":"2026-12-02","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"food_link":"keep"}', NULL);
INSERT INTO r SELECT 'b6b', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-0000000000ff', 1,
  '{"name":"x","date":"2026-12-02","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"food_link":"keep"}', NULL);
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b6a') <> '{"status":"not_found"}' OR (SELECT v FROM r WHERE k='b6b') <> '{"status":"not_found"}'
     OR pg_temp.digest() <> (SELECT d FROM snap WHERE k='b6') THEN RAISE EXCEPTION 'B6'; END IF;
  RAISE NOTICE 'PASS B6 foreign and missing logs: identical not_found, no write';
END $$;

-- B7 invalid input of each kind → invalid_input with the field, no write, never an exception.
INSERT INTO snap SELECT 'b7', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b7_' || t.f, public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 2, t.l::jsonb, t.fd::jsonb)
FROM (VALUES
 ('log',       '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep","user_id":"x"}', NULL),
 ('name',      '{"name":"  ","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('date',      '{"name":"Oats","date":"2026-02-30","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('meal',      '{"name":"Oats","date":"2026-12-02","meal":"brunch","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('servings',  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":"abc","calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('servings0', '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":0,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('calories',  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":-1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('fiber',     '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"fiber":"2","food_link":"keep"}', NULL),
 ('link',      '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"usda"}', NULL),
 ('foodname',  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}',
               '{"name":" ","expected_revision":2,"default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1}'),
 ('modified',  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"values_modified":null,"food_link":"keep"}', NULL),
 ('tabname',   '{"name":"\t\n","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('longname',  '{"name":"' || repeat('x', 201) || '","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('hugecal',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1e900,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('tinyserv',  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1e-500,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('bigserv',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":10001,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('precision', '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1.0000001,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('farfuture', '{"name":"Oats","date":"9999-12-31","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('nullfood',  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}', 'null'),
 ('revover',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}',
               '{"name":"Oats","expected_revision":9300000000000000000,"default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1}'),
 ('supp',      '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('foodrev',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}',
               '{"name":"Oats","expected_revision":"2","default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1}'),
 ('foodkey',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}',
               '{"name":"Oats","expected_revision":2,"default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1,"source":"usda"}')
) t(f, l, fd);
RESET ROLE;
DO $$ BEGIN
  IF (SELECT jsonb_object_agg(k, v->>'field' ORDER BY k) FROM r WHERE k LIKE 'b7\_%' AND v->>'status' = 'invalid_input') <>
     '{"b7_log":"log","b7_name":"name","b7_date":"date","b7_meal":"meal","b7_servings":"servings","b7_servings0":"servings",
       "b7_calories":"calories","b7_fiber":"fiber","b7_link":"food_link","b7_foodname":"food_name","b7_foodrev":"food_revision",
       "b7_foodkey":"food","b7_modified":"values_modified","b7_tabname":"name","b7_longname":"name","b7_hugecal":"calories",
       "b7_tinyserv":"servings","b7_bigserv":"servings","b7_precision":"calories","b7_farfuture":"date","b7_nullfood":"food",
       "b7_revover":"food_revision","b7_supp":"supplemental"}'::jsonb
     OR pg_temp.digest() <> (SELECT d FROM snap WHERE k='b7') THEN
    RAISE EXCEPTION 'B7 %', (SELECT jsonb_object_agg(k, v) FROM r WHERE k LIKE 'b7\_%');
  END IF;
  RAISE NOTICE 'PASS B7 23 invalid inputs, each with its exact field, rejected without write or exception';
END $$;

-- B8 keep link: no reusable write; a same-named USDA definition is never overwritten.
INSERT INTO snap SELECT 'b8f', md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f));
SET ROLE service_role;
INSERT INTO r SELECT 'b8', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000002', 1,
  '{"name":"Rice","date":"2026-12-01","meal":"lunch","servings":2,"calories":400,"protein":8,"carbs":90,"fat":0.8,"grams":316,"fiber":1.2,"food_link":"keep"}', NULL);
INSERT INTO r SELECT 'b8u', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000002', 2,
  '{"name":"Rice","date":"2026-12-01","meal":"lunch","servings":3,"calories":999,"protein":8,"carbs":90,"fat":0.8,"grams":474,"fiber":1.8,"food_link":"reusable"}',
  '{"name":"Rice","expected_revision":1,"default_calories":333,"default_protein":3,"default_carbs":30,"default_fat":0.3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b8') <> 'saved' OR (SELECT v FROM r WHERE k='b8u') <> '{"status":"name_reserved"}'
     OR (SELECT edit_revision FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') <> 2
     OR (SELECT servings FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') <> 2
     OR md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f)) <> (SELECT d FROM snap WHERE k='b8f')
     OR (SELECT food_id FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS NOT NULL
     OR (SELECT sugar FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS NOT NULL
     OR (SELECT source FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') <> 'usda'
  THEN RAISE EXCEPTION 'B8 % %', (SELECT v FROM r WHERE k='b8'), (SELECT v FROM r WHERE k='b8u'); END IF;
  RAISE NOTICE 'PASS B8 keep link writes no definition; a provider name is name_reserved with no write; provenance kept';
END $$;

-- B11 another member's same-named manual food is never matched, read or changed.
INSERT INTO public.foods (id, user_id, name, default_calories, default_protein, default_carbs, default_fat)
VALUES ('eeeeeeee-0000-4000-8000-0000000000b1', :'B', 'Toast', 80, 3, 15, 1);
INSERT INTO snap SELECT 'b11', (SELECT row_to_json(f)::text FROM public.foods f WHERE id='eeeeeeee-0000-4000-8000-0000000000b1');
SET ROLE service_role;
INSERT INTO r SELECT 'b11', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 2,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":2,"calories":300,"protein":10,"carbs":54,"fat":6,"food_link":"reusable"}',
  '{"name":"Toast","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b11') <> 'saved'
     OR (SELECT row_to_json(f)::text FROM public.foods f WHERE id='eeeeeeee-0000-4000-8000-0000000000b1') <> (SELECT d FROM snap WHERE k='b11')
     OR (SELECT count(*) FROM public.foods WHERE name='Toast' AND user_id='a0000000-0000-4000-8000-00000000000a') <> 1
  THEN RAISE EXCEPTION 'B11 %', (SELECT v FROM r WHERE k='b11'); END IF;
  RAISE NOTICE 'PASS B11 another member''s same-named food is ignored; a separate one is created for this member';
END $$;

-- B10 save a personal version as a separate manual food; the provider definition is untouched.
INSERT INTO snap SELECT 'b10f', md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f WHERE source <> 'manual'));
SET ROLE service_role;
INSERT INTO r SELECT 'b10', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000002', 2,
  '{"name":"Rice (my version)","date":"2026-12-01","meal":"lunch","servings":2,"calories":360,"protein":8,"carbs":80,"fat":0.8,"values_modified":true,"food_link":"reusable"}',
  '{"name":"Rice (my version)","expected_revision":null,"default_calories":180,"default_protein":4,"default_carbs":40,"default_fat":0.4}');
RESET ROLE;
DO $$ DECLARE l record; BEGIN
  SELECT * INTO l FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002';
  IF (SELECT v->>'status' FROM r WHERE k='b10') <> 'saved' OR l.source <> 'usda' OR l.values_modified IS NOT TRUE
     OR l.food_id IS DISTINCT FROM (SELECT id FROM public.foods WHERE name='Rice (my version)' AND source='manual')
     OR md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f WHERE source <> 'manual')) <> (SELECT d FROM snap WHERE k='b10f')
  THEN RAISE EXCEPTION 'B10 %', (SELECT v FROM r WHERE k='b10'); END IF;
  RAISE NOTICE 'PASS B10 personal version saved as a separate manual food; provider definition and provenance intact; marked modified';
END $$;

-- B9 the reusable definition is written first; a later failure (here: the log update) must undo it.
--    Run as a plain top-level statement, exactly as the route's RPC call would be.
CREATE FUNCTION pg_temp.boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic log failure'; END $$;
CREATE TRIGGER zz_boom BEFORE UPDATE ON public.food_logs FOR EACH ROW EXECUTE FUNCTION pg_temp.boom();
INSERT INTO snap SELECT 'b9', pg_temp.digest();
\set ON_ERROR_STOP 0
SET ROLE service_role;
SELECT public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 3,
  '{"name":"Oats","date":"2026-12-03","meal":"breakfast","servings":5,"calories":750,"protein":25,"carbs":135,"fat":15,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","expected_revision":2,"default_calories":999,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
\set ON_ERROR_STOP 1
DROP TRIGGER zz_boom ON public.food_logs;
DO $$ BEGIN
  IF pg_temp.digest() <> (SELECT d FROM snap WHERE k='b9') THEN RAISE EXCEPTION 'B9 partial write'; END IF;
  RAISE NOTICE 'PASS B9 failure after the reusable write rolls back the whole edit';
END $$;
-- Control: the same call without the failure succeeds (so B9 really exercised a write).
SET ROLE service_role;
INSERT INTO r SELECT 'b9c', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 3,
  '{"name":"Oats","date":"2026-12-03","meal":"breakfast","servings":5,"calories":750,"protein":25,"carbs":135,"fat":15,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","expected_revision":2,"default_calories":999,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b9c') <> 'saved'
     OR (SELECT default_calories FROM public.foods WHERE name='Oats') <> 999 THEN RAISE EXCEPTION 'B9 control'; END IF;
  RAISE NOTICE 'PASS B9c control: the same edit commits both writes when nothing fails';
END $$;

-- Leave the edit-ready rows for the concurrency checks in run.sh; temp objects vanish with the session.
