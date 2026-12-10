-- PENDING DRAFT — rollback for nutrition_legacy_write_monitor.sql. NOT APPROVED, NOT APPLIED.
BEGIN;
DROP VIEW IF EXISTS public.nutrition_legacy_monitor_health;
DROP TRIGGER IF EXISTS nutrition_count_legacy_write ON public.food_logs;
DROP TRIGGER IF EXISTS nutrition_count_legacy_write ON public.foods;
DROP FUNCTION IF EXISTS public.nutrition_count_legacy_write();
DROP TABLE IF EXISTS public.nutrition_legacy_write_counts;
DROP TABLE IF EXISTS public.nutrition_legacy_monitor_failures;
COMMIT;
