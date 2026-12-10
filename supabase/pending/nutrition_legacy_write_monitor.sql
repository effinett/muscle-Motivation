-- PENDING DRAFT — NOT APPROVED, NOT APPLIED. Rollout step R2 (docs/nutrition-write-boundary-design.md).
-- Counts direct food_logs/foods writes made by client roles (i.e. app versions that bypass the
-- trusted boundary), per UTC day, table and operation. No user id, no row data, no food content.
-- Enforcement (R3) is considered only once these counts stay at zero after the new app is live.
BEGIN;

CREATE TABLE public.nutrition_legacy_write_counts (
  day date NOT NULL,
  table_name text NOT NULL CHECK (table_name IN ('food_logs', 'foods')),
  op text NOT NULL CHECK (op IN ('INSERT', 'UPDATE')),
  n bigint NOT NULL DEFAULT 0 CHECK (n >= 0),
  PRIMARY KEY (day, table_name, op)
);
ALTER TABLE public.nutrition_legacy_write_counts ENABLE ROW LEVEL SECURITY;   -- no policies: no client access
REVOKE ALL ON TABLE public.nutrition_legacy_write_counts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.nutrition_legacy_write_counts TO service_role;

-- Monitor health (review 2026-12-09): a failed count is never silent. Each failure is recorded here
-- (error code only, no row data) and raised as a WARNING in the database log. Zero legacy counts are
-- trusted only together with zero failures and the canary procedure in the release doc (§5, R2 gate).
CREATE TABLE public.nutrition_legacy_monitor_failures (
  day date NOT NULL,
  error_code text NOT NULL CHECK (error_code ~ '^[0-9A-Z]{5}$'),
  n bigint NOT NULL DEFAULT 0 CHECK (n >= 0),
  PRIMARY KEY (day, error_code)
);
ALTER TABLE public.nutrition_legacy_monitor_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nutrition_legacy_monitor_failures FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.nutrition_legacy_monitor_failures TO service_role;

-- The only SECURITY DEFINER function in this package: it must write a table clients cannot touch.
-- No arguments, fixed empty search_path, increments one counter, and never blocks the write.
CREATE FUNCTION public.nutrition_count_legacy_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Inside a SECURITY DEFINER function current_user is the owner, so the caller's role is read from
  -- the session's role setting (PostgREST sets it per request with SET LOCAL ROLE).
  IF current_setting('role', true) IN ('anon', 'authenticated') THEN
    BEGIN
      INSERT INTO public.nutrition_legacy_write_counts AS c (day, table_name, op, n)
      VALUES ((now() AT TIME ZONE 'utc')::date, TG_TABLE_NAME, TG_OP, 1)
      ON CONFLICT (day, table_name, op) DO UPDATE SET n = c.n + 1;
    EXCEPTION WHEN others THEN
      -- Monitoring must never break a member's save, but a failure must never look like "zero".
      RAISE WARNING 'nutrition_legacy_monitor_failed sqlstate=%', SQLSTATE;
      BEGIN
        INSERT INTO public.nutrition_legacy_monitor_failures AS f (day, error_code, n)
        VALUES ((now() AT TIME ZONE 'utc')::date, SQLSTATE, 1)
        ON CONFLICT (day, error_code) DO UPDATE SET n = f.n + 1;
      EXCEPTION WHEN others THEN
        RAISE WARNING 'nutrition_legacy_monitor_failure_unrecorded sqlstate=%', SQLSTATE;
      END;
    END;
  END IF;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION public.nutrition_count_legacy_write() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER nutrition_count_legacy_write AFTER INSERT OR UPDATE ON public.food_logs
  FOR EACH ROW EXECUTE FUNCTION public.nutrition_count_legacy_write();
CREATE TRIGGER nutrition_count_legacy_write AFTER INSERT OR UPDATE ON public.foods
  FOR EACH ROW EXECUTE FUNCTION public.nutrition_count_legacy_write();

-- One-row health check for the R2 gate (service_role only). Every column must be true before zero
-- counts are relied on; see the release doc for the canary that proves end-to-end counting.
CREATE VIEW public.nutrition_legacy_monitor_health WITH (security_invoker = true) AS
SELECT
  (SELECT count(*) FROM pg_catalog.pg_trigger t
     WHERE t.tgname = 'nutrition_count_legacy_write' AND t.tgenabled = 'O'
       AND t.tgrelid IN ('public.food_logs'::regclass, 'public.foods'::regclass)) = 2 AS triggers_enabled,
  EXISTS (SELECT 1 FROM pg_catalog.pg_proc p WHERE p.oid = 'public.nutrition_count_legacy_write()'::regprocedure
            AND p.prosecdef) AS counter_present,
  NOT EXISTS (SELECT 1 FROM public.nutrition_legacy_monitor_failures) AS no_failures,
  (SELECT max(day) FROM public.nutrition_legacy_monitor_failures) AS last_failure_day;
REVOKE ALL ON TABLE public.nutrition_legacy_monitor_health FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.nutrition_legacy_monitor_health TO service_role;

COMMIT;
