/* Generates the PENDING 4.3.9H catalog release 3 migration and its recovery from
 * benchmarks/home-catalog-additions-3.js, so the SQL and the reviewed rows are one source.
 * Same safety design as releases 1 and 2 (applied 2026-12-04 and 2026-12-05), plus two existing-row
 * changes that are each proven to touch nothing else:
 *   - the bare alias 'step up' is DROPPED from Dumbbell Step-Up (owned by no row afterwards);
 *   - Band Chest Press gets new instructions/tips for both approved setups.
 *
 *   FRESH  — exact 177-row production state (count, Bodyweight count, sorted-id md5, and the
 *            full-row fingerprint of every row), the two touched rows exactly as read → insert 10,
 *            drop the alias, rewrite the text, verify.
 *   REPLAY — exact 187-row post-state, all 10 byte-identical, alias dropped, text rewritten → verified no-op.
 *   Anything else aborts before any write.
 *
 *   node benchmarks/build-home-catalog-migration-3.js          # print
 *   node benchmarks/build-home-catalog-migration-3.js --write  # write both pending files
 *
 * Writing the files never applies them. Applying needs the owner's separate approval of the exact SQL.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ROWS, EQUIPMENT_FREE_IDS, BODYWEIGHT_NOT_FREE_IDS, ALIAS_DROPS, TEXT_UPDATES } = require('./home-catalog-additions-3.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');

// Applied 2026-12-10 as 20261210183917 (production statement verified equal to this file, read-only
// 2026-12-17): the migration lives in supabase/migrations under its version; the recovery stays pending.
const FILE = path.join(__dirname, '..', 'supabase', 'migrations', '20261210183917_phase_439h_home_catalog_additions_3.sql');
const RECOVERY_FILE = path.join(__dirname, '..', 'supabase', 'pending', 'phase_439h_home_catalog_additions_3_recovery.sql');

// Production, read-only 2026-12-10 15:2x UTC (version 20261205231336 is the latest): 177 rows, 59
// Bodyweight, sorted-id md5, and the md5 of every full row as JSON (row_to_json, ordered by id).
// Any change to any existing row since the read aborts FRESH.
const BEFORE = { total: 177, bodyweight: 59, md5: '5b195d9cc61eb986463bacab928227c8', fullFp: '974c6fb21ff8d6ba0631aaa580d39a96' };

const md5Ids = (ids) => crypto.createHash('md5').update(ids.slice().sort().join(',')).digest('hex');
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const arr = (a) => (a.length ? 'ARRAY[' + a.map(q).join(',') + ']' : 'ARRAY[]::text[]');

function baselineIds() {
  const added = new Set(ROWS.map((r) => r.id));
  return EXERCISE_CATALOG.map((e) => e.id).filter((id) => !added.has(id));
}

const PREDICATE = `e.name = x.name AND e.category = x.category AND e.equipment = x.equipment
     AND e.primary_muscle = x.primary_muscle AND e.secondary_muscles = x.secondary_muscles
     AND e.movement_pattern = x.movement_pattern AND e.force_type = x.force_type
     AND e.difficulty = x.difficulty AND e.is_bodyweight = x.is_bodyweight
     AND e.is_unilateral = x.is_unilateral AND e.default_unit = x.default_unit
     AND e.tracking_type = x.tracking_type AND e.aliases = x.aliases
     AND e.instructions = x.instructions AND e.tips = x.tips AND e.is_active = x.is_active
     AND e.is_assisted = x.is_assisted`;

// Every column of a touched row except the ones that row is allowed to change (and updated_at, which
// the trigger bumps): proves the change touched nothing else.
const restOf = (minus) => `(to_jsonb(e)${minus.map((c) => ` - '${c}'`).join('')} - 'updated_at')::text`;
const REST_DROP = restOf(['aliases']);
const REST_TEXT = restOf(['instructions', 'tips']);

// Normalized identity token of an alias (the repository's normalizeExerciseName rule), in SQL.
const NORM = (expr) => `btrim(regexp_replace(regexp_replace(lower(${expr}), '[‘’''\`]', '', 'g'), '[^a-z0-9]+', ' ', 'g'))`;

// The ten reviewed rows as a VALUES list (used by the migration and, to prove nothing was edited, by the recovery).
function valuesSql() {
  return ROWS.map((r) => '    (' + [
    q(r.id) + '::uuid', q(r.name), q(r.category), q(r.equipment), '\n     ' + q(r.primary_muscle),
    arr(r.secondary_muscles), q(r.movement_pattern), q(r.force_type), q(r.difficulty),
    String(r.is_bodyweight), String(r.is_unilateral), q(r.default_unit), q(r.tracking_type),
    '\n     ' + arr(r.aliases), '\n     ' + q(r.instructions), '\n     ' + q(r.tips),
    String(r.is_active), String(r.is_assisted)
  ].join(',') + ')').join(',\n');
}
const COLUMN_LIST = `t(id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
         force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
         aliases,instructions,tips,is_active,is_assisted)`;

function build() {
  const n = ROWS.length;
  const bwAdded = ROWS.filter((r) => r.equipment === 'Bodyweight').length;
  const after = { total: BEFORE.total + n, bodyweight: BEFORE.bodyweight + bwAdded, md5: md5Ids(baselineIds().concat(ROWS.map((r) => r.id))) };
  const tokens = n + ROWS.reduce((s, r) => s + r.aliases.length, 0);
  const values = valuesSql();
  const ids = (list) => 'ARRAY[' + list.map(q).join(',') + ']::uuid[]';
  const names = ROWS.map((r) => r.name).join(', ');
  const touched = ALIAS_DROPS.map((d) => d.id).concat(TEXT_UPDATES.map((t) => t.id));

  const dropConsts = ALIAS_DROPS.map((d, i) => `  k_d${i}_id     CONSTANT uuid   := ${q(d.id)};
  k_d${i}_alias  CONSTANT text   := ${q(d.alias)};
  k_d${i}_before CONSTANT text[] := ${arr(d.before)};
  k_d${i}_after  CONSTANT text[] := ${arr(d.after)};`).join('\n');
  const textConsts = TEXT_UPDATES.map((t, i) => `  k_t${i}_id        CONSTANT uuid := ${q(t.id)};
  k_t${i}_i_before  CONSTANT text := ${q(t.beforeInstructions)};
  k_t${i}_t_before  CONSTANT text := ${q(t.beforeTips)};
  k_t${i}_i_after   CONSTANT text := ${q(t.instructions)};
  k_t${i}_t_after   CONSTANT text := ${q(t.tips)};`).join('\n');
  const restVars = touched.map((_, i) => `v_rb${i} text; v_ra${i} text;`).join(' ');

  const selfChecks = ALIAS_DROPS.map((d, i) => `  -- Alias drop ${i}: removed from the giver, owned by no new row, and nothing else leaves the list.
  IF NOT (k_d${i}_alias = ANY (k_d${i}_before)) OR k_d${i}_alias = ANY (k_d${i}_after)
     OR array_remove(k_d${i}_before, k_d${i}_alias) <> k_d${i}_after
     OR EXISTS (SELECT 1 FROM _h5_tokens WHERE k = ${NORM('k_d' + i + '_alias')}) THEN
    RAISE EXCEPTION 'h5 aborted: alias drop ${i} is not self-consistent.';
  END IF;`).concat(TEXT_UPDATES.map((t, i) => `  IF k_t${i}_i_before = k_t${i}_i_after AND k_t${i}_t_before = k_t${i}_t_after THEN
    RAISE EXCEPTION 'h5 aborted: text update ${i} changes nothing.';
  END IF;`)).join('\n');

  const replayAliasCond = ALIAS_DROPS.map((_, i) => `AND (SELECT aliases FROM public.exercises WHERE id = k_d${i}_id) = k_d${i}_after`).join('\n     ');
  const replayTextCond = TEXT_UPDATES.map((_, i) => `AND EXISTS (SELECT 1 FROM public.exercises WHERE id = k_t${i}_id AND instructions = k_t${i}_i_after AND tips = k_t${i}_t_after)`).join('\n     ');
  const freshTouchedChecks = ALIAS_DROPS.map((d, i) => `  IF (SELECT aliases FROM public.exercises WHERE id = k_d${i}_id) IS DISTINCT FROM k_d${i}_before THEN
    RAISE EXCEPTION 'h5 aborted: % aliases are not the reviewed list.', k_d${i}_id;
  END IF;`).concat(TEXT_UPDATES.map((t, i) => `  IF NOT EXISTS (SELECT 1 FROM public.exercises WHERE id = k_t${i}_id AND instructions = k_t${i}_i_before AND tips = k_t${i}_t_before) THEN
    RAISE EXCEPTION 'h5 aborted: % text is not the reviewed text.', k_t${i}_id;
  END IF;`)).join('\n');
  const restBefore = touched.map((_, i) => {
    const rest = i < ALIAS_DROPS.length ? REST_DROP : REST_TEXT;
    const id = i < ALIAS_DROPS.length ? `k_d${i}_id` : `k_t${i - ALIAS_DROPS.length}_id`;
    return `  SELECT ${rest} INTO v_rb${i} FROM public.exercises e WHERE e.id = ${id};`;
  }).join('\n');
  const restAfter = touched.map((_, i) => {
    const rest = i < ALIAS_DROPS.length ? REST_DROP : REST_TEXT;
    const id = i < ALIAS_DROPS.length ? `k_d${i}_id` : `k_t${i - ALIAS_DROPS.length}_id`;
    return `  SELECT ${rest} INTO v_ra${i} FROM public.exercises e WHERE e.id = ${id};
  IF v_ra${i} IS DISTINCT FROM v_rb${i} THEN RAISE EXCEPTION 'h5 aborted: the change to % touched another column.', ${id}; END IF;`;
  }).join('\n');
  const writes = ALIAS_DROPS.map((d, i) => `  UPDATE public.exercises SET aliases = k_d${i}_after WHERE id = k_d${i}_id AND aliases = k_d${i}_before;
  GET DIAGNOSTICS v_upd = ROW_COUNT;
  IF v_upd <> 1 THEN RAISE EXCEPTION 'h5 aborted: alias drop ${i} updated % rows, expected 1.', v_upd; END IF;`).concat(TEXT_UPDATES.map((t, i) => `  UPDATE public.exercises SET instructions = k_t${i}_i_after, tips = k_t${i}_t_after
   WHERE id = k_t${i}_id AND instructions = k_t${i}_i_before AND tips = k_t${i}_t_before;
  GET DIAGNOSTICS v_upd = ROW_COUNT;
  IF v_upd <> 1 THEN RAISE EXCEPTION 'h5 aborted: text update ${i} updated % rows, expected 1.', v_upd; END IF;`)).join('\n');
  const postChecks = ALIAS_DROPS.map((d, i) => `  SELECT count(*) INTO v_coll FROM public.exercises e WHERE k_d${i}_alias = ANY (e.aliases);
  IF v_coll <> 0 THEN RAISE EXCEPTION 'h5 aborted: the dropped alias is still on % row(s).', v_coll; END IF;
  IF (SELECT aliases FROM public.exercises WHERE id = k_d${i}_id) IS DISTINCT FROM k_d${i}_after THEN
    RAISE EXCEPTION 'h5 aborted: % aliases are wrong after the drop.', k_d${i}_id;
  END IF;`).concat(TEXT_UPDATES.map((t, i) => `  IF NOT EXISTS (SELECT 1 FROM public.exercises WHERE id = k_t${i}_id AND instructions = k_t${i}_i_after AND tips = k_t${i}_t_after) THEN
    RAISE EXCEPTION 'h5 aborted: % text is wrong after the rewrite.', k_t${i}_id;
  END IF;`)).join('\n');

  return `-- phase_439h_home_catalog_additions_3  (PENDING — not applied; generated by
-- benchmarks/build-home-catalog-migration-3.js from benchmarks/home-catalog-additions-3.js)
-- Roadmap 4.3.9H catalog release 3 (trainer decisions 2026-12-10; owner approved GUARDED DRAFT
-- preparation only — applying this SQL needs a separate approval). Adds exactly ${n} exercises:
--   ${names}
-- and makes two approved changes to existing rows, each proven to touch nothing else:
--   * the bare alias '${ALIAS_DROPS[0].alias}' is dropped from ${ALIAS_DROPS[0].name} (${ALIAS_DROPS[0].id}); no row owns it afterwards
--   * ${TEXT_UPDATES[0].name} (${TEXT_UPDATES[0].id}): instructions and tips only (both approved setups)
-- Ids, workout history, saved workouts and progression are keyed by exercise id and are untouched.
--
-- Catalog only: no Routine, Program, publication, user state, or DELETE. The only UPDATEs are the
-- alias list of ${ALIAS_DROPS[0].name} and the two text columns of ${TEXT_UPDATES[0].name}. The equipment-free list lives in
-- exercise-filters.js (repository); k_equipment_free / k_bodyweight_not_free record the reviewed split
-- so the repository tests can prove the two agree.
--
-- Three-state machine (releases 1 and 2 pattern):
--   FRESH  — exact ${BEFORE.total}-row state: count, Bodyweight count, sorted-id md5 AND the full-row
--            fingerprint of all ${BEFORE.total} rows; none of the ${n} ids or names present; no name/alias
--            collision; the two touched rows exactly as read → insert ${n}, drop the alias, rewrite the
--            text, verify.
--   REPLAY — exact ${after.total}-row post-state, all ${n} byte-identical, alias dropped, text rewritten →
--            verified no-op, writes nothing.
--   Every other state (PARTIAL / DIVERGED) aborts before any write.
-- Timestamps: the updated_at trigger advances updated_at on the two rows this changes (the alias drop and
-- the text rewrite). That is expected: every comparison of those two rows below excludes updated_at, and
-- the 175 other rows are fingerprinted unchanged.
-- One DO statement: it commits or rolls back as one.
DO $mig$
DECLARE
  k_n          CONSTANT int  := ${n};
  k_before     CONSTANT int  := ${BEFORE.total};
  k_after      CONSTANT int  := ${after.total};
  k_bw_before  CONSTANT int  := ${BEFORE.bodyweight};
  k_bw_after   CONSTANT int  := ${after.bodyweight};
  k_tokens     CONSTANT int  := ${tokens};
  k_md5_before CONSTANT text := '${BEFORE.md5}';
  k_md5_after  CONSTANT text := '${after.md5}';
  k_fp_before  CONSTANT text := '${BEFORE.fullFp}';
  k_touched    CONSTANT uuid[] := ${ids(touched)};
${dropConsts}
${textConsts}
  k_equipment_free      CONSTANT uuid[] := ${ids(EQUIPMENT_FREE_IDS)};
  k_bodyweight_not_free CONSTANT uuid[] := ${ids(BODYWEIGHT_NOT_FREE_IDS)};
  v_total int; v_bw int; v_ids int; v_exact int; v_ins int; v_upd int; v_upper int;
  v_tok int; v_tok_distinct int; v_coll int; v_names int; v_bad int;
  v_md5 text; v_fp text; v_fp_before text; v_fp_after text;
  ${restVars}
BEGIN
  -- Serialize classify -> verify -> write -> verify against any concurrent writer.
  -- Only public.exercises is written.
  LOCK TABLE public.exercises IN SHARE ROW EXCLUSIVE MODE;

  CREATE TEMP TABLE _h5_expected ON COMMIT DROP AS
  SELECT * FROM (VALUES
${values}
  ) AS t(id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
         force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
         aliases,instructions,tips,is_active,is_assisted);

  -- Normalized identity tokens (name + every alias): the repository's normalizeExerciseName rule.
  CREATE TEMP TABLE _h5_tokens ON COMMIT DROP AS
  SELECT ${NORM('tok')} AS k
    FROM (SELECT name AS tok FROM _h5_expected
          UNION ALL SELECT unnest(aliases) FROM _h5_expected) s;

  ------------------------------------------------------- RELATION SELF-CHECKS
  SELECT count(*), count(DISTINCT id), count(DISTINCT name) INTO v_ids, v_exact, v_names FROM _h5_expected;
  IF v_ids <> k_n OR v_exact <> k_n OR v_names <> k_n THEN
    RAISE EXCEPTION 'h5 aborted: expected relation has % rows / % ids / % names, expected %.', v_ids, v_exact, v_names, k_n;
  END IF;
  SELECT count(*), count(DISTINCT k) INTO v_tok, v_tok_distinct FROM _h5_tokens;
  IF v_tok <> k_tokens OR v_tok_distinct <> k_tokens THEN
    RAISE EXCEPTION 'h5 aborted: % identity tokens (% distinct), expected %.', v_tok, v_tok_distinct, k_tokens;
  END IF;
  SELECT count(*) INTO v_upper FROM _h5_expected x, unnest(x.aliases) a WHERE a <> lower(a);
  IF v_upper <> 0 THEN RAISE EXCEPTION 'h5 aborted: % expected alias(es) are not lowercase.', v_upper; END IF;
  SELECT count(*) INTO v_bad FROM _h5_expected
   WHERE (equipment = 'Bodyweight') <> is_bodyweight OR equipment NOT IN ('Dumbbell','Band','Bodyweight')
      OR NOT is_active OR is_assisted;
  IF v_bad <> 0 THEN RAISE EXCEPTION 'h5 aborted: % expected row(s) with an inconsistent classification.', v_bad; END IF;
  SELECT count(*) INTO v_bad FROM unnest(k_equipment_free || k_bodyweight_not_free) u
   WHERE u NOT IN (SELECT id FROM _h5_expected WHERE equipment = 'Bodyweight');
  IF v_bad <> 0 OR k_equipment_free && k_bodyweight_not_free
     OR cardinality(k_equipment_free) + cardinality(k_bodyweight_not_free)
        <> (SELECT count(*) FROM _h5_expected WHERE equipment = 'Bodyweight') THEN
    RAISE EXCEPTION 'h5 aborted: equipment-free / exclusion lists do not partition the Bodyweight additions.';
  END IF;
${selfChecks}

  ------------------------------------------------------------ CLASSIFY STATE
  SELECT count(*) INTO v_total FROM public.exercises;
  SELECT count(*) INTO v_bw    FROM public.exercises WHERE equipment = 'Bodyweight';
  SELECT count(*) INTO v_ids   FROM public.exercises e JOIN _h5_expected x ON x.id = e.id;
  SELECT count(*) INTO v_names FROM public.exercises e JOIN _h5_expected x ON x.name = e.name;
  SELECT md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) INTO v_md5 FROM public.exercises;
  SELECT count(*) INTO v_upper FROM public.exercises e, unnest(coalesce(e.aliases,'{}')) a WHERE a <> lower(a);

  SELECT count(*) INTO v_exact
    FROM public.exercises e JOIN _h5_expected x ON x.id = e.id
   WHERE ${PREDICATE};

  ------------------------------------------------------------------ REPLAY
  IF v_total = k_after AND v_ids = k_n AND v_names = k_n AND v_exact = k_n
     AND v_bw = k_bw_after AND v_md5 = k_md5_after AND v_upper = 0
     ${replayAliasCond}
     ${replayTextCond} THEN
    RAISE NOTICE 'h5 REPLAY: already applied — % rows verified byte-identical, alias dropped, text rewritten, % total, % Bodyweight, md5 %. No write performed.',
      k_n, v_total, v_bw, v_md5;
    RETURN;
  END IF;

  ------------------------------------------------- ABORTS (PARTIAL/DIVERGED)
  IF v_ids <> 0 OR v_names <> 0 THEN
    RAISE EXCEPTION 'h5 aborted (PARTIAL/DIVERGED): % of % ids and % of % names present, % byte-exact; total %, Bodyweight %, md5 %.',
      v_ids, k_n, v_names, k_n, v_exact, v_total, v_bw, v_md5;
  END IF;
  IF v_total <> k_before THEN
    RAISE EXCEPTION 'h5 aborted: row count %, expected % (fresh) or % (replay).', v_total, k_before, k_after;
  END IF;
  IF v_bw <> k_bw_before THEN RAISE EXCEPTION 'h5 aborted: Bodyweight count %, expected %.', v_bw, k_bw_before; END IF;
  IF v_md5 IS DISTINCT FROM k_md5_before THEN
    RAISE EXCEPTION 'h5 aborted: sorted-id md5 %, expected %.', v_md5, k_md5_before;
  END IF;
  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) INTO v_fp FROM public.exercises e;
  IF v_fp IS DISTINCT FROM k_fp_before THEN
    RAISE EXCEPTION 'h5 aborted: an existing exercise row changed since the reviewed read (full-row fingerprint %, expected %).', v_fp, k_fp_before;
  END IF;
  IF v_upper <> 0 THEN RAISE EXCEPTION 'h5 aborted: % existing alias(es) are not lowercase.', v_upper; END IF;
${freshTouchedChecks}

  ------------------------------------------------------------------ FRESH
  -- No existing name or alias may collide with a new token.
  SELECT count(*) INTO v_coll
    FROM (SELECT e.id, ${NORM('tok')} AS k
            FROM public.exercises e,
                 LATERAL (SELECT e.name AS tok UNION ALL SELECT unnest(coalesce(e.aliases,'{}'))) s) ex
   WHERE ex.k IN (SELECT k FROM _h5_tokens);
  IF v_coll <> 0 THEN
    RAISE EXCEPTION 'h5 aborted: % existing name/alias token(s) collide with a proposed name or alias.', v_coll;
  END IF;

  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_before FROM public.exercises e WHERE NOT (e.id = ANY (k_touched));
${restBefore}

  INSERT INTO public.exercises
    (id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
     force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
     aliases,instructions,tips,is_active,is_assisted)
  SELECT id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
         force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
         aliases,instructions,tips,is_active,is_assisted
    FROM _h5_expected;
  GET DIAGNOSTICS v_ins = ROW_COUNT;
  IF v_ins <> k_n THEN RAISE EXCEPTION 'h5 aborted: inserted % rows, expected %.', v_ins, k_n; END IF;

${writes}

  ---------------------------------------------------------- POST-CONDITIONS
  SELECT count(*) INTO v_total FROM public.exercises;
  IF v_total <> k_after THEN RAISE EXCEPTION 'h5 aborted: final count %, expected %.', v_total, k_after; END IF;
  SELECT count(*) INTO v_bw FROM public.exercises WHERE equipment = 'Bodyweight';
  IF v_bw <> k_bw_after THEN RAISE EXCEPTION 'h5 aborted: final Bodyweight count %, expected %.', v_bw, k_bw_after; END IF;
  SELECT md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) INTO v_md5 FROM public.exercises;
  IF v_md5 IS DISTINCT FROM k_md5_after THEN
    RAISE EXCEPTION 'h5 aborted: final sorted-id md5 %, expected %.', v_md5, k_md5_after;
  END IF;
  SELECT count(*) INTO v_upper FROM public.exercises e, unnest(coalesce(e.aliases,'{}')) a WHERE a <> lower(a);
  IF v_upper <> 0 THEN RAISE EXCEPTION 'h5 aborted: % alias(es) not lowercase after the release.', v_upper; END IF;

  SELECT count(*) INTO v_exact
    FROM public.exercises e JOIN _h5_expected x ON x.id = e.id
   WHERE ${PREDICATE};
  IF v_exact <> k_n THEN
    RAISE EXCEPTION 'h5 aborted: post-insert exact-record assertion failed (% of %).', v_exact, k_n;
  END IF;

${postChecks}
${restAfter}

  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_after FROM public.exercises e
   WHERE e.id NOT IN (SELECT id FROM _h5_expected) AND NOT (e.id = ANY (k_touched));
  IF v_fp_after IS DISTINCT FROM v_fp_before THEN
    RAISE EXCEPTION 'h5 aborted: an existing exercise row changed (fingerprint % -> %).', v_fp_before, v_fp_after;
  END IF;

  RAISE NOTICE 'h5 FRESH: inserted % exercises (% -> %; Bodyweight % -> %; md5 %), dropped alias "%", rewrote the Band Chest Press text. Other rows unchanged.',
    k_n, k_before, k_after, k_bw_before, k_bw_after, v_md5, k_d0_alias;
END
$mig$;
`;
}

// Every place an exercises.id is stored (same list as releases 1 and 2, re-read 2026-12-10): FK
// columns, and JSON columns searched as text. program_routine_variants (Phase 5, pending) is
// checked too when it exists, so applying p5_1/p5_4 first never weakens this recovery.
const REF_COLUMNS = [['workout_exercises', 'exercise_id'], ['personal_records', 'exercise_id'],
  ['user_exercise_favorites', 'exercise_id'], ['user_exercise_progressions', 'from_exercise_id'],
  ['user_exercise_progressions', 'to_exercise_id']];
const REF_JSON = [['workout_templates', 'exercises'], ['program_workouts', 'exercises'], ['program_routines', 'length_plan']];

// The documented recovery: removes the ten additions ONLY while nothing references them, gives the
// alias back to Dumbbell Step-Up and restores the original Band Chest Press text.
function buildRecovery() {
  const n = ROWS.length;
  const bwAdded = ROWS.filter((r) => r.equipment === 'Bodyweight').length;
  const afterMd5 = md5Ids(baselineIds().concat(ROWS.map((r) => r.id)));
  const ids = 'ARRAY[' + ROWS.map((r) => q(r.id)).join(',') + ']::uuid[]';
  const pairs = ROWS.map((r) => '(' + q(r.id) + '::uuid,' + q(r.name) + ')').join(',\n      ');
  const tables = [...new Set(REF_COLUMNS.concat(REF_JSON).map((t) => 'public.' + t[0]))].join(', ');
  const refs = REF_COLUMNS.map(([t, c]) => "    SELECT '" + t + '.' + c + "' AS src, count(*) AS c FROM public." + t + ' WHERE ' + c + ' = ANY (k_ids)')
    .concat(REF_JSON.map(([t, c]) => "    SELECT '" + t + '.' + c + "', count(*) FROM public." + t + ' x WHERE EXISTS (SELECT 1 FROM unnest(k_ids) i WHERE x.' + c + "::text LIKE '%' || i::text || '%')"))
    .join('\n    UNION ALL\n');
  const d = ALIAS_DROPS[0];
  const t = TEXT_UPDATES[0];
  const touched = [d.id, t.id];
  return `-- phase_439h_home_catalog_additions_3_recovery  (PENDING — not applied; generated by
-- benchmarks/build-home-catalog-migration-3.js). The documented recovery for
-- phase_439h_home_catalog_additions_3: deletes exactly its ${n} exercises, gives the alias
-- '${d.alias}' back to ${d.name}, restores the original ${t.name} instructions and tips,
-- and returns the catalog to the exact ${BEFORE.total}-row state. Run ONLY with the owner's approval.
--
-- Safe only while nothing references the additions. Deleting a referenced exercise would clear
-- exercise_id on workout history and PRs (ON DELETE SET NULL) and delete favorites and step-ups
-- (ON DELETE CASCADE), so the script checks every column that stores an exercises.id (${REF_COLUMNS.length} FK
-- columns, ${REF_JSON.length} JSON columns, plus program_routine_variants when it exists) and aborts if any refers to one
-- of the ${n}. Once they are in use, recover by rolling forward, never by this script.
--
-- States: RELEASED (exact ${BEFORE.total + n}-row post-state, the ${n} ids with their approved names, alias dropped,
-- text rewritten, no references) → delete ${n}, restore alias and text, verify ${BEFORE.total} and the
-- full-row fingerprint of every other row; ALREADY BASELINE (exact ${BEFORE.total}, none of the ${n}, alias and
-- text as before) → verified no-op; anything else aborts.
-- Timestamps: updated_at advances on the two restored rows (the trigger), so after a recovery the catalog is
-- the same in CONTENT but not in timestamps. The release's recorded baseline fingerprint includes updated_at,
-- so applying the release again aborts until a new baseline has been read and verified.
-- Edited additions: if any of the ${n} was changed after release it is NOT byte-identical to the approved row
-- and this script refuses; so does a row referenced anywhere (including program_routine_variants).
-- One DO statement: it commits or rolls back as one.
DO $rec$
DECLARE
  k_ids       CONSTANT uuid[] := ${ids};
  k_touched   CONSTANT uuid[] := ${'ARRAY[' + touched.map(q).join(',') + ']::uuid[]'};
  k_before    CONSTANT int  := ${BEFORE.total};
  k_after     CONSTANT int  := ${BEFORE.total + n};
  k_bw_before CONSTANT int  := ${BEFORE.bodyweight};
  k_bw_after  CONSTANT int  := ${BEFORE.bodyweight + bwAdded};
  k_md5_before CONSTANT text := '${BEFORE.md5}';
  k_md5_after  CONSTANT text := '${afterMd5}';
  k_d_id      CONSTANT uuid   := ${q(d.id)};
  k_d_before  CONSTANT text[] := ${arr(d.before)};
  k_d_after   CONSTANT text[] := ${arr(d.after)};
  k_t_id      CONSTANT uuid := ${q(t.id)};
  k_t_i_before CONSTANT text := ${q(t.beforeInstructions)};
  k_t_t_before CONSTANT text := ${q(t.beforeTips)};
  k_t_i_after  CONSTANT text := ${q(t.instructions)};
  k_t_t_after  CONSTANT text := ${q(t.tips)};
  v_total int; v_bw int; v_md5 text; v_present int; v_named int; v_deleted int; v_upd int;
  v_refs text; v_extra int; v_exact int; v_fp_before text; v_fp_after text; v_d_aliases text[];
  v_d_rb text; v_d_ra text; v_t_rb text; v_t_ra text; v_t_i text; v_t_t text;
BEGIN
  LOCK TABLE public.exercises IN SHARE ROW EXCLUSIVE MODE;
  LOCK TABLE ${tables} IN SHARE MODE;
  -- Phase 5's variant table is read below as text, so it is locked BEFORE that check (when it exists):
  -- nothing can start using an addition between the reference check and the delete.
  IF to_regclass('public.program_routine_variants') IS NOT NULL THEN
    EXECUTE 'LOCK TABLE public.program_routine_variants IN SHARE MODE';
  END IF;

  SELECT count(*), count(*) FILTER (WHERE equipment = 'Bodyweight'),
         md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")),
         count(*) FILTER (WHERE id = ANY (k_ids))
    INTO v_total, v_bw, v_md5, v_present FROM public.exercises;
  SELECT aliases INTO v_d_aliases FROM public.exercises WHERE id = k_d_id;
  SELECT instructions, tips INTO v_t_i, v_t_t FROM public.exercises WHERE id = k_t_id;

  IF v_total = k_before AND v_bw = k_bw_before AND v_md5 = k_md5_before AND v_present = 0
     AND v_d_aliases = k_d_before AND v_t_i = k_t_i_before AND v_t_t = k_t_t_before THEN
    RAISE NOTICE 'h5 recovery: catalog already at the ${BEFORE.total}-row state. No write performed.';
    RETURN;
  END IF;
  IF NOT (v_total = k_after AND v_bw = k_bw_after AND v_md5 = k_md5_after AND v_present = ${n}
          AND v_d_aliases = k_d_after AND v_t_i = k_t_i_after AND v_t_t = k_t_t_after) THEN
    RAISE EXCEPTION 'h5 recovery aborted: unexpected catalog state (total %, Bodyweight %, md5 %, % of ${n} present, aliases %).',
      v_total, v_bw, v_md5, v_present, v_d_aliases;
  END IF;
  SELECT count(*) INTO v_named FROM public.exercises e
    JOIN (VALUES
      ${pairs}) a(id, name) ON a.id = e.id AND a.name = e.name;
  IF v_named <> ${n} THEN
    RAISE EXCEPTION 'h5 recovery aborted: only % of the ${n} additions still carry their approved names.', v_named;
  END IF;
  -- A name match is not enough: an addition that was edited since it was released (instructions, aliases,
  -- classification, anything) holds work this script would silently delete. Refuse; roll forward instead.
  SELECT count(*) INTO v_exact
    FROM public.exercises e JOIN (VALUES
${valuesSql()}
  ) AS ${COLUMN_LIST.replace(/^t/, 'x')} ON x.id = e.id
   WHERE ${PREDICATE};
  IF v_exact <> ${n} THEN
    RAISE EXCEPTION 'h5 recovery aborted: % of the ${n} additions were edited since release (not byte-identical to the approved rows); roll forward instead.', ${n} - v_exact;
  END IF;

  SELECT string_agg(src || ' ' || c, ', ' ORDER BY src) INTO v_refs FROM (
${refs}
  ) r WHERE c > 0;
  IF to_regclass('public.program_routine_variants') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.program_routine_variants x WHERE EXISTS (SELECT 1 FROM unnest($1) i WHERE x.length_plan::text LIKE ''%'' || i::text || ''%'' OR x.slot_spec::text LIKE ''%'' || i::text || ''%'')'
      INTO v_extra USING k_ids;
    IF v_extra > 0 THEN v_refs := concat_ws(', ', v_refs, 'program_routine_variants ' || v_extra); END IF;
  END IF;
  IF v_refs IS NOT NULL THEN
    RAISE EXCEPTION 'h5 recovery aborted: the additions are in use (%); roll forward instead.', v_refs;
  END IF;

  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_before FROM public.exercises e WHERE NOT (e.id = ANY (k_ids)) AND NOT (e.id = ANY (k_touched));
  SELECT ${REST_DROP} INTO v_d_rb FROM public.exercises e WHERE e.id = k_d_id;
  SELECT ${REST_TEXT} INTO v_t_rb FROM public.exercises e WHERE e.id = k_t_id;

  DELETE FROM public.exercises WHERE id = ANY (k_ids);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> ${n} THEN
    RAISE EXCEPTION 'h5 recovery aborted: deleted % rows, expected ${n}.', v_deleted;
  END IF;
  UPDATE public.exercises SET aliases = k_d_before WHERE id = k_d_id AND aliases = k_d_after;
  GET DIAGNOSTICS v_upd = ROW_COUNT;
  IF v_upd <> 1 THEN RAISE EXCEPTION 'h5 recovery aborted: alias restore updated % rows, expected 1.', v_upd; END IF;
  UPDATE public.exercises SET instructions = k_t_i_before, tips = k_t_t_before
   WHERE id = k_t_id AND instructions = k_t_i_after AND tips = k_t_t_after;
  GET DIAGNOSTICS v_upd = ROW_COUNT;
  IF v_upd <> 1 THEN RAISE EXCEPTION 'h5 recovery aborted: text restore updated % rows, expected 1.', v_upd; END IF;

  SELECT count(*), count(*) FILTER (WHERE equipment = 'Bodyweight'),
         md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C"))
    INTO v_total, v_bw, v_md5 FROM public.exercises;
  IF NOT (v_total = k_before AND v_bw = k_bw_before AND v_md5 = k_md5_before) THEN
    RAISE EXCEPTION 'h5 recovery aborted: post-state total %, Bodyweight %, md5 %.', v_total, v_bw, v_md5;
  END IF;
  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_after FROM public.exercises e WHERE NOT (e.id = ANY (k_touched));
  IF v_fp_after IS DISTINCT FROM v_fp_before THEN
    RAISE EXCEPTION 'h5 recovery aborted: an existing exercise row changed.';
  END IF;
  SELECT ${REST_DROP} INTO v_d_ra FROM public.exercises e WHERE e.id = k_d_id;
  SELECT ${REST_TEXT} INTO v_t_ra FROM public.exercises e WHERE e.id = k_t_id;
  IF v_d_ra IS DISTINCT FROM v_d_rb OR v_t_ra IS DISTINCT FROM v_t_rb THEN
    RAISE EXCEPTION 'h5 recovery aborted: a restore changed another column of a touched row.';
  END IF;

  -- The updated_at trigger advanced updated_at on the two restored rows. Their CONTENT is back; the full-row
  -- fingerprint recorded for the release (which includes updated_at) is not. Re-applying this release needs a
  -- newly read and verified baseline fingerprint first.
  RAISE NOTICE 'h5 recovery: removed the ${n} additions (% -> %), restored the alias and the Band Chest Press text; catalog md5 %. updated_at advanced on the two restored rows: re-applying needs a newly verified baseline.', k_after, k_before, v_md5;
END
$rec$;
`;
}

if (require.main === module) {
  if (process.argv.includes('--write')) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, build());
    fs.writeFileSync(RECOVERY_FILE, buildRecovery());
    console.log('wrote', FILE, RECOVERY_FILE);
  } else process.stdout.write(build());
}

module.exports = { build, buildRecovery, FILE, RECOVERY_FILE, REF_COLUMNS, REF_JSON, BEFORE, md5Ids };
