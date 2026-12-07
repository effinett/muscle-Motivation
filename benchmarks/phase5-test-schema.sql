-- Isolated test schema for the Phase 5 storage migrations (roadmap 4.3.9H).
-- Used only by benchmarks/test-phase5-access.sh against a local, disposable
-- PostgreSQL database. Production shapes and policy text (read 2026-12-06),
-- synthetic users, no customer data. The exercises table is copied separately
-- from the exact local catalog replica (177 rows).

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
-- Supabase's auth.uid() / auth.role(): read the request's JWT claims.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id), full_name text, gym_access text);
CREATE TABLE public.programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, name text NOT NULL,
  included_with_membership boolean NOT NULL DEFAULT false, standalone_purchasable boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft', sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, product text NOT NULL,
  status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.workout_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, name text NOT NULL,
  exercises jsonb NOT NULL DEFAULT '[]'::jsonb, source_program_slug text, times_used int NOT NULL DEFAULT 0,
  last_used_at timestamptz, sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  description text, goal text, difficulty text, tags text[] NOT NULL DEFAULT '{}'::text[],
  is_platform boolean NOT NULL DEFAULT false, visibility text NOT NULL DEFAULT 'private', source_workout_id uuid);
CREATE TABLE public.program_routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), program_id uuid NOT NULL REFERENCES public.programs(id),
  routine_id uuid NOT NULL REFERENCES public.workout_templates(id), session_key text NOT NULL,
  sort_order int NOT NULL DEFAULT 0, legacy_program_workout_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), length_plan jsonb);
CREATE TABLE public.workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  template_id uuid REFERENCES public.workout_templates(id) ON DELETE SET NULL, completed boolean NOT NULL DEFAULT false);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.program_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;

-- Production policies (text as read 2026-12-06).
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY purchases_own ON public.purchases FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY programs_read_published ON public.programs FOR SELECT TO authenticated USING (status = 'published');
CREATE POLICY programs_read_published_anon ON public.programs FOR SELECT TO anon USING (status = 'published');
CREATE POLICY program_routines_read_entitled ON public.program_routines FOR SELECT TO authenticated
  USING (EXISTS ( SELECT 1
   FROM (programs g
     JOIN purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))
  WHERE ((g.id = program_routines.program_id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text))))));
CREATE POLICY workout_templates_select ON public.workout_templates FOR SELECT TO authenticated
  USING (((auth.uid() = user_id) OR ((is_platform = true) AND (visibility = 'published'::text) AND (EXISTS ( SELECT 1
   FROM ((program_routines pr
     JOIN programs g ON ((g.id = pr.program_id)))
     JOIN purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))
  WHERE ((pr.routine_id = workout_templates.id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text)))))))));
CREATE POLICY workout_templates_insert ON public.workout_templates FOR INSERT TO authenticated
  WITH CHECK (((auth.uid() = user_id) AND (is_platform = false) AND (visibility = 'private'::text)));
CREATE POLICY workout_templates_update ON public.workout_templates FOR UPDATE TO authenticated
  USING (((auth.uid() = user_id) AND (is_platform = false)))
  WITH CHECK (((auth.uid() = user_id) AND (is_platform = false) AND (visibility = 'private'::text)));
CREATE POLICY workout_templates_delete ON public.workout_templates FOR DELETE TO authenticated
  USING (((auth.uid() = user_id) AND (is_platform = false)));
CREATE POLICY workouts_own ON public.workouts FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Synthetic people (no customer data).
INSERT INTO auth.users (id, email) VALUES
  ('bc970eca-a522-44b3-b405-a6357ddebade', 'author@test.invalid'),
  ('11111111-1111-4111-8111-111111111111', 'member@test.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'buyer@test.invalid'),
  ('33333333-3333-4333-8333-333333333333', 'other-program@test.invalid'),
  ('44444444-4444-4444-8444-444444444444', 'free@test.invalid'),
  ('55555555-5555-4555-8555-555555555555', 'lapsed@test.invalid');
INSERT INTO public.profiles (id) SELECT id FROM auth.users;
INSERT INTO public.purchases (user_id, product, status) VALUES
  ('11111111-1111-4111-8111-111111111111', 'ai_membership', 'active'),
  ('22222222-2222-4222-8222-222222222222', 'muscle_gain', 'active'),
  ('33333333-3333-4333-8333-333333333333', 'glute_builder', 'active'),
  ('55555555-5555-4555-8555-555555555555', 'ai_membership', 'canceled');
