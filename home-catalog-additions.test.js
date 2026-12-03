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
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const SQL = fs.readFileSync(G.FILE, 'utf8');
const LIVE = EXERCISE_CATALOG.filter((e) => !H.ROWS.some((r) => r.id === e.id));
const norm = (x) => EX.normalizeExerciseName(x);

test('the pending migration is exactly what the generator builds from the reviewed rows', () => {
  assert.strictEqual(SQL, G.build());
  assert.match(SQL, /^-- phase_439h_home_catalog_additions  \(PENDING — not applied/);
});

test('it lives in supabase/pending, never in supabase/migrations, until the owner applies it', () => {
  assert.ok(G.FILE.endsWith('supabase/pending/phase_439h_home_catalog_additions.sql'));
  const applied = fs.readdirSync('supabase/migrations').filter((f) => /439h_home_catalog/.test(f));
  assert.deepStrictEqual(applied, []);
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
  assert.deepStrictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.slice(-3), H.EQUIPMENT_FREE_IDS);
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

test('every addition resolves to itself by name and by every alias', () => {
  const idx = EX.createExerciseIndex(EXERCISE_CATALOG);
  H.ROWS.forEach((r) => {
    assert.strictEqual(idx.resolve(r.name).canonicalExerciseId, r.id, r.name);
    r.aliases.forEach((a) => assert.strictEqual(idx.resolve(a).canonicalExerciseId, r.id, r.name + ' via "' + a + '"'));
  });
});
