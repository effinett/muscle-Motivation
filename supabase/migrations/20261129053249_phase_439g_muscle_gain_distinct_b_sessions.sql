-- Phase 4.3.9G — Muscle Gain Push B, Pull B and Legs B (owner-approved 2026-11-29)
--
-- Replaces the exercises of the three B Routines, which were exact copies of
-- Push A, Pull A and Legs A, with distinct B content, and stores their length plans.
--
-- Guards: each B Routine must be linked once, have a NULL length plan, and still
-- hold exactly its A Routine's exercises. Any mismatch aborts everything.
-- Only workout_templates.exercises/updated_at and program_routines.length_plan/updated_at
-- change for these three sessions. Logged workouts keep their own snapshot.
--
-- Applied to production 2026-11-29 (version 20261129053249).
DO $$
DECLARE
  r record;
  n int := 0;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('push_b', 'push_a', '[{"name":"Incline Bench Press","sets":4,"notes":"","reps_low":6,"rest_sec":150,"reps_high":10,"exercise_id":"11a1f4e3-88d5-4660-817b-6e904b1a731c"},{"name":"Machine Shoulder Press","sets":3,"notes":"","reps_low":8,"rest_sec":90,"reps_high":12,"exercise_id":"6537df39-e313-4679-93b1-946f906667d5"},{"name":"Pec Deck","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":15,"exercise_id":"2fc0c511-e456-4275-8cf8-15ebda4a7028"},{"name":"Cable Lateral Raise","sets":3,"notes":"","reps_low":12,"rest_sec":60,"reps_high":20,"exercise_id":"0a93b1f0-8548-4290-bf58-0fdb6a6db3bd"},{"name":"Rope Pushdown","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":15,"exercise_id":"0f482fbe-5898-4d19-b66c-619a49e7983a"},{"name":"Overhead Cable Triceps Extension","sets":2,"notes":"","reps_low":10,"rest_sec":60,"reps_high":15,"exercise_id":"05443545-34bc-47f9-8563-3ac660d7bcc7"},{"name":"Cable Crunch","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":15,"exercise_id":"5e02a1cf-e84c-47ae-943d-e01a5ffc7575"}]'::jsonb, '{"essential":["11a1f4e3-88d5-4660-817b-6e904b1a731c","6537df39-e313-4679-93b1-946f906667d5"],"minSets":{"11a1f4e3-88d5-4660-817b-6e904b1a731c":3,"6537df39-e313-4679-93b1-946f906667d5":2},"trim":[{"cut":"5e02a1cf-e84c-47ae-943d-e01a5ffc7575"},{"cut":"05443545-34bc-47f9-8563-3ac660d7bcc7"},{"sets":"2fc0c511-e456-4275-8cf8-15ebda4a7028","to":2},{"sets":"0f482fbe-5898-4d19-b66c-619a49e7983a","to":2},{"sets":"0a93b1f0-8548-4290-bf58-0fdb6a6db3bd","to":2},{"cut":"2fc0c511-e456-4275-8cf8-15ebda4a7028"},{"sets":"11a1f4e3-88d5-4660-817b-6e904b1a731c","to":3},{"cut":"0f482fbe-5898-4d19-b66c-619a49e7983a"},{"sets":"6537df39-e313-4679-93b1-946f906667d5","to":2},{"cut":"0a93b1f0-8548-4290-bf58-0fdb6a6db3bd"}],"add":[{"sets":"11a1f4e3-88d5-4660-817b-6e904b1a731c","to":5},{"exercise":{"name":"Close-Grip Bench Press","exercise_id":"2205e63b-3486-4d1b-bc9d-189ee9d4b3bd","sets":3,"reps_low":8,"reps_high":12,"rest_sec":90,"notes":""}},{"sets":"0a93b1f0-8548-4290-bf58-0fdb6a6db3bd","to":4},{"sets":"05443545-34bc-47f9-8563-3ac660d7bcc7","to":3},{"sets":"2fc0c511-e456-4275-8cf8-15ebda4a7028","to":4},{"exercise":{"name":"Incline Treadmill Walk","exercise_id":"41836fa8-d808-4ca1-893b-39e01c95766b","sets":1,"reps_low":600,"reps_high":900,"rest_sec":0,"tracking":"time","notes":"Optional easy cardio: 10–15 min at a pace you can talk at."}}]}'::jsonb),
    ('pull_b', 'pull_a', '[{"name":"Neutral-Grip Lat Pulldown","sets":4,"notes":"","reps_low":8,"rest_sec":120,"reps_high":12,"exercise_id":"a1d03bc5-97cc-40df-9412-bceeab10f668"},{"name":"Chest-Supported Row","sets":4,"notes":"","reps_low":8,"rest_sec":120,"reps_high":12,"exercise_id":"89ccfccf-3e25-4c79-9417-c4086d5f0921"},{"name":"Single-Arm Cable Row","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":12,"exercise_id":"ced6dc23-e063-4dad-a460-1e3f7b034613"},{"name":"Reverse Pec Deck","sets":3,"notes":"","reps_low":12,"rest_sec":60,"reps_high":20,"exercise_id":"e13b981a-d39c-498a-9db2-419c9f953126"},{"name":"Incline Dumbbell Curl","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":12,"exercise_id":"820e77e6-ea59-4767-987f-618f6f7cfc01"},{"name":"Cable Curl","sets":2,"notes":"","reps_low":12,"rest_sec":60,"reps_high":15,"exercise_id":"eda3ba6a-ae43-426e-b81f-dbf5cbe3bbe9"},{"name":"Hanging Leg Raise","sets":3,"notes":"","reps_low":8,"rest_sec":60,"reps_high":12,"exercise_id":"d06aa93c-276f-4b9e-ad8f-3477c96f4f4e"}]'::jsonb, '{"essential":["a1d03bc5-97cc-40df-9412-bceeab10f668","89ccfccf-3e25-4c79-9417-c4086d5f0921"],"minSets":{"a1d03bc5-97cc-40df-9412-bceeab10f668":3,"89ccfccf-3e25-4c79-9417-c4086d5f0921":3},"trim":[{"cut":"d06aa93c-276f-4b9e-ad8f-3477c96f4f4e"},{"cut":"eda3ba6a-ae43-426e-b81f-dbf5cbe3bbe9"},{"sets":"ced6dc23-e063-4dad-a460-1e3f7b034613","to":2},{"sets":"e13b981a-d39c-498a-9db2-419c9f953126","to":2},{"sets":"820e77e6-ea59-4767-987f-618f6f7cfc01","to":2},{"cut":"ced6dc23-e063-4dad-a460-1e3f7b034613"},{"sets":"89ccfccf-3e25-4c79-9417-c4086d5f0921","to":3},{"sets":"a1d03bc5-97cc-40df-9412-bceeab10f668","to":3},{"cut":"820e77e6-ea59-4767-987f-618f6f7cfc01"},{"cut":"e13b981a-d39c-498a-9db2-419c9f953126"}],"add":[{"sets":"89ccfccf-3e25-4c79-9417-c4086d5f0921","to":5},{"exercise":{"name":"Dumbbell Row","exercise_id":"c06a8a91-151b-428d-9144-9e9730ca4652","sets":3,"reps_low":8,"reps_high":12,"rest_sec":90,"notes":""}},{"sets":"eda3ba6a-ae43-426e-b81f-dbf5cbe3bbe9","to":3},{"sets":"e13b981a-d39c-498a-9db2-419c9f953126","to":4},{"exercise":{"name":"Incline Treadmill Walk","exercise_id":"41836fa8-d808-4ca1-893b-39e01c95766b","sets":1,"reps_low":600,"reps_high":900,"rest_sec":0,"tracking":"time","notes":"Optional easy cardio: 10–15 min at a pace you can talk at."}}]}'::jsonb),
    ('legs_b', 'legs_a', '[{"name":"Hack Squat","sets":4,"notes":"","reps_low":8,"rest_sec":150,"reps_high":12,"exercise_id":"69ca08c3-143c-49f3-b2c9-925d6d294c09"},{"name":"Hip Thrust","sets":4,"notes":"","reps_low":8,"rest_sec":120,"reps_high":12,"exercise_id":"cfdf913e-7079-4756-a830-71d26540ddd8"},{"name":"Walking Lunge","sets":3,"notes":"Per leg.","reps_low":10,"rest_sec":90,"reps_high":12,"exercise_id":"ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88"},{"name":"Seated Leg Curl","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":15,"exercise_id":"2b30eeef-8550-44ea-8190-67bdeab5c724"},{"name":"Leg Extension","sets":3,"notes":"","reps_low":12,"rest_sec":60,"reps_high":15,"exercise_id":"e3b57420-d4b6-4f4a-9045-4ad9419ee788"},{"name":"Seated Calf Raise","sets":4,"notes":"","reps_low":12,"rest_sec":60,"reps_high":20,"exercise_id":"c48b4a24-86b3-4f7e-9ef8-922642209b91"},{"name":"Hanging Knee Raise","sets":3,"notes":"","reps_low":10,"rest_sec":60,"reps_high":15,"exercise_id":"5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5"}]'::jsonb, '{"essential":["69ca08c3-143c-49f3-b2c9-925d6d294c09","cfdf913e-7079-4756-a830-71d26540ddd8"],"minSets":{"69ca08c3-143c-49f3-b2c9-925d6d294c09":3,"cfdf913e-7079-4756-a830-71d26540ddd8":3},"trim":[{"cut":"5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5"},{"sets":"c48b4a24-86b3-4f7e-9ef8-922642209b91","to":2},{"sets":"e3b57420-d4b6-4f4a-9045-4ad9419ee788","to":2},{"sets":"2b30eeef-8550-44ea-8190-67bdeab5c724","to":2},{"cut":"e3b57420-d4b6-4f4a-9045-4ad9419ee788"},{"sets":"ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88","to":2},{"sets":"69ca08c3-143c-49f3-b2c9-925d6d294c09","to":3},{"cut":"c48b4a24-86b3-4f7e-9ef8-922642209b91"},{"sets":"cfdf913e-7079-4756-a830-71d26540ddd8","to":3},{"cut":"ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88"},{"cut":"2b30eeef-8550-44ea-8190-67bdeab5c724"}],"add":[{"sets":"69ca08c3-143c-49f3-b2c9-925d6d294c09","to":5},{"exercise":{"name":"Leg Press","exercise_id":"aaa33fcc-dd0b-46e2-9099-8ca74f5ec253","sets":3,"reps_low":10,"reps_high":15,"rest_sec":120,"notes":""}},{"sets":"2b30eeef-8550-44ea-8190-67bdeab5c724","to":4},{"exercise":{"name":"Dead Bug","exercise_id":"9c8998ab-9713-43f4-940b-5f8feec39d3c","sets":3,"reps_low":10,"reps_high":15,"rest_sec":60,"notes":""}},{"sets":"ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88","to":4},{"sets":"cfdf913e-7079-4756-a830-71d26540ddd8","to":5}]}'::jsonb)
  ) AS v(b_key, a_key, exercises, plan)
  LOOP
    PERFORM 1
      FROM public.program_routines pb
      JOIN public.programs p ON p.id = pb.program_id AND p.slug = 'muscle_gain'
      JOIN public.workout_templates wb ON wb.id = pb.routine_id
      JOIN public.program_routines pa ON pa.program_id = pb.program_id AND pa.session_key = r.a_key
      JOIN public.workout_templates wa ON wa.id = pa.routine_id
     WHERE pb.session_key = r.b_key
       AND pb.length_plan IS NULL
       AND wb.exercises = wa.exercises
       AND wb.id <> wa.id
       AND (SELECT count(*) FROM public.program_routines x WHERE x.routine_id = pb.routine_id) = 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION '4.3.9G: muscle_gain % is not an unplanned, single-link copy of %', r.b_key, r.a_key;
    END IF;
    UPDATE public.workout_templates wt
       SET exercises = r.exercises, updated_at = now()
      FROM public.program_routines pr JOIN public.programs p ON p.id = pr.program_id
     WHERE p.slug = 'muscle_gain' AND pr.session_key = r.b_key AND wt.id = pr.routine_id;
    UPDATE public.program_routines pr
       SET length_plan = r.plan, updated_at = now()
      FROM public.programs p
     WHERE p.id = pr.program_id AND p.slug = 'muscle_gain' AND pr.session_key = r.b_key;
    n := n + 1;
  END LOOP;
  IF n <> 3 THEN RAISE EXCEPTION '4.3.9G: expected 3 B sessions, wrote %', n; END IF;
END $$;
