-- measurement_logs_shoulders  (PENDING — not applied; owner approval required)
-- Adds one optional body measurement, shoulders, beside the six that exist.
-- Additive: a new empty column with the same 0–200 inch check as its siblings, and the "at least one
-- measurement" check replaced by measurement_logs_any_site_check, which counts it too. No row, policy, grant or other column changes.
-- Apply BEFORE merging the app change that reads the column. The current app keeps working either way.
-- Safe to run twice. One DO statement, so it applies completely or not at all.
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
              AND table_name = 'measurement_logs' AND column_name = 'shoulders_in') THEN
    IF (SELECT count(*) FROM pg_constraint WHERE conrelid = 'public.measurement_logs'::regclass
         AND contype = 'c' AND conname IN ('measurement_logs_shoulders_in_check', 'measurement_logs_any_site_check')
         AND pg_get_constraintdef(oid) LIKE '%shoulders_in%') <> 2 THEN
      RAISE EXCEPTION 'measurement_logs_shoulders: partial state. Nothing changed.';
    END IF;
    RAISE NOTICE 'measurement_logs_shoulders: already applied. No change.';
    RETURN;
  END IF;
  ALTER TABLE public.measurement_logs
    ADD COLUMN shoulders_in numeric,
    ADD CONSTRAINT measurement_logs_shoulders_in_check
      CHECK (shoulders_in IS NULL OR (shoulders_in > 0 AND shoulders_in < 200)),
    DROP CONSTRAINT measurement_logs_not_empty,
    ADD CONSTRAINT measurement_logs_any_site_check
      CHECK (COALESCE(waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in) IS NOT NULL);
  RAISE NOTICE 'measurement_logs_shoulders: applied.';
END
$mig$;
