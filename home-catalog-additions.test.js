/* Roadmap 4.3.9H phase 3 — the ten home catalog additions (pending; not applied).
 * Proves the reviewed rows, the pending migration, the test fixture, the
 * equipment-free list and the engine all agree, and that the rows follow the
 * catalog's classification rules (plan §3.3a). */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const H = require('./benchmarks/home-catalog-additions.js');
const G = require('./benchmarks/build-home-catalog-migration.js');
const EF = require('./exercise-filters.js');
const EX = require('./exercise-core.js');
const PV = require('./program-variants.js');
// Release 1 is checked against the 170-row catalog without release 2.
const R2 = require('./benchmarks/home-catalog-additions-2.js');
const EXERCISE_CATALOG = R2.withoutRelease2(require('./benchmarks/home-catalog-additions-3.js').withoutRelease3(require('./benchmarks/exercise-fixtures.js').EXERCISE_CATALOG));

const SQL = fs.readFileSync(G.FILE, 'utf8');
const LIVE = EXERCISE_CATALOG.filter((e) => !H.ROWS.some((r) => r.id === e.id));
const norm = (x) => EX.normalizeExerciseName(x);

// Applied to production 2026-12-04 (owner-approved) as version 20261204142333.
// supabase_migrations.schema_migrations records this exact text: its sha256 was
// checked after applying and equals the reviewed fingerprint below. The header
// line still reads "PENDING — not applied" because that is the applied text;
// changing a byte would break the match with production.
const APPLIED_SHA256 = '47623d2b5cc0e1a63e9d7c9da95b8749e8cf84f89b81f60cbe122928ed2788d7';

test('the applied migration is exactly what the generator builds from the reviewed rows', () => {
  assert.strictEqual(SQL, G.build());
  assert.strictEqual(require('node:crypto').createHash('sha256').update(SQL).digest('hex'), APPLIED_SHA256);
  assert.match(SQL, /^-- phase_439h_home_catalog_additions  \(PENDING — not applied/);
});

test('it lives in supabase/migrations under its applied version, and nowhere else', () => {
  assert.ok(G.FILE.endsWith('supabase/migrations/20261204142333_phase_439h_home_catalog_additions.sql'));
  // Release 2 is a separate migration (..._additions_2), checked in its own test file.
  const applied = fs.readdirSync('supabase/migrations').filter((f) => /439h_home_catalog_additions\.sql$/.test(f));
  assert.deepStrictEqual(applied, ['20261204142333_phase_439h_home_catalog_additions.sql']);
  // Only the (unapplied) recovery script stays in pending/.
  // (Release 2's pending files are phase_439h_home_catalog_additions_2*.)
  const pending = fs.readdirSync('supabase/pending').filter((f) => /439h_home_catalog_additions(_recovery)?\.sql$/.test(f));
  assert.deepStrictEqual(pending, ['phase_439h_home_catalog_additions_recovery.sql']);
});

test('the migration only inserts into public.exercises: no update, delete, DDL or other table', () => {
  // Comments aside; temp tables dropped at commit are the migration's own scratch space.
  const body = SQL.replace(/^--.*$/gm, '').replace(/CREATE TEMP TABLE _h3_\w+ ON COMMIT DROP AS/g, '');
  assert.strictEqual((SQL.match(/CREATE TEMP TABLE/g) || []).length, 2);
  assert.doesNotMatch(body, /\b(UPDATE|DELETE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|CREATE (POLICY|TABLE public|INDEX|FUNCTION))\b/i);
  const inserts = body.match(/INSERT INTO [a-z_.]+/gi);
  assert.deepStrictEqual(inserts, ['INSERT INTO public.exercises']);
});

test('the baseline it requires is live production as of 2026-12-03 (160 rows, 52 Bodyweight)', () => {
  assert.strictEqual(LIVE.length, 160);
  assert.strictEqual(G.md5Ids(LIVE.map((e) => e.id)), G.BEFORE.md5);
  assert.strictEqual(LIVE.filter((e) => e.equipment === 'Bodyweight').length, G.BEFORE.bodyweight);
  assert.match(SQL, /k_before +CONSTANT int +:= 160;/);
  assert.match(SQL, /k_after +CONSTANT int +:= 170;/);
  assert.match(SQL, /k_bw_after +CONSTANT int +:= 56;/);
  assert.ok(SQL.includes("k_md5_after  CONSTANT text := '" + G.md5Ids(EXERCISE_CATALOG.map((e) => e.id)) + "'"));
});

test('ten rows, unique ids and names, lowercase aliases, no collision with the live catalog or each other', () => {
  assert.strictEqual(H.ROWS.length, 10);
  assert.strictEqual(new Set(H.ROWS.map((r) => r.id)).size, 10);
  assert.strictEqual(new Set(H.ROWS.map((r) => r.name)).size, 10);
  const live = new Set(LIVE.flatMap((e) => [e.name].concat(e.aliases || [])).map(norm));
  const mine = H.ROWS.flatMap((r) => [r.name].concat(r.aliases)).map(norm);
  assert.strictEqual(new Set(mine).size, mine.length, 'a proposed token repeats');
  mine.forEach((t) => assert.ok(!live.has(t), 'collides with the live catalog: ' + t));
  H.ROWS.forEach((r) => r.aliases.forEach((a) => assert.strictEqual(a, a.toLowerCase(), r.name)));
});

test('classification: the Bodyweight tag means bodyweight resistance and always matches is_bodyweight', () => {
  H.ROWS.forEach((r) => {
    assert.strictEqual(r.equipment === 'Bodyweight', r.is_bodyweight, r.name);
    assert.ok(['Dumbbell', 'Band', 'Bodyweight'].includes(r.equipment), r.name);
    assert.ok(EX.MOVEMENT_PATTERNS.includes(r.movement_pattern), r.name);
    assert.strictEqual(r.is_active, true);
    assert.strictEqual(r.is_assisted, false);
    assert.ok(r.instructions.length > 60 && r.tips.length > 40, r.name);
  });
  const v = EX.validateExerciseCatalog(EXERCISE_CATALOG);
  assert.strictEqual(v.ok, true);
  assert.deepStrictEqual(v.warnings.filter((w) => w.code === 'equipment_name_mismatch' || w.code === 'laterality_name_mismatch'), []);
});

test('equipment-free: the 3 approved additions join the list; bodyweight resistance alone never does', () => {
  const bw = H.ROWS.filter((r) => r.equipment === 'Bodyweight').map((r) => r.id).sort();
  assert.deepStrictEqual(H.EQUIPMENT_FREE_IDS.concat(H.BODYWEIGHT_NOT_FREE_IDS).sort(), bw, 'the lists partition the Bodyweight additions');
  const at = EF.EQUIPMENT_FREE_EXERCISE_IDS.indexOf(H.EQUIPMENT_FREE_IDS[0]);
  assert.deepStrictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.slice(at, at + 3), H.EQUIPMENT_FREE_IDS);
  H.BODYWEIGHT_NOT_FREE_IDS.forEach((id) => assert.ok(!EF.EQUIPMENT_FREE_EXERCISE_IDS.includes(id)));
  H.ROWS.filter((r) => r.equipment !== 'Bodyweight').forEach((r) => assert.ok(!EF.EQUIPMENT_FREE_EXERCISE_IDS.includes(r.id), r.name));
  const names = H.EQUIPMENT_FREE_IDS.map((id) => H.ROWS.find((r) => r.id === id).name);
  assert.deepStrictEqual(names, ['Standing Bodyweight Calf Raise', 'Single-Leg Bodyweight Calf Raise', 'Brisk Walk']);
});

test('the test fixture carries each addition with the same identity and classification fields', () => {
  const F = ['name', 'category', 'equipment', 'primary_muscle', 'secondary_muscles', 'aliases', 'movement_pattern',
    'force_type', 'difficulty', 'is_bodyweight', 'is_unilateral', 'tracking_type', 'default_unit'];
  H.ROWS.forEach((r) => {
    const f = EXERCISE_CATALOG.find((e) => e.id === r.id);
    assert.ok(f, r.name + ' is in the fixture');
    F.forEach((k) => assert.deepStrictEqual(f[k], r[k], r.name + ' ' + k));
  });
});

test('every equipment-needing addition has an engine requirement row; the free ones need none', () => {
  H.ROWS.forEach((r) => {
    const free = H.EQUIPMENT_FREE_IDS.includes(r.id);
    assert.strictEqual(!!PV.REQUIREMENTS[r.id], !free, r.name);
    assert.strictEqual(PV.canPerform(r.id, []), free, r.name + ' with nothing owned');
  });
});

test('every addition has a curated family: the movement it performs, never a name-derived fallback', () => {
  const want = {
    'Dumbbell Floor Press': 'bench-press', 'Band Lat Pulldown': 'pulldown', 'Dumbbell Pullover': 'pullover',
    'Slider Leg Curl': 'leg-curl', 'Band Leg Extension': 'leg-extension',
    'Standing Bodyweight Calf Raise': 'calf-raise', 'Single-Leg Bodyweight Calf Raise': 'calf-raise',
    'Standing Dumbbell Calf Raise': 'calf-raise', 'Single-Leg Dumbbell Calf Raise': 'calf-raise', 'Brisk Walk': 'walk'
  };
  H.ROWS.forEach((r) => assert.strictEqual(EX.getExerciseFamily(r), want[r.name], r.name));
  // A family never spans movement patterns (exercise-core §5).
  H.ROWS.forEach((r) => EXERCISE_CATALOG.filter((e) => EX.getExerciseFamily(e) === want[r.name])
    .forEach((e) => assert.strictEqual(e.movement_pattern, r.movement_pattern, r.name + ' vs ' + e.name)));
});

test('every addition resolves to itself by name and by every alias', () => {
  const idx = EX.createExerciseIndex(EXERCISE_CATALOG);
  H.ROWS.forEach((r) => {
    assert.strictEqual(idx.resolve(r.name).canonicalExerciseId, r.id, r.name);
    r.aliases.forEach((a) => assert.strictEqual(idx.resolve(a).canonicalExerciseId, r.id, r.name + ' via "' + a + '"'));
  });
});

test('recovery: generated from the same rows, deletes only the ten, and checks every column that stores an exercise id', () => {
  const rec = fs.readFileSync(G.RECOVERY_FILE, 'utf8');
  assert.strictEqual(rec, G.buildRecovery());
  assert.ok(G.RECOVERY_FILE.endsWith('supabase/pending/phase_439h_home_catalog_additions_recovery.sql'));
  const body = rec.replace(/^--.*$/gm, '');
  assert.deepStrictEqual(body.match(/\b(DELETE FROM|INSERT INTO|UPDATE) [a-z_.]+/gi), ['DELETE FROM public.exercises']);
  assert.doesNotMatch(body, /\b(ALTER|DROP|TRUNCATE|GRANT|REVOKE|COMMIT|ROLLBACK)\b/i);
  assert.match(body, /DELETE FROM public\.exercises WHERE id = ANY \(k_ids\);/);
  H.ROWS.forEach((r) => assert.ok(rec.includes("'" + r.id + "'"), r.name));
  // Production columns holding an exercises.id (information_schema, read 2026-12-03):
  // five FK columns and three JSON columns. Every one is checked before deleting.
  const cols = ['workout_exercises.exercise_id', 'personal_records.exercise_id', 'user_exercise_favorites.exercise_id',
    'user_exercise_progressions.from_exercise_id', 'user_exercise_progressions.to_exercise_id',
    'workout_templates.exercises', 'program_workouts.exercises', 'program_routines.length_plan'];
  cols.forEach((c) => assert.ok(body.includes("'" + c + "'"), c + ' is checked'));
  assert.strictEqual(G.REF_COLUMNS.length + G.REF_JSON.length, cols.length);
});
