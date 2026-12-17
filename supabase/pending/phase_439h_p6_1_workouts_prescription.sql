-- phase_439h_p6_1_workouts_prescription  (PENDING — not applied; hand-written proposal, PR #203)
-- Roadmap 4.3.9H phase 6: the original-prescription snapshot (hardened 2026-12-17, owner round 3).
-- Owner approval is required for this file on its own: prepare, do not apply. Requires p5_1
-- (schema mm_private, applied as 20261210192956).
--
-- What it adds (structure only; no existing row changes, every value starts NULL):
--   1. workouts.prescription jsonb, nullable, no default.
--   2. CHECK workouts_prescription_shape: NULL, or exactly {"v":1,"items":[...]} with 1–40 items,
--      each an object with only exercise_id (lower-case uuid text or null), name (1–200 chars or
--      null; at least one of the two present) and sets (an integer 1–20).
--      Validated by mm_private.workout_prescription_valid(jsonb), IMMUTABLE, search_path ''.
--   3. BEFORE UPDATE trigger workouts_prescription_immutable: any change to prescription after the
--      row exists is rejected (value → other value, value → NULL, and NULL → value, so a legacy
--      workout can never be given a snapshot later). The only way to set it is the Start INSERT.
--      It binds every role, the service role included; only DDL (this file's recovery) removes it.
-- No new policy or grant on public.workouts: the existing own-row policy workouts_own
-- (auth.uid() = user_id, USING and WITH CHECK) already decides who reads and writes the row.
--
-- Trust model: the snapshot is immutable but CLIENT-AUTHORED. It proves "what this person's app
-- recorded at Start and never changed", not a server-computed prescription. It is used only for the
-- person's own beginner ramp, which the person can already leave by setting experience; a forged
-- snapshot can only shorten their own ramp and never affects another account. NULL (all history
-- before this column, every flags-off workout) never counts: the conservative direction.
-- One DO statement.
DO $mig$
DECLARE
  v_type text; v_null text; v_def text; v_set int;
  v_fn_valid text; v_fn_immut text; v_con text; v_trg int;
  c_valid_md5 CONSTANT text := '77f978261c8c43e8d6ba4c4a680cadb2';   -- md5(prosrc) of the two reviewed bodies below
  c_immut_md5 CONSTANT text := '7c3c8cd78561eeac1f440adfa6cd2ca9';
BEGIN
  IF to_regclass('public.workouts') IS NULL THEN RAISE EXCEPTION 'p6_1 aborted: public.workouts is missing.'; END IF;
  IF to_regnamespace('mm_private') IS NULL THEN RAISE EXCEPTION 'p6_1 aborted: schema mm_private is missing (apply p5_1 first).'; END IF;

  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'prescription';
  SELECT count(*) INTO v_trg FROM pg_trigger
   WHERE tgrelid = 'public.workouts'::regclass AND tgname = 'workouts_prescription_immutable' AND NOT tgisinternal;
  SELECT pg_get_constraintdef(oid) INTO v_con FROM pg_constraint
   WHERE conrelid = 'public.workouts'::regclass AND conname = 'workouts_prescription_shape';

  IF v_type IS NULL THEN
    IF v_trg > 0 OR v_con IS NOT NULL OR to_regprocedure('mm_private.workout_prescription_valid(jsonb)') IS NOT NULL
       OR to_regprocedure('mm_private.workout_prescription_immutable()') IS NOT NULL THEN
      RAISE EXCEPTION 'p6_1 aborted: partial state (helpers exist without the column). Nothing changed.';
    END IF;

    CREATE FUNCTION mm_private.workout_prescription_valid(p jsonb) RETURNS boolean
      LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = ''
    AS $f$
    DECLARE it jsonb; k text; n numeric; has_id boolean; has_name boolean;
    BEGIN
      IF p IS NULL THEN RETURN true; END IF;
      IF jsonb_typeof(p) <> 'object' THEN RETURN false; END IF;
      FOR k IN SELECT jsonb_object_keys(p) LOOP
        IF k NOT IN ('v', 'items') THEN RETURN false; END IF;
      END LOOP;
      IF p->'v' IS DISTINCT FROM '1'::jsonb THEN RETURN false; END IF;
      IF jsonb_typeof(p->'items') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
      IF jsonb_array_length(p->'items') NOT BETWEEN 1 AND 40 THEN RETURN false; END IF;
      FOR it IN SELECT value FROM jsonb_array_elements(p->'items') LOOP
        IF jsonb_typeof(it) <> 'object' THEN RETURN false; END IF;
        FOR k IN SELECT jsonb_object_keys(it) LOOP
          IF k NOT IN ('exercise_id', 'name', 'sets') THEN RETURN false; END IF;
        END LOOP;
        IF jsonb_typeof(it->'sets') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
        n := (it->>'sets')::numeric;
        IF n <> trunc(n) OR n < 1 OR n > 20 THEN RETURN false; END IF;
        has_id := coalesce(jsonb_typeof(it->'exercise_id') = 'string', false);
        has_name := coalesce(jsonb_typeof(it->'name') = 'string', false);
        IF it ? 'exercise_id' AND NOT has_id AND jsonb_typeof(it->'exercise_id') <> 'null' THEN RETURN false; END IF;
        IF it ? 'name' AND NOT has_name AND jsonb_typeof(it->'name') <> 'null' THEN RETURN false; END IF;
        IF has_id AND (it->>'exercise_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
        IF has_name AND (length(it->>'name') < 1 OR length(it->>'name') > 200) THEN RETURN false; END IF;
        IF NOT has_id AND NOT has_name THEN RETURN false; END IF;
      END LOOP;
      RETURN true;
    END
    $f$;
    REVOKE ALL ON FUNCTION mm_private.workout_prescription_valid(jsonb) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION mm_private.workout_prescription_valid(jsonb) TO authenticated, service_role;

    CREATE FUNCTION mm_private.workout_prescription_immutable() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ''
    AS $f$
    BEGIN
      IF NEW.prescription IS DISTINCT FROM OLD.prescription THEN
        RAISE EXCEPTION 'workouts.prescription is written once, at Start, and never changed'
          USING ERRCODE = '23514', HINT = 'The original prescription is a permanent record of the workout.';
      END IF;
      RETURN NEW;
    END
    $f$;
    REVOKE ALL ON FUNCTION mm_private.workout_prescription_immutable() FROM PUBLIC, anon, authenticated, service_role;

    ALTER TABLE public.workouts ADD COLUMN prescription jsonb;
    ALTER TABLE public.workouts ADD CONSTRAINT workouts_prescription_shape
      CHECK (mm_private.workout_prescription_valid(prescription));
    CREATE TRIGGER workouts_prescription_immutable BEFORE UPDATE ON public.workouts
      FOR EACH ROW EXECUTE FUNCTION mm_private.workout_prescription_immutable();
    RAISE NOTICE 'p6_1 FRESH: workouts.prescription, its shape check and its immutability trigger added.';
  ELSE
    RAISE NOTICE 'p6_1 REPLAY: workouts.prescription exists; verifying, no change.';
  END IF;

  COMMENT ON COLUMN public.workouts.prescription IS 'Original prescription snapshot, written once in the Start INSERT (roadmap 4.3.9H phase 6; ramp-exposure.js). {"v":1,"items":[{"exercise_id","name","sets"}]}. Immutable (trigger workouts_prescription_immutable); shape enforced (workouts_prescription_shape). Client-authored: own beginner ramp only. NULL = no snapshot: the workout never counts as beginner-ramp exposure.';

  -- Verify the exact reviewed state (FRESH and REPLAY alike); anything else aborts.
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'prescription';
  IF v_type IS DISTINCT FROM 'jsonb' OR v_null <> 'YES' OR v_def IS NOT NULL THEN
    RAISE EXCEPTION 'p6_1 aborted: workouts.prescription is %/% default %, expected nullable jsonb with no default.', v_type, v_null, v_def;
  END IF;
  SELECT pg_get_constraintdef(oid) INTO v_con FROM pg_constraint
   WHERE conrelid = 'public.workouts'::regclass AND conname = 'workouts_prescription_shape' AND contype = 'c' AND convalidated;
  IF v_con IS DISTINCT FROM 'CHECK (mm_private.workout_prescription_valid(prescription))' THEN
    RAISE EXCEPTION 'p6_1 aborted: constraint workouts_prescription_shape is %, not the reviewed check.', coalesce(v_con, 'missing');
  END IF;
  SELECT count(*) INTO v_trg FROM pg_trigger t
   WHERE t.tgrelid = 'public.workouts'::regclass AND t.tgname = 'workouts_prescription_immutable' AND NOT t.tgisinternal
     AND t.tgenabled = 'O' AND t.tgfoid = 'mm_private.workout_prescription_immutable()'::regprocedure
     AND t.tgtype = 19;   -- ROW | BEFORE | UPDATE
  IF v_trg <> 1 THEN RAISE EXCEPTION 'p6_1 aborted: trigger workouts_prescription_immutable is missing, disabled or not the reviewed BEFORE UPDATE row trigger.'; END IF;
  SELECT md5(prosrc) INTO v_fn_valid FROM pg_proc WHERE oid = 'mm_private.workout_prescription_valid(jsonb)'::regprocedure;
  SELECT md5(prosrc) INTO v_fn_immut FROM pg_proc WHERE oid = 'mm_private.workout_prescription_immutable()'::regprocedure;
  -- Body digests alone do not prove the security state: also language, SECURITY INVOKER, volatility,
  -- parallel safety, search_path, owner, trigger shape, exact EXECUTE grantees and RLS (owner round 4).
  SELECT count(*) INTO v_trg FROM pg_trigger t
   WHERE t.tgrelid = 'public.workouts'::regclass AND t.tgname = 'workouts_prescription_immutable'
     AND t.tgnargs = 0 AND t.tgqual IS NULL AND cardinality(t.tgattr::int2[]) = 0;
  IF v_trg <> 1 THEN RAISE EXCEPTION 'p6_1 aborted: trigger workouts_prescription_immutable has arguments, a WHEN condition or a column list.'; END IF;
  IF (SELECT count(*) FROM pg_proc f JOIN pg_language l ON l.oid = f.prolang
       WHERE f.oid = 'mm_private.workout_prescription_valid(jsonb)'::regprocedure AND l.lanname = 'plpgsql' AND NOT f.prosecdef
         AND f.provolatile = 'i' AND f.proparallel = 's' AND f.proconfig = ARRAY['search_path=""'] AND f.prorettype = 'boolean'::regtype
         AND f.proowner = (SELECT nspowner FROM pg_namespace WHERE nspname = 'mm_private')) <> 1
     OR (SELECT count(*) FROM pg_proc f JOIN pg_language l ON l.oid = f.prolang
       WHERE f.oid = 'mm_private.workout_prescription_immutable()'::regprocedure AND l.lanname = 'plpgsql' AND NOT f.prosecdef
         AND f.provolatile = 'v' AND f.proconfig = ARRAY['search_path=""'] AND f.prorettype = 'trigger'::regtype
         AND f.proowner = (SELECT nspowner FROM pg_namespace WHERE nspname = 'mm_private')) <> 1 THEN
    RAISE EXCEPTION 'p6_1 aborted: a helper''s language, security, volatility, search_path, return type or owner is not the reviewed one.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
              WHERE f.oid = 'mm_private.workout_prescription_valid(jsonb)'::regprocedure AND a.privilege_type = 'EXECUTE'
                AND a.grantee <> f.proowner AND a.grantee NOT IN (SELECT oid FROM pg_roles WHERE rolname IN ('authenticated', 'service_role')))
     OR EXISTS (SELECT 1 FROM pg_proc f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
              WHERE f.oid = 'mm_private.workout_prescription_immutable()'::regprocedure AND a.privilege_type = 'EXECUTE' AND a.grantee <> f.proowner)
     OR NOT has_function_privilege('authenticated', 'mm_private.workout_prescription_valid(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'p6_1 aborted: helper EXECUTE grantees differ from the reviewed ones.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.workouts'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.workouts'::regclass AND polname = 'workouts_own') THEN
    RAISE EXCEPTION 'p6_1 aborted: row-level security or the workouts_own policy is missing on public.workouts.';
  END IF;
  IF v_fn_valid IS DISTINCT FROM c_valid_md5 THEN
    RAISE EXCEPTION 'p6_1 aborted: mm_private.workout_prescription_valid is not the reviewed function (md5 %).', v_fn_valid;
  END IF;
  IF v_fn_immut IS DISTINCT FROM c_immut_md5 THEN
    RAISE EXCEPTION 'p6_1 aborted: mm_private.workout_prescription_immutable is not the reviewed function (md5 %).', v_fn_immut;
  END IF;
  IF has_function_privilege('anon', 'mm_private.workout_prescription_valid(jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'mm_private.workout_prescription_immutable()', 'EXECUTE') THEN
    RAISE EXCEPTION 'p6_1 aborted: helper privileges are wider than reviewed.';
  END IF;
  SELECT count(*) INTO v_set FROM public.workouts WHERE prescription IS NOT NULL;
  RAISE NOTICE 'p6_1: verified (% workouts with a snapshot).', v_set;
END
$mig$;
