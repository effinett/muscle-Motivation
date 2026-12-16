-- Synthetic fixture for a fresh local test database.
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('supabase_admin','authenticator','supabase_auth_admin')) THEN RAISE EXCEPTION 'refusing: this looks like a Supabase database'; END IF; END $$;
-- Use an empty disposable database. Existing schemas/tables make setup fail.
DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, created_at timestamptz NOT NULL, email_confirmed_at timestamptz, is_sso_user boolean DEFAULT false);
CREATE TABLE auth.identities (id serial PRIMARY KEY, user_id uuid REFERENCES auth.users, provider text, created_at timestamptz);
CREATE TABLE public.purchases (user_id uuid, product text);
CREATE TABLE public.profiles (id uuid PRIMARY KEY, onboarding_complete boolean DEFAULT false);
-- u1 email-only, inactive (planted-registration shape)      created 30d ago
-- u2 email-only, has a purchase                             created 30d ago
-- u3 email then google 10d later                            created 30d ago
-- u4 google only                                            created 30d ago
-- u5 email-only, inactive, created AFTER cutover (2d ago)
-- u6 email-only, onboarding complete, no purchase           created 30d ago
-- u7 sso user, email-only                                   created 30d ago
INSERT INTO auth.users VALUES
 ('00000000-0000-0000-0000-000000000001', now()-'30d'::interval, now()-'30d'::interval, false),
 ('00000000-0000-0000-0000-000000000002', now()-'30d'::interval, now()-'30d'::interval, false),
 ('00000000-0000-0000-0000-000000000003', now()-'30d'::interval, now()-'30d'::interval, false),
 ('00000000-0000-0000-0000-000000000004', now()-'30d'::interval, now()-'30d'::interval, false),
 ('00000000-0000-0000-0000-000000000005', now()-'2d'::interval,  now()-'2d'::interval,  false),
 ('00000000-0000-0000-0000-000000000006', now()-'30d'::interval, now()-'30d'::interval, false),
 ('00000000-0000-0000-0000-000000000007', now()-'30d'::interval, now()-'30d'::interval, true);
INSERT INTO auth.identities (user_id, provider, created_at) VALUES
 ('00000000-0000-0000-0000-000000000001','email',now()-'30d'::interval),
 ('00000000-0000-0000-0000-000000000002','email',now()-'30d'::interval),
 ('00000000-0000-0000-0000-000000000003','email',now()-'30d'::interval),
 ('00000000-0000-0000-0000-000000000003','google',now()-'20d'::interval),
 ('00000000-0000-0000-0000-000000000004','google',now()-'30d'::interval),
 ('00000000-0000-0000-0000-000000000005','email',now()-'2d'::interval),
 ('00000000-0000-0000-0000-000000000006','email',now()-'30d'::interval),
 ('00000000-0000-0000-0000-000000000007','email',now()-'30d'::interval);
INSERT INTO public.purchases VALUES ('00000000-0000-0000-0000-000000000002','muscle_gain');
INSERT INTO public.profiles VALUES ('00000000-0000-0000-0000-000000000006', true), ('00000000-0000-0000-0000-000000000001', false);

ALTER TABLE auth.users ADD COLUMN encrypted_password text DEFAULT 'fixture-old';
CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users);
CREATE TABLE auth.refresh_tokens (user_id text, session_id uuid REFERENCES auth.sessions ON DELETE CASCADE);
INSERT INTO auth.sessions SELECT id, id FROM auth.users;
INSERT INTO auth.refresh_tokens SELECT id::text, id FROM auth.users;
INSERT INTO auth.refresh_tokens SELECT id::text, NULL FROM auth.users;
