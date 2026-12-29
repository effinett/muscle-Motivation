-- progress_measurements_and_custom_muscles  (PENDING — not applied; owner approval required)
-- One coordinated, additive change for the Progress body map.
--   measurement_logs  forearm and calf, and an optional left and right for upper arms, forearms, thighs
--                     and calves: ten empty columns, inches, the same 0–200 check as the other sites.
--                     arm_in and thigh_in keep meaning "side not recorded". No value is copied anywhere.
--   user_exercises    what a custom exercise trains: muscle_kind, primary_muscle, secondary_muscles.
--                     Every existing custom exercise stays unclassified (all empty).
--   delete guard      an app version from before this change shows only the seven old sites, so its Delete
--                     would also remove a calf the person was never shown. A trigger keeps such an entry:
--                     the seven old values and the note go, the new ones stay. The new app shows everything
--                     and deletes through delete_measurement_log, which names what the person was shown and
--                     deletes nothing if the entry changed since. Account deletion and the service role are
--                     not affected. Both functions run with the caller's own rights, so row security decides.
-- No row, policy, grant or existing column changes. The app that is live today keeps working after it.
-- Apply BEFORE deploying code that writes these columns; that code reads either schema.
-- Safe to run twice. One DO statement, so it applies completely or not at all.
DO $mig$
DECLARE
  v_sites text[] := ARRAY['forearm_in','calf_in','arm_left_in','arm_right_in','forearm_left_in','forearm_right_in',
                          'thigh_left_in','thigh_right_in','calf_left_in','calf_right_in'];
  v_muscle text[] := ARRAY['muscle_kind','primary_muscle','secondary_muscles'];
  v_have int;
  v_checks int;
  v_guard int;
  v_words text := $w$ARRAY['Chest','Shoulders','Back','Biceps','Triceps','Forearms','Core','Glutes','Quads','Hamstrings','Calves','Neck']$w$;
  c text;
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);   -- give up rather than queue behind a long transaction
  SELECT count(*) INTO v_have FROM information_schema.columns
   WHERE table_schema = 'public'
     AND ((table_name = 'measurement_logs' AND column_name = ANY (v_sites))
       OR (table_name = 'user_exercises' AND column_name = ANY (v_muscle)));
  SELECT count(*) INTO v_checks FROM pg_constraint
   WHERE contype = 'c' AND convalidated
     AND ((conrelid = 'public.measurement_logs'::regclass
           AND (conname = 'measurement_logs_has_value_check' OR conname = ANY (SELECT 'measurement_logs_' || s || '_check' FROM unnest(v_sites) s)))
       OR (conrelid = 'public.user_exercises'::regclass AND conname = 'user_exercises_muscles_check'));
  SELECT count(*) INTO v_guard FROM (VALUES
      (to_regprocedure('public.keep_unseen_measurements()')::oid), (to_regprocedure('public.delete_measurement_log(uuid,jsonb,text)')::oid),
      ((SELECT oid FROM pg_trigger WHERE tgrelid = 'public.measurement_logs'::regclass AND tgname = 'measurement_logs_keep_unseen' AND tgenabled = 'O'))) g(x) WHERE x IS NOT NULL;

  IF v_have = 13 AND v_checks = 12 AND v_guard = 3 THEN
    RAISE NOTICE 'progress_measurements_and_custom_muscles: already applied. No change.';
    RETURN;
  END IF;
  IF v_have <> 0 OR v_checks <> 0 OR v_guard <> 0 THEN
    RAISE EXCEPTION 'progress_measurements_and_custom_muscles: partial state (% columns, % checks, % delete guard parts). Nothing changed.', v_have, v_checks, v_guard;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.measurement_logs'::regclass
                  AND conname = 'measurement_logs_any_site_check') THEN
    RAISE EXCEPTION 'progress_measurements_and_custom_muscles: 20261229000851 (shoulders) must be applied first. Nothing changed.';
  END IF;

  FOREACH c IN ARRAY v_sites LOOP
    EXECUTE format('ALTER TABLE public.measurement_logs ADD COLUMN %1$I numeric, ADD CONSTRAINT %2$I CHECK (%1$I IS NULL OR (%1$I > 0 AND %1$I < 200))',
                   c, 'measurement_logs_' || c || '_check');
  END LOOP;
  ALTER TABLE public.measurement_logs
    DROP CONSTRAINT measurement_logs_any_site_check,
    ADD CONSTRAINT measurement_logs_has_value_check CHECK (COALESCE(
      waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in, forearm_in, calf_in,
      arm_left_in, arm_right_in, forearm_left_in, forearm_right_in,
      thigh_left_in, thigh_right_in, calf_left_in, calf_right_in) IS NOT NULL);

  -- Returning NULL skips the delete. Only a signed-in person's own direct delete is looked at: a cascade runs
  -- as the table owner and the server as service_role.
  EXECUTE $fn$
    CREATE FUNCTION public.keep_unseen_measurements() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $body$
    BEGIN
      IF current_user <> 'authenticated' OR current_setting('app.delete_measurement_log', true) = OLD.id::text
         OR COALESCE(OLD.forearm_in, OLD.calf_in, OLD.arm_left_in, OLD.arm_right_in, OLD.forearm_left_in, OLD.forearm_right_in,
                     OLD.thigh_left_in, OLD.thigh_right_in, OLD.calf_left_in, OLD.calf_right_in) IS NULL THEN
        RETURN OLD;
      END IF;
      UPDATE public.measurement_logs SET waist_in = NULL, neck_in = NULL, shoulders_in = NULL, chest_in = NULL, hips_in = NULL,
             arm_in = NULL, thigh_in = NULL, note = NULL, updated_at = now() WHERE id = OLD.id;
      RETURN NULL;
    END $body$ $fn$;
  CREATE TRIGGER measurement_logs_keep_unseen BEFORE DELETE ON public.measurement_logs
    FOR EACH ROW EXECUTE FUNCTION public.keep_unseen_measurements();

  -- Exactly one of the two: p_seen, the entry as the person was shown it (every site and the note): delete the day
  -- only if it still says that. p_only, one site: delete only if that is the last value left. The row is locked
  -- before it is compared, so nothing can change in between. A site the caller does not name counts as not shown.
  -- Numbers are compared as a browser reads them. Returns 'deleted', 'changed' (nothing was touched) or 'missing'.
  EXECUTE $fn$
    CREATE FUNCTION public.delete_measurement_log(p_id uuid, p_seen jsonb DEFAULT NULL, p_only text DEFAULT NULL) RETURNS text
    LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $body$
    DECLARE v_row public.measurement_logs%ROWTYPE; v_changed boolean;
    BEGIN
      IF (p_seen IS NULL) = (p_only IS NULL) THEN
        RAISE EXCEPTION 'delete_measurement_log needs either p_seen or p_only' USING ERRCODE = '22023';
      END IF;
      SELECT * INTO v_row FROM public.measurement_logs m WHERE m.id = p_id AND m.user_id = (SELECT auth.uid()) FOR UPDATE;
      IF NOT FOUND THEN RETURN 'missing'; END IF;
      SELECT COALESCE(bool_or(CASE WHEN p_only IS NOT NULL THEN v.key <> p_only AND v.value IS NOT NULL
                                   ELSE v.value::float8 IS DISTINCT FROM (p_seen ->> v.key)::float8 END), false)
             OR (p_only IS NULL AND v_row.note IS DISTINCT FROM p_seen ->> 'note')
        INTO v_changed
        FROM jsonb_each_text(to_jsonb(v_row)) v WHERE right(v.key, 3) = '_in';
      IF v_changed THEN RETURN 'changed'; END IF;
      PERFORM set_config('app.delete_measurement_log', p_id::text, true);
      DELETE FROM public.measurement_logs m WHERE m.id = p_id;
      PERFORM set_config('app.delete_measurement_log', '', true);
      RETURN 'deleted';
    END $body$ $fn$;
  REVOKE ALL ON FUNCTION public.keep_unseen_measurements(), public.delete_measurement_log(uuid, jsonb, text) FROM PUBLIC, anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.delete_measurement_log(uuid, jsonb, text) TO authenticated;

  -- muscle_kind NULL = not chosen yet. 'muscle' needs one primary. 'full_body' has none and may list what it
  -- works. 'mobility', 'cardio' and 'other' list nothing, so they are never counted for a muscle.
  ALTER TABLE public.user_exercises
    ADD COLUMN muscle_kind text,
    ADD COLUMN primary_muscle text,
    ADD COLUMN secondary_muscles text[] NOT NULL DEFAULT '{}';
  EXECUTE format($ck$ALTER TABLE public.user_exercises ADD CONSTRAINT user_exercises_muscles_check CHECK (
    secondary_muscles <@ %1$s AND cardinality(secondary_muscles) <= 12 AND array_position(secondary_muscles, NULL) IS NULL
    AND CASE
      WHEN muscle_kind IS NULL THEN primary_muscle IS NULL AND cardinality(secondary_muscles) = 0
      WHEN muscle_kind = 'muscle' THEN primary_muscle IS NOT NULL AND primary_muscle = ANY (%1$s)
                                       AND NOT primary_muscle = ANY (secondary_muscles)
      WHEN muscle_kind = 'full_body' THEN primary_muscle IS NULL
      WHEN muscle_kind IN ('mobility','cardio','other') THEN primary_muscle IS NULL AND cardinality(secondary_muscles) = 0
      ELSE false END)$ck$, v_words);
  RAISE NOTICE 'progress_measurements_and_custom_muscles: applied.';
END
$mig$;
