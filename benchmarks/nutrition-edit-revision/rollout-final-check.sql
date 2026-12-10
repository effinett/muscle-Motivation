\set ON_ERROR_STOP 1
DO $$ BEGIN
  IF to_regclass('public.nutrition_legacy_write_counts') IS NOT NULL
     OR to_regclass('public.nutrition_legacy_monitor_failures') IS NOT NULL OR to_regclass('public.nutrition_legacy_monitor_health') IS NOT NULL
     OR to_regprocedure('public.nutrition_count_legacy_write()') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgname IN ('nutrition_count_legacy_write', 'nutrition_require_boundary'))
  THEN RAISE EXCEPTION 'F4 rollout objects remain'; END IF;
  RAISE NOTICE 'PASS F4 monitor rollback removes every rollout object';
END $$;
