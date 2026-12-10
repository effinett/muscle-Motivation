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
             AND column_name NOT IN ('day','table_name','op','n'))
     OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nutrition_legacy_monitor_failures'
             AND column_name NOT IN ('day','error_code','n')) THEN RAISE EXCEPTION 'M1 extra columns'; END IF;
  RAISE NOTICE 'PASS M1 legacy writes counted (boundary writes not), no client access, one argument-free definer, no personal data';
END $$;

-- M2 a failing counter is never silent: the member's save still succeeds, the failure is recorded,
--    and the health view turns false. Before the fault the health view is all true.
SET ROLE service_role;
INSERT INTO rr SELECT 'h_before', row_to_json(h)::text FROM public.nutrition_legacy_monitor_health h;
RESET ROLE;
ALTER TABLE public.nutrition_legacy_write_counts ADD CONSTRAINT zz_fault CHECK (n < 0) NOT VALID;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :'A', 'role', 'authenticated')::text, true);
INSERT INTO public.food_logs (id, user_id, name, meal) VALUES ('77777777-0000-4000-8000-000000000002', :'A', 'Fault add', 'snack');
COMMIT;
ALTER TABLE public.nutrition_legacy_write_counts DROP CONSTRAINT zz_fault;
SET ROLE service_role;
INSERT INTO rr SELECT 'h_after', row_to_json(h)::text FROM public.nutrition_legacy_monitor_health h;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT v::jsonb FROM rr WHERE k='h_before') - 'last_failure_day'
       IS DISTINCT FROM '{"triggers_enabled":true,"counter_present":true,"no_failures":true}'::jsonb
  THEN RAISE EXCEPTION 'M2 health before %', (SELECT v FROM rr WHERE k='h_before'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.food_logs WHERE id = '77777777-0000-4000-8000-000000000002')
     OR (SELECT string_agg(error_code || ':' || n, ',') FROM public.nutrition_legacy_monitor_failures) IS DISTINCT FROM '23514:1'
     OR (SELECT v::jsonb->>'no_failures' FROM rr WHERE k='h_after') IS DISTINCT FROM 'false'
     OR has_table_privilege('authenticated', 'public.nutrition_legacy_monitor_health', 'SELECT')
     OR has_table_privilege('authenticated', 'public.nutrition_legacy_monitor_failures', 'SELECT')
  THEN RAISE EXCEPTION 'M2 % %', (SELECT v FROM rr WHERE k='h_after'),
         (SELECT string_agg(error_code || ':' || n, ',') FROM public.nutrition_legacy_monitor_failures); END IF;
  RAISE NOTICE 'PASS M2 counter failure: save succeeds, failure recorded and warned, health view false, no client access';
END $$;
DELETE FROM public.food_logs WHERE id = '77777777-0000-4000-8000-000000000002';
