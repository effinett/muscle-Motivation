-- PENDING DRAFT — rollback for nutrition_food_logs_edit_revision.sql. NOT APPROVED, NOT APPLIED.
-- Removes only the revision mechanism. No nutrition value is touched; legacy clients are unaffected.
-- Revision tokens held by new clients simply become unusable (their edit RPC must then be disabled).
BEGIN;
-- Order: roll back nutrition_write_boundary_v1 first; its function depends on this column.
DO $$ BEGIN
  IF to_regprocedure('public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb,jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'Roll back nutrition_write_boundary_v1 before this migration';
  END IF;
END $$;
DROP TRIGGER IF EXISTS food_logs_set_edit_revision ON public.food_logs;
DROP FUNCTION IF EXISTS public.food_logs_set_edit_revision();
ALTER TABLE public.food_logs DROP COLUMN IF EXISTS edit_revision;
COMMIT;
