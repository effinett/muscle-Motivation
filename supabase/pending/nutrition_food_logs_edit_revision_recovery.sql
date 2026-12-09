-- PENDING DRAFT — rollback for nutrition_food_logs_edit_revision.sql. NOT APPROVED, NOT APPLIED.
-- Removes only the revision mechanism. No nutrition value is touched; legacy clients are unaffected.
-- Revision tokens held by new clients simply become unusable (their edit RPC must then be disabled).
BEGIN;
DROP TRIGGER IF EXISTS food_logs_set_edit_revision ON public.food_logs;
DROP FUNCTION IF EXISTS public.food_logs_set_edit_revision();
ALTER TABLE public.food_logs DROP COLUMN IF EXISTS edit_revision;
COMMIT;
