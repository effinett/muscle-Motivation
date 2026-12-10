-- Assertions for supabase/pending/nutrition_food_logs_edit_revision.sql (synthetic, disposable DB only).
-- Each failed check raises, so psql ON_ERROR_STOP fails the run.
\set ON_ERROR_STOP 1
\set A 'a0000000-0000-4000-8000-00000000000a'
\set B 'b0000000-0000-4000-8000-00000000000b'

-- 1. Backfill: pre-existing rows get revision 1 and their other values are unchanged.
DO $$ BEGIN
  IF (SELECT count(*) FROM public.food_logs WHERE edit_revision IS DISTINCT FROM 1) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'T1 backfill revision'; END IF;
  IF (SELECT md5(string_agg(row_to_json(t)::text, '|' ORDER BY id)) FROM
       (SELECT id, user_id, food_id, name, date, meal, servings, calories, protein, carbs, fat, created_at, updated_at,
               brand, source, usda_fdc_id, serving_description, serving_amount, grams, fiber, sugar, raw_source_data,
               serving_unit, gtin_upc FROM public.food_logs) t) IS DISTINCT FROM (SELECT digest FROM pre_snapshot)
  THEN RAISE EXCEPTION 'T1 migration changed existing values'; END IF;
  IF (SELECT fiber FROM public.food_logs WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001') IS NOT NULL
  THEN RAISE EXCEPTION 'T1 NULL fiber not preserved'; END IF;
  RAISE NOTICE 'PASS T1 backfill and value preservation';
END $$;

-- 2. Function is not callable by client roles.
DO $$ BEGIN
  IF has_function_privilege('authenticated', 'public.food_logs_set_edit_revision()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.food_logs_set_edit_revision()', 'EXECUTE')
  THEN RAISE EXCEPTION 'T2 client EXECUTE on trigger function'; END IF;
  RAISE NOTICE 'PASS T2 no client EXECUTE';
END $$;

-- 3–6 run as authenticated user A, the way PostgREST does.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'A', 'role', 'authenticated')::text, true);
INSERT INTO public.food_logs (id, user_id, name, meal, edit_revision)
VALUES ('aaaaaaaa-0000-4000-8000-000000000003', :'A', 'New eggs', 'breakfast', 999);
DO $$ BEGIN
  IF (SELECT edit_revision FROM public.food_logs WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003') IS DISTINCT FROM 1
  THEN RAISE EXCEPTION 'T3 client-supplied revision accepted on insert'; END IF;
  RAISE NOTICE 'PASS T3 insert starts at 1';
END $$;
-- Legacy-style update (no revision), client-forged revisions, and a no-op update all advance by one.
UPDATE public.food_logs SET servings = 2 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003';
UPDATE public.food_logs SET edit_revision = 50 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003';
UPDATE public.food_logs SET edit_revision = 1 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003';
UPDATE public.food_logs SET name = name WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003';
DO $$ BEGIN
  IF (SELECT edit_revision FROM public.food_logs WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003') IS DISTINCT FROM 5
  THEN RAISE EXCEPTION 'T4 revision not 5 after four updates'; END IF;
  RAISE NOTICE 'PASS T4 every update advances; client values ignored';
END $$;
COMMIT;

-- 5. Another user and anon cannot advance (or see) A's rows; RLS unchanged.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'B', 'role', 'authenticated')::text, true);
UPDATE public.food_logs SET servings = 9 WHERE user_id = :'A';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.food_logs) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'T5 user B sees A rows'; END IF;
END $$;
COMMIT;
BEGIN;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
UPDATE public.food_logs SET servings = 9;
COMMIT;
DO $$ BEGIN
  IF (SELECT edit_revision FROM public.food_logs WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003') IS DISTINCT FROM 5
     OR (SELECT count(*) FROM public.food_logs WHERE servings = 9) IS DISTINCT FROM 0
  THEN RAISE EXCEPTION 'T5 foreign or anon update changed A rows'; END IF;
  RAISE NOTICE 'PASS T5 cross-user and anon updates change nothing';
END $$;

-- 6. Exhaustion fails safely and leaves the row unchanged.
ALTER TABLE public.food_logs DISABLE TRIGGER food_logs_set_edit_revision;
UPDATE public.food_logs SET edit_revision = 9223372036854775807 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000002';
ALTER TABLE public.food_logs ENABLE TRIGGER food_logs_set_edit_revision;
DO $$ BEGIN
  BEGIN
    UPDATE public.food_logs SET servings = 3 WHERE id = 'aaaaaaaa-0000-4000-8000-000000000002';
    RAISE EXCEPTION 'T6 exhausted revision accepted';
  EXCEPTION WHEN numeric_value_out_of_range THEN NULL;
  END;
  IF (SELECT servings FROM public.food_logs WHERE id = 'aaaaaaaa-0000-4000-8000-000000000002') IS DISTINCT FROM 2
  THEN RAISE EXCEPTION 'T6 row changed on exhaustion'; END IF;
  RAISE NOTICE 'PASS T6 exhaustion rejected without change';
END $$;

-- 7. Provenance is stored verbatim with the trigger present (covers the #186 T14 checks that its
--    "no user triggers" baseline assertion pre-empts once this migration is applied).
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'A', 'role', 'authenticated')::text, true);
INSERT INTO public.food_logs (id, user_id, name, meal, source, gtin_upc, calories, fiber, sugar)
VALUES ('aaaaaaaa-0000-4000-8000-000000000004', :'A', 'src-check', 'snack', 'off', '0000000000017', 1.25, NULL, 0);
DO $$ BEGIN
  IF (SELECT source || '|' || gtin_upc || '|' || calories::text || '|' || coalesce(fiber::text, 'null') || '|' || sugar::text
      FROM public.food_logs WHERE id = 'aaaaaaaa-0000-4000-8000-000000000004') IS DISTINCT FROM 'off|0000000000017|1.25|null|0'
  THEN RAISE EXCEPTION 'T7 trigger altered provenance or nutrient values'; END IF;
  RAISE NOTICE 'PASS T7 provenance, NULL and zero stored verbatim';
END $$;
COMMIT;

-- 8. Clean up synthetic rows so the existing nutrition suite starts from its usual empty state.
DELETE FROM public.food_logs WHERE user_id IN (:'A', :'B');
DELETE FROM auth.users WHERE id IN (:'A', :'B');
