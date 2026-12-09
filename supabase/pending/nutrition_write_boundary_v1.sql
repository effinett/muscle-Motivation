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
-- Covers edits that keep the log's source. Source replacement and inserts are later slices.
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

-- Finite, non-negative, at most 1,000,000 and at most 6 decimal places.
CREATE FUNCTION public.nutrition_number_ok(v numeric)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT v >= 0 AND v <= 1000000 AND v = round(v, 6) $$;
REVOKE ALL ON FUNCTION public.nutrition_number_ok(numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nutrition_number_ok(numeric) TO service_role;

-- p_log  (closed): name, date, meal, servings, calories, protein, carbs, fat  — required;
--                  grams, fiber, sugar — optional: key absent = unchanged, JSON null = unknown;
--                  values_modified — optional JSON boolean: absent = unchanged;
--                  food_link — 'keep' (leave food_id) | 'reusable' (manual definition in p_food).
-- p_food (closed, only with 'reusable'): name of the personal (manual) food, expected_revision
--                  (JSON number = the revision the client saw; JSON null = client saw no row),
--                  default_calories, default_protein, default_carbs, default_fat.
-- Result: {status: saved, id, revision, food_revision} | {status: conflict, kind: log|food}
--         | {status: name_reserved} (name belongs to a provider definition; nothing written)
--         | {status: not_found} | {status: invalid_input, field}. Unexpected errors raise, which
--         rolls back the whole call.
CREATE FUNCTION public.nutrition_apply_log_edit_v1(
  p_user_id uuid, p_log_id uuid, p_expected_revision bigint, p_log jsonb, p_food jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_rev bigint;
  v_food_id uuid;
  v_food_rev bigint;
  v_found record;
  v_new_rev bigint;
  v_link text;
  v_key text;
  v_old record;
BEGIN
  -- Closed, typed input. JSON numbers are always finite (no NaN/Infinity in JSON).
  IF p_user_id IS NULL OR p_log_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision < 1
     OR p_log IS NULL OR jsonb_typeof(p_log) <> 'object'
     OR pg_column_size(p_log) + coalesce(pg_column_size(p_food), 0) > 4096 THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'request');
  END IF;
  FOR v_key IN SELECT jsonb_object_keys(p_log) LOOP
    IF v_key NOT IN ('name','date','meal','servings','calories','protein','carbs','fat','grams','fiber','sugar','values_modified','food_link') THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'log');
    END IF;
  END LOOP;
  -- Proposed bounds (generous; product may tighten): name 1-200 chars with a visible character;
  -- numbers 0..1,000,000 with at most 6 decimals; servings 0 < x <= 10,000; date 2000-01-01..today+366.
  IF jsonb_typeof(p_log->'name') IS DISTINCT FROM 'string' OR (p_log->>'name') !~ '[^[:space:]]'
     OR length(p_log->>'name') > 200 THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'name');
  END IF;
  IF jsonb_typeof(p_log->'date') IS DISTINCT FROM 'string' OR (p_log->>'date') !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'date');
  END IF;
  BEGIN
    IF (p_log->>'date')::date NOT BETWEEN date '2000-01-01' AND current_date + 366 THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'date');
    END IF;
  EXCEPTION WHEN others THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'date');
  END;
  IF jsonb_typeof(p_log->'meal') IS DISTINCT FROM 'string'
     OR (p_log->>'meal') NOT IN ('breakfast','lunch','dinner','snack') THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'meal');
  END IF;
  IF (CASE WHEN jsonb_typeof(p_log->'servings') = 'number'
          THEN NOT public.nutrition_number_ok((p_log->>'servings')::numeric) OR (p_log->>'servings')::numeric <= 0
               OR (p_log->>'servings')::numeric > 10000
          ELSE true END) THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'servings');
  END IF;
  FOREACH v_key IN ARRAY ARRAY['calories','protein','carbs','fat'] LOOP
    IF (CASE WHEN jsonb_typeof(p_log->v_key) = 'number' THEN NOT public.nutrition_number_ok((p_log->>v_key)::numeric) ELSE true END) THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', v_key);
    END IF;
  END LOOP;
  FOREACH v_key IN ARRAY ARRAY['grams','fiber','sugar'] LOOP
    IF p_log ? v_key AND (CASE jsonb_typeof(p_log->v_key)
                             WHEN 'null' THEN false
                             WHEN 'number' THEN NOT public.nutrition_number_ok((p_log->>v_key)::numeric)
                             ELSE true END) THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', v_key);
    END IF;
  END LOOP;
  IF p_log ? 'values_modified' AND jsonb_typeof(p_log->'values_modified') <> 'boolean' THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'values_modified');
  END IF;
  v_link := p_log->>'food_link';
  IF jsonb_typeof(p_log->'food_link') IS DISTINCT FROM 'string' OR v_link NOT IN ('keep','reusable') THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food_link');
  END IF;
  IF v_link = 'keep' AND p_food IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food');
  END IF;
  IF v_link = 'reusable' THEN
    IF p_food IS NULL OR jsonb_typeof(p_food) <> 'object' THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food');
    END IF;
    FOR v_key IN SELECT jsonb_object_keys(p_food) LOOP
      IF v_key NOT IN ('name','expected_revision','default_calories','default_protein','default_carbs','default_fat') THEN
        RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food');
      END IF;
    END LOOP;
    IF jsonb_typeof(p_food->'name') IS DISTINCT FROM 'string' OR (p_food->>'name') !~ '[^[:space:]]'
       OR length(p_food->>'name') > 200 THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food_name');
    END IF;
    IF NOT (p_food ? 'expected_revision') OR NOT (jsonb_typeof(p_food->'expected_revision') = 'null'
        OR (jsonb_typeof(p_food->'expected_revision') = 'number'
            AND (p_food->>'expected_revision') ~ '^[1-9][0-9]{0,18}$'
            AND (p_food->>'expected_revision')::numeric <= 9223372036854775807)) THEN
      RETURN jsonb_build_object('status', 'invalid_input', 'field', 'food_revision');
    END IF;
    FOREACH v_key IN ARRAY ARRAY['default_calories','default_protein','default_carbs','default_fat'] LOOP
      IF (CASE WHEN jsonb_typeof(p_food->v_key) = 'number' THEN NOT public.nutrition_number_ok((p_food->>v_key)::numeric) ELSE true END) THEN
        RETURN jsonb_build_object('status', 'invalid_input', 'field', v_key);
      END IF;
    END LOOP;
  END IF;

  -- Lock the owned log. Missing, deleted and other users' rows are indistinguishable.
  SELECT l.edit_revision, l.food_id, l.servings, l.grams, l.fiber, l.sugar INTO v_old
  FROM public.food_logs l WHERE l.id = p_log_id AND l.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;
  v_rev := v_old.edit_revision;
  v_food_id := v_old.food_id;
  IF v_rev <> p_expected_revision THEN
    RETURN jsonb_build_object('status', 'conflict', 'kind', 'log');
  END IF;
  -- A servings change must carry every KNOWN supplemental total (rescaled by the shared core);
  -- otherwise stale grams/fiber/sugar would survive. Unknown (NULL) values may stay absent.
  IF v_old.servings IS DISTINCT FROM (p_log->>'servings')::numeric AND (
       (v_old.grams IS NOT NULL AND NOT p_log ? 'grams') OR
       (v_old.fiber IS NOT NULL AND NOT p_log ? 'fiber') OR
       (v_old.sugar IS NOT NULL AND NOT p_log ? 'sugar')) THEN
    RETURN jsonb_build_object('status', 'invalid_input', 'field', 'supplemental');
  END IF;

  -- Version-aware reusable definition (manual identity: user_id + name). First commit wins.
  IF v_link = 'reusable' THEN
    SELECT f.id, f.edit_revision, f.source INTO v_found
    FROM public.foods f WHERE f.user_id = p_user_id AND f.name = p_food->>'name' FOR UPDATE;
    IF FOUND AND v_found.source <> 'manual' THEN
      -- Provider definitions (USDA, OFF, ...) are never changed by a personal log edit. The client
      -- offers "save as your own food" under another name. Nothing has been written.
      RETURN jsonb_build_object('status', 'name_reserved');
    END IF;
    IF FOUND THEN
      IF jsonb_typeof(p_food->'expected_revision') = 'null'
         OR v_found.edit_revision <> (p_food->>'expected_revision')::bigint THEN
        RETURN jsonb_build_object('status', 'conflict', 'kind', 'food');
      END IF;
      UPDATE public.foods SET
          default_calories = (p_food->>'default_calories')::numeric,
          default_protein  = (p_food->>'default_protein')::numeric,
          default_carbs    = (p_food->>'default_carbs')::numeric,
          default_fat      = (p_food->>'default_fat')::numeric,
          updated_at = now()
        WHERE id = v_found.id RETURNING edit_revision INTO v_food_rev;
      v_food_id := v_found.id;
    ELSE
      IF jsonb_typeof(p_food->'expected_revision') <> 'null' THEN
        RETURN jsonb_build_object('status', 'conflict', 'kind', 'food');
      END IF;
      BEGIN
        INSERT INTO public.foods (user_id, name, default_calories, default_protein, default_carbs, default_fat)
        VALUES (p_user_id, p_food->>'name', (p_food->>'default_calories')::numeric,
                (p_food->>'default_protein')::numeric, (p_food->>'default_carbs')::numeric,
                (p_food->>'default_fat')::numeric)
        RETURNING id, edit_revision INTO v_food_id, v_food_rev;
      EXCEPTION WHEN unique_violation THEN
        -- A concurrent transaction created the same identity first; nothing has been written here.
        RETURN jsonb_build_object('status', 'conflict', 'kind', 'food');
      END;
    END IF;
  END IF;

  UPDATE public.food_logs SET
    name = p_log->>'name',
    date = (p_log->>'date')::date,
    meal = p_log->>'meal',
    servings = (p_log->>'servings')::numeric,
    calories = (p_log->>'calories')::numeric,
    protein = (p_log->>'protein')::numeric,
    carbs = (p_log->>'carbs')::numeric,
    fat = (p_log->>'fat')::numeric,
    grams = CASE WHEN p_log ? 'grams' THEN (p_log->>'grams')::numeric ELSE grams END,
    fiber = CASE WHEN p_log ? 'fiber' THEN (p_log->>'fiber')::numeric ELSE fiber END,
    sugar = CASE WHEN p_log ? 'sugar' THEN (p_log->>'sugar')::numeric ELSE sugar END,
    values_modified = CASE WHEN p_log ? 'values_modified' THEN (p_log->>'values_modified')::boolean ELSE values_modified END,
    food_id = v_food_id,
    updated_at = now()
  WHERE id = p_log_id AND user_id = p_user_id
  RETURNING edit_revision INTO v_new_rev;

  RETURN jsonb_build_object('status', 'saved', 'id', p_log_id, 'revision', v_new_rev::text,
                            'food_revision', v_food_rev::text);
END
$$;
REVOKE ALL ON FUNCTION public.nutrition_apply_log_edit_v1(uuid, uuid, bigint, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nutrition_apply_log_edit_v1(uuid, uuid, bigint, jsonb, jsonb) TO service_role;

COMMIT;
