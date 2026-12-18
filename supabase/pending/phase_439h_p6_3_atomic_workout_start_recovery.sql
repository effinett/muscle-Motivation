-- phase_439h_p6_3 RECOVERY (PENDING — not applied). Removes what p6_3 adds, in any partial state.
-- Locks public.workouts first, so no Start can add a start_key between the check and the removal.
-- Refuses while any workout carries a start_key: that is the evidence the workout was created whole,
-- and it is never discarded by a recovery. Once one exists, roll forward.
DO $rec$
DECLARE v_n bigint;
BEGIN
  IF to_regclass('public.workouts') IS NULL THEN RAISE EXCEPTION 'p6_3 recovery aborted: public.workouts is missing.'; END IF;
  LOCK TABLE public.workouts IN ACCESS EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'start_key') THEN
    EXECUTE 'SELECT count(*) FROM public.workouts WHERE start_key IS NOT NULL' INTO v_n;
    IF v_n > 0 THEN RAISE EXCEPTION 'p6_3 recovery aborted: % workouts were started atomically; nothing removed (roll forward).', v_n; END IF;
  END IF;
  DROP FUNCTION IF EXISTS public.start_workout(jsonb);
  DROP TRIGGER IF EXISTS workouts_start_key_guard ON public.workouts;
  ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_start_digest_pair;
  ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_start_key_key;
  ALTER TABLE public.workouts DROP COLUMN IF EXISTS start_digest;
  ALTER TABLE public.workouts DROP COLUMN IF EXISTS start_key;
  DROP FUNCTION IF EXISTS mm_private.workout_start_key_guard();
  RAISE NOTICE 'p6_3 recovery: removed.';
END
$rec$;
