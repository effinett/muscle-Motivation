-- phase_439h_p6_2_profiles_movement_abilities  (PENDING — not applied; a proposal)
-- Roadmap 4.3.9H phase 6, owner round 3 (2026-12-17): the smallest place to keep a movement
-- ability the person has stated about themselves, e.g. "I can do a chin-up". Owner approval is
-- required for this file on its own; nothing reads or writes the column until a reviewed surface does.
--
-- Abilities are independent of equipment, experience and Program eligibility, and nothing infers
-- them. Shape: {"v":1,"items":[{"code":"chin_up","can":true}, ...]}, codes from
-- program-variants.js ABILITY_REQUIREMENTS (session-loader.js ABILITY_CODES), each at most once,
-- at most 50 items. NULL = never asked (today's behaviour: every gated movement keeps its
-- slot's options or fallback). A new code needs a reviewed migration that widens the check.
-- Written by the person through the existing own-row profile policies. One DO statement.
-- Requires mm_private (p5_1).
DO $mig$
DECLARE v_type text; v_null text; v_def text; v_set int; v_has_fn boolean; v_has_con boolean;
  c_valid_md5 constant text := 'bcf4cbd50fd64fdaf94466997f6ee886';
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN RAISE EXCEPTION 'p6_2 aborted: public.profiles is missing.'; END IF;
  IF to_regnamespace('mm_private') IS NULL THEN RAISE EXCEPTION 'p6_2 aborted: schema mm_private is missing; apply p5_1 first.'; END IF;
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'movement_abilities';
  v_has_fn := to_regprocedure('mm_private.movement_abilities_valid(jsonb)') IS NOT NULL;
  v_has_con := EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_movement_abilities_shape');
  IF v_type IS NULL THEN
    IF v_has_fn OR v_has_con THEN RAISE EXCEPTION 'p6_2 aborted: partial state (helper or check without the column); run the recovery file.'; END IF;
    CREATE FUNCTION mm_private.movement_abilities_valid(p jsonb) RETURNS boolean
      LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $f$
    DECLARE it jsonb; seen text[] := '{}'; c text;
    BEGIN
      IF p IS NULL THEN RETURN true; END IF;
      IF jsonb_typeof(p) <> 'object' THEN RETURN false; END IF;
      IF (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p) k) IS DISTINCT FROM ARRAY['items','v'] THEN RETURN false; END IF;
      IF p->'v' IS DISTINCT FROM '1'::jsonb OR jsonb_typeof(p->'items') <> 'array' OR jsonb_array_length(p->'items') > 50 THEN RETURN false; END IF;
      FOR it IN SELECT value FROM jsonb_array_elements(p->'items') LOOP
        IF jsonb_typeof(it) <> 'object' THEN RETURN false; END IF;
        IF (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(it) k) IS DISTINCT FROM ARRAY['can','code'] THEN RETURN false; END IF;
        IF jsonb_typeof(it->'code') <> 'string' OR jsonb_typeof(it->'can') <> 'boolean' THEN RETURN false; END IF;
        c := it->>'code';
        IF c <> ALL (ARRAY['chin_up','chin_up_top','dip','hang_knee_raise','hang_leg_raise','pistol_squat','pull_up']) THEN RETURN false; END IF;
        IF c = ANY (seen) THEN RETURN false; END IF;
        seen := seen || c;
      END LOOP;
      RETURN true;
    END $f$;
    REVOKE ALL ON FUNCTION mm_private.movement_abilities_valid(jsonb) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION mm_private.movement_abilities_valid(jsonb) TO authenticated, service_role;
    ALTER TABLE public.profiles ADD COLUMN movement_abilities jsonb;
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_movement_abilities_shape CHECK (mm_private.movement_abilities_valid(movement_abilities));
    RAISE NOTICE 'p6_2 FRESH: profiles.movement_abilities added.';
  ELSE
    RAISE NOTICE 'p6_2 REPLAY: profiles.movement_abilities exists; verifying, no change.';
  END IF;
  COMMENT ON COLUMN public.profiles.movement_abilities IS 'Movement abilities the person stated (roadmap 4.3.9H phase 6). {"v":1,"items":[{"code","can"}]}; codes = program-variants.js ABILITY_REQUIREMENTS. NULL = never asked: gated movements keep their slot options or fallback. Never inferred from equipment, experience or eligibility.';
  SELECT udt_name, is_nullable, column_default INTO v_type, v_null, v_def FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'movement_abilities';
  IF v_type IS DISTINCT FROM 'jsonb' OR v_null <> 'YES' OR v_def IS NOT NULL THEN
    RAISE EXCEPTION 'p6_2 aborted: profiles.movement_abilities is %/% default %, expected nullable jsonb with no default.', v_type, v_null, v_def;
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.profiles'::regclass AND conname = 'profiles_movement_abilities_shape')
     IS DISTINCT FROM 'CHECK (mm_private.movement_abilities_valid(movement_abilities))' THEN
    RAISE EXCEPTION 'p6_2 aborted: profiles_movement_abilities_shape is missing or not the reviewed check.';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = to_regprocedure('mm_private.movement_abilities_valid(jsonb)')) IS DISTINCT FROM c_valid_md5 THEN
    RAISE EXCEPTION 'p6_2 aborted: mm_private.movement_abilities_valid is missing or not the reviewed function.';
  END IF;
  IF has_function_privilege('anon', 'mm_private.movement_abilities_valid(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'p6_2 aborted: anon can execute mm_private.movement_abilities_valid.';
  END IF;
  -- The full security state, not just the body digest (owner round 4).
  IF (SELECT count(*) FROM pg_proc f JOIN pg_language l ON l.oid = f.prolang
       WHERE f.oid = 'mm_private.movement_abilities_valid(jsonb)'::regprocedure AND l.lanname = 'plpgsql' AND NOT f.prosecdef
         AND f.provolatile = 'i' AND f.proparallel = 's' AND f.proconfig = ARRAY['search_path=""'] AND f.prorettype = 'boolean'::regtype
         AND f.proowner = (SELECT nspowner FROM pg_namespace WHERE nspname = 'mm_private')) <> 1 THEN
    RAISE EXCEPTION 'p6_2 aborted: mm_private.movement_abilities_valid''s language, security, volatility, search_path, return type or owner is not the reviewed one.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
              WHERE f.oid = 'mm_private.movement_abilities_valid(jsonb)'::regprocedure AND a.privilege_type = 'EXECUTE'
                AND a.grantee <> f.proowner AND a.grantee NOT IN (SELECT oid FROM pg_roles WHERE rolname IN ('authenticated', 'service_role'))) THEN
    RAISE EXCEPTION 'p6_2 aborted: mm_private.movement_abilities_valid EXECUTE grantees differ from the reviewed ones.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.profiles'::regclass) THEN
    RAISE EXCEPTION 'p6_2 aborted: row-level security is off on public.profiles.';
  END IF;
  SELECT count(*) INTO v_set FROM public.profiles WHERE movement_abilities IS NOT NULL;
  RAISE NOTICE 'p6_2: verified (% profiles with a value).', v_set;
END
$mig$;
