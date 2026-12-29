-- progress_measurements_and_custom_muscles  (PENDING — not applied; owner approval required)
-- One coordinated, additive change for the Progress body map.
--   measurement_logs  forearm and calf, and an optional left and right for upper arms, forearms, thighs
--                     and calves: ten empty columns, inches, the same 0–200 check as the other sites.
--                     arm_in and thigh_in keep meaning "side not recorded". No value is copied anywhere.
--   user_exercises    what a custom exercise trains: muscle_kind, primary_muscle, secondary_muscles.
--                     Every existing custom exercise stays unclassified (all empty).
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

  IF v_have = 13 AND v_checks = 12 THEN
    RAISE NOTICE 'progress_measurements_and_custom_muscles: already applied. No change.';
    RETURN;
  END IF;
  IF v_have <> 0 OR v_checks <> 0 THEN
    RAISE EXCEPTION 'progress_measurements_and_custom_muscles: partial state (% columns, % checks). Nothing changed.', v_have, v_checks;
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
