-- After nutrition_write_boundary_v1_recovery.sql: slice 2 gone; slice 1 and policies intact.
\set ON_ERROR_STOP 1
DO $$ BEGIN
  IF to_regprocedure('public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb,jsonb)') IS NOT NULL
     OR to_regprocedure('public.foods_set_edit_revision()') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'foods_set_edit_revision')
     OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='foods' AND column_name='edit_revision')
     OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='food_logs' AND column_name='values_modified')
  THEN RAISE EXCEPTION 'R2 slice 2 remains'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'food_logs_set_edit_revision')
     OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename IN ('foods','food_logs')) IS DISTINCT FROM 8
  THEN RAISE EXCEPTION 'R2 removed more than slice 2'; END IF;
  RAISE NOTICE 'PASS R2 slice-2 rollback removes only slice 2';
END $$;
