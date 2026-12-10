-- PENDING DRAFT — NOT APPROVED, NOT APPLIED. Disposable/synthetic testing only.
-- Slice 2 of docs/nutrition-write-boundary-design.md (owner directions 2026-12-09). Requires
-- nutrition_food_logs_edit_revision.sql first. Adds:
--   * foods.edit_revision (same server-maintained rule as food_logs);
--   * public.nutrition_apply_log_edit_v1: the atomic, version-aware edit used ONLY by the trusted
--     server route (service_role). SECURITY INVOKER: it runs with service_role's own privileges, so
--     a future ACL mistake granting EXECUTE to client roles would still leave them bound by RLS. It never derives nutrition values: the route computes them with
--     the shared JS core and quarantine rules; this function locks, compares revisions and writes.
-- Also adds food_logs.values_modified (NULL = unknown/history, never reinterpreted; false = provider
-- values as picked; true = personally modified), set only by the route, so every surface can tell
-- original provider nutrition from personal values. Provider definitions are never changed by a
-- log edit (owner decision 2026-12-09); a personal version is saved as a separate manual food.
-- Covers edits (including source replacement) and new entries (idempotent on the client-supplied id).
-- Not conflict-safe against legacy direct writes until the separate enforcement step (rollout R3).
BEGIN;

ALTER TABLE public.food_logs ADD COLUMN values_modified boolean;

ALTER TABLE public.foods
  ADD COLUMN edit_revision bigint NOT NULL DEFAULT 1
  CONSTRAINT foods_edit_revision_positive CHECK (edit_revision > 0);

CREATE FUNCTION public.foods_set_edit_revision()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.edit_revision := 1;
  ELSE
    IF OLD.edit_revision >= 9223372036854775807 THEN
      RAISE EXCEPTION 'foods.edit_revision exhausted' USING ERRCODE = '22003';
    END IF;
    NEW.edit_revision := OLD.edit_revision + 1;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.foods_set_edit_revision() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER foods_set_edit_revision
  BEFORE INSERT OR UPDATE ON public.foods
  FOR EACH ROW EXECUTE FUNCTION public.foods_set_edit_revision();

-- Technical safety ceilings (owner-approved 2026-12-09). NOT nutritional validity: plausibility and
-- food-integrity rules are applied by the route with the shared modules before calling these.
-- Finite, non-negative, at most 1,000,000 and at most 6 decimal places.
CREATE FUNCTION public.nutrition_number_ok(v numeric)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT v >= 0 AND v <= 1000000 AND v = round(v, 6) $$;

-- Optional bounded text: absent/JSON null, or a string of 1..max chars.
CREATE FUNCTION public.nutrition_text_ok(p jsonb, k text, max_len int)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT NOT p ? k OR jsonb_typeof(p->k) = 'null'
         OR (jsonb_typeof(p->k) = 'string' AND length(p->>k) BETWEEN 1 AND max_len) $$;

-- Validates a log payload. Returns NULL when valid, else the offending field.
--   required: name, date, meal, servings, calories, protein, carbs, fat
--   optional: grams, fiber, sugar (absent = unchanged, JSON null = unknown), values_modified (boolean)
--   p_extra: additional allowed keys (e.g. food_link for edits)
CREATE FUNCTION public.nutrition_validate_log_v1(p_log jsonb, p_extra text[])
RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE k text;
BEGIN
  IF p_log IS NULL OR jsonb_typeof(p_log) <> 'object' THEN RETURN 'request'; END IF;
  FOR k IN SELECT jsonb_object_keys(p_log) LOOP
    IF k NOT IN ('name','date','meal','servings','calories','protein','carbs','fat','grams','fiber','sugar','values_modified')
       AND NOT k = ANY (coalesce(p_extra, '{}')) THEN
      RETURN 'log';
    END IF;
  END LOOP;
  IF jsonb_typeof(p_log->'name') IS DISTINCT FROM 'string' OR (p_log->>'name') !~ '[^[:space:]]'
     OR length(p_log->>'name') > 200 THEN RETURN 'name'; END IF;
  IF jsonb_typeof(p_log->'date') IS DISTINCT FROM 'string' OR (p_log->>'date') !~ '^\d{4}-\d{2}-\d{2}$' THEN RETURN 'date'; END IF;
  BEGIN
    IF (p_log->>'date')::date NOT BETWEEN date '2000-01-01' AND current_date + 366 THEN RETURN 'date'; END IF;
  EXCEPTION WHEN others THEN RETURN 'date';
  END;
  IF jsonb_typeof(p_log->'meal') IS DISTINCT FROM 'string'
     OR (p_log->>'meal') NOT IN ('breakfast','lunch','dinner','snack') THEN RETURN 'meal'; END IF;
  IF (CASE WHEN jsonb_typeof(p_log->'servings') = 'number'
          THEN NOT public.nutrition_number_ok((p_log->>'servings')::numeric) OR (p_log->>'servings')::numeric <= 0
               OR (p_log->>'servings')::numeric > 10000
          ELSE true END) THEN RETURN 'servings'; END IF;
  FOREACH k IN ARRAY ARRAY['calories','protein','carbs','fat'] LOOP
    IF (CASE WHEN jsonb_typeof(p_log->k) = 'number' THEN NOT public.nutrition_number_ok((p_log->>k)::numeric) ELSE true END) THEN
      RETURN k;
    END IF;
  END LOOP;
  FOREACH k IN ARRAY ARRAY['grams','fiber','sugar'] LOOP
    IF p_log ? k AND (CASE jsonb_typeof(p_log->k)
                        WHEN 'null' THEN false
                        WHEN 'number' THEN NOT public.nutrition_number_ok((p_log->>k)::numeric)
                        ELSE true END) THEN RETURN k; END IF;
  END LOOP;
  IF p_log ? 'values_modified' AND jsonb_typeof(p_log->'values_modified') <> 'boolean' THEN RETURN 'values_modified'; END IF;
  RETURN NULL;
END $$;

-- Validates a provider/manual source object (closed). NULL when valid, else 'source'.
--   source: 'usda' (usda_fdc_id digits required) | 'off' (gtin_upc 8-14 digits required) | 'manual'
--   brand, serving_description (<=200), serving_unit (<=40), serving_amount (bounded number), raw (object <= 32 KB)
CREATE FUNCTION public.nutrition_validate_source_v1(p jsonb)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE k text; v_src text;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' OR pg_column_size(p) > 32768 THEN RETURN 'source'; END IF;
  FOR k IN SELECT jsonb_object_keys(p) LOOP
    IF k NOT IN ('source','usda_fdc_id','gtin_upc','brand','serving_description','serving_amount','serving_unit','raw') THEN
      RETURN 'source';
    END IF;
  END LOOP;
  v_src := p->>'source';
  IF jsonb_typeof(p->'source') IS DISTINCT FROM 'string' OR v_src NOT IN ('usda','off','manual') THEN RETURN 'source'; END IF;
  IF v_src = 'manual' THEN
    RETURN CASE WHEN (SELECT count(*) FROM jsonb_object_keys(p)) = 1 THEN NULL ELSE 'source' END;
  END IF;
  IF v_src = 'usda' AND (jsonb_typeof(p->'usda_fdc_id') IS DISTINCT FROM 'string' OR (p->>'usda_fdc_id') !~ '^[1-9][0-9]{0,11}$')
  THEN RETURN 'source'; END IF;
  IF v_src = 'off' AND (jsonb_typeof(p->'gtin_upc') IS DISTINCT FROM 'string' OR (p->>'gtin_upc') !~ '^[0-9]{8,14}$')
  THEN RETURN 'source'; END IF;
  IF v_src = 'off' AND p ? 'usda_fdc_id' AND jsonb_typeof(p->'usda_fdc_id') <> 'null' THEN RETURN 'source'; END IF;
  IF p ? 'gtin_upc' AND jsonb_typeof(p->'gtin_upc') <> 'null' AND (p->>'gtin_upc') !~ '^[0-9]{8,14}$' THEN RETURN 'source'; END IF;
  IF NOT public.nutrition_text_ok(p, 'brand', 200) OR NOT public.nutrition_text_ok(p, 'serving_description', 200)
     OR NOT public.nutrition_text_ok(p, 'serving_unit', 40) THEN RETURN 'source'; END IF;
  IF p ? 'serving_amount' AND (CASE jsonb_typeof(p->'serving_amount') WHEN 'null' THEN false
       WHEN 'number' THEN NOT public.nutrition_number_ok((p->>'serving_amount')::numeric) OR (p->>'serving_amount')::numeric <= 0
       ELSE true END) THEN RETURN 'source'; END IF;
  IF p ? 'raw' AND jsonb_typeof(p->'raw') NOT IN ('object','null') THEN RETURN 'source'; END IF;
  RETURN NULL;
END $$;

-- Validates a personal (manual) reusable-food request. NULL when valid, else the field.
--   name, mode ('same_name' = implicit reuse by the log's name; 'save_as' = explicit personal version),
--   expected_revision (JSON number the client saw, or JSON null = none), default_calories/protein/carbs/fat.
CREATE FUNCTION public.nutrition_validate_food_v1(p jsonb)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE k text;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RETURN 'food'; END IF;
  FOR k IN SELECT jsonb_object_keys(p) LOOP
    IF k NOT IN ('name','mode','expected_revision','default_calories','default_protein','default_carbs','default_fat') THEN
      RETURN 'food';
    END IF;
  END LOOP;
  IF jsonb_typeof(p->'name') IS DISTINCT FROM 'string' OR (p->>'name') !~ '[^[:space:]]' OR length(p->>'name') > 200 THEN
    RETURN 'food_name';
  END IF;
  IF jsonb_typeof(p->'mode') IS DISTINCT FROM 'string' OR (p->>'mode') NOT IN ('same_name','save_as') THEN RETURN 'food_mode'; END IF;
  IF NOT (p ? 'expected_revision') OR NOT (jsonb_typeof(p->'expected_revision') = 'null'
      OR (jsonb_typeof(p->'expected_revision') = 'number'
          AND (p->>'expected_revision') ~ '^[1-9][0-9]{0,18}$'
          AND (p->>'expected_revision')::numeric <= 9223372036854775807)) THEN
    RETURN 'food_revision';
  END IF;
  FOREACH k IN ARRAY ARRAY['default_calories','default_protein','default_carbs','default_fat'] LOOP
    IF (CASE WHEN jsonb_typeof(p->k) = 'number' THEN NOT public.nutrition_number_ok((p->>k)::numeric) ELSE true END) THEN
      RETURN k;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- Reusable definition for one write, inside the caller's transaction.
--   * provider source 'usda' (fresh provider pick): the member's USDA definition for that FDC id is created
--     or refreshed with the provider values (never personal values); a name clash with another definition
--     leaves the log unlinked, as today.
--   * provider source 'off': never a name-only definition (no GTIN column on foods) → unlinked.
--   * p_food (manual): version-aware; first commit wins. A provider-owned name is 'name_reserved' for an
--     explicit save_as, and silently skipped (no write, no link change) for implicit same_name reuse.
-- status: 'linked' | 'skipped' | 'conflict' | 'name_reserved'
CREATE FUNCTION public.nutrition_reusable_food_v1(
  p_user_id uuid, p_food jsonb, p_source jsonb, p_log jsonb,
  OUT status text, OUT food_id uuid, OUT food_revision bigint)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  IF p_source IS NOT NULL AND p_source->>'source' = 'usda' THEN
    SELECT f.id INTO v FROM public.foods f
    WHERE f.user_id = p_user_id AND f.source = 'usda' AND f.usda_fdc_id = p_source->>'usda_fdc_id' FOR UPDATE;
    IF FOUND THEN
      -- Refresh provider values only; the definition keeps its name (renaming could collide with
      -- another of the member's foods and is not provider data).
      UPDATE public.foods SET brand = p_source->>'brand',
        serving_description = p_source->>'serving_description',
        default_calories = (p_log->>'calories')::numeric / (p_log->>'servings')::numeric,
        default_protein  = (p_log->>'protein')::numeric / (p_log->>'servings')::numeric,
        default_carbs    = (p_log->>'carbs')::numeric / (p_log->>'servings')::numeric,
        default_fat      = (p_log->>'fat')::numeric / (p_log->>'servings')::numeric,
        updated_at = now()
      WHERE id = v.id RETURNING id, edit_revision INTO food_id, food_revision;
      status := 'linked'; RETURN;
    END IF;
    BEGIN
      INSERT INTO public.foods (user_id, name, source, usda_fdc_id, brand, serving_description,
                                default_calories, default_protein, default_carbs, default_fat)
      VALUES (p_user_id, p_log->>'name', 'usda', p_source->>'usda_fdc_id', p_source->>'brand', p_source->>'serving_description',
              (p_log->>'calories')::numeric / (p_log->>'servings')::numeric, (p_log->>'protein')::numeric / (p_log->>'servings')::numeric,
              (p_log->>'carbs')::numeric / (p_log->>'servings')::numeric, (p_log->>'fat')::numeric / (p_log->>'servings')::numeric)
      RETURNING id, edit_revision INTO food_id, food_revision;
      status := 'linked';
    EXCEPTION WHEN unique_violation THEN
      status := 'skipped'; food_id := NULL; food_revision := NULL;
    END;
    RETURN;
  END IF;
  IF p_food IS NULL THEN status := 'skipped'; RETURN; END IF;

  SELECT f.id, f.edit_revision, f.source INTO v FROM public.foods f
  WHERE f.user_id = p_user_id AND f.name = p_food->>'name' FOR UPDATE;
  IF FOUND AND v.source <> 'manual' THEN
    status := CASE WHEN p_food->>'mode' = 'save_as' THEN 'name_reserved' ELSE 'skipped' END;
    RETURN;
  END IF;
  IF FOUND THEN
    IF jsonb_typeof(p_food->'expected_revision') = 'null' OR v.edit_revision <> (p_food->>'expected_revision')::bigint THEN
      status := 'conflict'; RETURN;
    END IF;
    UPDATE public.foods SET
      default_calories = (p_food->>'default_calories')::numeric, default_protein = (p_food->>'default_protein')::numeric,
      default_carbs = (p_food->>'default_carbs')::numeric, default_fat = (p_food->>'default_fat')::numeric, updated_at = now()
    WHERE id = v.id RETURNING id, edit_revision INTO food_id, food_revision;
    status := 'linked'; RETURN;
  END IF;
  IF jsonb_typeof(p_food->'expected_revision') <> 'null' THEN status := 'conflict'; RETURN; END IF;
  BEGIN
    INSERT INTO public.foods (user_id, name, default_calories, default_protein, default_carbs, default_fat)
    VALUES (p_user_id, p_food->>'name', (p_food->>'default_calories')::numeric, (p_food->>'default_protein')::numeric,
            (p_food->>'default_carbs')::numeric, (p_food->>'default_fat')::numeric)
    RETURNING id, edit_revision INTO food_id, food_revision;
    status := 'linked';
  EXCEPTION WHEN unique_violation THEN
    status := 'conflict'; food_id := NULL; food_revision := NULL;   -- a concurrent transaction created it first
  END;
END $$;

-- Edit one owned log. Result: {status: saved, id, revision, food_revision, food_status}
--   | {status: conflict, kind: log|food} | {status: name_reserved} | {status: not_found}
--   | {status: invalid_input, field}. Unexpected errors raise, rolling back the whole call.
-- p_log additionally takes food_link: 'keep' (leave food_id) | 'reusable' (p_food, manual) .
-- p_source (optional): a fresh source pick replacing the log's provenance; requires grams/fiber/sugar keys.
CREATE FUNCTION public.nutrition_apply_log_edit_v1(
  p_user_id uuid, p_log_id uuid, p_expected_revision bigint, p_log jsonb, p_food jsonb, p_source jsonb DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_old record;
  v_field text;
  v_link text;
  v_food record;
  v_food_id uuid;
  v_food_status text := 'unchanged';
  v_food_rev bigint;
  v_new_rev bigint;
BEGIN
  IF p_user_id IS NULL OR p_log_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision < 1
     OR pg_column_size(p_log) + coalesce(pg_column_size(p_food), 0) > 4096 THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'request');
  END IF;
  v_field := public.nutrition_validate_log_v1(p_log, ARRAY['food_link']);
  IF v_field IS NOT NULL THEN RETURN jsonb_build_object('status', 'invalid_input', 'field', v_field); END IF;
  v_link := p_log->>'food_link';
  IF jsonb_typeof(p_log->'food_link') IS DISTINCT FROM 'string' OR v_link NOT IN ('keep','reusable') THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food_link');
  END IF;
  IF v_link = 'keep' AND p_food IS NOT NULL THEN RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food'); END IF;
  IF v_link = 'reusable' THEN
    v_field := public.nutrition_validate_food_v1(p_food);
    IF v_field IS NOT NULL THEN RETURN jsonb_build_object('status', 'invalid_input', 'field', v_field); END IF;
  END IF;
  IF p_source IS NOT NULL THEN
    v_field := public.nutrition_validate_source_v1(p_source);
    IF v_field IS NOT NULL THEN RETURN jsonb_build_object('status', 'invalid_input', 'field', v_field); END IF;
    IF NOT (p_log ? 'grams' AND p_log ? 'fiber' AND p_log ? 'sugar') THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'supplemental');
    END IF;
    IF p_source->>'source' <> 'manual' AND v_link = 'reusable' AND p_food->>'mode' = 'same_name' THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food_mode');
    END IF;
    -- A fresh source pick carries that source's values; personal values are never stored as provider data.
    IF p_log ? 'values_modified' THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'values_modified');
    END IF;
  END IF;

  -- Lock the owned log. Missing, deleted and other members' rows are indistinguishable.
  SELECT l.edit_revision, l.food_id, l.servings, l.grams, l.fiber, l.sugar INTO v_old
  FROM public.food_logs l WHERE l.id = p_log_id AND l.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  IF v_old.edit_revision <> p_expected_revision THEN
    RETURN jsonb_build_object('status', 'conflict', 'kind', 'log');
  END IF;
  -- A servings change must carry every KNOWN supplemental total (rescaled by the shared core).
  IF p_source IS NULL AND v_old.servings IS DISTINCT FROM (p_log->>'servings')::numeric AND (
       (v_old.grams IS NOT NULL AND NOT p_log ? 'grams') OR
       (v_old.fiber IS NOT NULL AND NOT p_log ? 'fiber') OR
       (v_old.sugar IS NOT NULL AND NOT p_log ? 'sugar')) THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'supplemental');
  END IF;

  v_food_id := v_old.food_id;
  IF v_link = 'reusable' OR (p_source IS NOT NULL AND p_source->>'source' <> 'manual') THEN
    SELECT * INTO v_food FROM public.nutrition_reusable_food_v1(p_user_id, CASE WHEN v_link = 'reusable' THEN p_food END,
                                                               CASE WHEN v_link = 'reusable' THEN NULL ELSE p_source END, p_log);
    IF v_food.status = 'conflict' THEN RETURN jsonb_build_object('status', 'conflict', 'kind', 'food'); END IF;
    IF v_food.status = 'name_reserved' THEN RETURN jsonb_build_object('status', 'name_reserved'); END IF;
    v_food_status := v_food.status;
    IF v_food.status = 'linked' THEN v_food_id := v_food.food_id; v_food_rev := v_food.food_revision;
    ELSIF p_source IS NOT NULL THEN v_food_id := NULL;   -- new provenance never keeps the old link
    END IF;
  ELSIF p_source IS NOT NULL THEN
    v_food_id := NULL;
  END IF;

  UPDATE public.food_logs SET
    name = p_log->>'name', date = (p_log->>'date')::date, meal = p_log->>'meal',
    servings = (p_log->>'servings')::numeric,
    calories = (p_log->>'calories')::numeric, protein = (p_log->>'protein')::numeric,
    carbs = (p_log->>'carbs')::numeric, fat = (p_log->>'fat')::numeric,
    grams = CASE WHEN p_log ? 'grams' THEN (p_log->>'grams')::numeric ELSE grams END,
    fiber = CASE WHEN p_log ? 'fiber' THEN (p_log->>'fiber')::numeric ELSE fiber END,
    sugar = CASE WHEN p_log ? 'sugar' THEN (p_log->>'sugar')::numeric ELSE sugar END,
    values_modified = CASE WHEN p_log ? 'values_modified' THEN (p_log->>'values_modified')::boolean
                           WHEN p_source IS NOT NULL THEN CASE WHEN p_source->>'source' = 'manual' THEN NULL ELSE false END
                           ELSE values_modified END,
    source = CASE WHEN p_source IS NOT NULL THEN p_source->>'source' ELSE source END,
    usda_fdc_id = CASE WHEN p_source IS NOT NULL THEN p_source->>'usda_fdc_id' ELSE usda_fdc_id END,
    gtin_upc = CASE WHEN p_source IS NOT NULL THEN p_source->>'gtin_upc' ELSE gtin_upc END,
    brand = CASE WHEN p_source IS NOT NULL THEN p_source->>'brand' ELSE brand END,
    serving_description = CASE WHEN p_source IS NOT NULL THEN p_source->>'serving_description' ELSE serving_description END,
    serving_amount = CASE WHEN p_source IS NOT NULL THEN (p_source->>'serving_amount')::numeric ELSE serving_amount END,
    serving_unit = CASE WHEN p_source IS NOT NULL THEN p_source->>'serving_unit' ELSE serving_unit END,
    raw_source_data = CASE WHEN p_source IS NOT NULL THEN p_source->'raw' ELSE raw_source_data END,
    food_id = v_food_id,
    updated_at = now()
  WHERE id = p_log_id AND user_id = p_user_id
  RETURNING edit_revision INTO v_new_rev;

  RETURN jsonb_build_object('status', 'saved', 'id', p_log_id, 'revision', v_new_rev::text,
    'food_revision', v_food_rev::text, 'food_status', v_food_status);
END
$$;

-- New entry, idempotent on the client-supplied id (a retry after a lost response returns already_saved).
-- p_source is required ('manual' for a typed entry). Manual entries reuse a same-named personal food
-- (p_food, mode same_name or save_as); provider entries use the provider rules above.
-- Result: {status: saved, id, revision, food_revision, food_status} | {status: already_saved, id, revision}
--   | {status: conflict, kind: food} | {status: name_reserved} | {status: invalid_input, field}
CREATE FUNCTION public.nutrition_insert_log_v1(
  p_user_id uuid, p_log_id uuid, p_log jsonb, p_food jsonb, p_source jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_field text;
  v_food record;
  v_rev bigint;
  v_existing record;
BEGIN
  IF p_user_id IS NULL OR p_log_id IS NULL OR pg_column_size(p_log) + coalesce(pg_column_size(p_food), 0) > 4096 THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'request');
  END IF;
  v_field := coalesce(public.nutrition_validate_log_v1(p_log, NULL), public.nutrition_validate_source_v1(p_source));
  IF v_field IS NOT NULL THEN RETURN jsonb_build_object('status', 'invalid_input', 'field', v_field); END IF;
  IF p_food IS NOT NULL THEN
    v_field := public.nutrition_validate_food_v1(p_food);
    IF v_field IS NOT NULL THEN RETURN jsonb_build_object('status', 'invalid_input', 'field', v_field); END IF;
    IF p_source->>'source' <> 'manual' AND p_food->>'mode' = 'same_name' THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food_mode');
    END IF;
  ELSIF p_source->>'source' = 'manual' THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food');
  END IF;
  IF p_source->>'source' <> 'manual' AND NOT (p_log ? 'grams' AND p_log ? 'fiber' AND p_log ? 'sugar') THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'supplemental');
  END IF;
  -- New provider entries store the provider's values (never "modified"); manual entries have no marker.
  IF p_log ? 'values_modified' THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'values_modified');
  END IF;

  -- Serialize concurrent retries of the same new entry, then answer idempotently.
  PERFORM pg_advisory_xact_lock(hashtextextended('nutrition_insert_log_v1:' || p_log_id::text, 0));
  SELECT l.user_id, l.edit_revision INTO v_existing FROM public.food_logs l WHERE l.id = p_log_id;
  IF FOUND AND v_existing.user_id = p_user_id THEN
    RETURN jsonb_build_object('status', 'already_saved', 'id', p_log_id, 'revision', v_existing.edit_revision::text);
  ELSIF FOUND THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'log_id');   -- reveals nothing about the other row
  END IF;

  SELECT * INTO v_food FROM public.nutrition_reusable_food_v1(p_user_id, p_food,
                                                             CASE WHEN p_food IS NULL THEN p_source END, p_log);
  IF v_food.status = 'conflict' THEN RETURN jsonb_build_object('status', 'conflict', 'kind', 'food'); END IF;
  IF v_food.status = 'name_reserved' THEN RETURN jsonb_build_object('status', 'name_reserved'); END IF;

  BEGIN
    INSERT INTO public.food_logs (id, user_id, food_id, name, date, meal, servings, calories, protein, carbs, fat,
      grams, fiber, sugar, values_modified, source, usda_fdc_id, gtin_upc, brand, serving_description,
      serving_amount, serving_unit, raw_source_data)
    VALUES (p_log_id, p_user_id, CASE WHEN v_food.status = 'linked' THEN v_food.food_id END,
      p_log->>'name', (p_log->>'date')::date, p_log->>'meal', (p_log->>'servings')::numeric,
      (p_log->>'calories')::numeric, (p_log->>'protein')::numeric, (p_log->>'carbs')::numeric, (p_log->>'fat')::numeric,
      (p_log->>'grams')::numeric, (p_log->>'fiber')::numeric, (p_log->>'sugar')::numeric,
      CASE WHEN p_source->>'source' = 'manual' THEN NULL ELSE false END,
      p_source->>'source', p_source->>'usda_fdc_id', p_source->>'gtin_upc', p_source->>'brand',
      p_source->>'serving_description', (p_source->>'serving_amount')::numeric, p_source->>'serving_unit', p_source->'raw')
    RETURNING edit_revision INTO v_rev;
  EXCEPTION WHEN unique_violation THEN
    -- Only a race the advisory lock cannot cover (a non-boundary writer inserting the same id). Raise so
    -- the reusable-food write above is rolled back too; the retry then answers already_saved or invalid_input.
    RAISE EXCEPTION 'food_logs id collision' USING ERRCODE = '40001';
  END;

  RETURN jsonb_build_object('status', 'saved', 'id', p_log_id, 'revision', v_rev::text,
    'food_revision', CASE WHEN v_food.status = 'linked' THEN v_food.food_revision::text END,
    'food_status', v_food.status);
END
$$;

REVOKE ALL ON FUNCTION public.nutrition_number_ok(numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_text_ok(jsonb, text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_validate_log_v1(jsonb, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_validate_source_v1(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_validate_food_v1(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_reusable_food_v1(uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_apply_log_edit_v1(uuid, uuid, bigint, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.nutrition_insert_log_v1(uuid, uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nutrition_number_ok(numeric), public.nutrition_text_ok(jsonb, text, int),
  public.nutrition_validate_log_v1(jsonb, text[]), public.nutrition_validate_source_v1(jsonb),
  public.nutrition_validate_food_v1(jsonb), public.nutrition_reusable_food_v1(uuid, jsonb, jsonb, jsonb),
  public.nutrition_apply_log_edit_v1(uuid, uuid, bigint, jsonb, jsonb, jsonb),
  public.nutrition_insert_log_v1(uuid, uuid, jsonb, jsonb, jsonb) TO service_role;

COMMIT;
