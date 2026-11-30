-- Saved prescription per logged exercise: rep range + set count
-- (owner approvals 2026-11-30; target_sets added after the PR #148 review)
--
-- The plateau rule compares only workouts trained against the SAME prescribed
-- rep range. Until now the range shown on the workout screen's Goal row was
-- never saved: re-reading the Program or template returns today's
-- prescription, not the one the user actually trained against.
--
-- workout.html now writes the range the workout displayed when it creates a
-- workout_exercises row; workout.html and workout-complete.html read it back.
--
-- target_sets is the set count that workout PRESCRIBED for the exercise, after
-- any workout-length override (a 30-min session can prescribe 3 sets where 60
-- min prescribes 4). It separates a completed shorter prescription (resets the
-- plateau baseline) from an unfinished workout at the same prescription
-- (skipped). NULL for hand-added exercises, which have no prescribed count.
--
-- Additive only:
--   • three nullable columns, no default, NO backfill. Legacy rows stay NULL
--     and are never treated as comparable, so they can't count toward a
--     Plateau or a lighter-session suggestion.
--   • CHECK constraints: range both NULL or 1 ≤ low ≤ high; target_sets NULL
--     or a positive integer.
--   • no RLS change. The existing workout_exercises row policies already cover
--     every column of a row the user owns.
--
-- Release order: apply this migration FIRST, then deploy the app code that
-- selects and inserts reps_low / reps_high.
--
-- NOT applied to production (kept in supabase/pending/ until it is). On release:
-- apply, move into supabase/migrations/ under the recorded version, update the
-- README count and regenerate schema/current-schema.sql.

ALTER TABLE public.workout_exercises
  ADD COLUMN IF NOT EXISTS reps_low  integer,
  ADD COLUMN IF NOT EXISTS reps_high integer,
  ADD COLUMN IF NOT EXISTS target_sets integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'workout_exercises_rep_range_chk'
       AND conrelid = 'public.workout_exercises'::regclass
  ) THEN
    ALTER TABLE public.workout_exercises
      ADD CONSTRAINT workout_exercises_rep_range_chk CHECK (
        (reps_low IS NULL AND reps_high IS NULL)
        OR (reps_low IS NOT NULL AND reps_high IS NOT NULL
            AND reps_low >= 1 AND reps_high >= reps_low)
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'workout_exercises_target_sets_chk'
       AND conrelid = 'public.workout_exercises'::regclass
  ) THEN
    ALTER TABLE public.workout_exercises
      ADD CONSTRAINT workout_exercises_target_sets_chk CHECK (target_sets IS NULL OR target_sets >= 1);
  END IF;
END $$;

COMMENT ON COLUMN public.workout_exercises.target_sets IS
  'Set count the workout prescribed for this exercise after any length override (NULL = none prescribed / legacy).';
COMMENT ON COLUMN public.workout_exercises.reps_low IS
  'Prescribed range low shown on the workout''s Goal row when this exercise was added (NULL = not saved / legacy).';
COMMENT ON COLUMN public.workout_exercises.reps_high IS
  'Prescribed range high shown on the workout''s Goal row when this exercise was added (NULL = not saved / legacy).';
