-- Fingerprint form of metadata.sql (same document): md5 of the canonical jsonb
-- text overall and per table.section. Read-only; selects no rows.
WITH m AS (SELECT jsonb_object_agg(t.n, jsonb_build_object(
  'columns', (SELECT jsonb_agg(jsonb_build_array(column_name, data_type, is_nullable, column_default) ORDER BY ordinal_position)
              FROM information_schema.columns WHERE table_schema = 'public' AND table_name = t.n),
  'constraints', (SELECT jsonb_agg(jsonb_build_array(conname, pg_get_constraintdef(oid)) ORDER BY conname)
                  FROM pg_constraint WHERE conrelid = ('public.' || t.n)::regclass),
  'indexes', (SELECT jsonb_agg(indexdef ORDER BY indexname) FROM pg_indexes WHERE schemaname = 'public' AND tablename = t.n),
  'rls', (SELECT jsonb_build_array(relrowsecurity, relforcerowsecurity) FROM pg_class WHERE oid = ('public.' || t.n)::regclass),
  'policies', (SELECT jsonb_agg(jsonb_build_array(policyname, permissive, roles, cmd, qual, with_check) ORDER BY policyname)
               FROM pg_policies WHERE schemaname = 'public' AND tablename = t.n),
  'grants', (SELECT jsonb_agg(g ORDER BY g) FROM (SELECT grantee || ':' || privilege_type AS g FROM information_schema.role_table_grants
             WHERE table_schema = 'public' AND table_name = t.n AND grantee IN ('anon', 'authenticated', 'service_role')) x),
  'user_triggers', (SELECT count(*) FROM pg_trigger WHERE tgrelid = ('public.' || t.n)::regclass AND NOT tgisinternal)
)) AS doc
FROM (VALUES ('food_logs'), ('foods'), ('saved_meals'), ('user_food_favorites')) t(n))
SELECT jsonb_build_object('all', (SELECT md5(doc::text) FROM m)) ||
  (SELECT jsonb_object_agg(e.k || '.' || f.s, md5(f.v2::text)) FROM m, jsonb_each(m.doc) e(k, v), jsonb_each(e.v) f(s, v2));
