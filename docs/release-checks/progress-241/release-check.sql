-- Muscle Motivation, Progress 2.0 release check. READ ONLY: one SELECT, it changes nothing.
-- Run it before the migration and again right after it. It recognises which of the two it is looking at.
-- The answer holds counts and fingerprints only: no measurement, note, exercise name or account.
WITH
new_col(t, c) AS (
  SELECT 'measurement_logs', unnest(ARRAY['forearm_in','calf_in','arm_left_in','arm_right_in','forearm_left_in','forearm_right_in','thigh_left_in','thigh_right_in','calf_left_in','calf_right_in'])
  UNION ALL SELECT 'user_exercises', unnest(ARRAY['muscle_kind','primary_muscle','secondary_muscles'])),
tabs(t, o) AS (VALUES ('measurement_logs', to_regclass('public.measurement_logs')), ('user_exercises', to_regclass('public.user_exercises'))),
cols AS (SELECT t.t, a.attname::text AS c, a.attname||' '||format_type(a.atttypid, a.atttypmod)||' '||a.attnotnull||' '||coalesce(pg_get_expr(d.adbin, d.adrelid),'') AS def
  FROM tabs t JOIN pg_attribute a ON a.attrelid = t.o AND a.attnum > 0 AND NOT a.attisdropped LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum),
cons AS (SELECT t.t, k.conname::text AS n, k.contype, k.conname||' '||pg_get_constraintdef(k.oid)||' '||k.convalidated AS def,
    k.conname::text IN (SELECT t||'_'||c||'_check' FROM new_col UNION SELECT 'user_exercises_muscles_check' UNION SELECT 'measurement_logs_has_value_check') AS is_new
  FROM tabs t JOIN pg_constraint k ON k.conrelid = t.o AND k.contype IN ('c','p','u','f')),
fn AS (SELECT p.oid, p.proname::text AS n, p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' AS sig, p.prosecdef, p.proconfig, p.prosrc
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('keep_unseen_measurements','delete_measurement_log')),
trg AS (SELECT t.t, g.tgname::text AS n, pg_get_triggerdef(g.oid)||' '||g.tgenabled::text AS def, g.tgenabled FROM tabs t JOIN pg_trigger g ON g.tgrelid = t.o AND NOT g.tgisinternal),
part AS (SELECT (SELECT count(*) FROM cols JOIN new_col USING (t, c)) AS c, (SELECT count(*) FROM cons WHERE is_new) AS k,
    (SELECT count(*) FROM fn) AS f, (SELECT count(*) FROM trg WHERE n = 'measurement_logs_keep_unseen') AS g),
st AS (SELECT CASE WHEN c + k + f + g = 0 THEN 'before' WHEN c = 13 AND k = 12 AND f = 2 AND g = 1 THEN 'after' ELSE 'partial' END AS s, part.* FROM part),
mig AS (SELECT count(*) AS n, max(version) AS last, (array_agg(name ORDER BY version DESC))[1] AS name FROM supabase_migrations.schema_migrations),
logs AS (SELECT count(*) AS n, count(arm_in) AS arms, count(thigh_in) AS thighs, max(updated_at) AS newest,
    count(*) FILTER (WHERE coalesce(waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in) IS NULL) AS no_old,
    count(*) FILTER (WHERE EXISTS (SELECT 1 FROM new_col WHERE t = 'measurement_logs' AND to_jsonb(m) ->> c IS NOT NULL)) AS used,
    coalesce(md5(string_agg(concat_ws('~', id, user_id, logged_on, waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in, note, extract(epoch FROM created_at), extract(epoch FROM updated_at)), '|' ORDER BY id)), 'empty') AS fp
  FROM public.measurement_logs m),
ex AS (SELECT count(*) AS n, count(*) FILTER (WHERE to_jsonb(e) ->> 'muscle_kind' IS NOT NULL OR to_jsonb(e) ->> 'primary_muscle' IS NOT NULL OR coalesce(to_jsonb(e) ->> 'secondary_muscles', '[]') <> '[]') AS used,
    coalesce(md5(string_agg(concat_ws('~', id, user_id, name, category, normalized_name, extract(epoch FROM archived_at), extract(epoch FROM created_at)), '|' ORDER BY id)), 'empty') AS fp
  FROM public.user_exercises e),
rights AS (SELECT md5(string_agg(t.t||' '||a.grantee::regrole||' '||a.privilege_type, ',' ORDER BY t.t, a.grantee::regrole::text, a.privilege_type)) AS h
  FROM tabs t JOIN pg_class c ON c.oid = t.o CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE a.grantee IN (SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))),
pol AS (SELECT md5(string_agg(t.t||' '||p.polname||' '||p.polcmd::text||' '||p.polpermissive||' '||(SELECT string_agg(CASE r WHEN 0 THEN 'public' ELSE r::regrole::text END, ',' ORDER BY r) FROM unnest(p.polroles) r)||' '||coalesce(pg_get_expr(p.polqual, p.polrelid),'')||' '||coalesce(pg_get_expr(p.polwithcheck, p.polrelid),''), '|' ORDER BY t.t, p.polname)) AS h
  FROM tabs t JOIN pg_policy p ON p.polrelid = t.o),
chk(i, what, found, expected, ok) AS (
  SELECT 1, 'Migration parts present', format('%s: %s columns, %s checks, %s functions, %s trigger', s, c, k, f, g), 'before: none. after: 13, 12, 2, 1', s <> 'partial' FROM st
  UNION ALL SELECT 2, 'PostgreSQL version', current_setting('server_version'), '17.x', current_setting('server_version_num')::int / 10000 = 17
  UNION ALL SELECT 3, 'Recorded migrations', n||', last '||last||' '||coalesce(name,''), CASE s WHEN 'before' THEN '95, last 20261229000851 measurement_logs_shoulders' ELSE '96, last progress_measurements_and_custom_muscles' END,
    CASE s WHEN 'before' THEN n = 95 AND last = '20261229000851' ELSE n = 96 AND name = 'progress_measurements_and_custom_muscles' END FROM mig, st
  UNION ALL SELECT 4, 'Existing columns as recorded', h, 'e9953cd2445d84c757760b4ff7fb2cfc', h = 'e9953cd2445d84c757760b4ff7fb2cfc' FROM (SELECT md5(string_agg(t||' '||def, '|' ORDER BY t, c)) AS h FROM cols WHERE (t, c) NOT IN (SELECT t, c FROM new_col)) q
  UNION ALL SELECT 5, 'Existing constraints as recorded', h, '4c83a79e7fb3ab512eeaff3b5fd056e8', h = '4c83a79e7fb3ab512eeaff3b5fd056e8' FROM (SELECT md5(string_agg(t||' '||def, '|' ORDER BY t, n)) AS h FROM cons WHERE NOT is_new AND n <> 'measurement_logs_any_site_check') q
  UNION ALL SELECT 6, 'The check that an entry has a number', coalesce(string_agg(n, ', '), 'none'), CASE s WHEN 'before' THEN 'measurement_logs_any_site_check' ELSE 'measurement_logs_has_value_check' END,
    coalesce(string_agg(n, ', '), '') = CASE s WHEN 'before' THEN 'measurement_logs_any_site_check' ELSE 'measurement_logs_has_value_check' END FROM st LEFT JOIN cons ON n IN ('measurement_logs_any_site_check','measurement_logs_has_value_check') GROUP BY s
  UNION ALL SELECT 7, 'Row security on for both tables', count(*)::text, '2', count(*) = 2 FROM tabs JOIN pg_class ON oid = o WHERE relrowsecurity
  UNION ALL SELECT 8, 'Access policies as recorded', h, '2a34beb32375944e6deaa5d19a55a2d1', h = '2a34beb32375944e6deaa5d19a55a2d1' FROM pol
  UNION ALL SELECT 9, 'Table rights as recorded', h, 'aae56697541ab9f76ff8e9484d6579d9', h = 'aae56697541ab9f76ff8e9484d6579d9' FROM rights
  UNION ALL SELECT 10, 'Other triggers as recorded', coalesce(string_agg(t||'.'||n, ', ' ORDER BY t, n), 'none'), 'none', coalesce(string_agg(t||'.'||n, ', ' ORDER BY t, n), 'none') = 'none' FROM trg WHERE n <> 'measurement_logs_keep_unseen'
  UNION ALL SELECT 11, 'Entries without one of the seven old numbers', no_old::text, '0', no_old = 0 FROM logs
  UNION ALL SELECT 12, 'New columns in use', logs.used||' entries, '||ex.used||' exercises', '0 entries, 0 exercises', logs.used + ex.used = 0 FROM logs, ex
  UNION ALL SELECT 13, 'Delete guard', coalesce(string_agg(sig||CASE WHEN prosecdef THEN ' DEFINER' ELSE '' END, ', ' ORDER BY sig), 'none'), CASE s WHEN 'before' THEN 'none' ELSE 'both functions, code as reviewed, own rights, only signed-in people may call delete, trigger on' END,
    CASE s WHEN 'before' THEN count(sig) = 0 ELSE
      coalesce(md5(string_agg(sig||replace(prosrc, chr(13), ''), '|' ORDER BY sig)) = '6ce3dc4034757dd425f1baf98e8c721c' AND bool_and(NOT prosecdef AND proconfig = ARRAY['search_path=""'])
        AND bool_and(CASE n WHEN 'delete_measurement_log' THEN has_function_privilege('authenticated', oid, 'execute') ELSE NOT has_function_privilege('authenticated', oid, 'execute') END
          AND NOT has_function_privilege('anon', oid, 'execute') AND NOT has_function_privilege('service_role', oid, 'execute'))
        AND (SELECT bool_and(tgenabled = 'O') FROM trg WHERE n = 'measurement_logs_keep_unseen'), false) END FROM st LEFT JOIN fn ON true GROUP BY s
  UNION ALL SELECT 20, 'KEEP: measurement entries', format('%s entries, %s arms, %s thighs, fingerprint %s', n, arms, thighs, fp), 'the same before and after', NULL FROM logs
  UNION ALL SELECT 21, 'KEEP: custom exercises', format('%s exercises, fingerprint %s', n, fp), 'the same before and after', NULL FROM ex
  UNION ALL SELECT 22, 'KEEP: last measurement saved', coalesce(newest::text, 'never'), 'later than the first run = someone saved in between', NULL FROM logs
  UNION ALL SELECT 23, 'Transactions open longer than 30 seconds', count(*)::text, '0, otherwise apply a little later', NULL FROM pg_stat_activity
    WHERE datname = current_database() AND backend_type = 'client backend' AND pid <> pg_backend_pid() AND xact_start < now() - interval '30 seconds')
SELECT * FROM (
  SELECT 0 AS "#", 'RESULT' AS "check", CASE WHEN bool_and(coalesce(ok, i >= 20)) THEN CASE s WHEN 'before' THEN 'READY TO APPLY' ELSE 'APPLIED CORRECTLY' END
      ELSE 'STOP: '||count(*) FILTER (WHERE i < 20 AND ok IS NOT TRUE)||' check(s) differ' END AS "found", 'READY TO APPLY, then APPLIED CORRECTLY' AS "expected", '' AS "ok" FROM chk, st GROUP BY s
  UNION ALL SELECT i, what, found, expected, CASE WHEN i >= 20 THEN 'note it' WHEN ok THEN 'ok' ELSE 'STOP' END FROM chk) r ORDER BY 1;
