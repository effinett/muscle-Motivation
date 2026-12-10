-- Synthetic rows that exist BEFORE the migration (no customer data). Runs as the harness superuser.
\set ON_ERROR_STOP 1
INSERT INTO auth.users (id) VALUES
  ('a0000000-0000-4000-8000-00000000000a'), ('b0000000-0000-4000-8000-00000000000b');
INSERT INTO public.food_logs (id, user_id, name, meal, servings, calories, protein, carbs, fat, grams, fiber, sugar, source)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pre oats', 'breakfast', 1.5, 225, 7.5, 40.5, 4.5, 60, NULL, 0, 'manual'),
       ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'Pre rice', 'lunch', 2, 412, 8.6, 90, 0.8, 316, 1.2, NULL, 'usda');
CREATE TEMP TABLE pre_snapshot AS
  SELECT md5(string_agg(row_to_json(t)::text, '|' ORDER BY id)) AS digest
  FROM (SELECT id, user_id, food_id, name, date, meal, servings, calories, protein, carbs, fat, created_at, updated_at,
               brand, source, usda_fdc_id, serving_description, serving_amount, grams, fiber, sugar, raw_source_data,
               serving_unit, gtin_upc FROM public.food_logs) t;
