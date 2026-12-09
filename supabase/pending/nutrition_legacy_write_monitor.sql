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
      NULL;   -- monitoring must never break a member's save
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

COMMIT;
