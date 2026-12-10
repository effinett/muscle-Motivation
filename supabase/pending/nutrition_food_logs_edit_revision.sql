-- PENDING DRAFT — NOT APPROVED, NOT APPLIED. Do not run against production or any shared database.
-- Nutrition atomic serving edits, slice 1 of the #189 design: a server-maintained per-row revision
-- for public.food_logs. Owner authorized draft implementation and isolated testing only (2026-12-08);
-- applying this migration needs its own explicit approval.
--
-- Behaviour:
--   * edit_revision is 1 on insert and OLD + 1 on every update, whatever the client sends. Legacy
--     clients keep writing unchanged; each of their writes invalidates a revision a new editor holds.
--   * This does NOT stop a legacy client's unguarded write from overwriting a newer edit; that needs
--     the enforcement-boundary decision in docs/nutrition-atomic-serving-edit-design.md.
--   * Existing rows start at 1. No nutrition value is read, interpreted or changed.
--   * updated_at stays display metadata; it is not the concurrency token.
--   * Deleting a reusable food sets linked logs' food_id to NULL (FK ON DELETE SET NULL), which is an
--     update: it advances those logs' revisions, so an open edit of such a log gets a conflict.
--     Intended — the link the editor saw has changed.
--   * Superusers and table owners can disable triggers; those writers are governed separately.
BEGIN;

ALTER TABLE public.food_logs
  ADD COLUMN edit_revision bigint NOT NULL DEFAULT 1
  CONSTRAINT food_logs_edit_revision_positive CHECK (edit_revision > 0);

CREATE FUNCTION public.food_logs_set_edit_revision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.edit_revision := 1;
  ELSE
    IF OLD.edit_revision >= 9223372036854775807 THEN
      RAISE EXCEPTION 'food_logs.edit_revision exhausted' USING ERRCODE = '22003';
    END IF;
    NEW.edit_revision := OLD.edit_revision + 1;
  END IF;
  RETURN NEW;
END
$$;

-- Trigger functions are not checked for EXECUTE when they fire; nobody needs to call it directly.
REVOKE ALL ON FUNCTION public.food_logs_set_edit_revision() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER food_logs_set_edit_revision
  BEFORE INSERT OR UPDATE ON public.food_logs
  FOR EACH ROW EXECUTE FUNCTION public.food_logs_set_edit_revision();

COMMIT;
