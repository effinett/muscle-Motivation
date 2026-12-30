-- Muscle Motivation — current database structure snapshot (schema only, NO data).
-- Covers schema "public" (tables, columns, constraints, indexes, RLS, policies,
-- functions, triggers, grants, comments), the auth.users sign-up trigger and the
-- ensure_rls event trigger.
-- Generated from a throwaway rebuild verified IDENTICAL to production by catalog
-- fingerprint (Checkpoint 3B, 2026-10-01). Target: a NEW, empty Supabase project
-- (Supabase provides roles, the auth schema and extensions itself).
-- Contains no rows, no users, no secrets.
SET check_function_bodies = false;
SET client_min_messages = warning;

-- ── Functions ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_measurement_log(p_id uuid, p_seen jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
    DECLARE v_row public.measurement_logs%ROWTYPE;
    BEGIN
      SELECT * INTO v_row FROM public.measurement_logs m WHERE m.id = p_id AND m.user_id = (SELECT auth.uid()) FOR UPDATE;
      IF NOT FOUND THEN RETURN 'missing'; END IF;
      IF v_row.note IS DISTINCT FROM p_seen ->> 'note'
         OR (SELECT bool_or(v.value::float8 IS DISTINCT FROM (p_seen ->> v.key)::float8) FROM jsonb_each_text(to_jsonb(v_row)) v WHERE right(v.key, 3) = '_in') THEN
        RETURN 'changed';
      END IF;
      PERFORM set_config('app.delete_measurement_log', p_id::text, true);
      DELETE FROM public.measurement_logs m WHERE m.id = p_id;
      PERFORM set_config('app.delete_measurement_log', '', true);
      RETURN 'deleted';
    END $function$;

CREATE OR REPLACE FUNCTION public.enforce_fav_custom_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.user_exercise_id is not null then
    if not exists (
      select 1 from public.user_exercises ue
      where ue.id = new.user_exercise_id and ue.user_id = new.user_id
    ) then
      raise exception 'user_exercise_id % is not owned by user %', new.user_exercise_id, new.user_id
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.enforce_pr_custom_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.user_exercise_id is not null then
    if not exists (
      select 1 from public.user_exercises ue
      where ue.id = new.user_exercise_id and ue.user_id = new.user_id
    ) then
      raise exception 'user_exercise_id % is not owned by user %', new.user_exercise_id, new.user_id
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.enforce_we_custom_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.user_exercise_id is not null then
    if not exists (
      select 1 from public.user_exercises ue
      join public.workouts w on w.id = new.workout_id
      where ue.id = new.user_exercise_id and ue.user_id = w.user_id
    ) then
      raise exception 'user_exercise_id % is not owned by the workout owner', new.user_exercise_id
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, full_name, onboarding_complete)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.keep_unseen_measurements()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
    BEGIN
      IF current_user <> 'authenticated' OR current_setting('app.delete_measurement_log', true) = OLD.id::text
         OR COALESCE(OLD.forearm_in, OLD.calf_in, OLD.arm_left_in, OLD.arm_right_in, OLD.forearm_left_in, OLD.forearm_right_in,
                     OLD.thigh_left_in, OLD.thigh_right_in, OLD.calf_left_in, OLD.calf_right_in) IS NULL THEN
        RETURN OLD;
      END IF;
      UPDATE public.measurement_logs SET waist_in = NULL, neck_in = NULL, shoulders_in = NULL, chest_in = NULL, hips_in = NULL,
             arm_in = NULL, thigh_in = NULL, note = NULL, updated_at = now() WHERE id = OLD.id;
      RETURN NULL;
    END $function$;

CREATE OR REPLACE FUNCTION public.protect_stripe_customer_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin', 'supabase_auth_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.stripe_customer_id := NULL;
  ELSE
    NEW.stripe_customer_id := OLD.stripe_customer_id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

-- ── Tables ─────────────────────────────────────────────────
CREATE TABLE public."ai_usage" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "route" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."body_fat_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "body_fat_pct" numeric NOT NULL,
  "logged_on" date NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."body_weight_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "weight_lbs" numeric NOT NULL,
  "logged_on" date DEFAULT CURRENT_DATE NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);
CREATE TABLE public."exercises" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "equipment" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "aliases" text[] DEFAULT '{}'::text[],
  "primary_muscle" text NOT NULL,
  "secondary_muscles" text[] DEFAULT '{}'::text[],
  "movement_pattern" text,
  "force_type" text,
  "difficulty" text,
  "is_bodyweight" boolean DEFAULT false,
  "is_unilateral" boolean DEFAULT false,
  "default_unit" text DEFAULT 'lb'::text,
  "tracking_type" text DEFAULT 'weight_reps'::text,
  "instructions" text,
  "tips" text,
  "is_active" boolean DEFAULT true,
  "updated_at" timestamp with time zone DEFAULT now(),
  "is_assisted" boolean DEFAULT false NOT NULL
);
CREATE TABLE public."food_corrections" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "schema_version" integer DEFAULT 1 NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "raw_query" text,
  "norm_query" text NOT NULL,
  "intent_key" text,
  "incorrect_key" text,
  "corrected_key" text NOT NULL,
  "incorrect_meta" jsonb,
  "corrected_meta" jsonb,
  "source_surface" text,
  "provenance" text,
  "confidence_before" text,
  "ambiguity" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reinforcement_count" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_used_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."food_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "food_id" uuid,
  "name" text NOT NULL,
  "date" date DEFAULT CURRENT_DATE NOT NULL,
  "meal" text NOT NULL,
  "servings" numeric DEFAULT 1 NOT NULL,
  "calories" numeric,
  "protein" numeric,
  "carbs" numeric,
  "fat" numeric,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "brand" text,
  "source" text DEFAULT 'manual'::text NOT NULL,
  "usda_fdc_id" text,
  "serving_description" text,
  "serving_amount" numeric,
  "grams" numeric,
  "fiber" numeric,
  "sugar" numeric,
  "raw_source_data" jsonb,
  "serving_unit" text,
  "gtin_upc" text
);
CREATE TABLE public."food_search_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event" text NOT NULL,
  "query" text NOT NULL,
  "result_count" smallint DEFAULT 0 NOT NULL,
  "picked_rank" smallint,
  "picked_source" text,
  "via" text,
  "schema_version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."foods" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" text NOT NULL,
  "default_calories" numeric,
  "default_protein" numeric,
  "default_carbs" numeric,
  "default_fat" numeric,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "brand" text,
  "source" text DEFAULT 'manual'::text NOT NULL,
  "usda_fdc_id" text,
  "serving_description" text,
  "default_fiber" numeric,
  "default_sugar" numeric
);
CREATE TABLE public."funnel_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "event" text NOT NULL,
  "funnel_id" text NOT NULL,
  "route" text,
  "detail" text,
  "schema_version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."leads" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "source" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."measurement_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "logged_on" date NOT NULL,
  "waist_in" numeric,
  "neck_in" numeric,
  "chest_in" numeric,
  "hips_in" numeric,
  "arm_in" numeric,
  "thigh_in" numeric,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "shoulders_in" numeric,
  "forearm_in" numeric,
  "calf_in" numeric,
  "arm_left_in" numeric,
  "arm_right_in" numeric,
  "forearm_left_in" numeric,
  "forearm_right_in" numeric,
  "thigh_left_in" numeric,
  "thigh_right_in" numeric,
  "calf_left_in" numeric,
  "calf_right_in" numeric
);
CREATE TABLE public."personal_records" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "exercise_name" text NOT NULL,
  "best_weight" numeric,
  "best_reps" integer,
  "best_volume" numeric,
  "best_estimated_1rm" numeric,
  "source_workout_id" uuid,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "exercise_id" uuid,
  "user_exercise_id" uuid
);
CREATE TABLE public."profiles" (
  "id" uuid NOT NULL,
  "full_name" text,
  "age" integer,
  "gender" text,
  "height_cm" numeric,
  "weight_kg" numeric,
  "goal_type" text,
  "goal_calories" integer,
  "goal_protein" integer,
  "goal_steps" integer,
  "goal_water" numeric,
  "goal_sleep" numeric,
  "tier" text DEFAULT 'free'::text,
  "stripe_customer_id" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "weight_lbs" numeric,
  "body_fat_pct" numeric,
  "goal" text,
  "activity_level" numeric,
  "training_days" integer,
  "timeline" text,
  "maintenance_calories" integer,
  "target_calories" integer,
  "protein_target" integer,
  "fat_target" integer,
  "carb_target" integer,
  "training_split" text,
  "goal_summary" text,
  "onboarding_complete" boolean DEFAULT false,
  "active_program" text,
  "goal_weight_lbs" numeric,
  "training_experience" text,
  "gym_access" text,
  "workout_minutes" smallint
);
CREATE TABLE public."program_routines" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "program_id" uuid NOT NULL,
  "routine_id" uuid NOT NULL,
  "session_key" text NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "legacy_program_workout_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "length_plan" jsonb
);
CREATE TABLE public."program_workouts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "program_slug" text NOT NULL,
  "session_key" text NOT NULL,
  "session_name" text NOT NULL,
  "exercises" jsonb NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);
CREATE TABLE public."programs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "goal" text,
  "difficulty" text,
  "duration_weeks" integer,
  "recommended_days_per_week" integer,
  "equipment_summary" text,
  "included_with_membership" boolean DEFAULT false NOT NULL,
  "standalone_purchasable" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'draft'::text NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "page_path" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."purchases" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "product" text NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "stripe_session_id" text,
  "stripe_subscription_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "current_period_end" timestamp with time zone,
  "stripe_payment_intent_id" text,
  "cancel_at_period_end" boolean DEFAULT false NOT NULL
);
CREATE TABLE public."saved_meals" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" text NOT NULL,
  "items" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."usda_search_cache" (
  "cache_key" text NOT NULL,
  "body" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."user_exercise_favorites" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "exercise_id" uuid,
  "user_exercise_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."user_exercises" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" text NOT NULL,
  "category" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "normalized_name" text GENERATED ALWAYS AS (btrim(regexp_replace(regexp_replace(lower(name), '[''`’‘]'::text, ''::text, 'g'::text), '[^a-z0-9]+'::text, ' '::text, 'g'::text))) STORED,
  "archived_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now(),
  "muscle_kind" text,
  "primary_muscle" text,
  "secondary_muscles" text[] DEFAULT '{}'::text[] NOT NULL
);
CREATE TABLE public."user_food_favorites" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "food_key" text NOT NULL,
  "food_name" text NOT NULL,
  "brand_name" text,
  "source" text,
  "fdc_id" bigint,
  "gtin_upc" text,
  "serving_unit" text,
  "serving_qty" numeric,
  "calories" numeric,
  "protein_g" numeric,
  "carbs_g" numeric,
  "fat_g" numeric,
  "raw_food" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public."user_programs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "program_slug" text NOT NULL,
  "training_days" integer DEFAULT 3 NOT NULL,
  "schedule_keys" text[] NOT NULL,
  "current_index" integer DEFAULT 0 NOT NULL,
  "started_at" date DEFAULT CURRENT_DATE NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now()
);
CREATE TABLE public."workout_exercises" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workout_id" uuid NOT NULL,
  "exercise_name" text NOT NULL,
  "order_index" integer DEFAULT 0 NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "exercise_id" uuid,
  "user_exercise_id" uuid,
  "reps_low" integer,
  "reps_high" integer,
  "target_sets" integer
);
CREATE TABLE public."workout_sets" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workout_exercise_id" uuid NOT NULL,
  "set_number" integer NOT NULL,
  "weight_lbs" numeric,
  "reps" integer,
  "completed" boolean DEFAULT false NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "is_warmup" boolean DEFAULT false
);
CREATE TABLE public."workout_templates" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" text NOT NULL,
  "exercises" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_program_slug" text,
  "times_used" integer DEFAULT 0 NOT NULL,
  "last_used_at" timestamp with time zone,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "description" text,
  "goal" text,
  "difficulty" text,
  "tags" text[] DEFAULT '{}'::text[] NOT NULL,
  "is_platform" boolean DEFAULT false NOT NULL,
  "visibility" text DEFAULT 'private'::text NOT NULL,
  "source_workout_id" uuid
);
CREATE TABLE public."workouts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" text,
  "date" date DEFAULT CURRENT_DATE NOT NULL,
  "notes" text,
  "duration_minutes" integer,
  "completed" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "updated_at" timestamp with time zone DEFAULT now(),
  "program_slug" text,
  "session_key" text,
  "mode" text,
  "template_id" uuid
);

-- ── Primary keys, unique, check and exclusion constraints ────
ALTER TABLE public."ai_usage" ADD CONSTRAINT "ai_usage_pkey" PRIMARY KEY (id);
ALTER TABLE public."body_fat_logs" ADD CONSTRAINT "body_fat_logs_pkey" PRIMARY KEY (id);
ALTER TABLE public."body_fat_logs" ADD CONSTRAINT "body_fat_logs_user_day_key" UNIQUE (user_id, logged_on);
ALTER TABLE public."body_fat_logs" ADD CONSTRAINT "body_fat_logs_body_fat_pct_check" CHECK (((body_fat_pct > (0)::numeric) AND (body_fat_pct < (75)::numeric)));
ALTER TABLE public."body_weight_logs" ADD CONSTRAINT "body_weight_logs_pkey" PRIMARY KEY (id);
ALTER TABLE public."exercises" ADD CONSTRAINT "exercises_pkey" PRIMARY KEY (id);
ALTER TABLE public."exercises" ADD CONSTRAINT "exercises_name_key" UNIQUE (name);
ALTER TABLE public."food_corrections" ADD CONSTRAINT "food_corrections_pkey" PRIMARY KEY (id);
ALTER TABLE public."food_corrections" ADD CONSTRAINT "food_corrections_user_query_food_uniq" UNIQUE (user_id, norm_query, corrected_key);
ALTER TABLE public."food_corrections" ADD CONSTRAINT "food_corrections_status_check" CHECK ((status = ANY (ARRAY['active'::text, 'superseded'::text, 'deactivated'::text])));
ALTER TABLE public."food_logs" ADD CONSTRAINT "food_logs_pkey" PRIMARY KEY (id);
ALTER TABLE public."food_logs" ADD CONSTRAINT "food_logs_meal_check" CHECK ((meal = ANY (ARRAY['breakfast'::text, 'lunch'::text, 'dinner'::text, 'snack'::text])));
ALTER TABLE public."food_search_events" ADD CONSTRAINT "food_search_events_pkey" PRIMARY KEY (id);
ALTER TABLE public."foods" ADD CONSTRAINT "foods_pkey" PRIMARY KEY (id);
ALTER TABLE public."funnel_events" ADD CONSTRAINT "funnel_events_pkey" PRIMARY KEY (id);
ALTER TABLE public."leads" ADD CONSTRAINT "leads_pkey" PRIMARY KEY (id);
ALTER TABLE public."leads" ADD CONSTRAINT "leads_email_key" UNIQUE (email);
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_pkey" PRIMARY KEY (id);
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_user_day_key" UNIQUE (user_id, logged_on);
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_arm_in_check" CHECK (((arm_in IS NULL) OR ((arm_in > (0)::numeric) AND (arm_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_chest_in_check" CHECK (((chest_in IS NULL) OR ((chest_in > (0)::numeric) AND (chest_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_hips_in_check" CHECK (((hips_in IS NULL) OR ((hips_in > (0)::numeric) AND (hips_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_neck_in_check" CHECK (((neck_in IS NULL) OR ((neck_in > (0)::numeric) AND (neck_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_arm_left_in_check" CHECK (((arm_left_in IS NULL) OR ((arm_left_in > (0)::numeric) AND (arm_left_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_arm_right_in_check" CHECK (((arm_right_in IS NULL) OR ((arm_right_in > (0)::numeric) AND (arm_right_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_calf_in_check" CHECK (((calf_in IS NULL) OR ((calf_in > (0)::numeric) AND (calf_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_calf_left_in_check" CHECK (((calf_left_in IS NULL) OR ((calf_left_in > (0)::numeric) AND (calf_left_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_calf_right_in_check" CHECK (((calf_right_in IS NULL) OR ((calf_right_in > (0)::numeric) AND (calf_right_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_forearm_in_check" CHECK (((forearm_in IS NULL) OR ((forearm_in > (0)::numeric) AND (forearm_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_forearm_left_in_check" CHECK (((forearm_left_in IS NULL) OR ((forearm_left_in > (0)::numeric) AND (forearm_left_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_forearm_right_in_check" CHECK (((forearm_right_in IS NULL) OR ((forearm_right_in > (0)::numeric) AND (forearm_right_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_has_value_check" CHECK ((COALESCE(waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in, forearm_in, calf_in, arm_left_in, arm_right_in, forearm_left_in, forearm_right_in, thigh_left_in, thigh_right_in, calf_left_in, calf_right_in) IS NOT NULL));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_thigh_left_in_check" CHECK (((thigh_left_in IS NULL) OR ((thigh_left_in > (0)::numeric) AND (thigh_left_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_thigh_right_in_check" CHECK (((thigh_right_in IS NULL) OR ((thigh_right_in > (0)::numeric) AND (thigh_right_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_shoulders_in_check" CHECK (((shoulders_in IS NULL) OR ((shoulders_in > (0)::numeric) AND (shoulders_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_thigh_in_check" CHECK (((thigh_in IS NULL) OR ((thigh_in > (0)::numeric) AND (thigh_in < (200)::numeric))));
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_waist_in_check" CHECK (((waist_in IS NULL) OR ((waist_in > (0)::numeric) AND (waist_in < (200)::numeric))));
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_pkey" PRIMARY KEY (id);
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_user_canon_uniq" UNIQUE (user_id, exercise_id);
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_user_custom_uniq" UNIQUE (user_id, user_exercise_id);
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_identity_excl" CHECK (((exercise_id IS NULL) OR (user_exercise_id IS NULL)));
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_gym_access_check" CHECK (((gym_access IS NULL) OR (gym_access = ANY (ARRAY['full_gym'::text, 'home_basic'::text, 'bodyweight'::text]))));
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_training_experience_check" CHECK (((training_experience IS NULL) OR (training_experience = ANY (ARRAY['beginner'::text, 'intermediate'::text, 'advanced'::text]))));
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_workout_minutes_check" CHECK (((workout_minutes IS NULL) OR (workout_minutes = ANY (ARRAY[30, 45, 60, 90]))));
ALTER TABLE public."program_routines" ADD CONSTRAINT "program_routines_pkey" PRIMARY KEY (id);
ALTER TABLE public."program_routines" ADD CONSTRAINT "program_routines_legacy_uniq" UNIQUE (legacy_program_workout_id);
ALTER TABLE public."program_routines" ADD CONSTRAINT "program_routines_program_session_uniq" UNIQUE (program_id, session_key);
ALTER TABLE public."program_workouts" ADD CONSTRAINT "program_workouts_pkey" PRIMARY KEY (id);
ALTER TABLE public."program_workouts" ADD CONSTRAINT "program_workouts_program_slug_session_key_key" UNIQUE (program_slug, session_key);
ALTER TABLE public."programs" ADD CONSTRAINT "programs_pkey" PRIMARY KEY (id);
ALTER TABLE public."programs" ADD CONSTRAINT "programs_slug_key" UNIQUE (slug);
ALTER TABLE public."programs" ADD CONSTRAINT "programs_days_check" CHECK (((recommended_days_per_week IS NULL) OR ((recommended_days_per_week >= 1) AND (recommended_days_per_week <= 7))));
ALTER TABLE public."programs" ADD CONSTRAINT "programs_duration_check" CHECK (((duration_weeks IS NULL) OR (duration_weeks > 0)));
ALTER TABLE public."programs" ADD CONSTRAINT "programs_goal_check" CHECK (((goal IS NULL) OR (goal = ANY (ARRAY['fatloss'::text, 'recomp'::text, 'muscle'::text]))));
ALTER TABLE public."programs" ADD CONSTRAINT "programs_status_check" CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'retired'::text])));
ALTER TABLE public."purchases" ADD CONSTRAINT "purchases_pkey" PRIMARY KEY (id);
ALTER TABLE public."purchases" ADD CONSTRAINT "purchases_product_check" CHECK ((product = ANY (ARRAY['fat_loss_blueprint'::text, 'muscle_gain'::text, 'glute_builder'::text, 'ai_membership'::text])));
ALTER TABLE public."purchases" ADD CONSTRAINT "purchases_status_check" CHECK ((status = ANY (ARRAY['active'::text, 'canceled'::text, 'refunded'::text, 'past_due'::text])));
ALTER TABLE public."saved_meals" ADD CONSTRAINT "saved_meals_pkey" PRIMARY KEY (id);
ALTER TABLE public."saved_meals" ADD CONSTRAINT "saved_meals_user_name_key" UNIQUE (user_id, name);
ALTER TABLE public."usda_search_cache" ADD CONSTRAINT "usda_search_cache_pkey" PRIMARY KEY (cache_key);
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_pkey" PRIMARY KEY (id);
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_canonical_uq" UNIQUE (user_id, exercise_id);
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_custom_uq" UNIQUE (user_id, user_exercise_id);
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_identity_xor" CHECK ((((exercise_id IS NOT NULL) AND (user_exercise_id IS NULL)) OR ((exercise_id IS NULL) AND (user_exercise_id IS NOT NULL))));
ALTER TABLE public."user_exercises" ADD CONSTRAINT "user_exercises_pkey" PRIMARY KEY (id);
ALTER TABLE public."user_exercises" ADD CONSTRAINT "user_exercises_muscles_check" CHECK (((secondary_muscles <@ ARRAY['Chest'::text, 'Shoulders'::text, 'Back'::text, 'Biceps'::text, 'Triceps'::text, 'Forearms'::text, 'Core'::text, 'Glutes'::text, 'Quads'::text, 'Hamstrings'::text, 'Calves'::text, 'Neck'::text]) AND (cardinality(secondary_muscles) <= 12) AND (array_position(secondary_muscles, NULL::text) IS NULL) AND CASE WHEN (muscle_kind IS NULL) THEN ((primary_muscle IS NULL) AND (cardinality(secondary_muscles) = 0)) WHEN (muscle_kind = 'muscle'::text) THEN ((primary_muscle IS NOT NULL) AND (primary_muscle = ANY (ARRAY['Chest'::text, 'Shoulders'::text, 'Back'::text, 'Biceps'::text, 'Triceps'::text, 'Forearms'::text, 'Core'::text, 'Glutes'::text, 'Quads'::text, 'Hamstrings'::text, 'Calves'::text, 'Neck'::text])) AND (NOT (primary_muscle = ANY (secondary_muscles)))) WHEN (muscle_kind = 'full_body'::text) THEN (primary_muscle IS NULL) WHEN (muscle_kind = ANY (ARRAY['mobility'::text, 'cardio'::text, 'other'::text])) THEN ((primary_muscle IS NULL) AND (cardinality(secondary_muscles) = 0)) ELSE false END));
ALTER TABLE public."user_food_favorites" ADD CONSTRAINT "user_food_favorites_pkey" PRIMARY KEY (id);
ALTER TABLE public."user_food_favorites" ADD CONSTRAINT "user_food_favorites_user_id_food_key_key" UNIQUE (user_id, food_key);
ALTER TABLE public."user_programs" ADD CONSTRAINT "user_programs_pkey" PRIMARY KEY (id);
ALTER TABLE public."user_programs" ADD CONSTRAINT "user_programs_user_id_program_slug_key" UNIQUE (user_id, program_slug);
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_pkey" PRIMARY KEY (id);
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_identity_excl" CHECK (((exercise_id IS NULL) OR (user_exercise_id IS NULL)));
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_rep_range_chk" CHECK ((((reps_low IS NULL) AND (reps_high IS NULL)) OR ((reps_low IS NOT NULL) AND (reps_high IS NOT NULL) AND (reps_low >= 1) AND (reps_high >= reps_low))));
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_target_sets_chk" CHECK (((target_sets IS NULL) OR (target_sets >= 1)));
ALTER TABLE public."workout_sets" ADD CONSTRAINT "workout_sets_pkey" PRIMARY KEY (id);
ALTER TABLE public."workout_templates" ADD CONSTRAINT "workout_templates_pkey" PRIMARY KEY (id);
ALTER TABLE public."workout_templates" ADD CONSTRAINT "workout_templates_goal_check" CHECK (((goal IS NULL) OR (goal = ANY (ARRAY['fatloss'::text, 'recomp'::text, 'muscle'::text]))));
ALTER TABLE public."workout_templates" ADD CONSTRAINT "workout_templates_publish_requires_platform" CHECK (((visibility = 'private'::text) OR (is_platform = true)));
ALTER TABLE public."workout_templates" ADD CONSTRAINT "workout_templates_visibility_check" CHECK ((visibility = ANY (ARRAY['private'::text, 'published'::text])));
ALTER TABLE public."workouts" ADD CONSTRAINT "workouts_pkey" PRIMARY KEY (id);

-- ── Indexes (not backing a constraint) ─────────────────────
CREATE INDEX ai_usage_user_created_idx ON public.ai_usage USING btree (user_id, created_at DESC);
CREATE INDEX body_fat_logs_user_date_idx ON public.body_fat_logs USING btree (user_id, logged_on DESC);
CREATE INDEX body_weight_logs_user_date_idx ON public.body_weight_logs USING btree (user_id, logged_on DESC);
CREATE UNIQUE INDEX body_weight_logs_user_day_uidx ON public.body_weight_logs USING btree (user_id, logged_on);
CREATE INDEX food_corrections_user_intent_idx ON public.food_corrections USING btree (user_id, intent_key) WHERE ((status = 'active'::text) AND (intent_key IS NOT NULL));
CREATE INDEX food_corrections_user_normq_idx ON public.food_corrections USING btree (user_id, norm_query) WHERE (status = 'active'::text);
CREATE INDEX food_logs_user_date_idx ON public.food_logs USING btree (user_id, date);
CREATE INDEX food_logs_user_fdc_idx ON public.food_logs USING btree (user_id, usda_fdc_id) WHERE (usda_fdc_id IS NOT NULL);
CREATE INDEX food_search_events_event_created_idx ON public.food_search_events USING btree (event, created_at DESC);
CREATE UNIQUE INDEX foods_user_name_uidx ON public.foods USING btree (user_id, name);
CREATE UNIQUE INDEX foods_user_source_fdc_uidx ON public.foods USING btree (user_id, usda_fdc_id) WHERE ((source = 'usda'::text) AND (usda_fdc_id IS NOT NULL));
CREATE INDEX funnel_events_event_created_idx ON public.funnel_events USING btree (event, created_at DESC);
CREATE INDEX funnel_events_funnel_idx ON public.funnel_events USING btree (funnel_id);
CREATE INDEX measurement_logs_user_date_idx ON public.measurement_logs USING btree (user_id, logged_on DESC);
CREATE INDEX personal_records_user_idx ON public.personal_records USING btree (user_id, exercise_name);
CREATE UNIQUE INDEX personal_records_user_legacy_uidx ON public.personal_records USING btree (user_id, exercise_name) WHERE ((exercise_id IS NULL) AND (user_exercise_id IS NULL));
CREATE INDEX purchases_payment_intent_idx ON public.purchases USING btree (stripe_payment_intent_id);
CREATE UNIQUE INDEX purchases_stripe_session_id_uniq ON public.purchases USING btree (stripe_session_id);
CREATE INDEX purchases_stripe_subscription_id_idx ON public.purchases USING btree (stripe_subscription_id) WHERE (stripe_subscription_id IS NOT NULL);
CREATE INDEX purchases_user_id_idx ON public.purchases USING btree (user_id);
CREATE INDEX usda_search_cache_created_idx ON public.usda_search_cache USING btree (created_at);
CREATE INDEX user_exercise_favorites_user_created_idx ON public.user_exercise_favorites USING btree (user_id, created_at DESC);
CREATE UNIQUE INDEX user_exercises_active_norm_uidx ON public.user_exercises USING btree (user_id, normalized_name) WHERE (archived_at IS NULL);
CREATE INDEX user_exercises_user_norm_idx ON public.user_exercises USING btree (user_id, normalized_name);
CREATE INDEX user_food_favorites_user_created_idx ON public.user_food_favorites USING btree (user_id, created_at DESC);
CREATE INDEX workout_exercises_exercise_id_idx ON public.workout_exercises USING btree (exercise_id);
CREATE INDEX workout_exercises_user_exercise_id_idx ON public.workout_exercises USING btree (user_exercise_id) WHERE (user_exercise_id IS NOT NULL);
CREATE INDEX workout_templates_user_idx ON public.workout_templates USING btree (user_id, sort_order, created_at);

-- ── Foreign keys ───────────────────────────────────────────
ALTER TABLE public."ai_usage" ADD CONSTRAINT "ai_usage_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."body_fat_logs" ADD CONSTRAINT "body_fat_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."body_weight_logs" ADD CONSTRAINT "body_weight_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."food_corrections" ADD CONSTRAINT "food_corrections_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."food_logs" ADD CONSTRAINT "food_logs_food_id_fkey" FOREIGN KEY (food_id) REFERENCES public.foods(id) ON DELETE SET NULL;
ALTER TABLE public."food_logs" ADD CONSTRAINT "food_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."foods" ADD CONSTRAINT "foods_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."measurement_logs" ADD CONSTRAINT "measurement_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_exercise_id_fkey" FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL;
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_user_exercise_id_fkey" FOREIGN KEY (user_exercise_id) REFERENCES public.user_exercises(id) ON DELETE SET NULL;
ALTER TABLE public."personal_records" ADD CONSTRAINT "personal_records_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."program_routines" ADD CONSTRAINT "program_routines_legacy_program_workout_id_fkey" FOREIGN KEY (legacy_program_workout_id) REFERENCES public.program_workouts(id) ON DELETE SET NULL;
ALTER TABLE public."program_routines" ADD CONSTRAINT "program_routines_program_id_fkey" FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE CASCADE;
ALTER TABLE public."program_routines" ADD CONSTRAINT "program_routines_routine_id_fkey" FOREIGN KEY (routine_id) REFERENCES public.workout_templates(id) ON DELETE RESTRICT;
ALTER TABLE public."purchases" ADD CONSTRAINT "purchases_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."saved_meals" ADD CONSTRAINT "saved_meals_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_exercise_id_fkey" FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_user_exercise_id_fkey" FOREIGN KEY (user_exercise_id) REFERENCES public.user_exercises(id) ON DELETE CASCADE;
ALTER TABLE public."user_exercise_favorites" ADD CONSTRAINT "user_exercise_favorites_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."user_exercises" ADD CONSTRAINT "user_exercises_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."user_food_favorites" ADD CONSTRAINT "user_food_favorites_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."user_programs" ADD CONSTRAINT "user_programs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_exercise_id_fkey" FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL;
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_user_exercise_id_fkey" FOREIGN KEY (user_exercise_id) REFERENCES public.user_exercises(id) ON DELETE SET NULL;
ALTER TABLE public."workout_exercises" ADD CONSTRAINT "workout_exercises_workout_id_fkey" FOREIGN KEY (workout_id) REFERENCES public.workouts(id) ON DELETE CASCADE;
ALTER TABLE public."workout_sets" ADD CONSTRAINT "workout_sets_workout_exercise_id_fkey" FOREIGN KEY (workout_exercise_id) REFERENCES public.workout_exercises(id) ON DELETE CASCADE;
ALTER TABLE public."workout_templates" ADD CONSTRAINT "workout_templates_source_workout_id_fkey" FOREIGN KEY (source_workout_id) REFERENCES public.workouts(id) ON DELETE SET NULL;
ALTER TABLE public."workout_templates" ADD CONSTRAINT "workout_templates_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public."workouts" ADD CONSTRAINT "workouts_template_id_fkey" FOREIGN KEY (template_id) REFERENCES public.workout_templates(id) ON DELETE SET NULL;
ALTER TABLE public."workouts" ADD CONSTRAINT "workouts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ── Row-level security, comments, table and column grants ──
ALTER TABLE public."ai_usage" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."ai_usage" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."ai_usage" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."ai_usage" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."ai_usage" TO "service_role";
ALTER TABLE public."body_fat_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."body_fat_logs" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."body_fat_logs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."body_fat_logs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."body_fat_logs" TO "service_role";
ALTER TABLE public."body_weight_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."body_weight_logs" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."body_weight_logs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."body_weight_logs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."body_weight_logs" TO "service_role";
ALTER TABLE public."exercises" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."exercises" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."exercises" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."exercises" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."exercises" TO "service_role";
ALTER TABLE public."food_corrections" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."food_corrections" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_corrections" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_corrections" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_corrections" TO "service_role";
ALTER TABLE public."food_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."food_logs" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_logs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_logs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_logs" TO "service_role";
ALTER TABLE public."food_search_events" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."food_search_events" IS 'Roadmap 4.5.17. Append-only anonymous food-search telemetry: zero-result searches and the result position picked. Contains NO user id by construction. Write-only from clients: INSERT policy only, no SELECT policy. Retention intent 180 days, no automatic purge.';
COMMENT ON COLUMN public."food_search_events"."query" IS 'Search text as typed, lowercased and whitespace-collapsed, 2-80 characters. The client never sends text containing @ or a run of 7+ digits.';
COMMENT ON COLUMN public."food_search_events"."picked_rank" IS '0-based position of the picked row within its list (database results or the user''s own foods). NULL for zero_result.';
COMMENT ON COLUMN public."food_search_events"."picked_source" IS 'Which list the pick came from: generic | branded | own | quicklog (Quick Log chooser). NULL for every other event.';
COMMENT ON COLUMN public."food_search_events"."via" IS 'row = the food card was opened; add = one-tap add; chooser = a Quick Log chooser row. NULL for every non-pick event.';
REVOKE ALL ON TABLE public."food_search_events" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_search_events" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_search_events" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."food_search_events" TO "service_role";
ALTER TABLE public."foods" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."foods" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."foods" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."foods" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."foods" TO "service_role";
ALTER TABLE public."funnel_events" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."funnel_events" IS 'Phase 4.3.7G. Append-only anonymous funnel telemetry. Contains NO user id and no profile data by construction. Write-only from clients: INSERT policy only, no SELECT policy. Retention intent 180 days, no automatic purge.';
COMMENT ON COLUMN public."funnel_events"."funnel_id" IS 'Opaque ephemeral id from sessionStorage, minted at onboarding start and cleared with the draft. Never persisted to profiles and never joined to a user.';
COMMENT ON COLUMN public."funnel_events"."detail" IS 'ONE categorical value, allowlisted PER EVENT by the insert policy.';
REVOKE ALL ON TABLE public."funnel_events" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."funnel_events" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."funnel_events" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."funnel_events" TO "service_role";
ALTER TABLE public."leads" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."leads" FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT ON TABLE public."leads" TO "anon";
GRANT INSERT ON TABLE public."leads" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."leads" TO "service_role";
ALTER TABLE public."measurement_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."measurement_logs" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."measurement_logs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."measurement_logs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."measurement_logs" TO "service_role";
ALTER TABLE public."personal_records" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."personal_records" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."personal_records" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."personal_records" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."personal_records" TO "service_role";
ALTER TABLE public."profiles" ENABLE ROW LEVEL SECURITY;
COMMENT ON COLUMN public."profiles"."training_experience" IS 'Phase 4.3.7A. Stated training experience: beginner|intermediate|advanced. NULL = not collected (legacy or partial onboarding); personalization treats NULL as no signal, never a mismatch.';
COMMENT ON COLUMN public."profiles"."gym_access" IS 'Phase 4.3.7A. Stated equipment access: full_gym|home_basic|bodyweight. NULL = not collected. Personalization treats NULL as no signal.';
REVOKE ALL ON TABLE public."profiles" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."profiles" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."profiles" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."profiles" TO "service_role";
ALTER TABLE public."program_routines" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."program_routines" IS 'Phase 4.3.6 CP8. Program ↔ canonical Routine placement. Ordering lives here so a Routine can be reused across Programs. session_key is the linkage that schedules.js and program execution key on. Routine FK is ON DELETE RESTRICT so a live Program cannot lose its structure silently.';
REVOKE ALL ON TABLE public."program_routines" FROM PUBLIC, anon, authenticated, service_role;
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE public."program_routines" TO "anon";
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE public."program_routines" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."program_routines" TO "service_role";
ALTER TABLE public."program_workouts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."program_workouts" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."program_workouts" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."program_workouts" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."program_workouts" TO "service_role";
ALTER TABLE public."programs" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."programs" IS 'Phase 4.3.6 CP1a. Canonical Program catalog: identity + browse metadata only. Session prescriptions stay in program_workouts (entitlement-gated). recommended_days_per_week is a MARKETING recommendation; schedules.js remains authoritative for execution schedules. Price stays authoritative in Stripe. A catalog row is NOT authorization to sell: purchases.product CHECK governs that.';
REVOKE ALL ON TABLE public."programs" FROM PUBLIC, anon, authenticated, service_role;
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE public."programs" TO "anon";
GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE public."programs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."programs" TO "service_role";
ALTER TABLE public."purchases" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."purchases" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."purchases" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."purchases" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."purchases" TO "service_role";
ALTER TABLE public."saved_meals" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."saved_meals" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."saved_meals" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."saved_meals" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."saved_meals" TO "service_role";
ALTER TABLE public."usda_search_cache" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."usda_search_cache" IS 'Durable cache of ranked /api/usda-search responses for plain searches. Public USDA-derived data only; no user data. Server-only: RLS enabled with no policies, privileges revoked from anon and authenticated. Rows valid 24h, pruned by the writer.';
COMMENT ON COLUMN public."usda_search_cache"."cache_key" IS 'Ranking-code fingerprint + normalized search text.';
REVOKE ALL ON TABLE public."usda_search_cache" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."usda_search_cache" TO "service_role";
ALTER TABLE public."user_exercise_favorites" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."user_exercise_favorites" IS 'Phase 4.3.6J. Explicit per-user exercise favorites, keyed by stable identity (canonical exercises.id XOR user_exercises.id). Private: owner-scoped RLS plus a same-user ownership trigger for custom references. Recents are derived from workout history and are deliberately NOT stored here.';
REVOKE ALL ON TABLE public."user_exercise_favorites" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_exercise_favorites" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_exercise_favorites" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_exercise_favorites" TO "service_role";
ALTER TABLE public."user_exercises" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."user_exercises" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_exercises" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_exercises" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_exercises" TO "service_role";
ALTER TABLE public."user_food_favorites" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."user_food_favorites" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_food_favorites" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_food_favorites" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_food_favorites" TO "service_role";
ALTER TABLE public."user_programs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."user_programs" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_programs" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_programs" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."user_programs" TO "service_role";
ALTER TABLE public."workout_exercises" ENABLE ROW LEVEL SECURITY;
COMMENT ON COLUMN public."workout_exercises"."reps_low" IS 'Prescribed range low shown on the workout''s Goal row when this exercise was added (NULL = not saved / legacy).';
COMMENT ON COLUMN public."workout_exercises"."reps_high" IS 'Prescribed range high shown on the workout''s Goal row when this exercise was added (NULL = not saved / legacy).';
COMMENT ON COLUMN public."workout_exercises"."target_sets" IS 'Set count the workout prescribed for this exercise after any length override (NULL = none prescribed / legacy).';
REVOKE ALL ON TABLE public."workout_exercises" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_exercises" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_exercises" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_exercises" TO "service_role";
ALTER TABLE public."workout_sets" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."workout_sets" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_sets" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_sets" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_sets" TO "service_role";
ALTER TABLE public."workout_templates" ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public."workout_templates" IS 'Phase 4.3.6 CP4. The canonical Routine entity, evolved additively from workout templates. is_platform + visibility are the security fields: a user-owned row can never be published (CHECK), and clients can never write a platform row (RLS). Lifecycle status arrives with CP6 publishing. The exercises JSONB contract is owned by routine-core.js (CP3).';
COMMENT ON COLUMN public."workout_templates"."source_workout_id" IS 'Phase 4.3.6 CP7. The completed workout a Routine was snapshotted from, or NULL. Provenance only — the Routine is an independent copy, never a live view. ON DELETE SET NULL so deleting history never deletes a Routine.';
REVOKE ALL ON TABLE public."workout_templates" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_templates" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_templates" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workout_templates" TO "service_role";
ALTER TABLE public."workouts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."workouts" FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workouts" TO "anon";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workouts" TO "authenticated";
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."workouts" TO "service_role";

-- ── Policies ───────────────────────────────────────────────
CREATE POLICY "read own usage" ON public."ai_usage" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users delete own body fat logs" ON public."body_fat_logs" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own body fat logs" ON public."body_fat_logs" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own body fat logs" ON public."body_fat_logs" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own body fat logs" ON public."body_fat_logs" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users delete own body weight logs" ON public."body_weight_logs" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own body weight logs" ON public."body_weight_logs" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own body weight logs" ON public."body_weight_logs" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own body weight logs" ON public."body_weight_logs" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "exercises_select" ON public."exercises" AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.role() AS role) = 'authenticated'::text));
CREATE POLICY "Users delete own food corrections" ON public."food_corrections" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own food corrections" ON public."food_corrections" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own food corrections" ON public."food_corrections" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own food corrections" ON public."food_corrections" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users delete own food logs" ON public."food_logs" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own food logs" ON public."food_logs" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own food logs" ON public."food_logs" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own food logs" ON public."food_logs" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "food_search_events_insert" ON public."food_search_events" AS PERMISSIVE FOR INSERT TO "authenticated"
  WITH CHECK (((schema_version = 1) AND ((char_length(query) >= 2) AND (char_length(query) <= 80)) AND (((event = 'zero_result'::text) AND (result_count = 0) AND (picked_rank IS NULL) AND (picked_source IS NULL) AND (via IS NULL)) OR ((event = 'pick'::text) AND ((result_count >= 0) AND (result_count <= 200)) AND ((picked_rank >= 0) AND (picked_rank <= 200)) AND (picked_source = ANY (ARRAY['generic'::text, 'branded'::text, 'own'::text, 'quicklog'::text])) AND (via = ANY (ARRAY['row'::text, 'add'::text, 'chooser'::text])) AND ((picked_source = 'quicklog'::text) = (via = 'chooser'::text))) OR ((event = ANY (ARRAY['ql_matched'::text, 'ql_chooser'::text, 'ql_clarify'::text, 'ql_unmatched'::text, 'ql_manual'::text])) AND ((result_count >= 0) AND (result_count <= 200)) AND (picked_rank IS NULL) AND (picked_source IS NULL) AND (via IS NULL)))));
CREATE POLICY "Users delete own foods" ON public."foods" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own foods" ON public."foods" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own foods" ON public."foods" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own foods" ON public."foods" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "funnel_events_public_insert" ON public."funnel_events" AS PERMISSIVE FOR INSERT TO "anon", "authenticated"
  WITH CHECK (((schema_version = 1) AND ((char_length(funnel_id) >= 8) AND (char_length(funnel_id) <= 24)) AND ((route IS NULL) OR (route = ANY (ARRAY['landing'::text, 'onboarding'::text, 'auth'::text, 'app'::text, 'other'::text]))) AND (((event = 'landing_cta_clicked'::text) AND (detail = ANY (ARRAY['hero'::text, 'create_account'::text]))) OR ((event = 'onboarding_started'::text) AND (detail = ANY (ARRAY['anonymous'::text, 'authenticated'::text]))) OR ((event = 'onboarding_step_completed'::text) AND (detail = ANY (ARRAY['1'::text, '2'::text, '3'::text, '4'::text]))) OR ((event = 'personalized_plan_viewed'::text) AND (detail = ANY (ARRAY['ready'::text, 'partial'::text, 'needs_input'::text]))) OR ((event = 'save_plan_clicked'::text) AND (detail IS NULL)) OR ((event = 'signup_completed'::text) AND (detail = ANY (ARRAY['email'::text, 'google'::text]))) OR ((event = 'onboarding_completed'::text) AND (detail = ANY (ARRAY['anonymous_claim'::text, 'authenticated_wizard'::text]))) OR ((event = 'onboarding_claim_failed'::text) AND (detail = ANY (ARRAY['compute'::text, 'merge_empty'::text, 'field_write'::text, 'flag_write'::text, 'confirm'::text]))))));
CREATE POLICY "leads_public_insert" ON public."leads" AS PERMISSIVE FOR INSERT TO "anon", "authenticated"
  WITH CHECK (((name IS NOT NULL) AND ((char_length(name) >= 1) AND (char_length(name) <= 200)) AND (email IS NOT NULL) AND ((char_length(email) >= 3) AND (char_length(email) <= 320)) AND (POSITION(('@'::text) IN (email)) > 1) AND (source IS NOT NULL) AND (char_length(source) <= 64)));
CREATE POLICY "Users delete own measurements" ON public."measurement_logs" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own measurements" ON public."measurement_logs" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own measurements" ON public."measurement_logs" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own measurements" ON public."measurement_logs" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "personal_records_delete_own" ON public."personal_records" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "personal_records_insert_own" ON public."personal_records" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "personal_records_select_own" ON public."personal_records" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "personal_records_update_own" ON public."personal_records" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users can insert own profile" ON public."profiles" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = id));
CREATE POLICY "Users can update own profile" ON public."profiles" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = id));
CREATE POLICY "Users can view own profile" ON public."profiles" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = id));
CREATE POLICY "program_routines_read_entitled" ON public."program_routines" AS PERMISSIVE FOR SELECT TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM (public.programs g
     JOIN public.purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))
  WHERE ((g.id = program_routines.program_id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text)))))));
CREATE POLICY "program_workouts_read" ON public."program_workouts" AS PERMISSIVE FOR SELECT TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.purchases p
  WHERE ((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])) AND ((p.product = program_workouts.program_slug) OR ((p.product = 'ai_membership'::text) AND (EXISTS ( SELECT 1
           FROM public.programs g
          WHERE ((g.slug = program_workouts.program_slug) AND g.included_with_membership AND (g.status = 'published'::text))))))))));
CREATE POLICY "programs_read_published" ON public."programs" AS PERMISSIVE FOR SELECT TO "authenticated"
  USING ((status = 'published'::text));
CREATE POLICY "programs_read_published_anon" ON public."programs" AS PERMISSIVE FOR SELECT TO "anon"
  USING ((status = 'published'::text));
CREATE POLICY "programs_read_purchased" ON public."programs" AS PERMISSIVE FOR SELECT TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.purchases p
  WHERE ((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])) AND (p.product = programs.slug)))));
CREATE POLICY "Users can view own purchases" ON public."purchases" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users delete own saved meals" ON public."saved_meals" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own saved meals" ON public."saved_meals" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own saved meals" ON public."saved_meals" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own saved meals" ON public."saved_meals" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "user_exercise_favorites_own" ON public."user_exercise_favorites" AS PERMISSIVE FOR ALL TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "user_exercises_own" ON public."user_exercises" AS PERMISSIVE FOR ALL TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users delete own food favorites" ON public."user_food_favorites" AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users insert own food favorites" ON public."user_food_favorites" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users select own food favorites" ON public."user_food_favorites" AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
CREATE POLICY "Users update own food favorites" ON public."user_food_favorites" AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "user_programs_own" ON public."user_programs" AS PERMISSIVE FOR ALL TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "workout_exercises_own" ON public."workout_exercises" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM public.workouts w
  WHERE ((w.id = workout_exercises.workout_id) AND (w.user_id = auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.workouts w
  WHERE ((w.id = workout_exercises.workout_id) AND (w.user_id = auth.uid())))));
CREATE POLICY "workout_sets_own" ON public."workout_sets" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (public.workout_exercises we
     JOIN public.workouts w ON ((w.id = we.workout_id)))
  WHERE ((we.id = workout_sets.workout_exercise_id) AND (w.user_id = auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (public.workout_exercises we
     JOIN public.workouts w ON ((w.id = we.workout_id)))
  WHERE ((we.id = workout_sets.workout_exercise_id) AND (w.user_id = auth.uid())))));
CREATE POLICY "workout_templates_delete" ON public."workout_templates" AS PERMISSIVE FOR DELETE TO "authenticated"
  USING (((auth.uid() = user_id) AND (is_platform = false)));
CREATE POLICY "workout_templates_insert" ON public."workout_templates" AS PERMISSIVE FOR INSERT TO "authenticated"
  WITH CHECK (((auth.uid() = user_id) AND (is_platform = false) AND (visibility = 'private'::text)));
CREATE POLICY "workout_templates_select" ON public."workout_templates" AS PERMISSIVE FOR SELECT TO "authenticated"
  USING (((auth.uid() = user_id) OR ((is_platform = true) AND (visibility = 'published'::text) AND (EXISTS ( SELECT 1
   FROM ((public.program_routines pr
     JOIN public.programs g ON ((g.id = pr.program_id)))
     JOIN public.purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))
  WHERE ((pr.routine_id = workout_templates.id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text)))))))));
CREATE POLICY "workout_templates_update" ON public."workout_templates" AS PERMISSIVE FOR UPDATE TO "authenticated"
  USING (((auth.uid() = user_id) AND (is_platform = false)))
  WITH CHECK (((auth.uid() = user_id) AND (is_platform = false) AND (visibility = 'private'::text)));
CREATE POLICY "workouts_own" ON public."workouts" AS PERMISSIVE FOR ALL TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

-- ── Function grants ────────────────────────────────────────
REVOKE ALL ON FUNCTION public.delete_measurement_log(uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_measurement_log(uuid, jsonb) TO "authenticated";
REVOKE ALL ON FUNCTION public.enforce_fav_custom_owner() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enforce_fav_custom_owner() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.enforce_fav_custom_owner() TO "anon";
GRANT EXECUTE ON FUNCTION public.enforce_fav_custom_owner() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.enforce_fav_custom_owner() TO "service_role";
REVOKE ALL ON FUNCTION public.enforce_pr_custom_owner() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enforce_pr_custom_owner() TO "service_role";
REVOKE ALL ON FUNCTION public.enforce_we_custom_owner() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enforce_we_custom_owner() TO "service_role";
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO "service_role";
REVOKE ALL ON FUNCTION public.keep_unseen_measurements() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.protect_stripe_customer_id() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.protect_stripe_customer_id() TO "service_role";
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO "service_role";
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO "anon";
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO "authenticated";
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO "service_role";

-- ── Triggers (public tables + auth.users sign-up trigger) ──
CREATE TRIGGER exercises_set_updated_at BEFORE UPDATE ON public.exercises FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER measurement_logs_keep_unseen BEFORE DELETE ON public.measurement_logs FOR EACH ROW EXECUTE FUNCTION public.keep_unseen_measurements();
CREATE TRIGGER personal_records_custom_owner BEFORE INSERT OR UPDATE ON public.personal_records FOR EACH ROW EXECUTE FUNCTION public.enforce_pr_custom_owner();
CREATE TRIGGER trg_protect_stripe_customer_id BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_stripe_customer_id();
CREATE TRIGGER purchases_set_updated_at BEFORE UPDATE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER user_exercise_favorites_custom_owner BEFORE INSERT OR UPDATE ON public.user_exercise_favorites FOR EACH ROW EXECUTE FUNCTION public.enforce_fav_custom_owner();
CREATE TRIGGER workout_exercises_custom_owner BEFORE INSERT OR UPDATE ON public.workout_exercises FOR EACH ROW EXECUTE FUNCTION public.enforce_we_custom_owner();
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── Event trigger (created last so it does not fire during this script) ──
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_event_trigger WHERE evtname = 'ensure_rls') THEN
    CREATE EVENT TRIGGER "ensure_rls" ON ddl_command_end WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO') EXECUTE FUNCTION public.rls_auto_enable();
  END IF;
END $$;

-- ── user_exercise_progressions (migration 20261116191336, 2026-11-16) ─────────
-- Added by hand from the applied migration; not re-fingerprinted (see README).
create table if not exists public.user_exercise_progressions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  program_slug     text not null check (char_length(program_slug) between 1 and 64),
  from_exercise_id uuid not null references public.exercises(id) on delete cascade,
  to_exercise_id   uuid not null references public.exercises(id) on delete cascade,
  state            text not null check (state in ('accepted', 'declined', 'reverted')),
  engine_version   integer not null default 1 check (engine_version >= 1),
  created_at       timestamptz not null default now(),
  constraint user_exercise_progressions_distinct check (from_exercise_id <> to_exercise_id)
);

comment on table public.user_exercise_progressions is
  'Bodyweight Exercise Progression v1 (roadmap 5.1.2). Append-only per-client step-up choices: the latest row per (user_id, program_slug, from_exercise_id) is current. Owner-scoped INSERT and SELECT only; no UPDATE or DELETE. Never edits a Program or Routine.';

create index if not exists user_exercise_progressions_user_program_idx
  on public.user_exercise_progressions (user_id, program_slug, created_at desc);

alter table public.user_exercise_progressions enable row level security;

drop policy if exists user_exercise_progressions_select_own on public.user_exercise_progressions;
create policy user_exercise_progressions_select_own
  on public.user_exercise_progressions
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists user_exercise_progressions_insert_own on public.user_exercise_progressions;
create policy user_exercise_progressions_insert_own
  on public.user_exercise_progressions
  for insert to authenticated
  with check (auth.uid() = user_id);

revoke all on public.user_exercise_progressions from anon;
revoke update, delete, truncate on public.user_exercise_progressions from authenticated;

-- ── Adaptive Programs phase 5 storage (migrations 20261210192956 p5_1, 20261210193146 p5_2,
--    20261210193455 p5_3; applied 2026-12-10) ─────────────────────────────────────────────
-- Added by hand on 2026-12-17 (owner round 4 WP9). NOT a full dump and NOT re-fingerprinted.
-- Sources, and nothing else:
--   (a) DDL and policy expressions: the exact applied migration text in supabase/migrations/;
--   (b) ACLs, owners and RLS flags: the owner-supplied read-only catalog read "MM1" (2026-12-17).
-- Only OBSERVED privileges are written. Recommended changes are findings in supabase/README.md,
-- never applied here. p5_4 (20261210212809) is data only: no structure.
-- Pending migrations (supabase/pending/) are NOT applied and must never appear in this file
-- (enforced by current-schema.test.js).

-- mm_private: not exposed through the API. MM1 schema ACL: postgres=UC/postgres, authenticated=U/postgres.
CREATE SCHEMA IF NOT EXISTS mm_private;
REVOKE ALL ON SCHEMA mm_private FROM PUBLIC;
GRANT USAGE ON SCHEMA mm_private TO authenticated;

-- MM1: sql, STABLE, SECURITY DEFINER, search_path 'public','pg_temp', owner postgres;
-- ACL postgres=X/postgres, authenticated=X/postgres (no PUBLIC, anon or service_role).
CREATE OR REPLACE FUNCTION mm_private.platform_routine_published(p_routine uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $fn$ SELECT EXISTS (SELECT 1 FROM public.workout_templates w
                              WHERE w.id = p_routine AND w.is_platform AND w.visibility = 'published') $fn$;
REVOKE ALL ON FUNCTION mm_private.platform_routine_published(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION mm_private.platform_routine_published(uuid) TO authenticated;

CREATE TABLE public."program_routine_variants" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "program_routine_id" uuid NOT NULL,
  "setup" text NOT NULL,
  "routine_id" uuid NOT NULL,
  "length_plan" jsonb,
  "slot_spec" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE public."program_routine_variants" ADD CONSTRAINT "program_routine_variants_pkey" PRIMARY KEY (id);
ALTER TABLE public."program_routine_variants" ADD CONSTRAINT "program_routine_variants_setup_check" CHECK ((setup = 'home'::text));
ALTER TABLE public."program_routine_variants" ADD CONSTRAINT "program_routine_variants_one_per_setup" UNIQUE (program_routine_id, setup);
CREATE INDEX program_routine_variants_routine_id_idx ON public.program_routine_variants USING btree (routine_id);
ALTER TABLE public."program_routine_variants" ADD CONSTRAINT "program_routine_variants_program_routine_id_fkey" FOREIGN KEY (program_routine_id) REFERENCES public.program_routines(id) ON DELETE CASCADE;
ALTER TABLE public."program_routine_variants" ADD CONSTRAINT "program_routine_variants_routine_id_fkey" FOREIGN KEY (routine_id) REFERENCES public.workout_templates(id) ON DELETE RESTRICT;
-- MM1: RLS enabled, not forced.
ALTER TABLE public."program_routine_variants" ENABLE ROW LEVEL SECURITY;
-- MM1: authenticated SELECT only; service_role all seven table privileges; nothing for anon or PUBLIC.
REVOKE ALL ON TABLE public."program_routine_variants" FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public."program_routine_variants" TO "authenticated";
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public."program_routine_variants" TO "service_role";
-- Policy expression: applied p5_1 text.
CREATE POLICY "program_routine_variants_read_entitled" ON public."program_routine_variants" AS PERMISSIVE FOR SELECT TO "authenticated"
  USING (mm_private.platform_routine_published(routine_id) AND EXISTS (
        SELECT 1
          FROM program_routines pr
          JOIN programs g ON g.id = pr.program_id
          JOIN purchases p ON p.user_id = auth.uid() AND p.status = ANY (ARRAY['active', 'past_due'])
         WHERE pr.id = program_routine_variants.program_routine_id
           AND (p.product = g.slug
                OR (p.product = 'ai_membership' AND g.included_with_membership AND g.status = 'published'))));
CREATE TRIGGER program_routine_variants_set_updated_at BEFORE UPDATE ON public.program_routine_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- p5_2: MM1 profiles.equipment text[] nullable, no default. Comment: applied p5_2 text.
ALTER TABLE public."profiles" ADD COLUMN "equipment" text[];
COMMENT ON COLUMN public."profiles"."equipment" IS 'Owned equipment items (roadmap 4.3.9H; program-variants.js ITEMS, or full_gym). NULL = not set: keep deriving from gym_access, exactly as before. An empty array {} = the person has said they own no equipment (equipment-free). NULL and {} are different answers and must never be treated as the same.';

-- p5_3: the second read path of workout_templates_select (applied p5_3 text, verbatim). It replaces
-- the expression created in the Policies section above, exactly as the migration did in production.
ALTER POLICY workout_templates_select ON public.workout_templates
  USING (
  (auth.uid() = user_id)
  OR (is_platform = true AND visibility = 'published' AND EXISTS (
        SELECT 1
          FROM program_routines pr
          JOIN programs g ON g.id = pr.program_id
          JOIN purchases p ON p.user_id = auth.uid() AND p.status = ANY (ARRAY['active', 'past_due'])
         WHERE pr.routine_id = workout_templates.id
           AND (p.product = g.slug
                OR (p.product = 'ai_membership' AND g.included_with_membership AND g.status = 'published'))))
  OR (is_platform = true AND visibility = 'published' AND EXISTS (
        SELECT 1
          FROM program_routine_variants v
          JOIN program_routines pr ON pr.id = v.program_routine_id
          JOIN programs g ON g.id = pr.program_id
          JOIN purchases p ON p.user_id = auth.uid() AND p.status = ANY (ARRAY['active', 'past_due'])
         WHERE v.routine_id = workout_templates.id
           AND (p.product = g.slug
                OR (p.product = 'ai_membership' AND g.included_with_membership AND g.status = 'published')))));
