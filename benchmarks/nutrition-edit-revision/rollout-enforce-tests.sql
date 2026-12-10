-- R3 enforcement: client-role inserts/updates refused with the refresh message; boundary, deletes and
-- referential actions pass; TRUNCATE/TRIGGER revoked.
\set ON_ERROR_STOP 1
\set A 'a0000000-0000-4000-8000-00000000000a'
INSERT INTO public.foods (id, user_id, name) VALUES ('77777777-0000-4000-8000-0000000000f1', :'A', 'F3 food');
UPDATE public.food_logs SET food_id = '77777777-0000-4000-8000-0000000000f1' WHERE id = '77777777-0000-4000-8000-000000000001';
DO $$ DECLARE msg text; hint text; n int := 0; BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
  SET LOCAL ROLE authenticated;
  BEGIN
    INSERT INTO public.food_logs (user_id, name, meal) VALUES ('a0000000-0000-4000-8000-00000000000a', 'Old app', 'snack');
  EXCEPTION WHEN raise_exception THEN GET STACKED DIAGNOSTICS msg = MESSAGE_TEXT, hint = PG_EXCEPTION_HINT; n := n + 1;
  END;
  IF msg IS DISTINCT FROM 'This version of the app is out of date. Refresh to save food changes.' OR hint IS DISTINCT FROM 'mm_refresh_required' THEN
    RAISE EXCEPTION 'F1 insert message % %', msg, hint; END IF;
  BEGIN
    UPDATE public.food_logs SET servings = 9 WHERE id = '77777777-0000-4000-8000-000000000001';
  EXCEPTION WHEN raise_exception THEN n := n + 1;
  END;
  BEGIN
    UPDATE public.foods SET default_calories = 1 WHERE id = '77777777-0000-4000-8000-0000000000f1';
  EXCEPTION WHEN raise_exception THEN n := n + 1;
  END;
  IF n IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'F1 only % of 3 client writes refused', n; END IF;
  -- Deletes stay direct; the FK action (SET NULL on linked logs) runs as the table owner and passes.
  DELETE FROM public.foods WHERE id = '77777777-0000-4000-8000-0000000000f1';
  RESET ROLE;
  IF (SELECT servings FROM public.food_logs WHERE id = '77777777-0000-4000-8000-000000000001') IS DISTINCT FROM 3
     OR (SELECT food_id FROM public.food_logs WHERE id = '77777777-0000-4000-8000-000000000001') IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.food_logs WHERE name = 'Old app') THEN RAISE EXCEPTION 'F1 state'; END IF;
  RAISE NOTICE 'PASS F1 client inserts/updates refused with the refresh message; deletes and FK actions still work';
END $$;
SET ROLE service_role;
-- Revision 5: the FK SET NULL from the food delete above advanced it (documented behaviour).
INSERT INTO rr SELECT 'f2', public.nutrition_apply_log_edit_v1(:'A', '77777777-0000-4000-8000-000000000001', 5,
  '{"name":"Legacy add","date":"2026-12-04","meal":"snack","servings":4,"calories":0,"protein":0,"carbs":0,"fat":0,"food_link":"keep"}', NULL)::text;
INSERT INTO rr SELECT 'f2b', public.nutrition_insert_log_v1(:'A', '77777777-0000-4000-8000-000000000002',
  '{"name":"New app add","date":"2026-12-04","meal":"snack","servings":1,"calories":10,"protein":0,"carbs":2,"fat":0}',
  '{"name":"New app add","mode":"same_name","expected_revision":null,"default_calories":10,"default_protein":0,"default_carbs":2,"default_fat":0}',
  '{"source":"manual"}')::text;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v::jsonb->>'status' FROM rr WHERE k='f2') IS DISTINCT FROM 'saved' OR (SELECT v::jsonb->>'status' FROM rr WHERE k='f2b') IS DISTINCT FROM 'saved'
  THEN RAISE EXCEPTION 'F2 %', (SELECT string_agg(k || '=' || v, ' ') FROM rr); END IF;
  IF has_table_privilege('authenticated', 'public.food_logs', 'TRUNCATE') OR has_table_privilege('anon', 'public.foods', 'TRIGGER')
     OR NOT has_table_privilege('authenticated', 'public.food_logs', 'DELETE') THEN RAISE EXCEPTION 'F2 privileges'; END IF;
  RAISE NOTICE 'PASS F2 boundary edits and inserts pass enforcement; client TRUNCATE/TRIGGER revoked, DELETE kept';
END $$;
