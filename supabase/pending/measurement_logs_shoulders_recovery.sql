-- measurement_logs_shoulders_recovery  (never run automatically; owner approval only)
-- Removes the shoulders column, only while nobody has saved a shoulder measurement. Before running it,
-- deploy an app version that does not read the column. One DO statement.
DO $rec$
DECLARE v_set int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                  AND table_name = 'measurement_logs' AND column_name = 'shoulders_in') THEN
    RAISE NOTICE 'measurement_logs_shoulders recovery: already absent. No change.';
    RETURN;
  END IF;
  LOCK TABLE public.measurement_logs IN ACCESS EXCLUSIVE MODE;
  SELECT count(*) INTO v_set FROM public.measurement_logs WHERE shoulders_in IS NOT NULL;
  IF v_set <> 0 THEN
    RAISE EXCEPTION 'measurement_logs_shoulders recovery refused: % entries have a shoulder measurement.', v_set;
  END IF;
  ALTER TABLE public.measurement_logs
    DROP CONSTRAINT measurement_logs_any_site_check,
    DROP COLUMN shoulders_in,
    ADD CONSTRAINT measurement_logs_not_empty
      CHECK (COALESCE(waist_in, neck_in, chest_in, hips_in, arm_in, thigh_in) IS NOT NULL);
  RAISE NOTICE 'measurement_logs_shoulders recovery: removed.';
END
$rec$;
