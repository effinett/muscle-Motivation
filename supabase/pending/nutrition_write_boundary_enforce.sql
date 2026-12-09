-- PENDING DRAFT — NOT APPROVED, NOT APPLIED. Rollout step R3 (docs/nutrition-write-boundary-design.md).
-- Only after: the boundary (slices 1-2) is live, the flag is on for everyone, every client write path
-- goes through it (nutrition-boundary-inventory.test.js), and R2 counts have stayed at zero.
-- Contains a PERMISSION CHANGE (revokes client TRUNCATE/TRIGGER) that needs its own approval.
--
-- From here, conflict safety for food_logs and foods can be claimed: a direct INSERT/UPDATE by a client
-- role (an outdated app) is refused with a refresh message; the boundary runs as service_role and
-- passes. Deletes stay direct. Referential actions run as the table owner and pass.
BEGIN;

DO $$ BEGIN
  IF to_regprocedure('public.nutrition_insert_log_v1(uuid,uuid,jsonb,jsonb,jsonb)') IS NULL
     OR to_regprocedure('public.nutrition_apply_log_edit_v1(uuid,uuid,bigint,jsonb,jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Apply nutrition_write_boundary_v1 before enforcement';
  END IF;
END $$;

CREATE FUNCTION public.nutrition_require_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'This version of the app is out of date. Refresh to save food changes.'
      USING ERRCODE = 'P0001', HINT = 'mm_refresh_required';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.nutrition_require_boundary() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER nutrition_require_boundary BEFORE INSERT OR UPDATE ON public.food_logs
  FOR EACH ROW EXECUTE FUNCTION public.nutrition_require_boundary();
CREATE TRIGGER nutrition_require_boundary BEFORE INSERT OR UPDATE ON public.foods
  FOR EACH ROW EXECUTE FUNCTION public.nutrition_require_boundary();

-- Row triggers do not fire on TRUNCATE; clients must not be able to truncate or add triggers.
REVOKE TRUNCATE, TRIGGER ON TABLE public.food_logs, public.foods FROM anon, authenticated;

COMMIT;
