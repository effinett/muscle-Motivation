-- workout_session_inactivity_recovery  (never run automatically; owner approval only)
-- Removes workout_session_inactivity. Refuses while any workout is parked: without parked_at each would come
-- back as an open workout. Resume, finish or discard those first. The app falls back to its earlier behavior
-- by itself. Logged sets, saved durations and history are untouched. One DO statement.
DO $rec$
DECLARE v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'parked_at') THEN
    RAISE NOTICE 'workout_session recovery: already absent. No change.';
    RETURN;
  END IF;
  IF to_regprocedure('public.start_workout(jsonb)') IS NOT NULL THEN
    RAISE EXCEPTION 'workout_session recovery refused: public.start_workout (p6_3) reads parked_at. Recover p6_3 first.';
  END IF;
  LOCK TABLE public.workouts IN ACCESS EXCLUSIVE MODE;
  SELECT count(*) INTO v_n FROM public.workouts WHERE parked_at IS NOT NULL;
  IF v_n <> 0 THEN RAISE EXCEPTION 'workout_session recovery refused: % workouts are parked.', v_n; END IF;
  DROP FUNCTION public.workout_session(text, uuid, integer);
  DROP TRIGGER workout_sets_session_tick ON public.workout_sets;
  DROP TRIGGER workout_exercises_session_tick ON public.workout_exercises;
  DROP TRIGGER workouts_session_finish ON public.workouts;
  DROP TRIGGER workouts_session_keep ON public.workouts;
  DROP FUNCTION mm_private.workout_session_tick();
  DROP FUNCTION mm_private.workout_session_finish();
  DROP FUNCTION mm_private.workout_session_keep();
  ALTER TABLE public.workouts DROP CONSTRAINT workouts_parked_not_completed, DROP CONSTRAINT workouts_active_seconds_check,
    DROP COLUMN last_activity_at, DROP COLUMN active_seconds, DROP COLUMN parked_at, DROP COLUMN session_rev;
  RAISE NOTICE 'workout_session recovery: removed.';
END
$rec$;
