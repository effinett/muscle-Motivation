/* phase5-storage.test.js — the pending Phase 5 storage migrations (roadmap 4.3.9H).
 *
 * Proves the four pending migrations and their recoveries are exactly what the
 * generator builds from the reviewed sources; that nothing is applied; that the
 * home Routines are inserted private and equal the reviewed Phase 4 draft; that
 * every exercise they reference is in the catalog; and that the policy change
 * keeps today's read path and adds one with identical conditions. The access
 * tests themselves run against an isolated database:
 * benchmarks/test-phase5-access.sh.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('node:crypto');
const B = require('./benchmarks/build-muscle-gain-home-phase5.js');
const S = require('./benchmarks/muscle-gain-home-phase5.js');
const H = require('./benchmarks/muscle-gain-home.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const built = B.build();

test('every Phase 5 file is exactly what the generator builds: migrations as applied history, recoveries pending', () => {
  assert.strictEqual(Object.keys(built).length, 8);
  for (const f of Object.keys(built)) {
    const p = B.pathOf(f);
    assert.ok(fs.existsSync(p), f + ' missing');
    assert.strictEqual(fs.readFileSync(p, 'utf8'), built[f], f + ' differs from the build: applied history is never rewritten');
    if (/_recovery\.sql$/.test(f)) assert.strictEqual(path.dirname(p), B.DIR, f + ' stays pending (unapplied)');
    else assert.strictEqual(path.dirname(p), B.MIGRATIONS, f + ' is applied: it lives in supabase/migrations');
  }
});

test('applied: the four migrations sit under their production versions, and no stale p5_4 remains', () => {
  // Each stored statement was compared equal to its file, read-only, 2026-12-17 (handoff on #179).
  assert.deepStrictEqual(fs.readdirSync('supabase/migrations').filter((f) => /p5_/.test(f)), [
    '20261210192956_phase_439h_p5_1_program_routine_variants.sql',
    '20261210193146_phase_439h_p5_2_profiles_equipment.sql',
    '20261210193455_phase_439h_p5_3_routine_read_policy.sql',
    '20261210212809_phase_439h_p5_4_muscle_gain_home_variants.sql']);
  assert.deepStrictEqual(fs.readdirSync('supabase/pending').filter((f) => /p5_/.test(f)).sort(), [
    'phase_439h_p5_1_program_routine_variants_recovery.sql', 'phase_439h_p5_2_profiles_equipment_recovery.sql',
    'phase_439h_p5_3_routine_read_policy_recovery.sql', 'phase_439h_p5_4_muscle_gain_home_variants_recovery.sql']);
  const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
  assert.deepStrictEqual(Object.keys(B.APPLIED).map((f) => sha(built[f])), [
    '7d4feb78575a8ec1c32e9328e5c5459743c5b450f23a78532b0b6fadd444434a',
    '99a31f29058c4287b0fe954ca5de9760536b50627700841a509a3a9879489d10',
    'a7489f1fa725e48f9c4e9c927a5a25654c70e8c212e27209a159396b5c761734',
    // The applied p5_4: #182 c934efc's approved payload, never main's older 1c2ebbb2… draft.
    '1b5bfc1325df176afe33e5b236da9adb464be95de9d81c2a04225050ff1e5b35']);
  assert.strictEqual(sha(built['phase_439h_p5_4_muscle_gain_home_variants_recovery.sql']),
    '5e16c38b7a4e1f8b85a022167a179ee3f65247c21294c80f3871a3dc4c6d8dc4');
  // The files keep their original header (exact historical bytes), as release 1 does.
  for (const f of Object.keys(built)) assert.match(built[f], /PENDING — not applied/);
});

test('the canonical programming is the owner-approved generator output, not the older main draft', () => {
  const sha = crypto.createHash('sha256').update(JSON.stringify(H.generate({ revision: 4 }))).digest('hex');
  assert.notStrictEqual(sha, '816941a1e3c1e6061bd96b59763dc425823ab2576587ec18947930c64ef22280', 'stale pre-revision-4 programming');
  assert.strictEqual(sha, '6fa52db0ce612f3cb2d47ce7f4179c58ada2045e4f6654616ff3fd290216534f');
});

test('the 13 home Routines are the reviewed Phase 4 draft, one per Muscle Gain split session', () => {
  const home = H.generate({ revision: 4 });
  const rows = B.rows();
  assert.strictEqual(rows.length, 13);
  assert.deepStrictEqual(rows.map((r) => r.key).sort(), Object.keys(home).sort());
  for (const r of rows) {
    assert.deepStrictEqual(r.exercises, home[r.key].routine);
    assert.deepStrictEqual(r.lengthPlan, home[r.key].plan);
    assert.deepStrictEqual(r.slotSpec, home[r.key].slots);
    assert.strictEqual(r.programRoutineId, S.PROGRAM_ROUTINE_IDS[r.key]);
    assert.match(r.name, / \(Home\)$/);
  }
  // Deterministic, distinct ids.
  const ids = rows.flatMap((r) => [r.routineId, r.variantId]);
  assert.strictEqual(new Set(ids).size, 26);
  assert.strictEqual(S.routineId('upper_a'), S.routineId('upper_a'));
});

test('the generated p5_4 payload preserves and selects the short-week plans', () => {
  const sql = built['phase_439h_p5_4_muscle_gain_home_variants.sql'];
  const plans = [...sql.matchAll(/\$j\$(.*?)\$j\$::jsonb/g)].map((m) => JSON.parse(m[1]));
  for (const [key, days] of [['full_a', 2], ['full_b', 2], ['full_c', 3]]) {
    const row = B.rows().find((r) => r.key === key);
    const stored = plans.find((p) => p && p.sessionPlans && JSON.stringify(p) === JSON.stringify(row.lengthPlan));
    assert.ok(stored, key + ' plan missing from SQL');
    const P = require('./program-variants.js');
    assert.notDeepStrictEqual(P.sessionPlan(stored, { trainingDays: days, lengthMin: 30 }).minSets, stored.minSets);
    const session = P.adaptSession(row.exercises, stored, { setup: 'home', inventory: ['dumbbells'],
      slots: row.slotSpec, experience: 'beginner', completedInProgram: 99, trainingDays: days, lengthMin: 30 });
    assert.ok(session.fits, key + ' exceeds duration');
    if (key === 'full_b') assert.ok(session.exercises.some((e) => /Floor Press/.test(e.name)), 'stored added press is adapted');
  }
});

test('legacy gym-only sessions (push, pull, legs) get no home variant', () => {
  for (const k of ['push', 'pull', 'legs']) assert.ok(!(k in S.PROGRAM_ROUTINE_IDS));
});

test('every exercise a home Routine, plan or slot can use is in the 177-exercise catalog', () => {
  const known = new Set(EXERCISE_CATALOG.map((e) => e.id));
  const refs = B.referencedExerciseIds(B.rows());
  assert.ok(refs.length >= 40);
  assert.deepStrictEqual(refs.filter((id) => !known.has(id)), []);
  const m4 = built['phase_439h_p5_4_muscle_gain_home_variants.sql'];
  for (const id of refs) assert.ok(m4.includes("'" + id + "'"), id + ' not in the existence check');
});

test('p5_4 inserts private platform Routines only, and never updates or deletes', () => {
  const m4 = built['phase_439h_p5_4_muscle_gain_home_variants.sql'];
  assert.match(m4, /SELECT routine_id, k_owner, name, exercises, 'muscle', true, 'private'/);
  // 'published' may appear only inside the pinned policy text it checks, never as a value written.
  const withoutPolicy = [S.SELECT_POLICY_AFTER, S.VARIANT_POLICY]
    .reduce((t, p) => t.split(p.replace(/'/g, "''")).join(''), m4);
  assert.doesNotMatch(withoutPolicy, /'published'/);
  assert.doesNotMatch(m4, /\bUPDATE\s+public\./i);
  assert.doesNotMatch(m4, /\bDELETE\s+FROM\b/i);
  assert.match(m4, /an existing Routine or program session changed/);
  assert.match(m4, /apply p5_1 first/);
  assert.match(m4, /apply p5_3 first/);
});

test('p5_1 creates a new table only: published-and-entitled read, no anon access, no client writes', () => {
  const m1 = built['phase_439h_p5_1_program_routine_variants.sql'];
  assert.match(m1, /CREATE TABLE public\.program_routine_variants/);
  assert.match(m1, /FOR SELECT TO authenticated/);
  // Owner review 2026-12-06: the mapping (slot_spec, length_plan) is readable only once its
  // Routine is published, so entitled access alone never exposes unpublished content.
  assert.match(S.VARIANT_POLICY, /^\(mm_private\.platform_routine_published\(routine_id\) AND /);
  assert.match(m1, /SECURITY DEFINER SET search_path = public, pg_temp/);
  assert.match(m1, /w\.is_platform AND w\.visibility = 'published'/);
  assert.match(m1, /REVOKE ALL ON FUNCTION mm_private\.platform_routine_published\(uuid\) FROM PUBLIC, anon;/);
  assert.match(m1, /REVOKE ALL ON TABLE public\.program_routine_variants FROM anon, authenticated;/);
  assert.match(m1, /GRANT SELECT ON TABLE public\.program_routine_variants TO authenticated;/);
  assert.match(m1, /IF v_priv <> 'authenticated:SELECT' THEN/);
  assert.doesNotMatch(m1, /ALTER TABLE public\.(?!program_routine_variants)/);
});

test('p5_2 adds one nullable column, and NULL and the empty array stay different answers', () => {
  const m2 = built['phase_439h_p5_2_profiles_equipment.sql'];
  assert.match(m2, /ALTER TABLE public\.profiles ADD COLUMN equipment text\[\];/);
  assert.doesNotMatch(m2, /\bDEFAULT\b(?! is| IS)/, 'no default: every existing profile stays NULL');
  assert.doesNotMatch(m2, /\bUPDATE\s+public\./i);
  assert.match(m2, /NULL = not set: keep deriving from gym_access/);
  assert.match(m2, /An empty array \{\} = the person has said they own no equipment/);
  // The recovery treats an empty "no equipment" answer as data that must not be lost.
  assert.match(built['phase_439h_p5_2_profiles_equipment_recovery.sql'], /WHERE equipment IS NOT NULL/);
});

test('every migration and recovery is one DO statement with its dependency checks', () => {
  for (const [f, sql] of Object.entries(built)) {
    const body = sql.split('\n').filter((l) => l.trim() && !l.startsWith('--')).join('\n');
    assert.match(body, /^DO \$(mig|rec)\$/, f + ' starts with one DO block');
    assert.match(body, /\$(mig|rec)\$;$/, f + ' ends with that block');
    assert.strictEqual((body.match(/^DO \$/gm) || []).length, 1, f + ' has exactly one statement');
  }
  assert.match(built['phase_439h_p5_1_program_routine_variants.sql'], /public\.set_updated_at\(\) is missing/);
  assert.match(built['phase_439h_p5_1_program_routine_variants.sql'], /a required table/);
  assert.match(built['phase_439h_p5_2_profiles_equipment.sql'], /public\.profiles is missing/);
  assert.match(built['phase_439h_p5_4_muscle_gain_home_variants.sql'], /programs or exercises is missing/);
  assert.match(built['phase_439h_p5_4_muscle_gain_home_variants_recovery.sql'], /workout_templates or workouts is missing/);
  assert.match(built['phase_439h_p5_3_routine_read_policy_recovery.sql'], /workout_templates or program_routines is missing/);
});

test('p5_3, its recovery and p5_4 pin the exact policy sets, mode, roles and grants', () => {
  const sets = /workout_templates_delete:d:true:\{authenticated\},workout_templates_insert:a:true:\{authenticated\},workout_templates_select:r:true:\{authenticated\},workout_templates_update:w:true:\{authenticated\}/;
  for (const f of ['phase_439h_p5_3_routine_read_policy.sql', 'phase_439h_p5_3_routine_read_policy_recovery.sql',
    'phase_439h_p5_4_muscle_gain_home_variants.sql']) {
    assert.match(built[f], sets, f);
    assert.match(built[f], /program_routines_read_entitled:r:true:\{authenticated\}/, f);
    assert.match(built[f], /relrowsecurity/, f);
  }
  for (const f of ['phase_439h_p5_1_program_routine_variants.sql', 'phase_439h_p5_3_routine_read_policy.sql',
    'phase_439h_p5_4_muscle_gain_home_variants.sql']) {
    assert.match(built[f], /must have exactly the reviewed read policy/, f);
    assert.match(built[f], /expected authenticated:SELECT only/, f);
    assert.match(built[f], /exposed to anon/, f);
  }
});

test('p5_3 keeps today\'s read path and adds one with identical conditions', () => {
  const m3 = built['phase_439h_p5_3_routine_read_policy.sql'];
  assert.ok(m3.includes(S.SELECT_POLICY_ORIGINAL_SQL));
  assert.ok(m3.includes(S.SELECT_POLICY_VARIANT_PATH_SQL));
  const cond = (sql) => sql.slice(sql.indexOf('JOIN purchases'));
  const origConds = cond(S.SELECT_POLICY_ORIGINAL_SQL).replace('pr.routine_id', 'X');
  const varConds = cond(S.SELECT_POLICY_VARIANT_PATH_SQL).replace('v.routine_id', 'X');
  assert.strictEqual(varConds, origConds, 'same entitlement conditions on both paths');
  for (const sql of [S.SELECT_POLICY_ORIGINAL_SQL, S.SELECT_POLICY_VARIANT_PATH_SQL]) {
    assert.match(sql, /is_platform = true AND visibility = 'published'/);
  }
  // The reviewed production text is the preflight, and the recovery restores it.
  assert.ok(m3.includes(S.SELECT_POLICY_BEFORE.replace(/'/g, "''")));
  assert.ok(built['phase_439h_p5_3_routine_read_policy_recovery.sql'].includes(S.SELECT_POLICY_ORIGINAL_SQL));
  // Replay, p5_4 and the recovery accept only the complete reviewed post-p5_3 text
  // (Codex review, PR #171): a drifted variant path is rejected, not trusted.
  const after = S.SELECT_POLICY_AFTER.replace(/'/g, "''");
  assert.ok(m3.includes("k_after  CONSTANT text := '" + after + "'"));
  assert.match(m3, /IF v_expr = k_after THEN/);
  assert.match(m3, /IF v_expr IS DISTINCT FROM k_after THEN/);
  assert.ok(built['phase_439h_p5_4_muscle_gain_home_variants.sql'].includes("pg_get_expr(polqual, polrelid) = '" + after + "'"));
  assert.ok(built['phase_439h_p5_3_routine_read_policy_recovery.sql'].includes("k_after  CONSTANT text := '" + after + "'"));
  // The post text keeps the original path verbatim and adds the variant path with the same conditions.
  assert.ok(S.SELECT_POLICY_AFTER.startsWith(S.SELECT_POLICY_BEFORE.slice(0, -2)));
  assert.strictEqual((S.SELECT_POLICY_AFTER.match(/visibility = 'published'::text/g) || []).length, 2);
});

test('recoveries refuse unsafe states instead of forcing them', () => {
  assert.match(built['phase_439h_p5_1_program_routine_variants_recovery.sql'], /recover p5_4 first/);
  assert.match(built['phase_439h_p5_1_program_routine_variants_recovery.sql'], /recover p5_3 first/);
  assert.match(built['phase_439h_p5_2_profiles_equipment_recovery.sql'], /profiles have saved equipment \(including empty/);
  assert.match(built['phase_439h_p5_4_muscle_gain_home_variants_recovery.sql'], /no longer private/);
  assert.match(built['phase_439h_p5_4_muscle_gain_home_variants_recovery.sql'], /workouts were started from a home Routine/);
});
