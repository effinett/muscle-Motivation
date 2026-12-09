-- R2 monitor: counts direct client writes only; never blocks; no client access; narrow definer.
\set ON_ERROR_STOP 1
\set A 'a0000000-0000-4000-8000-00000000000a'
CREATE TEMP TABLE rr (k text PRIMARY KEY, v text);
GRANT ALL ON rr TO authenticated, service_role;
-- Full ACLs of both tables before R3, compared exactly after the R3 rollback (F3).
INSERT INTO rr SELECT 'acl_before', string_agg(relname || '=' || relacl::text, ';' ORDER BY relname)
FROM pg_class WHERE oid IN ('public.food_logs'::regclass, 'public.foods'::regclass);
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'A', 'role', 'authenticated')::text, true);
INSERT INTO public.food_logs (id, user_id, name, meal) VALUES ('77777777-0000-4000-8000-000000000001', :'A', 'Legacy add', 'snack');
UPDATE public.food_logs SET servings = 2 WHERE id = '77777777-0000-4000-8000-000000000001';
COMMIT;
SET ROLE service_role;
INSERT INTO rr SELECT 'm1', public.nutrition_apply_log_edit_v1(:'A', '77777777-0000-4000-8000-000000000001', 2,
  '{"name":"Legacy add","date":"2026-12-04","meal":"snack","servings":3,"calories":0,"protein":0,"carbs":0,"fat":0,"food_link":"keep"}', NULL)::text;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v::jsonb->>'status' FROM rr WHERE k='m1') IS DISTINCT FROM 'saved' THEN RAISE EXCEPTION 'M1 boundary edit %', (SELECT v FROM rr WHERE k='m1'); END IF;
  IF (SELECT string_agg(table_name || ':' || op || ':' || n, ',' ORDER BY table_name, op) FROM public.nutrition_legacy_write_counts)
     IS DISTINCT FROM 'food_logs:INSERT:1,food_logs:UPDATE:1' THEN
    RAISE EXCEPTION 'M1 counts %', (SELECT string_agg(table_name || ':' || op || ':' || n, ',') FROM public.nutrition_legacy_write_counts);
  END IF;
  IF has_table_privilege('authenticated', 'public.nutrition_legacy_write_counts', 'SELECT')
     OR has_table_privilege('anon', 'public.nutrition_legacy_write_counts', 'SELECT') THEN RAISE EXCEPTION 'M1 client access'; END IF;
  IF (SELECT count(*) FROM pg_proc WHERE proname LIKE 'nutrition\_%' AND prosecdef) IS DISTINCT FROM 1
     OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'nutrition_count_legacy_write' AND prosecdef AND pronargs = 0
                    AND proconfig @> ARRAY['search_path=""']) THEN RAISE EXCEPTION 'M1 definer scope'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nutrition_legacy_write_counts'
             AND column_name NOT IN ('day','table_name','op','n')) THEN RAISE EXCEPTION 'M1 extra columns'; END IF;
  RAISE NOTICE 'PASS M1 legacy writes counted (boundary writes not), no client access, one argument-free definer, no personal data';
END $$;
