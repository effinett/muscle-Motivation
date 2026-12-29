-- catalog_secondary_muscles_recovery  (never run automatically; owner approval only)
-- Puts the six helper lists back as they were. Labels are read when a page opens and are stored nowhere else,
-- so this also restores every total shown to users. Refuses if any of the six was edited since.
DO $mig$
DECLARE
  k_release_4 CONSTANT uuid[] := ARRAY['f4fcf6d6-20ef-4f51-9fb4-4d2536f83862','8c09ef4f-58ae-48d4-b7c9-35072a8fdf32','fe22fec1-b670-48ee-872f-f02cff7fc30e','c9a5b3a7-5ad5-4f53-bbb6-c991fd72bb37','922aec08-32a9-4bb7-a89b-4984e5e99e08','364b98f9-64fa-44d9-b56e-446ddb63282d']::uuid[];
  k_total     CONSTANT int  := 193;                                   -- the state Release 4 leaves behind
  k_md5       CONSTANT text := 'f7f94a46d0b70444093d687ec0aa1641';    -- of its sorted ids
  v_total int; v_md5 text; v_from int; v_to int; v_n int; v_rest0 text; v_rest1 text;
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  LOCK TABLE public.exercises IN SHARE ROW EXCLUSIVE MODE;
  CREATE TEMP TABLE _csm ON COMMIT DROP AS SELECT * FROM (VALUES
    ('cfdf913e-7079-4756-a830-71d26540ddd8'::uuid,'Hip Thrust','Glutes','{}'::text[],'{Hamstrings}'::text[]),
    ('db9208d9-0190-40dd-849b-38724ec9e09d'::uuid,'Single-Leg Hip Thrust','Glutes','{}'::text[],'{Hamstrings,Core}'::text[]),
    ('f19396bd-a73c-442e-a705-9439c6d5b575'::uuid,'Hammer Curl','Biceps','{Brachialis}'::text[],'{Brachialis,Forearms}'::text[]),
    ('d609a511-99d8-46a2-8dad-674b03c7f1ec'::uuid,'Dips','Triceps','{Chest}'::text[],'{Chest,Shoulders}'::text[]),
    ('b3661213-09f8-45bf-83fa-72edebca5001'::uuid,'Bench Dip','Triceps','{Chest}'::text[],'{Chest,Shoulders}'::text[]),
    ('2205e63b-3486-4d1b-bc9d-189ee9d4b3bd'::uuid,'Close-Grip Bench Press','Triceps','{Chest}'::text[],'{Chest,Shoulders}'::text[])
  ) AS t(id, name, primary_muscle, old_s, new_s);

  SELECT count(*), md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) INTO v_total, v_md5 FROM public.exercises;
  IF v_total <> k_total OR v_md5 <> k_md5 THEN
    RAISE EXCEPTION 'catalog_secondary_muscles recovery aborted: this needs the catalog as Release 4 leaves it (% rows, md5 %; found % rows, md5 %). Nothing changed.', k_total, k_md5, v_total, v_md5;
  END IF;
  SELECT count(*) FILTER (WHERE coalesce(e.secondary_muscles, '{}') = x.new_s), count(*) FILTER (WHERE e.secondary_muscles = x.old_s) INTO v_from, v_to
    FROM _csm x JOIN public.exercises e ON e.id = x.id AND e.name = x.name AND e.primary_muscle = x.primary_muscle;
  IF v_to = 6 THEN
    RAISE NOTICE 'catalog_secondary_muscles recovery: already at the original labels. No write performed.';
    RETURN;
  END IF;
  IF v_from <> 6 THEN
    RAISE EXCEPTION 'catalog_secondary_muscles recovery aborted: % of the 6 rows have the expected labels, % already have the target ones. Nothing changed.', v_from, v_to;
  END IF;
  SELECT md5(string_agg(CASE WHEN x.id IS NULL THEN row_to_json(e)::text ELSE (to_jsonb(e) - 'secondary_muscles' - 'updated_at')::text END, '|' ORDER BY e.id::text COLLATE "C")) INTO v_rest0 FROM public.exercises e LEFT JOIN _csm x ON x.id = e.id;
  UPDATE public.exercises e SET secondary_muscles = x.old_s FROM _csm x WHERE e.id = x.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  SELECT md5(string_agg(CASE WHEN x.id IS NULL THEN row_to_json(e)::text ELSE (to_jsonb(e) - 'secondary_muscles' - 'updated_at')::text END, '|' ORDER BY e.id::text COLLATE "C")) INTO v_rest1 FROM public.exercises e LEFT JOIN _csm x ON x.id = e.id;
  SELECT count(*) INTO v_to FROM _csm x JOIN public.exercises e ON e.id = x.id AND e.secondary_muscles = x.old_s;
  IF v_n <> 6 OR v_to <> 6 OR v_rest1 IS DISTINCT FROM v_rest0 THEN
    RAISE EXCEPTION 'catalog_secondary_muscles recovery aborted: wrote % rows, % correct, everything else unchanged: %. Rolled back.', v_n, v_to, v_rest1 IS NOT DISTINCT FROM v_rest0;
  END IF;
  RAISE NOTICE 'catalog_secondary_muscles recovery: restored the helper muscles of 6 exercises. Every other value is unchanged.';
END
$mig$;
