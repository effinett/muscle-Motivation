-- phase_439h_p6_2 RECOVERY (PENDING — not applied). Removes what p6_2 adds, in any partial state.
-- Refuses while any profile holds a stated ability: those are the person's own answers and are
-- never discarded by a recovery. Clear them only with owner approval, then run this.
DO $rec$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN RAISE EXCEPTION 'p6_2 recovery aborted: public.profiles is missing.'; END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'movement_abilities') THEN
    -- Lock first, so no answer can be saved between the check and the drop (owner round 4).
    LOCK TABLE public.profiles IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE movement_abilities IS NOT NULL) THEN
      RAISE EXCEPTION 'p6_2 recovery aborted: % profiles have stated abilities; nothing removed.', (SELECT count(*) FROM public.profiles WHERE movement_abilities IS NOT NULL);
    END IF;
  END IF;
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_movement_abilities_shape;
  ALTER TABLE public.profiles DROP COLUMN IF EXISTS movement_abilities;
  DROP FUNCTION IF EXISTS mm_private.movement_abilities_valid(jsonb);
  RAISE NOTICE 'p6_2 recovery: removed.';
END
$rec$;
