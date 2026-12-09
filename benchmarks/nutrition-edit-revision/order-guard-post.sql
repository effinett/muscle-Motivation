\set ON_ERROR_STOP 1
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='food_logs' AND column_name='edit_revision')
     OR to_regprocedure('public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb,jsonb)') IS NULL
  THEN RAISE EXCEPTION 'R3 slice-1 recovery ran out of order'; END IF;
  RAISE NOTICE 'PASS R3 slice-1 rollback refuses while slice 2 is applied';
END $$;
