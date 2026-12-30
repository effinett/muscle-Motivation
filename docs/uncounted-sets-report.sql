-- Uncounted sets, by exercise. READ ONLY: one SELECT, no function call that writes, nothing to undo.
-- For ONE account: the owner of the built-in Routines. It returns exercise names, set counts and dates of that
-- account and nothing else: no ids, no email, no other person's data.
-- Line 1 should be the number the Training screen shows under "Not counted yet".
WITH me AS (
  SELECT DISTINCT user_id FROM public.workout_templates WHERE is_platform
), cat AS (
  SELECT id, name, primary_muscle, aliases, btrim(regexp_replace(regexp_replace(lower(name), '[''`’‘]', '', 'g'), '[^a-z0-9]+', ' ', 'g')) AS n
    FROM public.exercises
), alias AS (
  SELECT btrim(regexp_replace(regexp_replace(lower(a), '[''`’‘]', '', 'g'), '[^a-z0-9]+', ' ', 'g')) AS n,
         string_agg(DISTINCT cat.name, ' / ') AS name, count(DISTINCT cat.id) AS hits, min(cat.primary_muscle) AS muscle
    FROM cat CROSS JOIN LATERAL unnest(cat.aliases) a GROUP BY 1
), own AS (
  SELECT e.id, e.name, e.normalized_name AS n, e.muscle_kind, e.primary_muscle, e.archived_at FROM public.user_exercises e JOIN me USING (user_id)
), logged AS (                                                   -- the sets the screen counts: finished workout, finished set, not a warm-up, with reps
  SELECT w.date, x.exercise_id, x.user_exercise_id, x.exercise_name,
         btrim(regexp_replace(regexp_replace(lower(x.exercise_name), '[''`’‘]', '', 'g'), '[^a-z0-9]+', ' ', 'g')) AS n, count(*) AS sets
    FROM public.workouts w JOIN me USING (user_id)
    JOIN public.workout_exercises x ON x.workout_id = w.id
    JOIN public.workout_sets s ON s.workout_exercise_id = x.id
   WHERE w.completed AND s.completed AND s.is_warmup IS NOT TRUE AND s.reps > 0 AND w.date <= current_date
   GROUP BY x.id, w.date
), uncounted AS (
  SELECT l.date, l.sets,
         CASE WHEN l.user_exercise_id IS NOT NULL THEN 'your exercise' WHEN o.id IS NOT NULL THEN 'old row, your exercise' ELSE 'old row, name only' END AS kind,
         COALESCE(c.name, o.name, l.exercise_name) AS name, COALESCE(c.n, l.n) AS n
    FROM logged l
    LEFT JOIN own c ON c.id = l.user_exercise_id
    LEFT JOIN LATERAL (SELECT * FROM own WHERE l.user_exercise_id IS NULL AND own.n = l.n ORDER BY (archived_at IS NULL) DESC LIMIT 1) o ON true
   WHERE l.exercise_id IS NULL
     AND CASE WHEN l.user_exercise_id IS NOT NULL THEN c.muscle_kind IS NULL
              ELSE o.muscle_kind IS NULL AND NOT EXISTS (SELECT 1 FROM cat WHERE cat.n = l.n AND l.n <> '') END
), listed AS (
  SELECT kind, min(name) AS name, n, sum(sets) AS sets, max(date) AS last FROM uncounted GROUP BY kind, n
)
SELECT 0 AS line, 'TOTAL' AS kind, count(*) || ' exercises' AS exercise, COALESCE(sum(sets), 0) AS sets, max(last) AS last_logged, NULL AS found_as, NULL AS muscle, NULL AS how FROM listed
UNION ALL
SELECT row_number() OVER (ORDER BY l.sets DESC, l.name), l.kind, l.name, l.sets, l.last,
       COALESCE(t.found_as, c.name, a.name), COALESCE(t.muscle, c.primary_muscle, CASE WHEN a.hits = 1 THEN a.muscle END),
       CASE WHEN t.found_as IS NOT NULL THEN 'you chose this for the same name' WHEN c.name IS NOT NULL THEN 'identical catalog name' WHEN a.hits = 1 THEN 'catalog alias'
            WHEN a.hits > 1 THEN 'several' ELSE 'check spelling rules' END
  FROM listed l
  LEFT JOIN LATERAL (SELECT min(name) AS found_as, min(COALESCE(primary_muscle, muscle_kind)) AS muscle FROM own WHERE own.n = l.n AND own.muscle_kind IS NOT NULL) t ON true
  LEFT JOIN LATERAL (SELECT name, primary_muscle FROM cat WHERE cat.n = l.n LIMIT 1) c ON true
  LEFT JOIN alias a ON a.n = l.n
ORDER BY 1;
