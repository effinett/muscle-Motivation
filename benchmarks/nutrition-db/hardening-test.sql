-- Test-only application of docs/security/proposed-table-privilege-hardening.sql to the
-- disposable nutrition database (tables owned by mm_owner instead of postgres). Statement 1
-- is identical to the proposal; statement 2 targets mm_owner. Fails loudly on any error.
-- MAINTAIN is PostgreSQL 17-only: on 16 run with -v pg16=1 to drop it from both lists.
\set ON_ERROR_STOP 1
\if :{?pg16}
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE mm_owner IN SCHEMA public REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM anon, authenticated;
\else
REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE mm_owner IN SCHEMA public REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLES FROM anon, authenticated;
\endif
-- Probe: a table created afterwards by the owner must not inherit the removed privileges,
-- while the existing CRUD grants on the four tables remain.
SET ROLE mm_owner;
CREATE TABLE public.zz_hardening_probe (id int);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.zz_hardening_probe TO anon, authenticated;
RESET ROLE;
DO $$
DECLARE r text; t text; p text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    FOREACH t IN ARRAY ARRAY['food_logs','foods','saved_meals','user_food_favorites','zz_hardening_probe'] LOOP
      FOREACH p IN ARRAY ARRAY['TRUNCATE','TRIGGER','REFERENCES'] LOOP
        IF has_table_privilege(r, 'public.'||t, p) THEN RAISE EXCEPTION 'still granted: % % %', r, t, p; END IF;
      END LOOP;
      FOREACH p IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
        IF NOT has_table_privilege(r, 'public.'||t, p) THEN RAISE EXCEPTION 'lost CRUD: % % %', r, t, p; END IF;
      END LOOP;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'hardening probe passed';
END $$;
DROP TABLE public.zz_hardening_probe;
