\set ON_ERROR_STOP 1
DO $$ BEGIN
  IF to_regprocedure('public.nutrition_insert_log_v1(uuid,uuid,jsonb,jsonb,jsonb)') IS NULL
     OR to_regprocedure('public.nutrition_require_boundary()') IS NULL
  THEN RAISE EXCEPTION 'F5 boundary rolled back while enforcement was live'; END IF;
  RAISE NOTICE 'PASS F5 boundary rollback refuses while enforcement is applied';
END $$;
