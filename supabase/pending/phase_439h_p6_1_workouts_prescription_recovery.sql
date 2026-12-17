-- phase_439h_p6_1_workouts_prescription_recovery  (PENDING — not applied; hand-written proposal, PR #203)
-- Roadmap 4.3.9H phase 6. RECOVERY for p6_1. Never run automatically; owner approval only.
-- Drops the column only while no workout has a snapshot (no saved evidence is lost).
-- Once snapshots exist, roll forward instead. One DO statement.
DO $rec$
DECLARE v_set int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                  AND table_name = 'workouts' AND column_name = 'prescription') THEN
    RAISE NOTICE 'p6_1 recovery: column already absent. No change.'; RETURN;
  END IF;
  SELECT count(*) INTO v_set FROM public.workouts WHERE prescription IS NOT NULL;
  IF v_set <> 0 THEN
    RAISE EXCEPTION 'p6_1 recovery refused: % workouts have a saved prescription snapshot.', v_set;
  END IF;
  ALTER TABLE public.workouts DROP COLUMN prescription;
  RAISE NOTICE 'p6_1 recovery: column dropped.';
END
$rec$;
