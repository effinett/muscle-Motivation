-- phase_439h_p6_3_atomic_workout_start  (PENDING — not applied; hand-written proposal, PR #203)
-- Roadmap 4.3.9H phase 6, owner round 4 (2026-12-17): one transaction for the whole workout Start.
-- Revised 2026-12-29 (workout auto-close): a parked, incomplete workout (workouts.parked_at) never blocks a Start,
-- and a reused key says whether its workout is parked. Requires workout_session_inactivity.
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
--   1. workouts.start_key uuid and workouts.start_digest text, nullable, no default: the client's
--      idempotency key for one Start, and md5 of the exact request it was used with (minus the key).
--      UNIQUE (user_id, start_key), a PLAIN constraint (NULLs distinct, so every legacy row coexists);
--      CHECK both NULL or both set (digest = 32 lower-case hex).
--   2. BEFORE INSERT OR UPDATE trigger workouts_start_key_guard (mm_private.workout_start_key_guard):
--      - every INSERT into workouts (old clients' direct inserts included) takes the same per-user
--        transaction lock as start_workout, so a direct insert and an atomic Start never interleave;
--      - start_key/start_digest can be set only while start_workout's transaction-local flag
--        (mm.start_workout) is on, and are never changed afterwards, by any role;
--      - a direct (non-start_workout) INSERT of an unfinished workout is refused while the person has an
--        unfinished workout that start_workout created (an old client cannot open a parallel workout
--        next to an atomic one). With no atomic workout, direct inserts behave exactly as today.
--      LIMIT OF THIS EVIDENCE: the flag is a custom setting. Any role that can run SQL directly (a
--      database connection, an SQL console, the service role through SQL) can set it, so start_key IS
--      NOT NULL is evidence against writes through the API only, not independent proof that a row was
--      created by start_workout. The API exposes no way to set it (PostgREST runs no client SET).
--      start_key and start_digest are identity, never authorization: no policy, entitlement or grant
--      reads them, and RLS decides every row exactly as before. The CONTENT is client-authored (trust
--      model unchanged from p6_1).
--   3. public.start_workout(p jsonb) RETURNS jsonb — SECURITY INVOKER (RLS decides every write, exactly
--      as for the direct inserts it replaces), search_path ''. Validates the payload (exact keys; bounded
--      integers; lower-case uuids; a required, valid prescription whose items match the exercises one to one
--      in order: catalog id, name and target_sets; sets numbered 1..n), takes the per-user transaction lock
--      (two devices or tabs starting at once are serialized), then:
--      SET-COUNT INVARIANT (owner correction 2026-12-18): target_sets and the snapshot item's `sets` are
--      the ORIGINAL prescribed target and must be equal; the set rows are the validated resolved plan
--      (today's recommendation may add or drop sets), bounded 1..20 on their own and never compared with
--      the target. So a snapshot never follows the rows, and a legitimate recommendation is never refused.
--        - start_key already used, same request → {"status":"existing","workout_id","completed"} (retry, lost response)
--        - start_key already used, other request → {"status":"key_conflict","workout_id"}: nothing written
--          (a reused or forged key never stands in for a different Start)
--        - another unfinished workout exists    → {"status":"active_exists","workout_id"} (resume that one)
--        - otherwise inserts the workout, every exercise and every set → {"status":"created", ids...}
--      Any failure rolls the whole Start back: no orphaned parent, no partial list.
--      Targets run from 1 to 3600: reps, or seconds for timed work (the optional walk is stored as 600-900).
--   EXECUTE: authenticated only (PUBLIC and anon revoked).
-- No policy or table grant changes.
-- One DO statement.
DO $mig$
DECLARE
  v_type text; v_null text; v_def text; v_n int;
  c_guard_md5 CONSTANT text := '085e0cf5ac4b2f01ce2d69f6a0e87d07';
  c_start_md5 CONSTANT text := '3a3dd297bd965042b1205c25ff44c8cc';
  c_pair_def CONSTANT text := 'CHECK ((((start_key IS NULL) = (start_digest IS NULL)) AND ((start_digest IS NULL) OR (start_digest ~ ''^[0-9a-f]{32}$''::text))))';
  v_has_col boolean; v_has_con boolean; v_has_trg boolean; v_has_guard boolean; v_has_start boolean;
BEGIN
  IF to_regclass('public.workouts') IS NULL OR to_regclass('public.workout_exercises') IS NULL OR to_regclass('public.workout_sets') IS NULL THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts, workout_exercises or workout_sets is missing.';
  END IF;
  IF to_regprocedure('mm_private.workout_prescription_immutable()') IS NULL OR NOT EXISTS (
       SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'prescription') THEN
    RAISE EXCEPTION 'p6_3 aborted: apply p6_1 (workouts.prescription) first.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'parked_at') THEN
    RAISE EXCEPTION 'p6_3 aborted: apply workout_session_inactivity (workouts.parked_at) first.';
  END IF;

  v_has_col := EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name IN ('start_key', 'start_digest'));
  v_has_con := EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.workouts'::regclass AND conname IN ('workouts_start_key_key', 'workouts_start_digest_pair'));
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
        -- The same lock start_workout holds: a direct insert waits for an atomic Start and vice versa.
        PERFORM pg_advisory_xact_lock(hashtextextended('mm.start_workout:' || coalesce(NEW.user_id::text, ''), 0));
        IF coalesce(current_setting('mm.start_workout', true), '') = 'on' THEN
          IF NEW.start_key IS NULL OR NEW.start_digest IS NULL THEN
            RAISE EXCEPTION 'start_workout inserts carry their key and digest' USING ERRCODE = '23514';
          END IF;
        ELSE
          IF NEW.start_key IS NOT NULL OR NEW.start_digest IS NOT NULL THEN
            RAISE EXCEPTION 'workouts.start_key is set only by public.start_workout'
              USING ERRCODE = '42501';
          END IF;
          IF NOT coalesce(NEW.completed, false) AND EXISTS (
               SELECT 1 FROM public.workouts o
                WHERE o.user_id = NEW.user_id AND NOT o.completed AND o.parked_at IS NULL AND o.start_key IS NOT NULL) THEN
            RAISE EXCEPTION 'an unfinished workout started atomically exists: resume it instead'
              USING ERRCODE = '55000';
          END IF;
        END IF;
      ELSIF NEW.start_key IS DISTINCT FROM OLD.start_key OR NEW.start_digest IS DISTINCT FROM OLD.start_digest THEN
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
      c_uuid CONSTANT text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
      uid uuid := auth.uid();
      found_parked boolean; k uuid; w jsonb; ex jsonb; st jsonb; it jsonb; pres jsonb; dig text; f text; v jsonb;
      i int; j int; n numeric; d date; wid uuid; weid uuid; found_id uuid; found_dig text; found_done boolean;
      out_ex jsonb := '[]'::jsonb; set_ids jsonb; sid uuid; n_sets int := 0;
    BEGIN
      IF uid IS NULL THEN RAISE EXCEPTION 'start_workout: not signed in' USING ERRCODE = '28000'; END IF;
      IF p IS NULL OR jsonb_typeof(p) <> 'object'
         OR (SELECT array_agg(x ORDER BY x) FROM jsonb_object_keys(p) x) IS DISTINCT FROM ARRAY['exercises', 'start_key', 'workout'] THEN
        RAISE EXCEPTION 'start_workout: malformed request' USING ERRCODE = '22023';
      END IF;
      IF jsonb_typeof(p->'start_key') <> 'string' OR (p->>'start_key') !~ c_uuid THEN
        RAISE EXCEPTION 'start_workout: start_key must be a lower-case uuid' USING ERRCODE = '22023';
      END IF;
      k := (p->>'start_key')::uuid;

      -- The workout: exact keys, required strings with bounded length, a near-today ISO date.
      w := p->'workout';
      IF jsonb_typeof(w) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(w) x
           WHERE x NOT IN ('name', 'date', 'program_slug', 'session_key', 'mode', 'template_id', 'prescription')) THEN
        RAISE EXCEPTION 'start_workout: malformed workout' USING ERRCODE = '22023';
      END IF;
      FOREACH f IN ARRAY ARRAY['name', 'program_slug', 'session_key', 'mode'] LOOP
        IF jsonb_typeof(w->f) IS DISTINCT FROM 'string' OR length(w->>f) NOT BETWEEN 1 AND (CASE WHEN f = 'name' THEN 200 ELSE 64 END) THEN
          RAISE EXCEPTION 'start_workout: workout.% must be a non-empty string', f USING ERRCODE = '22023';
        END IF;
      END LOOP;
      IF jsonb_typeof(w->'date') IS DISTINCT FROM 'string' OR (w->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
        RAISE EXCEPTION 'start_workout: workout.date must be YYYY-MM-DD' USING ERRCODE = '22023';
      END IF;
      BEGIN d := (w->>'date')::date; EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'start_workout: workout.date is not a calendar date' USING ERRCODE = '22023';
      END;
      IF d NOT BETWEEN CURRENT_DATE - 2 AND CURRENT_DATE + 2 THEN
        RAISE EXCEPTION 'start_workout: workout.date must be within two days of today' USING ERRCODE = '22023';
      END IF;
      IF w ? 'template_id' AND jsonb_typeof(w->'template_id') <> 'null'
         AND (jsonb_typeof(w->'template_id') <> 'string' OR (w->>'template_id') !~ c_uuid) THEN
        RAISE EXCEPTION 'start_workout: workout.template_id must be a lower-case uuid' USING ERRCODE = '22023';
      END IF;
      -- The Start prescription is required here (this path exists only for prescribed Starts) and valid (p6_1).
      pres := w->'prescription';
      IF pres IS NULL OR jsonb_typeof(pres) <> 'object' OR NOT mm_private.workout_prescription_valid(pres) THEN
        RAISE EXCEPTION 'start_workout: a valid prescription is required' USING ERRCODE = '22023';
      END IF;

      IF jsonb_typeof(p->'exercises') <> 'array' OR jsonb_array_length(p->'exercises') NOT BETWEEN 1 AND 40 THEN
        RAISE EXCEPTION 'start_workout: 1 to 40 exercises' USING ERRCODE = '22023';
      END IF;
      IF jsonb_array_length(p->'exercises') <> jsonb_array_length(pres->'items') THEN
        RAISE EXCEPTION 'start_workout: the prescription and the exercises differ in length' USING ERRCODE = '22023';
      END IF;
      FOR i IN 0 .. jsonb_array_length(p->'exercises') - 1 LOOP
        ex := p->'exercises'->i;
        it := pres->'items'->i;
        IF jsonb_typeof(ex) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(ex) x
             WHERE x NOT IN ('exercise_name', 'exercise_id', 'user_exercise_id', 'reps_low', 'reps_high', 'target_sets', 'sets'))
           OR jsonb_typeof(ex->'exercise_name') IS DISTINCT FROM 'string' OR length(ex->>'exercise_name') NOT BETWEEN 1 AND 200
           OR jsonb_typeof(ex->'sets') IS DISTINCT FROM 'array' OR jsonb_array_length(ex->'sets') NOT BETWEEN 1 AND 20 THEN
          RAISE EXCEPTION 'start_workout: malformed exercise %', i + 1 USING ERRCODE = '22023';
        END IF;
        FOREACH f IN ARRAY ARRAY['exercise_id', 'user_exercise_id'] LOOP
          IF ex ? f AND jsonb_typeof(ex->f) <> 'null' AND (jsonb_typeof(ex->f) <> 'string' OR (ex->>f) !~ c_uuid) THEN
            RAISE EXCEPTION 'start_workout: exercise %: % must be a lower-case uuid', i + 1, f USING ERRCODE = '22023';
          END IF;
        END LOOP;
        FOREACH f IN ARRAY ARRAY['reps_low', 'reps_high', 'target_sets'] LOOP
          v := ex->f;
          IF v IS NOT NULL AND jsonb_typeof(v) <> 'null' THEN
            IF jsonb_typeof(v) <> 'number' THEN RAISE EXCEPTION 'start_workout: exercise %: % must be an integer', i + 1, f USING ERRCODE = '22023'; END IF;
            n := (v#>>'{}')::numeric;
            IF n <> trunc(n) OR n < 1 OR n > (CASE WHEN f = 'target_sets' THEN 20 ELSE 3600 END) THEN
              RAISE EXCEPTION 'start_workout: exercise %: % is out of range', i + 1, f USING ERRCODE = '22023';
            END IF;
          END IF;
        END LOOP;
        IF (jsonb_typeof(coalesce(ex->'reps_low', 'null')) = 'null') <> (jsonb_typeof(coalesce(ex->'reps_high', 'null')) = 'null')
           OR (ex->>'reps_low')::numeric > (ex->>'reps_high')::numeric THEN
          RAISE EXCEPTION 'start_workout: exercise %: rep range must be both or neither, low ≤ high', i + 1 USING ERRCODE = '22023';
        END IF;
        -- Snapshot ↔ exercise: same position, same catalog identity, same name, same target set count.
        -- The set ROWS are today's resolved plan and may differ from that target (bounded 1..20 above).
        IF jsonb_typeof(coalesce(ex->'target_sets', 'null')) <> 'number' OR (ex->>'target_sets')::numeric <> (it->>'sets')::numeric THEN
          RAISE EXCEPTION 'start_workout: exercise %: target_sets differs from the prescription', i + 1 USING ERRCODE = '22023';
        END IF;
        IF (it->>'exercise_id') IS DISTINCT FROM (ex->>'exercise_id') THEN
          RAISE EXCEPTION 'start_workout: exercise %: exercise_id differs from the prescription', i + 1 USING ERRCODE = '22023';
        END IF;
        IF jsonb_typeof(it->'name') = 'string' AND (it->>'name') IS DISTINCT FROM (ex->>'exercise_name') THEN
          RAISE EXCEPTION 'start_workout: exercise %: name differs from the prescription', i + 1 USING ERRCODE = '22023';
        END IF;
        -- Sets: exact keys, numbered 1..n in order, weight empty or a plausible load.
        FOR j IN 0 .. jsonb_array_length(ex->'sets') - 1 LOOP
          st := ex->'sets'->j;
          IF jsonb_typeof(st) <> 'object' OR EXISTS (SELECT 1 FROM jsonb_object_keys(st) x WHERE x NOT IN ('set_number', 'weight_lbs'))
             OR jsonb_typeof(st->'set_number') IS DISTINCT FROM 'number' OR (st->>'set_number')::numeric <> j + 1 THEN
            RAISE EXCEPTION 'start_workout: exercise %: sets must be numbered 1 to n', i + 1 USING ERRCODE = '22023';
          END IF;
          IF st ? 'weight_lbs' AND jsonb_typeof(st->'weight_lbs') <> 'null'
             AND (jsonb_typeof(st->'weight_lbs') <> 'number' OR (st->>'weight_lbs')::numeric NOT BETWEEN 0 AND 2000) THEN
            RAISE EXCEPTION 'start_workout: exercise %: set %: weight_lbs out of range', i + 1, j + 1 USING ERRCODE = '22023';
          END IF;
        END LOOP;
      END LOOP;
      dig := md5((p - 'start_key')::text);

      -- One Start at a time per person, across every device and tab (the insert trigger takes it too).
      PERFORM pg_advisory_xact_lock(hashtextextended('mm.start_workout:' || uid::text, 0));

      SELECT id, completed, start_digest, parked_at IS NOT NULL INTO found_id, found_done, found_dig, found_parked FROM public.workouts WHERE user_id = uid AND start_key = k;
      IF found_id IS NOT NULL THEN
        IF found_dig IS DISTINCT FROM dig THEN
          RETURN jsonb_build_object('status', 'key_conflict', 'workout_id', found_id);
        END IF;
        RETURN jsonb_build_object('status', 'existing', 'workout_id', found_id, 'completed', found_done, 'parked', found_parked);
      END IF;
      SELECT id INTO found_id FROM public.workouts WHERE user_id = uid AND NOT completed AND parked_at IS NULL ORDER BY created_at DESC LIMIT 1;
      IF found_id IS NOT NULL THEN RETURN jsonb_build_object('status', 'active_exists', 'workout_id', found_id); END IF;

      PERFORM set_config('mm.start_workout', 'on', true);
      INSERT INTO public.workouts (user_id, name, date, program_slug, session_key, mode, template_id, prescription, start_key, start_digest)
      VALUES (uid, w->>'name', d, w->>'program_slug', w->>'session_key', w->>'mode',
              (w->>'template_id')::uuid, pres, k, dig)
      RETURNING id INTO wid;
      PERFORM set_config('mm.start_workout', 'off', true);

      FOR i IN 0 .. jsonb_array_length(p->'exercises') - 1 LOOP
        ex := p->'exercises'->i;
        INSERT INTO public.workout_exercises (workout_id, exercise_name, order_index, exercise_id, user_exercise_id, reps_low, reps_high, target_sets)
        VALUES (wid, ex->>'exercise_name', i, (ex->>'exercise_id')::uuid, (ex->>'user_exercise_id')::uuid,
                (ex->>'reps_low')::int, (ex->>'reps_high')::int, (ex->>'target_sets')::int)
        RETURNING id INTO weid;
        set_ids := '[]'::jsonb;
        FOR j IN 0 .. jsonb_array_length(ex->'sets') - 1 LOOP
          st := ex->'sets'->j;
          INSERT INTO public.workout_sets (workout_exercise_id, set_number, weight_lbs, reps, completed)
          VALUES (weid, j + 1, (st->>'weight_lbs')::numeric, NULL, false)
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
    ALTER TABLE public.workouts ADD COLUMN start_digest text;
    ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_key_key UNIQUE (user_id, start_key);
    ALTER TABLE public.workouts ADD CONSTRAINT workouts_start_digest_pair CHECK (
      (start_key IS NULL) = (start_digest IS NULL) AND (start_digest IS NULL OR start_digest ~ '^[0-9a-f]{32}$'));
    CREATE TRIGGER workouts_start_key_guard BEFORE INSERT OR UPDATE ON public.workouts
      FOR EACH ROW EXECUTE FUNCTION mm_private.workout_start_key_guard();
    RAISE NOTICE 'p6_3 FRESH: workouts.start_key, start_digest, their guard and public.start_workout added.';
  ELSE
    RAISE NOTICE 'p6_3 REPLAY: workouts.start_key exists; verifying, no change.';
  END IF;

  COMMENT ON COLUMN public.workouts.start_key IS 'Idempotency key of the Start that created this workout (roadmap 4.3.9H phase 6, p6_3). Set through the API only by public.start_workout, which creates the workout, its exercises and its sets in one transaction; never changed. A role that can run SQL directly can set the guard flag, so this is evidence against API writes, not independent proof. NULL = started before p6_3 or by the direct inserts (not proven complete). Client-generated value: identity only, never authorization or entitlement.';
  COMMENT ON COLUMN public.workouts.start_digest IS 'md5 of the exact start_workout request (without start_key) that created this workout (p6_3). A retry with the same key and a different request is refused (key_conflict). Identity only, never authorization.';

  -- Verify the complete reviewed security state (FRESH and REPLAY alike); anything else aborts.
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'start_key';
  IF v_type IS DISTINCT FROM 'uuid' OR v_null <> 'YES' OR v_def IS NOT NULL THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts.start_key is %/% default %, expected nullable uuid with no default.', v_type, v_null, v_def;
  END IF;
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'start_digest';
  IF v_type IS DISTINCT FROM 'text' OR v_null <> 'YES' OR v_def IS NOT NULL THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts.start_digest is %/% default %, expected nullable text with no default.', v_type, v_null, v_def;
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.workouts'::regclass
        AND conname = 'workouts_start_digest_pair' AND contype = 'c' AND convalidated) IS DISTINCT FROM c_pair_def THEN
    RAISE EXCEPTION 'p6_3 aborted: workouts_start_digest_pair is missing or not the reviewed CHECK.';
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
