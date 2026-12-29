-- progress_measurements_and_custom_muscles_recovery  (never run automatically; owner approval only)
-- Removes the thirteen columns and the delete guard, only while nobody has used one. Once a single value exists, roll forward.
-- The app reads either schema, so no other deployment has to come first. One DO statement.
-- Runs at READ COMMITTED only: a REPEATABLE READ or SERIALIZABLE transaction counts from an old snapshot, even
-- under the table lock, and would miss a value saved a moment ago.
DO $rec$
DECLARE v_logs int; v_ex int; v_have int;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'progress_measurements_and_custom_muscles recovery refused: run it at READ COMMITTED, not %. Nothing changed.', upper(current_setting('transaction_isolation'));
  END IF;
  PERFORM set_config('lock_timeout', '5s', true);
  SELECT count(*) INTO v_have FROM information_schema.columns
   WHERE table_schema = 'public'
     AND ((table_name = 'measurement_logs' AND column_name IN ('forearm_in','calf_in','arm_left_in','arm_right_in',
            'forearm_left_in','forearm_right_in','thigh_left_in','thigh_right_in','calf_left_in','calf_right_in'))
       OR (table_name = 'user_exercises' AND column_name IN ('muscle_kind','primary_muscle','secondary_muscles')));
  IF v_have = 0 THEN
    RAISE NOTICE 'progress_measurements_and_custom_muscles recovery: already absent. No change.';
    RETURN;
  END IF;
  IF v_have <> 13 THEN
    RAISE EXCEPTION 'progress_measurements_and_custom_muscles recovery refused: partial state (% columns).', v_have;
  END IF;
  LOCK TABLE public.measurement_logs, public.user_exercises IN ACCESS EXCLUSIVE MODE;
  SELECT count(*) INTO v_logs FROM public.measurement_logs
   WHERE COALESCE(forearm_in, calf_in, arm_left_in, arm_right_in, forearm_left_in, forearm_right_in,
                  thigh_left_in, thigh_right_in, calf_left_in, calf_right_in) IS NOT NULL;
  SELECT count(*) INTO v_ex FROM public.user_exercises WHERE muscle_kind IS NOT NULL;
  IF v_logs <> 0 OR v_ex <> 0 THEN
    RAISE EXCEPTION 'progress_measurements_and_custom_muscles recovery refused: % measurement entries and % custom exercises use the new columns.', v_logs, v_ex;
  END IF;
  DROP TRIGGER IF EXISTS measurement_logs_keep_unseen ON public.measurement_logs;
  DROP FUNCTION IF EXISTS public.keep_unseen_measurements();
  DROP FUNCTION IF EXISTS public.delete_measurement_log(uuid, jsonb, text);
  ALTER TABLE public.measurement_logs
    DROP CONSTRAINT measurement_logs_has_value_check,
    DROP COLUMN forearm_in, DROP COLUMN calf_in,
    DROP COLUMN arm_left_in, DROP COLUMN arm_right_in,
    DROP COLUMN forearm_left_in, DROP COLUMN forearm_right_in,
    DROP COLUMN thigh_left_in, DROP COLUMN thigh_right_in,
    DROP COLUMN calf_left_in, DROP COLUMN calf_right_in,
    ADD CONSTRAINT measurement_logs_any_site_check
      CHECK (COALESCE(waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in) IS NOT NULL);
  ALTER TABLE public.user_exercises
    DROP CONSTRAINT user_exercises_muscles_check,
    DROP COLUMN muscle_kind, DROP COLUMN primary_muscle, DROP COLUMN secondary_muscles;
  RAISE NOTICE 'progress_measurements_and_custom_muscles recovery: removed.';
END
$rec$;
