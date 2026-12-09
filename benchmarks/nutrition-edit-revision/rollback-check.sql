-- After the recovery script: mechanism gone, table and policies otherwise intact.
\set ON_ERROR_STOP 1
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='food_logs' AND column_name='edit_revision')
  THEN RAISE EXCEPTION 'R1 column remains'; END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='food_logs_set_edit_revision') THEN RAISE EXCEPTION 'R1 trigger remains'; END IF;
  IF to_regprocedure('public.food_logs_set_edit_revision()') IS NOT NULL THEN RAISE EXCEPTION 'R1 function remains'; END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='food_logs') IS DISTINCT FROM 4 THEN RAISE EXCEPTION 'R1 policies changed'; END IF;
  RAISE NOTICE 'PASS R1 rollback removes only the revision mechanism';
END $$;
