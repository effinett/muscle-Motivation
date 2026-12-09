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

-- Client roles cannot call any boundary function; service_role can.
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb,jsonb)',
    'public.nutrition_insert_log_v1(uuid,uuid,jsonb,jsonb,jsonb)', 'public.nutrition_reusable_food_v1(uuid,jsonb,jsonb,jsonb)',
    'public.nutrition_validate_log_v1(jsonb,text[])', 'public.nutrition_validate_source_v1(jsonb)',
    'public.nutrition_validate_food_v1(jsonb)', 'public.nutrition_number_ok(numeric)', 'public.nutrition_text_ok(jsonb,text,integer)'] LOOP
    IF has_function_privilege('authenticated', f, 'EXECUTE') OR has_function_privilege('anon', f, 'EXECUTE')
       OR NOT has_function_privilege('service_role', f, 'EXECUTE') THEN RAISE EXCEPTION 'B1 grants %', f; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE 'nutrition\_%' AND prosecdef) THEN RAISE EXCEPTION 'B1 definer function'; END IF;
  RAISE NOTICE 'PASS B1 only service_role may execute; no SECURITY DEFINER function';
END $$;

-- B2 saved: values written, supplemental absent = unchanged, explicit null = unknown, new reusable food linked.
SET ROLE service_role;
INSERT INTO r SELECT 'b2', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 1,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":2,"calories":300,"protein":10,"carbs":54,"fat":6,"grams":null,"sugar":0,"values_modified":true,"food_link":"reusable"}',
  '{"name":"Oats","mode":"same_name","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ DECLARE l record; BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b2') IS DISTINCT FROM 'saved' OR (SELECT v->>'revision' FROM r WHERE k='b2') IS DISTINCT FROM '2'
     OR (SELECT v->>'food_revision' FROM r WHERE k='b2') IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'B2 result %', (SELECT v FROM r WHERE k='b2'); END IF;
  SELECT * INTO l FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000001';
  IF l.servings IS DISTINCT FROM 2 OR l.calories IS DISTINCT FROM 300 OR l.date IS DISTINCT FROM '2026-12-02' OR l.grams IS NOT NULL OR l.fiber IS NOT NULL
     OR l.sugar IS DISTINCT FROM 0 OR l.edit_revision IS DISTINCT FROM 2 OR l.source IS DISTINCT FROM 'manual' OR l.values_modified IS NOT TRUE THEN RAISE EXCEPTION 'B2 log values'; END IF;
  IF l.food_id IS DISTINCT FROM (SELECT id FROM public.foods WHERE user_id=l.user_id AND name='Oats') THEN RAISE EXCEPTION 'B2 link'; END IF;
  RAISE NOTICE 'PASS B2 saved; absent key unchanged, null unknown, zero kept; reusable food created and linked';
END $$;

-- B3 stale log revision → conflict, nothing written anywhere.
INSERT INTO snap SELECT 'b3', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b3', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 1,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":450,"protein":15,"carbs":81,"fat":9,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","mode":"same_name","expected_revision":1,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b3') IS DISTINCT FROM '{"status":"conflict","kind":"log"}' OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='b3')
  THEN RAISE EXCEPTION 'B3'; END IF;
  RAISE NOTICE 'PASS B3 stale log revision: conflict, no write';
END $$;

-- B4 stale food revision (another edit changed the definition first) → conflict; the log is NOT updated.
UPDATE public.foods SET default_calories = 151 WHERE user_id = :'A' AND name = 'Oats';  -- food revision 1 -> 2
INSERT INTO snap SELECT 'b4', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b4', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 2,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":450,"protein":15,"carbs":81,"fat":9,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","mode":"same_name","expected_revision":1,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b4') IS DISTINCT FROM '{"status":"conflict","kind":"food"}' OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='b4')
  THEN RAISE EXCEPTION 'B4'; END IF;
  RAISE NOTICE 'PASS B4 stale food revision: conflict, log and food unchanged';
END $$;

-- B5 client expected no definition but one exists → conflict, no write.
INSERT INTO snap SELECT 'b5', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'b5', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 2,
  '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":450,"protein":15,"carbs":81,"fat":9,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","mode":"same_name","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='b5') IS DISTINCT FROM '{"status":"conflict","kind":"food"}' OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='b5')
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
  IF (SELECT v FROM r WHERE k='b6a') IS DISTINCT FROM '{"status":"not_found"}' OR (SELECT v FROM r WHERE k='b6b') IS DISTINCT FROM '{"status":"not_found"}'
     OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='b6') THEN RAISE EXCEPTION 'B6'; END IF;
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
               '{"name":" ","mode":"same_name","expected_revision":2,"default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1}'),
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
               '{"name":"Oats","mode":"same_name","expected_revision":9300000000000000000,"default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1}'),
 ('supp',      '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":3,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"keep"}', NULL),
 ('foodrev',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}',
               '{"name":"Oats","mode":"same_name","expected_revision":"2","default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1}'),
 ('foodkey',   '{"name":"Oats","date":"2026-12-02","meal":"breakfast","servings":1,"calories":1,"protein":1,"carbs":1,"fat":1,"food_link":"reusable"}',
               '{"name":"Oats","mode":"same_name","expected_revision":2,"default_calories":1,"default_protein":1,"default_carbs":1,"default_fat":1,"source":"usda"}')
) t(f, l, fd);
RESET ROLE;
DO $$ BEGIN
  IF (SELECT jsonb_object_agg(k, v->>'field' ORDER BY k) FROM r WHERE k LIKE 'b7\_%' AND v->>'status' = 'invalid_input') <>
     '{"b7_log":"log","b7_name":"name","b7_date":"date","b7_meal":"meal","b7_servings":"servings","b7_servings0":"servings",
       "b7_calories":"calories","b7_fiber":"fiber","b7_link":"food_link","b7_foodname":"food_name","b7_foodrev":"food_revision",
       "b7_foodkey":"food","b7_modified":"values_modified","b7_tabname":"name","b7_longname":"name","b7_hugecal":"calories",
       "b7_tinyserv":"servings","b7_bigserv":"servings","b7_precision":"calories","b7_farfuture":"date","b7_nullfood":"food",
       "b7_revover":"food_revision","b7_supp":"supplemental"}'::jsonb
     OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='b7') THEN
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
  '{"name":"Rice","mode":"save_as","expected_revision":1,"default_calories":333,"default_protein":3,"default_carbs":30,"default_fat":0.3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b8') IS DISTINCT FROM 'saved' OR (SELECT v FROM r WHERE k='b8u') IS DISTINCT FROM '{"status":"name_reserved"}'
     OR (SELECT edit_revision FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS DISTINCT FROM 2
     OR (SELECT servings FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS DISTINCT FROM 2
     OR md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f)) IS DISTINCT FROM (SELECT d FROM snap WHERE k='b8f')
     OR (SELECT food_id FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS NOT NULL
     OR (SELECT sugar FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS NOT NULL
     OR (SELECT source FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002') IS DISTINCT FROM 'usda'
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
  '{"name":"Toast","mode":"same_name","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b11') IS DISTINCT FROM 'saved'
     OR (SELECT row_to_json(f)::text FROM public.foods f WHERE id='eeeeeeee-0000-4000-8000-0000000000b1') IS DISTINCT FROM (SELECT d FROM snap WHERE k='b11')
     OR (SELECT count(*) FROM public.foods WHERE name='Toast' AND user_id='a0000000-0000-4000-8000-00000000000a') IS DISTINCT FROM 1
  THEN RAISE EXCEPTION 'B11 %', (SELECT v FROM r WHERE k='b11'); END IF;
  RAISE NOTICE 'PASS B11 another member''s same-named food is ignored; a separate one is created for this member';
END $$;

-- B10 save a personal version as a separate manual food; the provider definition is untouched.
INSERT INTO snap SELECT 'b10f', md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f WHERE source IS DISTINCT FROM 'manual'));
SET ROLE service_role;
INSERT INTO r SELECT 'b10', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000002', 2,
  '{"name":"Rice (my version)","date":"2026-12-01","meal":"lunch","servings":2,"calories":360,"protein":8,"carbs":80,"fat":0.8,"values_modified":true,"food_link":"reusable"}',
  '{"name":"Rice (my version)","mode":"save_as","expected_revision":null,"default_calories":180,"default_protein":4,"default_carbs":40,"default_fat":0.4}');
RESET ROLE;
DO $$ DECLARE l record; BEGIN
  SELECT * INTO l FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000002';
  IF (SELECT v->>'status' FROM r WHERE k='b10') IS DISTINCT FROM 'saved' OR l.source IS DISTINCT FROM 'usda' OR l.values_modified IS NOT TRUE
     OR l.food_id IS DISTINCT FROM (SELECT id FROM public.foods WHERE name='Rice (my version)' AND source='manual')
     OR md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f WHERE source IS DISTINCT FROM 'manual')) IS DISTINCT FROM (SELECT d FROM snap WHERE k='b10f')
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
  '{"name":"Oats","mode":"same_name","expected_revision":2,"default_calories":999,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
\set ON_ERROR_STOP 1
DROP TRIGGER zz_boom ON public.food_logs;
DO $$ BEGIN
  IF pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='b9') THEN RAISE EXCEPTION 'B9 partial write'; END IF;
  RAISE NOTICE 'PASS B9 failure after the reusable write rolls back the whole edit';
END $$;
-- Control: the same call without the failure succeeds (so B9 really exercised a write).
SET ROLE service_role;
INSERT INTO r SELECT 'b9c', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 3,
  '{"name":"Oats","date":"2026-12-03","meal":"breakfast","servings":5,"calories":750,"protein":25,"carbs":135,"fat":15,"sugar":0,"food_link":"reusable"}',
  '{"name":"Oats","mode":"same_name","expected_revision":2,"default_calories":999,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b9c') IS DISTINCT FROM 'saved'
     OR (SELECT default_calories FROM public.foods WHERE name='Oats') IS DISTINCT FROM 999 THEN RAISE EXCEPTION 'B9 control'; END IF;
  RAISE NOTICE 'PASS B9c control: the same edit commits both writes when nothing fails';
END $$;

-- B12 implicit same-name reuse of a provider-owned name: saved, provider food untouched, link unchanged.
INSERT INTO snap SELECT 'b12', md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f));
SET ROLE service_role;
INSERT INTO r SELECT 'b12', public.nutrition_apply_log_edit_v1(:'A', 'dddddddd-0000-4000-8000-000000000001', 4,
  '{"name":"Rice","date":"2026-12-03","meal":"breakfast","servings":5,"calories":750,"protein":25,"carbs":135,"fat":15,"food_link":"reusable"}',
  '{"name":"Rice","mode":"same_name","expected_revision":null,"default_calories":150,"default_protein":5,"default_carbs":27,"default_fat":3}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='b12') IS DISTINCT FROM 'saved' OR (SELECT v->>'food_status' FROM r WHERE k='b12') IS DISTINCT FROM 'skipped'
     OR md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f)) IS DISTINCT FROM (SELECT d FROM snap WHERE k='b12')
     OR (SELECT food_id FROM public.food_logs WHERE id='dddddddd-0000-4000-8000-000000000001')
        IS DISTINCT FROM (SELECT id FROM public.foods WHERE name='Oats')
  THEN RAISE EXCEPTION 'B12 %', (SELECT v FROM r WHERE k='b12'); END IF;
  RAISE NOTICE 'PASS B12 implicit reuse of a database food name saves the log, leaves that food and the link alone';
END $$;

-- N1 manual insert creates and links a personal food; N2 a retry with the same id is already_saved.
SET ROLE service_role;
INSERT INTO r SELECT 'n1', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000001',
  '{"name":"Protein shake","date":"2026-12-04","meal":"snack","servings":1,"calories":160,"protein":30,"carbs":4,"fat":3}',
  '{"name":"Protein shake","mode":"same_name","expected_revision":null,"default_calories":160,"default_protein":30,"default_carbs":4,"default_fat":3}',
  '{"source":"manual"}');
RESET ROLE;
INSERT INTO snap SELECT 'n2', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'n2', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000001',
  '{"name":"Protein shake","date":"2026-12-04","meal":"snack","servings":1,"calories":160,"protein":30,"carbs":4,"fat":3}',
  '{"name":"Protein shake","mode":"same_name","expected_revision":null,"default_calories":160,"default_protein":30,"default_carbs":4,"default_fat":3}',
  '{"source":"manual"}');
RESET ROLE;
DO $$ DECLARE l record; BEGIN
  SELECT * INTO l FROM public.food_logs WHERE id='99999999-0000-4000-8000-000000000001';
  IF (SELECT v->>'status' FROM r WHERE k='n1') IS DISTINCT FROM 'saved' OR l.source IS DISTINCT FROM 'manual' OR l.values_modified IS NOT NULL
     OR l.edit_revision IS DISTINCT FROM 1 OR l.food_id IS DISTINCT FROM (SELECT id FROM public.foods WHERE name='Protein shake' AND source='manual')
  THEN RAISE EXCEPTION 'N1 %', (SELECT v FROM r WHERE k='n1'); END IF;
  IF (SELECT v FROM r WHERE k='n2') IS DISTINCT FROM '{"id":"99999999-0000-4000-8000-000000000001","status":"already_saved","revision":"1"}'
     OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='n2') THEN RAISE EXCEPTION 'N2 %', (SELECT v FROM r WHERE k='n2'); END IF;
  RAISE NOTICE 'PASS N1 manual insert links a personal food; N2 retry with the same id is already_saved, no write';
END $$;

-- N3 USDA insert creates the member's USDA definition from provider values; a second pick of the same
--    FDC id refreshes that definition (never a duplicate) and links to it.
SET ROLE service_role;
INSERT INTO r SELECT 'n3a', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000003',
  '{"name":"Banana, raw","date":"2026-12-04","meal":"snack","servings":2,"calories":210,"protein":2.6,"carbs":54,"fat":0.8,"grams":236,"fiber":6.2,"sugar":null}',
  NULL, '{"source":"usda","usda_fdc_id":"173944","brand":null,"serving_description":"1 medium","raw":{"fdcId":173944}}');
INSERT INTO r SELECT 'n3b', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000004',
  '{"name":"Banana, raw","date":"2026-12-05","meal":"snack","servings":1,"calories":105,"protein":1.3,"carbs":27,"fat":0.4,"grams":118,"fiber":3.1,"sugar":null}',
  NULL, '{"source":"usda","usda_fdc_id":"173944","serving_description":"1 medium"}');
RESET ROLE;
DO $$ DECLARE f record; BEGIN
  SELECT count(*) AS n, min(default_calories) AS c, max(edit_revision) AS rev FROM public.foods
  WHERE user_id='a0000000-0000-4000-8000-00000000000a' AND source='usda' AND usda_fdc_id='173944' INTO f;
  IF (SELECT v->>'status' FROM r WHERE k='n3a') IS DISTINCT FROM 'saved' OR (SELECT v->>'status' FROM r WHERE k='n3b') IS DISTINCT FROM 'saved'
     OR f.n IS DISTINCT FROM 1 OR f.c IS DISTINCT FROM 105 OR f.rev IS DISTINCT FROM 2
     OR (SELECT count(DISTINCT food_id) FROM public.food_logs WHERE id IN ('99999999-0000-4000-8000-000000000003','99999999-0000-4000-8000-000000000004')) IS DISTINCT FROM 1
     OR (SELECT values_modified FROM public.food_logs WHERE id='99999999-0000-4000-8000-000000000003') IS DISTINCT FROM false
     OR (SELECT sugar FROM public.food_logs WHERE id='99999999-0000-4000-8000-000000000003') IS NOT NULL
  THEN RAISE EXCEPTION 'N3 % %', (SELECT v FROM r WHERE k='n3a'), f; END IF;
  RAISE NOTICE 'PASS N3 USDA pick: one provider definition per FDC id, refreshed not duplicated; values_modified=false; unknown sugar NULL';
END $$;

-- N4 Open Food Facts insert never creates a name-only definition.
SET ROLE service_role;
INSERT INTO r SELECT 'n4', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000005',
  '{"name":"Granola bar","date":"2026-12-04","meal":"snack","servings":1,"calories":190,"protein":4,"carbs":29,"fat":7,"grams":42,"fiber":2,"sugar":12}',
  NULL, '{"source":"off","gtin_upc":"00731234500015"}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='n4') IS DISTINCT FROM 'saved' OR (SELECT v->>'food_status' FROM r WHERE k='n4') IS DISTINCT FROM 'skipped'
     OR (SELECT food_id FROM public.food_logs WHERE id='99999999-0000-4000-8000-000000000005') IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.foods WHERE name='Granola bar')
  THEN RAISE EXCEPTION 'N4 %', (SELECT v FROM r WHERE k='n4'); END IF;
  RAISE NOTICE 'PASS N4 community insert: no definition created, unlinked';
END $$;

-- N5 manual insert under a database food's name: saved, unlinked, database food untouched.
INSERT INTO snap SELECT 'n5', md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f));
SET ROLE service_role;
INSERT INTO r SELECT 'n5', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000006',
  '{"name":"Rice","date":"2026-12-04","meal":"dinner","servings":1,"calories":220,"protein":4,"carbs":48,"fat":1}',
  '{"name":"Rice","mode":"same_name","expected_revision":null,"default_calories":220,"default_protein":4,"default_carbs":48,"default_fat":1}',
  '{"source":"manual"}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='n5') IS DISTINCT FROM 'saved' OR (SELECT food_id FROM public.food_logs WHERE id='99999999-0000-4000-8000-000000000006') IS NOT NULL
     OR md5((SELECT string_agg(row_to_json(f)::text, '|' ORDER BY id) FROM public.foods f)) IS DISTINCT FROM (SELECT d FROM snap WHERE k='n5')
  THEN RAISE EXCEPTION 'N5 %', (SELECT v FROM r WHERE k='n5'); END IF;
  RAISE NOTICE 'PASS N5 manual entry named like a database food is logged; the database food is untouched';
END $$;

-- N6 invalid inserts → invalid_input with the exact field and no write.
INSERT INTO snap SELECT 'n6', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'n6_' || t.f, public.nutrition_insert_log_v1(:'A', t.id::uuid, t.l::jsonb, t.fd::jsonb, t.src::jsonb)
FROM (VALUES
 ('nosupp', '99999999-0000-4000-8000-0000000000a1', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0}', NULL, '{"source":"usda","usda_fdc_id":"1"}'),
 ('nofood', '99999999-0000-4000-8000-0000000000a2', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0}', NULL, '{"source":"manual"}'),
 ('offgtin','99999999-0000-4000-8000-0000000000a3', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0}', NULL, '{"source":"off"}'),
 ('usdaid', '99999999-0000-4000-8000-0000000000a4', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0}', NULL, '{"source":"usda","usda_fdc_id":"12; drop"}'),
 ('manextra','99999999-0000-4000-8000-0000000000a5', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0}',
   '{"name":"x","mode":"same_name","expected_revision":null,"default_calories":1,"default_protein":0,"default_carbs":0,"default_fat":0}', '{"source":"manual","usda_fdc_id":"1"}'),
 ('rawarr', '99999999-0000-4000-8000-0000000000a6', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0}', NULL, '{"source":"usda","usda_fdc_id":"1","raw":[1]}'),
 ('rawbig', '99999999-0000-4000-8000-0000000000a7', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0}', NULL,
   '{"source":"usda","usda_fdc_id":"1","raw":{"pad":"' || repeat(md5('x'), 2000) || '"}}'),
 ('provsame','99999999-0000-4000-8000-0000000000a8', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0}',
   '{"name":"x","mode":"same_name","expected_revision":null,"default_calories":1,"default_protein":0,"default_carbs":0,"default_fat":0}', '{"source":"usda","usda_fdc_id":"1"}'),
 ('servamt','99999999-0000-4000-8000-0000000000aa', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0}', NULL, '{"source":"usda","usda_fdc_id":"1","serving_amount":0}'),
 ('provmod','99999999-0000-4000-8000-0000000000ab', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":999,"protein":0,"carbs":0,"fat":0,"grams":1,"fiber":0,"sugar":0,"values_modified":true}', NULL, '{"source":"usda","usda_fdc_id":"111"}'),
 ('manmod','99999999-0000-4000-8000-0000000000ac', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"values_modified":false}',
   '{"name":"x","mode":"same_name","expected_revision":null,"default_calories":1,"default_protein":0,"default_carbs":0,"default_fat":0}', '{"source":"manual"}'),
 ('logkey', '99999999-0000-4000-8000-0000000000a9', '{"name":"x","date":"2026-12-04","meal":"snack","servings":1,"calories":1,"protein":0,"carbs":0,"fat":0,"food_link":"keep"}', NULL, '{"source":"manual"}')
) t(f, id, l, fd, src);
RESET ROLE;
DO $$ BEGIN
  IF (SELECT jsonb_object_agg(k, v->>'field' ORDER BY k) FROM r WHERE k LIKE 'n6\_%' AND v->>'status' = 'invalid_input') <>
     '{"n6_nosupp":"supplemental","n6_nofood":"food","n6_offgtin":"source","n6_usdaid":"source","n6_manextra":"source",
       "n6_rawarr":"source","n6_rawbig":"source","n6_provsame":"food_mode","n6_logkey":"log",
       "n6_servamt":"source","n6_provmod":"values_modified","n6_manmod":"values_modified"}'::jsonb
     OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='n6')
  THEN RAISE EXCEPTION 'N6 %', (SELECT jsonb_object_agg(k, v) FROM r WHERE k LIKE 'n6\_%'); END IF;
  RAISE NOTICE 'PASS N6 12 invalid inserts rejected with the exact field, no write';
END $$;

-- N7 reusing another member's log id: invalid_input (nothing revealed), their row untouched, no write.
INSERT INTO snap SELECT 'n7', pg_temp.digest();
SET ROLE service_role;
INSERT INTO r SELECT 'n7', public.nutrition_insert_log_v1(:'A', 'dddddddd-0000-4000-8000-000000000003',
  '{"name":"Shake","date":"2026-12-04","meal":"snack","servings":1,"calories":160,"protein":30,"carbs":4,"fat":3}',
  '{"name":"Shake N7","mode":"same_name","expected_revision":null,"default_calories":160,"default_protein":30,"default_carbs":4,"default_fat":3}',
  '{"source":"manual"}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v FROM r WHERE k='n7') IS DISTINCT FROM '{"field":"log_id","status":"invalid_input"}'::jsonb
     OR pg_temp.digest() IS DISTINCT FROM (SELECT d FROM snap WHERE k='n7') THEN RAISE EXCEPTION 'N7 %', (SELECT v FROM r WHERE k='n7'); END IF;
  RAISE NOTICE 'PASS N7 another member''s id: invalid_input, their row untouched, no write, no retry loop';
END $$;

-- N8 a USDA pick whose name matches another of the member's foods refreshes the provider definition
--    without renaming it (no unique-name collision, no error).
SET ROLE service_role;
INSERT INTO r SELECT 'n8', public.nutrition_insert_log_v1(:'A', '99999999-0000-4000-8000-000000000008',
  '{"name":"Rice","date":"2026-12-06","meal":"snack","servings":1,"calories":105,"protein":1.3,"carbs":27,"fat":0.4,"grams":118,"fiber":3.1,"sugar":null}',
  NULL, '{"source":"usda","usda_fdc_id":"173944"}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='n8') IS DISTINCT FROM 'saved'
     OR (SELECT name FROM public.foods WHERE user_id='a0000000-0000-4000-8000-00000000000a' AND source='usda' AND usda_fdc_id='173944')
        IS DISTINCT FROM 'Banana, raw'
  THEN RAISE EXCEPTION 'N8 %', (SELECT v FROM r WHERE k='n8'); END IF;
  RAISE NOTICE 'PASS N8 provider refresh never renames the definition; no name collision';
END $$;

-- E1 source replacement: a manual log replaced by a USDA pick gets provider provenance, values_modified=false,
--    and the USDA definition link; E2 replacement by an OFF pick is unlinked; E3 replacement needs all totals.
SET ROLE service_role;
INSERT INTO r SELECT 'e1', public.nutrition_apply_log_edit_v1(:'A', '99999999-0000-4000-8000-000000000001', 1,
  '{"name":"Banana, raw","date":"2026-12-04","meal":"snack","servings":1,"calories":105,"protein":1.3,"carbs":27,"fat":0.4,"grams":118,"fiber":3.1,"sugar":null,"food_link":"keep"}',
  NULL, '{"source":"usda","usda_fdc_id":"173944","serving_description":"1 medium"}');
INSERT INTO r SELECT 'e2', public.nutrition_apply_log_edit_v1(:'A', '99999999-0000-4000-8000-000000000001', 2,
  '{"name":"Granola bar","date":"2026-12-04","meal":"snack","servings":1,"calories":190,"protein":4,"carbs":29,"fat":7,"grams":42,"fiber":2,"sugar":12,"food_link":"keep"}',
  NULL, '{"source":"off","gtin_upc":"00731234500015"}');
INSERT INTO r SELECT 'e4', public.nutrition_apply_log_edit_v1(:'A', '99999999-0000-4000-8000-000000000001', 3,
  '{"name":"Granola bar","date":"2026-12-04","meal":"snack","servings":1,"calories":999,"protein":4,"carbs":29,"fat":7,"grams":42,"fiber":2,"sugar":12,"values_modified":true,"food_link":"keep"}',
  NULL, '{"source":"usda","usda_fdc_id":"173944"}');
INSERT INTO r SELECT 'e3', public.nutrition_apply_log_edit_v1(:'A', '99999999-0000-4000-8000-000000000001', 3,
  '{"name":"Granola bar","date":"2026-12-04","meal":"snack","servings":1,"calories":190,"protein":4,"carbs":29,"fat":7,"food_link":"keep"}',
  NULL, '{"source":"usda","usda_fdc_id":"173944"}');
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v->>'status' FROM r WHERE k='e1') IS DISTINCT FROM 'saved' OR (SELECT v->>'status' FROM r WHERE k='e2') IS DISTINCT FROM 'saved'
     OR (SELECT v FROM r WHERE k='e3') IS DISTINCT FROM '{"field":"supplemental","status":"invalid_input"}'
     OR (SELECT v FROM r WHERE k='e4') IS DISTINCT FROM '{"field":"values_modified","status":"invalid_input"}'
     OR (SELECT source || '|' || gtin_upc || '|' || coalesce(usda_fdc_id,'-') || '|' || coalesce(food_id::text,'none') || '|' || values_modified::text
         FROM public.food_logs WHERE id='99999999-0000-4000-8000-000000000001') IS DISTINCT FROM 'off|00731234500015|-|none|false'
  THEN RAISE EXCEPTION 'E1-3 % % %', (SELECT v FROM r WHERE k='e1'), (SELECT v FROM r WHERE k='e2'), (SELECT v FROM r WHERE k='e3'); END IF;
  RAISE NOTICE 'PASS E1 replacement by a USDA pick; E2 by a community pick (unlinked, provenance replaced); E3 totals required; E4 personal values never stored under a provider source';
END $$;

-- Leave the edit-ready rows for the concurrency checks in run.sh; temp objects vanish with the session.
