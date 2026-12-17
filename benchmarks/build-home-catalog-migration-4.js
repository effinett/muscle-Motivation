/* Generates the PENDING 4.3.9H catalog release 4 migration and its recovery from
 * benchmarks/home-catalog-additions-4.js, so the SQL and the reviewed rows are one source.
 * Derived from release 3's builder (same audited safety design: exact-state FRESH, byte-identical
 * REPLAY, abort on anything else, full-row fingerprint of every existing row). Release 4 only INSERTS:
 * no alias drop, no text update, no UPDATE or DELETE of any existing row.
 *
 *   FRESH  — exact 187-row production state (count, Bodyweight count, sorted-id md5, and the
 *            full-row fingerprint of every row) → insert 6, verify.
 *   REPLAY — exact 193-row post-state, all 6 byte-identical AND the 187 original rows still match the
 *            recorded full-row fingerprint → verified no-op (owner round 4: counts and ids are not enough).
 *   Anything else aborts before any write.
 *
 * GUARD: the full-row fingerprint comes from a read-only production read (row_to_json of every exercises
 * row, ordered by id), recorded in BEFORE.fullFp (2026-12-17). Without a recorded value the generated SQL
 * carries the sentinel 'UNREAD' and FRESH always aborts.
 *
 *   node benchmarks/build-home-catalog-migration-4.js          # print
 *   node benchmarks/build-home-catalog-migration-4.js --write  # write both pending files
 *
 * Writing the files never applies them. Applying needs the owner's separate approval of the exact SQL.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ROWS, EQUIPMENT_FREE_IDS, BODYWEIGHT_NOT_FREE_IDS } = require('./home-catalog-additions-4.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');

const FILE = path.join(__dirname, '..', 'supabase', 'pending', 'phase_439h_home_catalog_additions_4.sql');
const RECOVERY_FILE = path.join(__dirname, '..', 'supabase', 'pending', 'phase_439h_home_catalog_additions_4_recovery.sql');

// Production as recorded after release 3 (migration 20261210183917, verified 2026-12-10): 187 rows, 64
// Bodyweight, sorted-id md5 77ff364e…7c15 (equal to md5Ids of the 187-row fixture, checked by the tests).
// fullFp: read 2026-12-17 by an owner-approved, read-only production query (recorded on PR #216 and in the
// handoff checkpoint), with exactly the algorithm the guard re-computes:
//   SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) FROM public.exercises e;
// Same read: 187 rows, 64 Bodyweight, sorted-id md5 77ff364e…7c15. Any change to any column of any row since
// that read makes FRESH abort; a new read means regenerating this file and re-approving it.
const BEFORE = { total: 187, bodyweight: 64, md5: '77ff364e3477aeb2761242c3a23a7c15', fullFp: 'ae39e8d34880b94dda2c34c6d9843113' };
const UNREAD = 'UNREAD';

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

function build(options) {
  const fullFp = (options && options.fullFp) || BEFORE.fullFp || UNREAD;
  const n = ROWS.length;
  const bwAdded = ROWS.filter((r) => r.equipment === 'Bodyweight').length;
  const after = { total: BEFORE.total + n, bodyweight: BEFORE.bodyweight + bwAdded, md5: md5Ids(baselineIds().concat(ROWS.map((r) => r.id))) };
  const tokens = n + ROWS.reduce((s, r) => s + r.aliases.length, 0);
  const values = valuesSql();
  const ids = (list) => (list.length ? 'ARRAY[' + list.map(q).join(',') + ']::uuid[]' : 'ARRAY[]::uuid[]');
  const names = ROWS.map((r) => r.name).join(', ');
  const equipment = [...new Set(ROWS.map((r) => r.equipment))].sort();

  return `-- phase_439h_home_catalog_additions_4  (PENDING — not applied; generated by
-- benchmarks/build-home-catalog-migration-4.js from benchmarks/home-catalog-additions-4.js)
-- Roadmap 4.3.9H catalog release 4 (owner authorized a GUARDED DRAFT implementation 2026-12-17 —
-- applying this SQL needs a separate approval). Adds exactly ${n} exercises:
--   ${names}
-- Inserts only: no existing row is updated or deleted. Ids, workout history, saved workouts and
-- progression are keyed by exercise id and are untouched. No Routine, Program, publication or user state.
-- Program eligibility: none of the ${n} is equipment-free or in any Program (k_equipment_free is empty).
--
-- GUARD: k_fp_before is ${fullFp === UNREAD ? "the sentinel 'UNREAD', so FRESH ALWAYS ABORTS. Regenerate" : 'a recorded fingerprint; regenerate'}
-- this file with the full-row fingerprint from a fresh, approved read-only production read before any
-- approval to apply it.
--
-- Three-state machine (releases 1–3 pattern):
--   FRESH  — exact ${BEFORE.total}-row state: count, Bodyweight count, sorted-id md5 AND the full-row
--            fingerprint of all ${BEFORE.total} rows; none of the ${n} ids or names present; no name/alias
--            collision → insert ${n}, verify.
--   REPLAY — exact ${after.total}-row post-state, all ${n} byte-identical, and the ${BEFORE.total} original rows still
--            match k_fp_before (full-row fingerprint) → verified no-op, writes nothing.
--   Every other state (PARTIAL / DIVERGED) aborts before any write.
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
  k_fp_before  CONSTANT text := '${fullFp}';
  k_equipment_free      CONSTANT uuid[] := ${ids(EQUIPMENT_FREE_IDS)};
  k_bodyweight_not_free CONSTANT uuid[] := ${ids(BODYWEIGHT_NOT_FREE_IDS)};
  v_total int; v_bw int; v_ids int; v_exact int; v_ins int; v_upper int;
  v_tok int; v_tok_distinct int; v_coll int; v_names int; v_bad int;
  v_md5 text; v_fp text; v_fp_before text; v_fp_after text;
BEGIN
  -- Serialize classify -> verify -> write -> verify against any concurrent writer.
  -- Only public.exercises is written.
  LOCK TABLE public.exercises IN SHARE ROW EXCLUSIVE MODE;

  CREATE TEMP TABLE _h6_expected ON COMMIT DROP AS
  SELECT * FROM (VALUES
${values}
  ) AS t(id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
         force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
         aliases,instructions,tips,is_active,is_assisted);

  -- Normalized identity tokens (name + every alias): the repository's normalizeExerciseName rule.
  CREATE TEMP TABLE _h6_tokens ON COMMIT DROP AS
  SELECT ${NORM('tok')} AS k
    FROM (SELECT name AS tok FROM _h6_expected
          UNION ALL SELECT unnest(aliases) FROM _h6_expected) s;

  ------------------------------------------------------- RELATION SELF-CHECKS
  SELECT count(*), count(DISTINCT id), count(DISTINCT name) INTO v_ids, v_exact, v_names FROM _h6_expected;
  IF v_ids <> k_n OR v_exact <> k_n OR v_names <> k_n THEN
    RAISE EXCEPTION 'h6 aborted: expected relation has % rows / % ids / % names, expected %.', v_ids, v_exact, v_names, k_n;
  END IF;
  SELECT count(*), count(DISTINCT k) INTO v_tok, v_tok_distinct FROM _h6_tokens;
  IF v_tok <> k_tokens OR v_tok_distinct <> k_tokens THEN
    RAISE EXCEPTION 'h6 aborted: % identity tokens (% distinct), expected %.', v_tok, v_tok_distinct, k_tokens;
  END IF;
  SELECT count(*) INTO v_upper FROM _h6_expected x, unnest(x.aliases) a WHERE a <> lower(a);
  IF v_upper <> 0 THEN RAISE EXCEPTION 'h6 aborted: % expected alias(es) are not lowercase.', v_upper; END IF;
  SELECT count(*) INTO v_bad FROM _h6_expected
   WHERE (equipment = 'Bodyweight') <> is_bodyweight OR equipment NOT IN (${equipment.map(q).join(',')})
      OR NOT is_active OR is_assisted;
  IF v_bad <> 0 THEN RAISE EXCEPTION 'h6 aborted: % expected row(s) with an inconsistent classification.', v_bad; END IF;
  IF cardinality(k_equipment_free) + cardinality(k_bodyweight_not_free)
     <> (SELECT count(*) FROM _h6_expected WHERE equipment = 'Bodyweight') THEN
    RAISE EXCEPTION 'h6 aborted: equipment-free / exclusion lists do not partition the Bodyweight additions.';
  END IF;

  ------------------------------------------------------------ CLASSIFY STATE
  SELECT count(*) INTO v_total FROM public.exercises;
  SELECT count(*) INTO v_bw    FROM public.exercises WHERE equipment = 'Bodyweight';
  SELECT count(*) INTO v_ids   FROM public.exercises e JOIN _h6_expected x ON x.id = e.id;
  SELECT count(*) INTO v_names FROM public.exercises e JOIN _h6_expected x ON x.name = e.name;
  SELECT md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) INTO v_md5 FROM public.exercises;
  SELECT count(*) INTO v_upper FROM public.exercises e, unnest(coalesce(e.aliases,'{}')) a WHERE a <> lower(a);

  SELECT count(*) INTO v_exact
    FROM public.exercises e JOIN _h6_expected x ON x.id = e.id
   WHERE ${PREDICATE};

  ------------------------------------------------------------------ REPLAY
  IF v_total = k_after AND v_ids = k_n AND v_names = k_n AND v_exact = k_n
     AND v_bw = k_bw_after AND v_md5 = k_md5_after AND v_upper = 0 THEN
    -- The ${BEFORE.total} original rows must be exactly the reviewed ones too, not just the same ids.
    IF k_fp_before = 'UNREAD' THEN
      RAISE EXCEPTION 'h6 aborted: REPLAY cannot verify the original rows without a recorded full-row fingerprint.';
    END IF;
    SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) INTO v_fp
      FROM public.exercises e WHERE e.id NOT IN (SELECT id FROM _h6_expected);
    IF v_fp IS DISTINCT FROM k_fp_before THEN
      RAISE EXCEPTION 'h6 aborted (DIVERGED): the additions are present but an original exercise row changed since the reviewed read (fingerprint %, expected %).', v_fp, k_fp_before;
    END IF;
    RAISE NOTICE 'h6 REPLAY: already applied — % rows verified byte-identical, % total, % Bodyweight, md5 %. No write performed.',
      k_n, v_total, v_bw, v_md5;
    RETURN;
  END IF;

  ------------------------------------------------- ABORTS (PARTIAL/DIVERGED)
  IF v_ids <> 0 OR v_names <> 0 THEN
    RAISE EXCEPTION 'h6 aborted (PARTIAL/DIVERGED): % of % ids and % of % names present, % byte-exact; total %, Bodyweight %, md5 %.',
      v_ids, k_n, v_names, k_n, v_exact, v_total, v_bw, v_md5;
  END IF;
  IF v_total <> k_before THEN
    RAISE EXCEPTION 'h6 aborted: row count %, expected % (fresh) or % (replay).', v_total, k_before, k_after;
  END IF;
  IF v_bw <> k_bw_before THEN RAISE EXCEPTION 'h6 aborted: Bodyweight count %, expected %.', v_bw, k_bw_before; END IF;
  IF v_md5 IS DISTINCT FROM k_md5_before THEN
    RAISE EXCEPTION 'h6 aborted: sorted-id md5 %, expected %.', v_md5, k_md5_before;
  END IF;
  IF k_fp_before = 'UNREAD' THEN
    RAISE EXCEPTION 'h6 aborted: no full-row fingerprint has been recorded from an approved read-only production read; regenerate this file first.';
  END IF;
  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) INTO v_fp FROM public.exercises e;
  IF v_fp IS DISTINCT FROM k_fp_before THEN
    RAISE EXCEPTION 'h6 aborted: an existing exercise row changed since the reviewed read (full-row fingerprint %, expected %).', v_fp, k_fp_before;
  END IF;
  IF v_upper <> 0 THEN RAISE EXCEPTION 'h6 aborted: % existing alias(es) are not lowercase.', v_upper; END IF;

  ------------------------------------------------------------------ FRESH
  -- No existing name or alias may collide with a new token.
  SELECT count(*) INTO v_coll
    FROM (SELECT e.id, ${NORM('tok')} AS k
            FROM public.exercises e,
                 LATERAL (SELECT e.name AS tok UNION ALL SELECT unnest(coalesce(e.aliases,'{}'))) s) ex
   WHERE ex.k IN (SELECT k FROM _h6_tokens);
  IF v_coll <> 0 THEN
    RAISE EXCEPTION 'h6 aborted: % existing name/alias token(s) collide with a proposed name or alias.', v_coll;
  END IF;

  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_before FROM public.exercises e;

  INSERT INTO public.exercises
    (id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
     force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
     aliases,instructions,tips,is_active,is_assisted)
  SELECT id,name,category,equipment,primary_muscle,secondary_muscles,movement_pattern,
         force_type,difficulty,is_bodyweight,is_unilateral,default_unit,tracking_type,
         aliases,instructions,tips,is_active,is_assisted
    FROM _h6_expected;
  GET DIAGNOSTICS v_ins = ROW_COUNT;
  IF v_ins <> k_n THEN RAISE EXCEPTION 'h6 aborted: inserted % rows, expected %.', v_ins, k_n; END IF;

  ---------------------------------------------------------- POST-CONDITIONS
  SELECT count(*) INTO v_total FROM public.exercises;
  IF v_total <> k_after THEN RAISE EXCEPTION 'h6 aborted: final count %, expected %.', v_total, k_after; END IF;
  SELECT count(*) INTO v_bw FROM public.exercises WHERE equipment = 'Bodyweight';
  IF v_bw <> k_bw_after THEN RAISE EXCEPTION 'h6 aborted: final Bodyweight count %, expected %.', v_bw, k_bw_after; END IF;
  SELECT md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")) INTO v_md5 FROM public.exercises;
  IF v_md5 IS DISTINCT FROM k_md5_after THEN
    RAISE EXCEPTION 'h6 aborted: final sorted-id md5 %, expected %.', v_md5, k_md5_after;
  END IF;
  SELECT count(*) INTO v_upper FROM public.exercises e, unnest(coalesce(e.aliases,'{}')) a WHERE a <> lower(a);
  IF v_upper <> 0 THEN RAISE EXCEPTION 'h6 aborted: % alias(es) not lowercase after the release.', v_upper; END IF;

  SELECT count(*) INTO v_exact
    FROM public.exercises e JOIN _h6_expected x ON x.id = e.id
   WHERE ${PREDICATE};
  IF v_exact <> k_n THEN
    RAISE EXCEPTION 'h6 aborted: post-insert exact-record assertion failed (% of %).', v_exact, k_n;
  END IF;

  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_after FROM public.exercises e
   WHERE e.id NOT IN (SELECT id FROM _h6_expected);
  IF v_fp_after IS DISTINCT FROM v_fp_before THEN
    RAISE EXCEPTION 'h6 aborted: an existing exercise row changed (fingerprint % -> %).', v_fp_before, v_fp_after;
  END IF;

  RAISE NOTICE 'h6 FRESH: inserted % exercises (% -> %; Bodyweight % -> %; md5 %). Other rows unchanged.',
    k_n, k_before, k_after, k_bw_before, k_bw_after, v_md5;
END
$mig$;
`;
}

// Every place an exercises.id is stored (release 3 list, re-checked against supabase/schema 2026-12-17): FK
// columns, and JSON columns searched as text. program_routine_variants (Phase 5, pending) is
// checked too when it exists, so applying p5_1/p5_4 first never weakens this recovery.
const REF_COLUMNS = [['workout_exercises', 'exercise_id'], ['personal_records', 'exercise_id'],
  ['user_exercise_favorites', 'exercise_id'], ['user_exercise_progressions', 'from_exercise_id'],
  ['user_exercise_progressions', 'to_exercise_id']];
const REF_JSON = [['workout_templates', 'exercises'], ['program_workouts', 'exercises'], ['program_routines', 'length_plan']];

// The documented recovery: removes the six additions ONLY while nothing references them.
function buildRecovery(options) {
  const fullFp = (options && options.fullFp) || BEFORE.fullFp || UNREAD;
  const n = ROWS.length;
  const bwAdded = ROWS.filter((r) => r.equipment === 'Bodyweight').length;
  const afterMd5 = md5Ids(baselineIds().concat(ROWS.map((r) => r.id)));
  const ids = 'ARRAY[' + ROWS.map((r) => q(r.id)).join(',') + ']::uuid[]';
  const pairs = ROWS.map((r) => '(' + q(r.id) + '::uuid,' + q(r.name) + ')').join(',\n      ');
  const tables = [...new Set(REF_COLUMNS.concat(REF_JSON).map((t) => 'public.' + t[0]))].join(', ');
  const refs = REF_COLUMNS.map(([t, c]) => "    SELECT '" + t + '.' + c + "' AS src, count(*) AS c FROM public." + t + ' WHERE ' + c + ' = ANY (k_ids)')
    .concat(REF_JSON.map(([t, c]) => "    SELECT '" + t + '.' + c + "', count(*) FROM public." + t + ' x WHERE EXISTS (SELECT 1 FROM unnest(k_ids) i WHERE x.' + c + "::text LIKE '%' || i::text || '%')"))
    .join('\n    UNION ALL\n');
  return `-- phase_439h_home_catalog_additions_4_recovery  (PENDING — not applied; generated by
-- benchmarks/build-home-catalog-migration-4.js). The documented recovery for
-- phase_439h_home_catalog_additions_4: deletes exactly its ${n} exercises and returns the catalog to the
-- exact ${BEFORE.total}-row state. Run ONLY with the owner's approval.
--
-- Safe only while nothing references the additions. Deleting a referenced exercise would clear
-- exercise_id on workout history and PRs (ON DELETE SET NULL) and delete favorites and step-ups
-- (ON DELETE CASCADE), so the script checks every column that stores an exercises.id (${REF_COLUMNS.length} FK
-- columns, ${REF_JSON.length} JSON columns, plus program_routine_variants and the proposed workouts.prescription
-- snapshot when they exist) and aborts if any refers to one of the ${n}. Once they are in use, recover by
-- rolling forward, never by this script.
--
-- States: RELEASED (exact ${BEFORE.total + n}-row post-state, the ${n} ids with their approved names and rows,
-- the other ${BEFORE.total} rows equal to the recorded full-row fingerprint k_fp_before, no references) → delete
-- ${n}, verify ${BEFORE.total} rows and the fingerprint again; ALREADY BASELINE (exact ${BEFORE.total}, none of the
-- ${n}, fingerprint k_fp_before) → verified no-op; anything else aborts (k_fp_before ${fullFp === UNREAD ? "is the sentinel 'UNREAD': every state aborts" : 'is recorded'}).
-- Release 4 only inserted, so no existing row's updated_at moves either way.
-- One DO statement: it commits or rolls back as one.
DO $rec$
DECLARE
  k_ids       CONSTANT uuid[] := ${ids};
  k_before    CONSTANT int  := ${BEFORE.total};
  k_after     CONSTANT int  := ${BEFORE.total + n};
  k_bw_before CONSTANT int  := ${BEFORE.bodyweight};
  k_bw_after  CONSTANT int  := ${BEFORE.bodyweight + bwAdded};
  k_md5_before CONSTANT text := '${BEFORE.md5}';
  k_md5_after  CONSTANT text := '${afterMd5}';
  k_fp_before  CONSTANT text := '${fullFp}';
  v_total int; v_bw int; v_md5 text; v_present int; v_named int; v_deleted int; v_fp text;
  v_refs text; v_extra int; v_exact int; v_fp_before text; v_fp_after text;
BEGIN
  LOCK TABLE public.exercises IN SHARE ROW EXCLUSIVE MODE;
  LOCK TABLE ${tables} IN SHARE MODE;
  -- Tables read below as text are locked BEFORE that check (when they exist): nothing can start using
  -- an addition between the reference check and the delete.
  IF to_regclass('public.program_routine_variants') IS NOT NULL THEN
    EXECUTE 'LOCK TABLE public.program_routine_variants IN SHARE MODE';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
              AND table_name = 'workouts' AND column_name = 'prescription') THEN
    EXECUTE 'LOCK TABLE public.workouts IN SHARE MODE';
  END IF;

  SELECT count(*), count(*) FILTER (WHERE equipment = 'Bodyweight'),
         md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C")),
         count(*) FILTER (WHERE id = ANY (k_ids))
    INTO v_total, v_bw, v_md5, v_present FROM public.exercises;

  IF k_fp_before = 'UNREAD' THEN
    RAISE EXCEPTION 'h6 recovery aborted: no full-row fingerprint has been recorded; regenerate this file first.';
  END IF;
  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C")) INTO v_fp
    FROM public.exercises e WHERE NOT (e.id = ANY (k_ids));
  IF v_total = k_before AND v_bw = k_bw_before AND v_md5 = k_md5_before AND v_present = 0 THEN
    IF v_fp IS DISTINCT FROM k_fp_before THEN
      RAISE EXCEPTION 'h6 recovery aborted: the catalog has the ${BEFORE.total} ids but a row differs from the reviewed read (fingerprint %, expected %); not the baseline.', v_fp, k_fp_before;
    END IF;
    RAISE NOTICE 'h6 recovery: catalog already at the ${BEFORE.total}-row state (fingerprint verified). No write performed.';
    RETURN;
  END IF;
  IF NOT (v_total = k_after AND v_bw = k_bw_after AND v_md5 = k_md5_after AND v_present = ${n}) THEN
    RAISE EXCEPTION 'h6 recovery aborted: unexpected catalog state (total %, Bodyweight %, md5 %, % of ${n} present).',
      v_total, v_bw, v_md5, v_present;
  END IF;
  SELECT count(*) INTO v_named FROM public.exercises e
    JOIN (VALUES
      ${pairs}) a(id, name) ON a.id = e.id AND a.name = e.name;
  IF v_named <> ${n} THEN
    RAISE EXCEPTION 'h6 recovery aborted: only % of the ${n} additions still carry their approved names.', v_named;
  END IF;
  IF v_fp IS DISTINCT FROM k_fp_before THEN
    RAISE EXCEPTION 'h6 recovery aborted: an original exercise row changed since the reviewed read (fingerprint %, expected %); roll forward instead.', v_fp, k_fp_before;
  END IF;
  -- An addition edited since release holds work this script would silently delete. Refuse; roll forward instead.
  SELECT count(*) INTO v_exact
    FROM public.exercises e JOIN (VALUES
${valuesSql()}
  ) AS ${COLUMN_LIST.replace(/^t/, 'x')} ON x.id = e.id
   WHERE ${PREDICATE};
  IF v_exact <> ${n} THEN
    RAISE EXCEPTION 'h6 recovery aborted: % of the ${n} additions were edited since release (not byte-identical to the approved rows); roll forward instead.', ${n} - v_exact;
  END IF;

  SELECT string_agg(src || ' ' || c, ', ' ORDER BY src) INTO v_refs FROM (
${refs}
  ) r WHERE c > 0;
  IF to_regclass('public.program_routine_variants') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.program_routine_variants x WHERE EXISTS (SELECT 1 FROM unnest($1) i WHERE x.length_plan::text LIKE ''%'' || i::text || ''%'' OR x.slot_spec::text LIKE ''%'' || i::text || ''%'')'
      INTO v_extra USING k_ids;
    IF v_extra > 0 THEN v_refs := concat_ws(', ', v_refs, 'program_routine_variants ' || v_extra); END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
              AND table_name = 'workouts' AND column_name = 'prescription') THEN
    EXECUTE 'SELECT count(*) FROM public.workouts x WHERE x.prescription IS NOT NULL AND EXISTS (SELECT 1 FROM unnest($1) i WHERE x.prescription::text LIKE ''%'' || i::text || ''%'')'
      INTO v_extra USING k_ids;
    IF v_extra > 0 THEN v_refs := concat_ws(', ', v_refs, 'workouts.prescription ' || v_extra); END IF;
  END IF;
  IF v_refs IS NOT NULL THEN
    RAISE EXCEPTION 'h6 recovery aborted: the additions are in use (%); roll forward instead.', v_refs;
  END IF;

  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_before FROM public.exercises e WHERE NOT (e.id = ANY (k_ids));

  DELETE FROM public.exercises WHERE id = ANY (k_ids);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> ${n} THEN
    RAISE EXCEPTION 'h6 recovery aborted: deleted % rows, expected ${n}.', v_deleted;
  END IF;

  SELECT count(*), count(*) FILTER (WHERE equipment = 'Bodyweight'),
         md5(string_agg(id::text, ',' ORDER BY id::text COLLATE "C"))
    INTO v_total, v_bw, v_md5 FROM public.exercises;
  IF NOT (v_total = k_before AND v_bw = k_bw_before AND v_md5 = k_md5_before) THEN
    RAISE EXCEPTION 'h6 recovery aborted: post-state total %, Bodyweight %, md5 %.', v_total, v_bw, v_md5;
  END IF;
  SELECT md5(string_agg(row_to_json(e)::text, '|' ORDER BY e.id::text COLLATE "C"))
    INTO v_fp_after FROM public.exercises e;
  IF v_fp_after IS DISTINCT FROM v_fp_before OR v_fp_after IS DISTINCT FROM k_fp_before THEN
    RAISE EXCEPTION 'h6 recovery aborted: an existing exercise row changed.';
  END IF;

  RAISE NOTICE 'h6 recovery: removed the ${n} additions (% -> %); catalog md5 %.', k_after, k_before, v_md5;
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

module.exports = { build, buildRecovery, FILE, RECOVERY_FILE, REF_COLUMNS, REF_JSON, BEFORE, UNREAD, md5Ids };
