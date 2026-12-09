-- After enforcement recovery: legacy writes work again and today's grants are restored exactly.
\set ON_ERROR_STOP 1
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
INSERT INTO public.food_logs (user_id, name, meal) VALUES ('a0000000-0000-4000-8000-00000000000a', 'Old app again', 'snack');
COMMIT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.food_logs WHERE name = 'Old app again')
     OR NOT has_table_privilege('authenticated', 'public.food_logs', 'TRUNCATE') OR NOT has_table_privilege('anon', 'public.foods', 'TRIGGER')
     OR to_regprocedure('public.nutrition_require_boundary()') IS NOT NULL THEN RAISE EXCEPTION 'F3 recovery'; END IF;
  IF (SELECT string_agg(relname || '=' || relacl::text, ';' ORDER BY relname) FROM pg_class
      WHERE oid IN ('public.food_logs'::regclass, 'public.foods'::regclass)) IS DISTINCT FROM (SELECT v FROM rr WHERE k='acl_before')
  THEN RAISE EXCEPTION 'F3 ACL differs after rollback'; END IF;
  RAISE NOTICE 'PASS F3 enforcement rollback restores legacy writes and today''s grants exactly';
END $$;
