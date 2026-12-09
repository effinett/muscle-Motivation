-- PENDING DRAFT — rollback for nutrition_write_boundary_enforce.sql. NOT APPROVED, NOT APPLIED.
-- Restores today's state exactly, including the client TRUNCATE/TRIGGER grants that exist now.
BEGIN;
DROP TRIGGER IF EXISTS nutrition_require_boundary ON public.food_logs;
DROP TRIGGER IF EXISTS nutrition_require_boundary ON public.foods;
DROP FUNCTION IF EXISTS public.nutrition_require_boundary();
GRANT TRUNCATE, TRIGGER ON TABLE public.food_logs, public.foods TO anon, authenticated;
COMMIT;
