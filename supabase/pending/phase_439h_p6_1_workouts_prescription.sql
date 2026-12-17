-- phase_439h_p6_1_workouts_prescription  (PENDING — not applied; hand-written proposal, PR #203)
-- Roadmap 4.3.9H phase 6, beginner ramp (owner follow-up 2026-12-17). Adds one nullable column;
-- no existing row changes (every value starts NULL). Owner approval is required for this file
-- on its own: prepare, do not apply.
--
-- Why: the saved exercise rows cannot prove the original prescription. A swap rewrites a
-- workout_exercises row in place (keeping its target_sets) and a removal deletes it, so a
-- workout whose primary movement was swapped away or removed looks complete. The app writes
-- the final prescription once at Start ({"v":1,"items":[{"exercise_id","name","sets"}]},
-- ramp-exposure.js snapshotOf), behind ADAPTIVE_EQUIPMENT_GATE, and never on a swap, removal,
-- addition or resume. Only a workout with a valid snapshot counts toward the beginner ramp.
-- NULL = no snapshot (all history before this column, and every flags-off workout): such a
-- workout never counts — the conservative direction (the beginner keeps the ramp).
-- Written by the person through the existing own-row workouts policies; no new policy, grant,
-- index or trigger. One DO statement.
DO $mig$
DECLARE v_type text; v_null text; v_def text; v_set int;
BEGIN
  IF to_regclass('public.workouts') IS NULL THEN RAISE EXCEPTION 'p6_1 aborted: public.workouts is missing.'; END IF;
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'prescription';
  IF v_type IS NULL THEN
    ALTER TABLE public.workouts ADD COLUMN prescription jsonb;
    RAISE NOTICE 'p6_1 FRESH: workouts.prescription added.';
  ELSE
    RAISE NOTICE 'p6_1 REPLAY: workouts.prescription exists; verifying, no change.';
  END IF;
  COMMENT ON COLUMN public.workouts.prescription IS 'Original prescription snapshot written once at Start (roadmap 4.3.9H phase 6; ramp-exposure.js). {"v":1,"items":[{"exercise_id","name","sets"}]}. Never rewritten by a swap, removal, addition or resume. NULL = no snapshot: the workout never counts as beginner-ramp exposure.';
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'workouts' AND column_name = 'prescription';
  IF v_type IS DISTINCT FROM 'jsonb' OR v_null <> 'YES' OR v_def IS NOT NULL THEN
    RAISE EXCEPTION 'p6_1 aborted: workouts.prescription is %/% default %, expected nullable jsonb with no default.', v_type, v_null, v_def;
  END IF;
  SELECT count(*) INTO v_set FROM public.workouts WHERE prescription IS NOT NULL;
  RAISE NOTICE 'p6_1: verified (% workouts with a snapshot).', v_set;
END
$mig$;
