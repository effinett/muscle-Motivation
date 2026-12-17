-- phase_439h_p6_3_atomic_workout_start  (PENDING — not applied; hand-written proposal, PR #203)
-- Roadmap 4.3.9H phase 6, owner round 4 (2026-12-17): one transaction for the whole workout Start.
-- Owner approval is required for this file on its own: prepare, do not apply. Requires p6_1
-- (workouts.prescription and its immutability trigger), which requires p5_1 (mm_private).
--
-- Why: the Start writes a workouts row, then one workout_exercises row per exercise, then one
-- workout_sets row per set, each a separate request. Any interruption left a saved workout with an
-- incomplete exercise list, which Resume then rebuilt as if it were the session. A lost response made a
-- retry create a second workout. A parent-and-snapshot INSERT (p6_1) cannot fix that: only a database
-- transaction can.
--
-- What it adds (no existing row changes; every value starts NULL):
--   1. workouts.start_key uuid, nullable, no default: the client's idempotency key for one Start.
--      UNIQUE (user_id, start_key), a PLAIN constraint (NULLs distinct, so every legacy row coexists).
--   2. BEFORE INSERT OR UPDATE trigger workouts_start_key_guard (mm_private.workout_start_key_guard):
--      start_key can be set ONLY inside public.start_workout (a transaction-local flag that no API client
--      can set), and never changed afterwards, by any role. So start_key IS NOT NULL is server-enforced
--      evidence that the row and all its exercise and set rows were created in one transaction. The
--      CONTENT is still client-authored (trust model unchanged from p6_1).
--   3. public.start_workout(p jsonb) RETURNS jsonb — SECURITY INVOKER (RLS decides every write, exactly
--      as for the direct inserts it replaces), search_path ''. Validates the payload shape, takes a
--      per-user transaction lock (two devices starting at once are serialized), then:
--        - start_key already used by this user  → {"status":"existing","workout_id","completed"} (retry, lost response)
--        - another unfinished workout exists    → {"status":"active_exists","workout_id"} (resume that one)
--        - otherwise inserts the workout, every exercise and every set → {"status":"created", ids...}
--      Any failure rolls the whole Start back: no orphaned parent, no partial list.
--   EXECUTE: authenticated only (PUBLIC and anon revoked).
-- No policy or table grant changes.
-- One DO statement.
DO $mig$
DECLARE
  v_type text; v_null text; v_def text; v_n int;
  c_guard_md5 CONSTANT text := 'd4b833754c2cdc468f20492fddba7a84';
  c_start_md5 CONSTANT text := '0fcb39bfc78b96736175fdc4d704835c';
  v_has_col boolean; v_has_con boolean; v_has_trg boolean; v_has_guard boolean; v_has_start boolean;
BEGIN
  IF to_regclass('public.workouts') IS NULL OR to_regclass('public.workout_exercises') IS NULL OR to_regclass('public.workout_sets') IS NULL THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts, workout_exercises or workout_sets is missing.';
  END IF;
  IF to_regprocedure('mm_private.workout_prescription_immutable()') IS NULL OR NOT EXISTS (
       SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'prescription') THEN
    RAISE EXCEPTION 'p6_3 aborted: apply p6_1 (workouts.prescription) first.';
  END IF;

  v_has_col := EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'start_key');
  v_has_con := EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.workouts'::regclass AND conname = 'workouts_start_key_key');
  v_has_trg := EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.workouts'::regclass AND tgname = 'workouts_start_key_guard' AND NOT tgisinternal);
  v_has_guard := to_regprocedure('mm_private.workout_start_key_guard()') IS NOT NULL;
  v_has_start := to_regprocedure('public.start_workout(jsonb)') IS NOT NULL;

  IF NOT v_has_col THEN
    IF v_has_con OR v_has_trg OR v_has_guard OR v_has_start THEN
      RAISE EXCEPTION 'p6_3 aborted: partial state (objects exist without workouts.start_key). Nothing changed.';
    END IF;

    CREATE FUNCTION mm_private.workout_start_key_guard() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ''
    AS $f$
    BEGIN
      IF TG_OP = 'INSERT' THEN
        IF NEW.start_key IS NOT NULL AND coalesce(current_setting('mm.start_workout', true), '') <> 'on' THEN
          RAISE EXCEPTION 'workouts.start_key is set only by public.start_workout'
            USING ERRCODE = '42501';
        END IF;
      ELSIF NEW.start_key IS DISTINCT FROM OLD.start_key THEN
        RAISE EXCEPTION 'workouts.start_key is written once, at Start, and never changed'
          USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END
    $f$;
    REVOKE ALL ON FUNCTION mm_private.workout_start_key_guard() FROM PUBLIC, anon, authenticated, service_role;

    CREATE FUNCTION public.start_workout(p jsonb) RETURNS jsonb
      LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
    AS $f$
    DECLARE
      uid uuid := auth.uid();
      k uuid; w jsonb; ex jsonb; st jsonb; wid uuid; weid uuid; found_id uuid;
      out_ex jsonb := '[]'::jsonb; set_ids jsonb; sid uuid; n_sets int := 0; found_done boolean;
    BEGIN
      IF uid IS NULL THEN RAISE EXCEPTION 'start_workout: not signed in' USING ERRCODE = '28000'; END IF;
      IF p IS NULL OR jsonb_typeof(p) <> 'object'
         OR (SELECT array_agg(x ORDER BY x) FROM jsonb_object_keys(p) x) IS DISTINCT FROM ARRAY['exercises', 'start_key', 'workout'] THEN
        RAISE EXCEPTION 'start_workout: malformed request' USING ERRCODE = '22023';
      END IF;
      IF jsonb_typeof(p->'start_key') <> 'string' OR (p->>'start_key') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RAISE EXCEPTION 'start_workout: start_key must be a lower-case uuid' USING ERRCODE = '22023';
      END IF;
      k := (p->>'start_key')::uuid;
      w := p->'workout';
      IF jsonb_typeof(w) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(w) x
           WHERE x NOT IN ('name', 'date', 'program_slug', 'session_key', 'mode', 'template_id', 'prescription')) THEN
        RAISE EXCEPTION 'start_workout: malformed workout' USING ERRCODE = '22023';
      END IF;
      IF jsonb_typeof(p->'exercises') <> 'array' OR jsonb_array_length(p->'exercises') NOT BETWEEN 1 AND 40 THEN
        RAISE EXCEPTION 'start_workout: 1 to 40 exercises' USING ERRCODE = '22023';
      END IF;
      FOR ex IN SELECT value FROM jsonb_array_elements(p->'exercises') LOOP
        IF jsonb_typeof(ex) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(ex) x
             WHERE x NOT IN ('exercise_name', 'exercise_id', 'user_exercise_id', 'reps_low', 'reps_high', 'target_sets', 'sets'))
           OR jsonb_typeof(ex->'exercise_name') IS DISTINCT FROM 'string'
           OR jsonb_typeof(ex->'sets') IS DISTINCT FROM 'array' OR jsonb_array_length(ex->'sets') > 20 THEN
          RAISE EXCEPTION 'start_workout: malformed exercise' USING ERRCODE = '22023';
        END IF;
        FOR st IN SELECT value FROM jsonb_array_elements(ex->'sets') LOOP
          IF jsonb_typeof(st) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(st) x WHERE x NOT IN ('set_number', 'weight_lbs'))
             OR jsonb_typeof(st->'set_number') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION 'start_workout: malformed set' USING ERRCODE = '22023';
          END IF;
        END LOOP;
      END LOOP;

      -- One Start at a time per person, across every device and tab.
      PERFORM pg_advisory_xact_lock(hashtextextended('mm.start_workout:' || uid::text, 0));

      SELECT id, completed INTO found_id, found_done FROM public.workouts WHERE user_id = uid AND start_key = k;
      IF found_id IS NOT NULL THEN RETURN jsonb_build_object('status', 'existing', 'workout_id', found_id, 'completed', found_done); END IF;
      SELECT id INTO found_id FROM public.workouts WHERE user_id = uid AND NOT completed ORDER BY created_at DESC LIMIT 1;
      IF found_id IS NOT NULL THEN RETURN jsonb_build_object('status', 'active_exists', 'workout_id', found_id); END IF;

      PERFORM set_config('mm.start_workout', 'on', true);
      INSERT INTO public.workouts (user_id, name, date, program_slug, session_key, mode, template_id, prescription, start_key)
      VALUES (uid, w->>'name', coalesce((w->>'date')::date, CURRENT_DATE), w->>'program_slug', w->>'session_key', w->>'mode',
              (w->>'template_id')::uuid, nullif(w->'prescription', 'null'::jsonb), k)
      RETURNING id INTO wid;
      PERFORM set_config('mm.start_workout', 'off', true);

      FOR ex IN SELECT value FROM jsonb_array_elements(p->'exercises') WITH ORDINALITY AS e(value, ord) ORDER BY ord LOOP
        INSERT INTO public.workout_exercises (workout_id, exercise_name, order_index, exercise_id, user_exercise_id, reps_low, reps_high, target_sets)
        VALUES (wid, ex->>'exercise_name', jsonb_array_length(out_ex), (ex->>'exercise_id')::uuid, (ex->>'user_exercise_id')::uuid,
                (ex->>'reps_low')::int, (ex->>'reps_high')::int, (ex->>'target_sets')::int)
        RETURNING id INTO weid;
        set_ids := '[]'::jsonb;
        FOR st IN SELECT value FROM jsonb_array_elements(ex->'sets') LOOP
          INSERT INTO public.workout_sets (workout_exercise_id, set_number, weight_lbs, reps, completed)
          VALUES (weid, (st->>'set_number')::int, (st->>'weight_lbs')::numeric, NULL, false)
          RETURNING id INTO sid;
          set_ids := set_ids || jsonb_build_array(sid);
          n_sets := n_sets + 1;
        END LOOP;
        out_ex := out_ex || jsonb_build_array(jsonb_build_object('id', weid, 'set_ids', set_ids));
      END LOOP;
      RETURN jsonb_build_object('status', 'created', 'workout_id', wid, 'exercises', out_ex, 'sets', n_sets);
    END
    $f$;
    REVOKE ALL ON FUNCTION public.start_workout(jsonb) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.start_workout(jsonb) TO authenticated;

    ALTER TABLE public.workouts ADD COLUMN start_key uuid;
    ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_key_key UNIQUE (user_id, start_key);
    CREATE TRIGGER workouts_start_key_guard BEFORE INSERT OR UPDATE ON public.workouts
      FOR EACH ROW EXECUTE FUNCTION mm_private.workout_start_key_guard();
    RAISE NOTICE 'p6_3 FRESH: workouts.start_key, its guard and public.start_workout added.';
  ELSE
    RAISE NOTICE 'p6_3 REPLAY: workouts.start_key exists; verifying, no change.';
  END IF;

  COMMENT ON COLUMN public.workouts.start_key IS 'Idempotency key of the Start that created this workout (roadmap 4.3.9H phase 6, p6_3). Set only inside public.start_workout, which creates the workout, its exercises and its sets in one transaction; never changed. NULL = started before p6_3 or by the direct inserts (not proven complete). Client-generated value: identity only, never authorization.';

  -- Verify the complete reviewed security state (FRESH and REPLAY alike); anything else aborts.
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'start_key';
  IF v_type IS DISTINCT FROM 'uuid' OR v_null <> 'YES' OR v_def IS NOT NULL THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts.start_key is %/% default %, expected nullable uuid with no default.', v_type, v_null, v_def;
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.workouts'::regclass
        AND conname = 'workouts_start_key_key' AND contype = 'u' AND convalidated) IS DISTINCT FROM 'UNIQUE (user_id, start_key)' THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts_start_key_key is missing or not UNIQUE (user_id, start_key).';
  END IF;
  SELECT count(*) INTO v_n FROM pg_trigger t
   WHERE t.tgrelid = 'public.workouts'::regclass AND t.tgname = 'workouts_start_key_guard' AND NOT t.tgisinternal
     AND t.tgenabled = 'O' AND t.tgfoid = 'mm_private.workout_start_key_guard()'::regprocedure
     AND t.tgtype = 23 AND t.tgnargs = 0 AND t.tgqual IS NULL AND cardinality(t.tgattr::int2[]) = 0;   -- ROW | BEFORE | INSERT | UPDATE
  IF v_n <> 1 THEN RAISE EXCEPTION 'p6_3 aborted: trigger workouts_start_key_guard is missing, disabled or not the reviewed trigger.'; END IF;
  SELECT count(*) INTO v_n FROM pg_proc f JOIN pg_language l ON l.oid = f.prolang
   WHERE f.oid = 'mm_private.workout_start_key_guard()'::regprocedure AND l.lanname = 'plpgsql' AND NOT f.prosecdef
     AND f.provolatile = 'v' AND f.proconfig = ARRAY['search_path=""'] AND md5(f.prosrc) = c_guard_md5
     AND f.proowner = (SELECT nspowner FROM pg_namespace WHERE nspname = 'mm_private');
  IF v_n <> 1 THEN RAISE EXCEPTION 'p6_3 aborted: mm_private.workout_start_key_guard is not the reviewed function (body, language, security, search_path or owner).'; END IF;
  SELECT count(*) INTO v_n FROM pg_proc f JOIN pg_language l ON l.oid = f.prolang
   WHERE f.oid = 'public.start_workout(jsonb)'::regprocedure AND l.lanname = 'plpgsql' AND NOT f.prosecdef
     AND f.provolatile = 'v' AND f.proconfig = ARRAY['search_path=""'] AND md5(f.prosrc) = c_start_md5
     AND f.prorettype = 'jsonb'::regtype;
  IF v_n <> 1 THEN RAISE EXCEPTION 'p6_3 aborted: public.start_workout is not the reviewed function (body, language, SECURITY INVOKER, search_path or return type).'; END IF;
  IF has_function_privilege('anon', 'public.start_workout(jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.start_workout(jsonb)', 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
                 WHERE f.oid = 'public.start_workout(jsonb)'::regprocedure AND a.privilege_type = 'EXECUTE'
                   AND a.grantee <> f.proowner AND a.grantee NOT IN (SELECT oid FROM pg_roles WHERE rolname IN ('authenticated', 'service_role', 'postgres')))
     OR EXISTS (SELECT 1 FROM pg_proc f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
                 WHERE f.oid = 'mm_private.workout_start_key_guard()'::regprocedure AND a.privilege_type = 'EXECUTE' AND a.grantee <> f.proowner) THEN
    RAISE EXCEPTION 'p6_3 aborted: function privileges differ from the reviewed grants.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.workouts'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.workout_exercises'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.workout_sets'::regclass) THEN
    RAISE EXCEPTION 'p6_3 aborted: row-level security is off on a workout table; start_workout relies on it.';
  END IF;
  SELECT count(*) INTO v_n FROM public.workouts WHERE start_key IS NOT NULL;
  RAISE NOTICE 'p6_3: verified (% workouts started atomically).', v_n;
END
$mig$;
