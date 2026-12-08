-- TEST-ONLY. Dependencies of the live public.exercises definition (MM1, read 2026-12-08),
-- created in an isolated database BEFORE the catalog is restored, so the restore keeps
-- the catalog's trigger and RLS policy instead of stopping or silently dropping them.
-- Owner-approved 2026-12-07 as a small, independently reviewed setup step.
--   * trigger exercises_set_updated_at  -> needs public.set_updated_at()
--   * policy  exercises_select          -> needs schema auth and auth.role()
-- Both definitions match MM1 (set_updated_at: plpgsql, SET search_path TO '', sets
-- new.updated_at = now(); auth.role(): MM1's own text). Nothing else is created here.
-- Never run against a shared or production database.
\set ON_ERROR_STOP 1

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
-- Text copied from MM1's pg_get_functiondef('auth.role'), so the definition is identical.
CREATE OR REPLACE FUNCTION auth.role()
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$function$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated;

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
