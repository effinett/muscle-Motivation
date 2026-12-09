-- PENDING DRAFT — rollback for nutrition_write_boundary_v1.sql. NOT APPROVED, NOT APPLIED.
-- Disable the route/flag first. Removes only this slice; no nutrition value is touched.
BEGIN;
DROP FUNCTION IF EXISTS public.nutrition_insert_log_v1(uuid, uuid, jsonb, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.nutrition_apply_log_edit_v1(uuid, uuid, bigint, jsonb, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.nutrition_reusable_food_v1(uuid, jsonb, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.nutrition_validate_food_v1(jsonb);
DROP FUNCTION IF EXISTS public.nutrition_validate_source_v1(jsonb);
DROP FUNCTION IF EXISTS public.nutrition_validate_log_v1(jsonb, text[]);
DROP FUNCTION IF EXISTS public.nutrition_text_ok(jsonb, text, int);
DROP FUNCTION IF EXISTS public.nutrition_number_ok(numeric);
DROP TRIGGER IF EXISTS foods_set_edit_revision ON public.foods;
DROP FUNCTION IF EXISTS public.foods_set_edit_revision();
ALTER TABLE public.foods DROP COLUMN IF EXISTS edit_revision;
ALTER TABLE public.food_logs DROP COLUMN IF EXISTS values_modified;
COMMIT;
