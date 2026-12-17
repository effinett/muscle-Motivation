-- phase_439h_p6_1_workouts_prescription_recovery  (PENDING — not applied; hand-written proposal, PR #203)
-- Roadmap 4.3.9H phase 6. RECOVERY for p6_1. Never run automatically; owner approval only.
-- Removes the trigger, the shape check, both helpers and the column, only while no workout has a
-- snapshot (no saved evidence is lost). Once snapshots exist, roll forward instead. Before running
-- it, deploy a client that no longer sends prescription in the Start INSERT (or keep the flag off:
-- a flags-off client never sends it). One DO statement.
DO $rec$
DECLARE v_set int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                  AND table_name = 'workouts' AND column_name = 'prescription') THEN
    IF to_regprocedure('mm_private.workout_prescription_valid(jsonb)') IS NOT NULL
       OR to_regprocedure('mm_private.workout_prescription_immutable()') IS NOT NULL THEN
      RAISE EXCEPTION 'p6_1 recovery refused: partial state (helpers exist without the column). Nothing changed.';
    END IF;
    RAISE NOTICE 'p6_1 recovery: already absent. No change.'; RETURN;
  END IF;
  -- Lock first, so no Start can save a snapshot between the check and the drop (owner round 4).
  LOCK TABLE public.workouts IN ACCESS EXCLUSIVE MODE;
  SELECT count(*) INTO v_set FROM public.workouts WHERE prescription IS NOT NULL;
  IF v_set <> 0 THEN
    RAISE EXCEPTION 'p6_1 recovery refused: % workouts have a saved prescription snapshot.', v_set;
  END IF;
  DROP TRIGGER IF EXISTS workouts_prescription_immutable ON public.workouts;
  ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_prescription_shape;
  ALTER TABLE public.workouts DROP COLUMN prescription;
  DROP FUNCTION IF EXISTS mm_private.workout_prescription_immutable();
  DROP FUNCTION IF EXISTS mm_private.workout_prescription_valid(jsonb);
  RAISE NOTICE 'p6_1 recovery: trigger, check, helpers and column removed.';
END
$rec$;
