-- workout_session_inactivity  (PENDING — not applied; owner approval required)
-- Workout auto-close (owner decisions 2026-12-29): offer Resume / Save / Discard after 3 idle hours; after
-- 12 idle hours keep the workout as INCOMPLETE and recoverable.
--
-- An incomplete workout is "parked": parked_at is set and `completed` stays FALSE. Every reader that gives
-- credit (history, weekly count, streak, personal records, progression, plateau, beginner ramp) already
-- requires completed = true, so a parked workout can never earn any. No share of sets done changes that.
--
-- What it adds. No existing row is changed: historical rows keep NULL in all three columns.
--   1. workouts.last_activity_at  time of the last meaningful change (server clock). NULL = not tracked (legacy).
--      workouts.active_seconds    training time so far; a gap of 3 hours or more adds nothing. NULL = unknown.
--      workouts.parked_at         when the workout was set aside as incomplete. NULL = not parked.
--      The first two default to now() / 0 for NEW rows only. CHECK: a parked workout is never completed.
--      workouts.session_rev       counts every meaningful change to an unfinished workout, parked ones included, and
--                                 every park and resume. It is what a Save or Discard is checked against.
--   2. Trigger workout_session_tick on workout_sets and workout_exercises. Meaningful = a set added, removed or
--      ticked, its reps or weight changed, an exercise added, removed or swapped. Renumbering, notes and
--      renames do not count. A finished workout is never touched. On a parked one only session_rev moves: a late
--      sync from another device keeps its sets, and the workout stays parked with its time unchanged.
--   3. Trigger workout_session_finish on workouts. Completing a parked workout is REFUSED (55000): it must be
--      resumed first, whatever the client sends, even parked_at = NULL in the same statement. Otherwise it sets
--      duration_minutes from active_seconds, so a workout left open for two days is not saved as 48 hours.
--      Unknown training time is saved as NULL, never as a guess.
--      Trigger workout_session_keep refuses a signed-in client's direct DELETE of a parked workout (an old page):
--      only workout_session can discard one. Account deletion and server roles are unaffected.
--   4. public.workout_session(action, workout, rev), SECURITY INVOKER (RLS decides every row), authenticated only:
--        settle   parks the caller's own workouts idle for 12 hours; returns those and the open one
--        save     parks one workout now          resume   reopens a parked or idle one
--        discard  deletes one unfinished workout, only when the person chose to
--      Save and Discard carry the session_rev the person was shown. If anything moved on since (a set logged,
--      parked or resumed on another device), they answer 'changed' and write nothing. Discard locks the
--      exercises and sets first, so it waits for a set that is being saved and then sees it.
--      Nothing is ever deleted automatically, and a legacy workout (last_activity_at NULL) is never parked by itself.
-- It takes the same per-person lock as public.start_workout (p6_3).
-- Order: apply BEFORE p6_3, which reads parked_at. Any app version works before and after this migration.
-- One DO statement. Safe to run twice.
DO $mig$
DECLARE
  v_cols int; v_objs int;
BEGIN
  IF to_regnamespace('mm_private') IS NULL THEN
    RAISE EXCEPTION 'workout_session aborted: schema mm_private is missing.';
  END IF;
  SELECT count(*) INTO v_cols FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'workouts'
     AND (column_name, udt_name) IN (('last_activity_at', 'timestamptz'), ('active_seconds', 'int4'), ('parked_at', 'timestamptz'), ('session_rev', 'int4'));
  v_objs := (to_regprocedure('mm_private.workout_session_tick()') IS NOT NULL)::int
          + (to_regprocedure('mm_private.workout_session_finish()') IS NOT NULL)::int
          + (to_regprocedure('mm_private.workout_session_keep()') IS NOT NULL)::int
          + (to_regprocedure('public.workout_session(text,uuid,integer)') IS NOT NULL)::int
          + (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O'
              AND tgname IN ('workout_sets_session_tick', 'workout_exercises_session_tick', 'workouts_session_finish', 'workouts_session_keep'))
          + (SELECT count(*) FROM pg_constraint WHERE conrelid = 'public.workouts'::regclass AND convalidated
              AND conname IN ('workouts_parked_not_completed', 'workouts_active_seconds_check'));
  IF v_cols = 4 AND v_objs = 10 THEN
    RAISE NOTICE 'workout_session REPLAY: already applied. No change.';
    RETURN;
  ELSIF v_cols <> 0 OR v_objs <> 0 THEN
    RAISE EXCEPTION 'workout_session aborted: partial state (% columns, % objects). Nothing changed.', v_cols, v_objs;
  END IF;

  ALTER TABLE public.workouts
    ADD COLUMN last_activity_at timestamptz,
    ADD COLUMN active_seconds integer,
    ADD COLUMN parked_at timestamptz,
    ADD COLUMN session_rev integer NOT NULL DEFAULT 0,
    ADD CONSTRAINT workouts_active_seconds_check CHECK (active_seconds IS NULL OR active_seconds >= 0),
    ADD CONSTRAINT workouts_parked_not_completed CHECK (parked_at IS NULL OR NOT completed);
  -- Defaults only after the columns exist, so no historical row is given an invented time.
  ALTER TABLE public.workouts ALTER COLUMN last_activity_at SET DEFAULT now(), ALTER COLUMN active_seconds SET DEFAULT 0;
  COMMENT ON COLUMN public.workouts.last_activity_at IS 'Server time of the last meaningful change to an unfinished workout. NULL = started before tracking existed; never auto-parked.';
  COMMENT ON COLUMN public.workouts.active_seconds IS 'Training time so far, without gaps of 3 hours or more. NULL = unknown.';
  COMMENT ON COLUMN public.workouts.parked_at IS 'Set aside as incomplete and resumable. completed stays false, so it never earns history, record, weekly, progression or ramp credit.';

  COMMENT ON COLUMN public.workouts.session_rev IS 'Moves with every meaningful change to an unfinished workout and every park or resume. Compared by workout_session save and discard.';

  CREATE FUNCTION mm_private.workout_session_tick() RETURNS trigger
    LANGUAGE plpgsql SET search_path = ''
  AS $f$
  DECLARE wid uuid; we uuid;
  BEGIN
    IF TG_TABLE_NAME = 'workout_sets' THEN
      IF TG_OP = 'UPDATE' AND NEW.reps IS NOT DISTINCT FROM OLD.reps
         AND NEW.weight_lbs IS NOT DISTINCT FROM OLD.weight_lbs AND NEW.completed IS NOT DISTINCT FROM OLD.completed THEN
        RETURN NULL;
      END IF;
      IF TG_OP = 'DELETE' THEN we := OLD.workout_exercise_id; ELSE we := NEW.workout_exercise_id; END IF;
      SELECT e.workout_id INTO wid FROM public.workout_exercises e WHERE e.id = we;
    ELSE
      IF TG_OP = 'UPDATE' AND NEW.exercise_id IS NOT DISTINCT FROM OLD.exercise_id
         AND NEW.user_exercise_id IS NOT DISTINCT FROM OLD.user_exercise_id AND NEW.exercise_name IS NOT DISTINCT FROM OLD.exercise_name THEN
        RETURN NULL;
      END IF;
      IF TG_OP = 'DELETE' THEN wid := OLD.workout_id; ELSE wid := NEW.workout_id; END IF;
    END IF;
    IF wid IS NULL THEN RETURN NULL; END IF;   -- the workout itself is being deleted
    UPDATE public.workouts w
       SET session_rev = w.session_rev + 1,
           active_seconds = CASE
             WHEN w.parked_at IS NOT NULL THEN w.active_seconds
             WHEN w.last_activity_at IS NULL THEN        -- legacy: known only while the start is recent
               CASE WHEN now() - w.created_at < interval '3 hours' THEN greatest(0, extract(epoch FROM now() - w.created_at))::int END
             WHEN now() - w.last_activity_at < interval '3 hours' THEN w.active_seconds + greatest(0, extract(epoch FROM now() - w.last_activity_at))::int
             ELSE w.active_seconds END,
           last_activity_at = CASE WHEN w.parked_at IS NOT NULL THEN w.last_activity_at ELSE greatest(w.last_activity_at, now()) END
     WHERE w.id = wid AND NOT w.completed AND w.created_at IS DISTINCT FROM now();   -- not while start_workout is still creating it
    RETURN NULL;
  END
  $f$;
  REVOKE ALL ON FUNCTION mm_private.workout_session_tick() FROM PUBLIC, anon, authenticated, service_role;
  CREATE TRIGGER workout_sets_session_tick AFTER INSERT OR UPDATE OR DELETE ON public.workout_sets
    FOR EACH ROW EXECUTE FUNCTION mm_private.workout_session_tick();
  CREATE TRIGGER workout_exercises_session_tick AFTER INSERT OR UPDATE OR DELETE ON public.workout_exercises
    FOR EACH ROW EXECUTE FUNCTION mm_private.workout_session_tick();

  CREATE FUNCTION mm_private.workout_session_finish() RETURNS trigger
    LANGUAGE plpgsql SET search_path = ''
  AS $f$
  BEGIN
    IF NEW.completed AND NOT OLD.completed THEN
      IF OLD.parked_at IS NOT NULL THEN
        RAISE EXCEPTION 'workout_session: this workout was saved as incomplete; resume it before finishing' USING ERRCODE = '55000';
      END IF;
      NEW.active_seconds := CASE
        WHEN OLD.last_activity_at IS NULL THEN
          CASE WHEN now() - OLD.created_at < interval '3 hours' THEN greatest(0, extract(epoch FROM now() - OLD.created_at))::int END
        WHEN now() - OLD.last_activity_at < interval '3 hours' THEN OLD.active_seconds + greatest(0, extract(epoch FROM now() - OLD.last_activity_at))::int
        ELSE OLD.active_seconds END;
      NEW.duration_minutes := NEW.active_seconds / 60;
    END IF;
    RETURN NEW;
  END
  $f$;
  REVOKE ALL ON FUNCTION mm_private.workout_session_finish() FROM PUBLIC, anon, authenticated, service_role;
  CREATE TRIGGER workouts_session_finish BEFORE UPDATE OF completed ON public.workouts
    FOR EACH ROW EXECUTE FUNCTION mm_private.workout_session_finish();

  CREATE FUNCTION mm_private.workout_session_keep() RETURNS trigger
    LANGUAGE plpgsql SET search_path = ''
  AS $f$
  BEGIN
    IF OLD.parked_at IS NOT NULL AND current_user IN ('authenticated', 'anon')
       AND coalesce(current_setting('mm.workout_session', true), '') <> 'on' THEN
      RAISE EXCEPTION 'workout_session: a workout saved as incomplete is discarded only through workout_session' USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END
  $f$;
  REVOKE ALL ON FUNCTION mm_private.workout_session_keep() FROM PUBLIC, anon, authenticated, service_role;
  CREATE TRIGGER workouts_session_keep BEFORE DELETE ON public.workouts
    FOR EACH ROW EXECUTE FUNCTION mm_private.workout_session_keep();

  CREATE FUNCTION public.workout_session(p_action text, p_workout uuid DEFAULT NULL, p_rev integer DEFAULT NULL) RETURNS jsonb
    LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
  AS $f$
  DECLARE
    c_offer CONSTANT interval := interval '3 hours';
    c_park  CONSTANT interval := interval '12 hours';
    uid uuid := auth.uid();
    w public.workouts; ids uuid[]; v_active jsonb; v_parked jsonb; v_other uuid;
  BEGIN
    IF uid IS NULL THEN RAISE EXCEPTION 'workout_session: not signed in' USING ERRCODE = '28000'; END IF;
    IF p_action IS NULL OR p_action NOT IN ('settle', 'save', 'resume', 'discard') OR (p_action <> 'settle' AND p_workout IS NULL) THEN
      RAISE EXCEPTION 'workout_session: malformed request' USING ERRCODE = '22023';
    END IF;
    -- One session change at a time per person, across devices and tabs (start_workout takes it too).
    PERFORM pg_advisory_xact_lock(hashtextextended('mm.start_workout:' || uid::text, 0));

    IF p_action = 'settle' THEN
      -- The WHERE is re-checked after any concurrent set is committed, so a workout that just moved is not parked.
      WITH done AS (
        UPDATE public.workouts x SET parked_at = now(), session_rev = x.session_rev + 1, duration_minutes = x.active_seconds / 60
         WHERE x.user_id = uid AND NOT x.completed AND x.parked_at IS NULL AND x.last_activity_at < now() - c_park
        RETURNING x.id)
      SELECT array_agg(id) INTO ids FROM done;
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'date', x.date,
               'sets_done', (SELECT count(*) FROM public.workout_sets s JOIN public.workout_exercises e ON e.id = s.workout_exercise_id
                              WHERE e.workout_id = x.id AND s.completed)) ORDER BY x.created_at DESC), '[]'::jsonb)
        INTO v_parked FROM public.workouts x WHERE x.id = ANY (ids);
      SELECT jsonb_build_object('id', x.id, 'name', x.name, 'rev', x.session_rev, 'tracked', x.last_activity_at IS NOT NULL,
               'offer', now() - coalesce(x.last_activity_at, x.created_at) >= c_offer,
               'idle_seconds', greatest(0, extract(epoch FROM now() - coalesce(x.last_activity_at, x.created_at)))::int,
               'active_seconds', x.active_seconds, 'program_slug', x.program_slug, 'session_key', x.session_key, 'template_id', x.template_id,
               'sets_done', (SELECT count(*) FROM public.workout_sets s JOIN public.workout_exercises e ON e.id = s.workout_exercise_id
                              WHERE e.workout_id = x.id AND s.completed),
               'sets_total', (SELECT count(*) FROM public.workout_sets s JOIN public.workout_exercises e ON e.id = s.workout_exercise_id
                              WHERE e.workout_id = x.id))
        INTO v_active FROM public.workouts x
       WHERE x.user_id = uid AND NOT x.completed AND x.parked_at IS NULL ORDER BY x.created_at DESC LIMIT 1;
      RETURN jsonb_build_object('status', 'ok', 'active', v_active, 'parked', v_parked);
    END IF;

    IF p_action IN ('save', 'discard') THEN
      -- Same order as a set write (exercise, set, workout): wait for one in flight, then see its session_rev.
      PERFORM 1 FROM public.workout_exercises e WHERE e.workout_id = p_workout ORDER BY e.id FOR UPDATE;
      PERFORM 1 FROM public.workout_sets s JOIN public.workout_exercises e ON e.id = s.workout_exercise_id
        WHERE e.workout_id = p_workout ORDER BY s.id FOR UPDATE OF s;
    END IF;
    SELECT * INTO w FROM public.workouts x WHERE x.id = p_workout AND x.user_id = uid FOR UPDATE;
    IF w.id IS NULL THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
    IF w.completed THEN RETURN jsonb_build_object('status', 'finished'); END IF;

    IF p_action = 'resume' THEN
      SELECT x.id INTO v_other FROM public.workouts x
       WHERE x.user_id = uid AND NOT x.completed AND x.parked_at IS NULL AND x.id <> w.id LIMIT 1;
      IF v_other IS NOT NULL AND w.parked_at IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'active_exists', 'workout_id', v_other);
      END IF;
      -- The idle gap is not training time: only the clock restarts.
      UPDATE public.workouts x SET parked_at = NULL, last_activity_at = now(), session_rev = x.session_rev + 1, duration_minutes = NULL,
             active_seconds = CASE WHEN w.parked_at IS NULL AND now() - w.last_activity_at < c_offer
               THEN x.active_seconds + greatest(0, extract(epoch FROM now() - w.last_activity_at))::int ELSE x.active_seconds END
       WHERE x.id = w.id;
      RETURN jsonb_build_object('status', 'resumed');
    END IF;

    IF p_action = 'save' AND w.parked_at IS NOT NULL THEN RETURN jsonb_build_object('status', 'saved'); END IF;
    IF w.session_rev IS DISTINCT FROM p_rev THEN RETURN jsonb_build_object('status', 'changed'); END IF;
    IF p_action = 'discard' THEN
      PERFORM set_config('mm.workout_session', 'on', true);
      DELETE FROM public.workouts x WHERE x.id = w.id;
      PERFORM set_config('mm.workout_session', 'off', true);
      RETURN jsonb_build_object('status', 'discarded');
    END IF;
    w.active_seconds := CASE
      WHEN w.last_activity_at IS NULL THEN
        CASE WHEN now() - w.created_at < c_offer THEN greatest(0, extract(epoch FROM now() - w.created_at))::int END
      WHEN now() - w.last_activity_at < c_offer THEN w.active_seconds + greatest(0, extract(epoch FROM now() - w.last_activity_at))::int
      ELSE w.active_seconds END;
    UPDATE public.workouts x SET parked_at = now(), session_rev = x.session_rev + 1, active_seconds = w.active_seconds, duration_minutes = w.active_seconds / 60 WHERE x.id = w.id;
    RETURN jsonb_build_object('status', 'saved');
  END
  $f$;
  REVOKE ALL ON FUNCTION public.workout_session(text, uuid, integer) FROM PUBLIC, anon, service_role;
  GRANT EXECUTE ON FUNCTION public.workout_session(text, uuid, integer) TO authenticated;
  RAISE NOTICE 'workout_session FRESH: applied.';
END
$mig$;
