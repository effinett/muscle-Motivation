-- TEST-ONLY. Runs right after public.exercises is restored into an isolated database.
-- 1. Re-applies the source's client-role table grants (the runner restores with --no-acl).
-- 2. Verifies schema, constraints, indexes, RLS, policy, trigger and trigger function,
--    client-role grants and full-row fingerprints against the recorded reference.
--    This does not reproduce or verify source postgres/service_role grants.
-- 3. Exercises the policy and trigger behaviour.
-- Any mismatch raises an ERROR; with ON_ERROR_STOP the caller must treat it as fatal.
\set ON_ERROR_STOP 1
SET TIME ZONE 'UTC';

-- 1. Grants as on MM1 (anon and authenticated hold all table privileges; MAINTAIN is 17+).
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.exercises TO anon, authenticated;
SELECT current_setting('server_version_num')::int >= 170000 AS has_maintain \gset
\if :has_maintain
GRANT MAINTAIN ON public.exercises TO anon, authenticated;
\endif

CREATE OR REPLACE FUNCTION pg_temp.must(what text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION 'catalog restore check failed: % — got %, expected %', what, got, want; END IF;
  RAISE NOTICE 'PASS  catalog %', what;
END $$;

-- 2. Structure and content against the reference.
SELECT pg_temp.must('row count', (SELECT count(*)::text FROM public.exercises), '177');
SELECT pg_temp.must('ordered id md5', (SELECT md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) FROM public.exercises), '5b195d9cc61eb986463bacab928227c8');
SELECT pg_temp.must('full-row md5', (SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) FROM public.exercises e), '974c6fb21ff8d6ba0631aaa580d39a96');
SELECT pg_temp.must('JSONL md5', (SELECT md5(string_agg(row_to_json(e)::text, E'\n' ORDER BY e.id::text COLLATE "C")) FROM public.exercises e), 'c48ee5c184abb0ef971a6629bfb45fa4');
SELECT pg_temp.must('columns', (SELECT md5(string_agg(column_name||':'||data_type||':'||udt_name||':'||is_nullable||':'||coalesce(column_default,'')||':'||is_generated, ',' ORDER BY ordinal_position)) FROM information_schema.columns WHERE table_schema='public' AND table_name='exercises'), '8875a49465209f5e3bfd6ddde1f75b56');
SELECT pg_temp.must('constraints', (SELECT md5(string_agg(conname||':'||pg_get_constraintdef(oid), ',' ORDER BY conname)) FROM pg_constraint WHERE conrelid='public.exercises'::regclass), 'e665cc89805f3b048e89026ff76b7e37');
SELECT pg_temp.must('indexes', (SELECT md5(string_agg(indexdef, ',' ORDER BY indexname)) FROM pg_indexes WHERE schemaname='public' AND tablename='exercises'), 'ea4451e90892a9acc84b83ce1844c5ef');
SELECT pg_temp.must('rls enabled, not forced', (SELECT relrowsecurity::text||'/'||relforcerowsecurity::text FROM pg_class WHERE oid='public.exercises'::regclass), 'true/false');
SELECT pg_temp.must('policy', (SELECT string_agg(polname||'|'||polcmd::text||'|'||polpermissive::text||'|'||polroles::regrole[]::text||'|'||coalesce(pg_get_expr(polqual, polrelid),'')||'|'||coalesce(pg_get_expr(polwithcheck, polrelid),''), ';') FROM pg_policy WHERE polrelid='public.exercises'::regclass),
  'exercises_select|r|true|{-}|(( SELECT auth.role() AS role) = ''authenticated''::text)|');
SELECT pg_temp.must('trigger', (SELECT string_agg(pg_get_triggerdef(oid), ';') FROM pg_trigger WHERE tgrelid='public.exercises'::regclass AND NOT tgisinternal),
  'CREATE TRIGGER exercises_set_updated_at BEFORE UPDATE ON public.exercises FOR EACH ROW EXECUTE FUNCTION set_updated_at()');
SELECT pg_temp.must('trigger function md5', md5(pg_get_functiondef('public.set_updated_at()'::regprocedure)), '63f977f8e2e3db6a119fcbe248bf3314');
SELECT pg_temp.must('client grants (excluding MAINTAIN)', (SELECT string_agg(grantee||':'||privilege_type, ',' ORDER BY grantee, privilege_type) FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name='exercises' AND grantee IN ('anon','authenticated') AND privilege_type <> 'MAINTAIN'),
  'anon:DELETE,anon:INSERT,anon:REFERENCES,anon:SELECT,anon:TRIGGER,anon:TRUNCATE,anon:UPDATE,authenticated:DELETE,authenticated:INSERT,authenticated:REFERENCES,authenticated:SELECT,authenticated:TRIGGER,authenticated:TRUNCATE,authenticated:UPDATE');
\if :has_maintain
SELECT pg_temp.must('PG17 client MAINTAIN privileges',
  (has_table_privilege('anon', 'public.exercises', 'MAINTAIN') AND has_table_privilege('authenticated', 'public.exercises', 'MAINTAIN'))::text, 'true');
\endif

-- 3a. Policy behaviour: signed-in sees the catalog, anonymous sees nothing, writes are denied.
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claims" = '{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111"}';
SELECT count(*) AS seen_auth FROM public.exercises \gset
ROLLBACK;
BEGIN; SET LOCAL ROLE anon; SET LOCAL "request.jwt.claims" = '{"role":"anon"}';
SELECT count(*) AS seen_anon FROM public.exercises \gset
ROLLBACK;
SELECT pg_temp.must('authenticated sees all rows', :'seen_auth', '177');
SELECT pg_temp.must('anon sees no rows', :'seen_anon', '0');
\set ON_ERROR_STOP 0
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claims" = '{"role":"authenticated"}';
INSERT INTO public.exercises (name, category, equipment, primary_muscle) VALUES ('zz restore probe', 'Core', 'Bodyweight', 'Core');
ROLLBACK;
\set ON_ERROR_STOP 1
SELECT pg_temp.must('authenticated insert denied by RLS (no insert policy)', :'LAST_ERROR_SQLSTATE', '42501');
BEGIN; SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claims" = '{"role":"authenticated"}';
WITH changed AS (UPDATE public.exercises SET name = name RETURNING 1) SELECT count(*) AS updated_count FROM changed \gset
WITH changed AS (DELETE FROM public.exercises RETURNING 1) SELECT count(*) AS deleted_count FROM changed \gset
ROLLBACK;
SELECT pg_temp.must('authenticated update affects no rows', :'updated_count', '0');
SELECT pg_temp.must('authenticated delete affects no rows', :'deleted_count', '0');

-- 3b. Trigger behaviour: an UPDATE stamps updated_at with the transaction time.
BEGIN;
UPDATE public.exercises SET name = name WHERE id = (SELECT min(id::text)::uuid FROM public.exercises)
  RETURNING (updated_at = now())::text AS stamped \gset
ROLLBACK;
SELECT pg_temp.must('update trigger stamps updated_at', :'stamped', 'true');
SELECT pg_temp.must('full-row md5 unchanged after behaviour checks', (SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) FROM public.exercises e), '974c6fb21ff8d6ba0631aaa580d39a96');
\echo CATALOG RESTORE CHECKS PASSED
