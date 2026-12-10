/* Roadmap 4.3.9H catalog release 3 — DRAFT (not applied; owner approved guarded draft preparation
 * 2026-12-10). Proves the reviewed rows, the pending migration and its recovery, the fixture, the
 * equipment-free list and the engine agree; that the rows follow the catalog's classification rules;
 * how resolution behaves before and after the alias drop; and that the Band Chest Press text covers
 * both approved setups safely. Applying the SQL needs a separate owner approval. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const R = require('./benchmarks/home-catalog-additions-3.js');
const G = require('./benchmarks/build-home-catalog-migration-3.js');
const EF = require('./exercise-filters.js');
const EX = require('./exercise-core.js');
const PV = require('./program-variants.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const SQL = fs.readFileSync(G.FILE, 'utf8');
const REC = fs.readFileSync(G.RECOVERY_FILE, 'utf8');
const LIVE = R.withoutRelease3(EXERCISE_CATALOG);
const norm = (x) => EX.normalizeExerciseName(x);
const byId = (cat, id) => cat.find((e) => e.id === id);

test('both pending files are exactly what the generator builds, live only in supabase/pending', () => {
  assert.strictEqual(SQL, G.build());
  assert.strictEqual(REC, G.buildRecovery());
  assert.ok(G.FILE.endsWith('supabase/pending/phase_439h_home_catalog_additions_3.sql'));
  assert.ok(G.RECOVERY_FILE.endsWith('supabase/pending/phase_439h_home_catalog_additions_3_recovery.sql'));
  // Draft: nothing of release 3 sits in supabase/migrations (it is applied only with owner approval).
  assert.deepStrictEqual(fs.readdirSync('supabase/migrations').filter((f) => /additions_3/.test(f)), []);
});

test('the migration inserts ten and updates only two existing rows; no delete, DDL or other table', () => {
  // Code only: comments, string literals (messages, the reviewed text) and the temp-table clause are removed.
  const body = SQL.replace(/^\s*--.*$/gm, '').replace(/'(?:[^']|'')*'/g, "''").replace(/CREATE TEMP TABLE _h5_\w+ ON COMMIT DROP AS/g, '');
  assert.strictEqual((SQL.match(/CREATE TEMP TABLE/g) || []).length, 2);
  assert.doesNotMatch(body, /\b(DELETE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|CREATE (POLICY|TABLE public|INDEX|FUNCTION))\b/i);
  assert.deepStrictEqual(body.match(/INSERT INTO [a-z_.]+/gi), ['INSERT INTO public.exercises']);
  assert.deepStrictEqual(body.match(/UPDATE [a-z_.]+ SET [a-z_]+/gi),
    ['UPDATE public.exercises SET aliases', 'UPDATE public.exercises SET instructions']);
  // Each existing-row change is proven to touch only the columns it is allowed to change.
  assert.match(SQL, /the change to % touched another column/);
  assert.match(SQL, /an existing exercise row changed/);
});

test('the preflight pins the live 177-row state: count, Bodyweight count, id md5 and every full row', () => {
  assert.strictEqual(LIVE.length, 177);
  assert.strictEqual(G.md5Ids(LIVE.map((e) => e.id)), G.BEFORE.md5);
  assert.strictEqual(LIVE.filter((e) => e.equipment === 'Bodyweight').length, G.BEFORE.bodyweight);
  assert.match(SQL, /k_before +CONSTANT int +:= 177;/);
  assert.match(SQL, /k_after +CONSTANT int +:= 187;/);
  assert.match(SQL, /k_bw_after +CONSTANT int +:= 64;/);
  assert.ok(SQL.includes("k_md5_after  CONSTANT text := '" + G.md5Ids(EXERCISE_CATALOG.map((e) => e.id)) + "'"));
  assert.ok(SQL.includes("k_fp_before  CONSTANT text := '" + G.BEFORE.fullFp + "'"));
  assert.match(SQL, /IF v_fp IS DISTINCT FROM k_fp_before THEN\s+RAISE EXCEPTION/);
  // Production read 2026-12-10: the 177 rows, 59 Bodyweight, latest version 20261205231336.
  assert.strictEqual(G.BEFORE.total, 177);
});

test('ten rows, unique ids and names, lowercase aliases, no live collision, no token repeated', () => {
  assert.strictEqual(R.ROWS.length, 10);
  assert.strictEqual(new Set(R.ROWS.map((r) => r.id)).size, 10);
  assert.strictEqual(new Set(R.ROWS.map((r) => r.name)).size, 10);
  const live = new Map();
  LIVE.forEach((e) => [e.name].concat(e.aliases || []).forEach((t) => live.set(norm(t), e.id)));
  const mine = R.ROWS.flatMap((r) => [r.name].concat(r.aliases)).map(norm);
  assert.strictEqual(new Set(mine).size, mine.length, 'a proposed token repeats');
  assert.deepStrictEqual(mine.filter((t) => live.has(t)), [], 'no new token exists in the live catalog');
  // The dropped alias is owned by no new row and by no other live row.
  const drop = R.ALIAS_DROPS[0];
  assert.ok(!mine.includes(norm(drop.alias)));
  assert.deepStrictEqual(LIVE.filter((e) => (e.aliases || []).map(norm).includes(norm(drop.alias))).map((e) => e.id), [drop.id]);
  R.ROWS.forEach((r) => r.aliases.forEach((a) => assert.strictEqual(a, a.toLowerCase(), r.name)));
});

test('the alias drop: exactly "step up" leaves Dumbbell Step-Up; every other field stays', () => {
  const live = byId(LIVE, R.ALIAS_DROPS[0].id);
  const now = byId(EXERCISE_CATALOG, R.ALIAS_DROPS[0].id);
  assert.strictEqual(live.name, 'Dumbbell Step-Up');
  assert.deepStrictEqual(live.aliases, ['db step up', 'step up']);
  assert.deepStrictEqual(now.aliases, ['db step up']);
  assert.deepStrictEqual(Object.assign({}, now, { aliases: null }), Object.assign({}, live, { aliases: null }));
});

test('resolver before and after: the bare "step up" becomes ambiguous (ask, never guess); new names resolve', () => {
  const before = EX.createExerciseIndex(LIVE);
  const after = EX.createExerciseIndex(EXERCISE_CATALOG);
  const name = (idx, q) => idx.resolve(q).canonicalName || null;
  assert.strictEqual(name(before, 'step up'), 'Dumbbell Step-Up');
  const amb = after.resolve('step up');
  assert.strictEqual(amb.canonicalExerciseId, null, 'no silent guess between a weighted and an unweighted step-up');
  assert.ok(amb.candidates.length >= 2);
  const cases = {
    'db step up': ['Dumbbell Step-Up', 'Dumbbell Step-Up'],
    'dumbbell step up': ['Dumbbell Step-Up', 'Dumbbell Step-Up'],
    'bodyweight step up': [null, 'Bodyweight Step-Up'],
    'suitcase carry': [null, 'Suitcase Carry'],
    'farmer carry': ['Farmer Carry', 'Farmer Carry'],
    'standing band hip adduction': [null, 'Standing Band Hip Adduction'],
    'bent knee calf raise': [null, 'Standing Bent-Knee Calf Raise'],
    'band face pull': [null, 'Band Face Pull'],
    'face pull': ['Face Pull', 'Face Pull'],
    'band glute kickback': [null, 'Band Glute Kickback'],
    'donkey kick': [null, 'Bodyweight Donkey Kick'],
    'side lying hip abduction': [null, 'Side-Lying Hip Abduction'],
    'floor dumbbell fly': [null, 'Floor Dumbbell Fly'],
    'dumbbell fly': ['Dumbbell Fly', 'Dumbbell Fly'],
    'bodyweight good morning': [null, 'Bodyweight Good Morning'],
    'good morning': ['Good Morning', 'Good Morning'],
    'band chest press': ['Band Chest Press', 'Band Chest Press']
  };
  Object.entries(cases).forEach(([q, [b, a]]) => {
    assert.strictEqual(name(before, q), b, 'before: ' + q);
    assert.strictEqual(name(after, q), a, 'after: ' + q);
  });
});

test('classification: tags describe resistance; every row is strength and follows the catalog rules', () => {
  R.ROWS.forEach((r) => {
    assert.strictEqual(r.equipment === 'Bodyweight', r.is_bodyweight, r.name);
    assert.ok(['Dumbbell', 'Band', 'Bodyweight'].includes(r.equipment), r.name);
    assert.ok(EX.MOVEMENT_PATTERNS.includes(r.movement_pattern), r.name);
    assert.strictEqual(r.is_active, true);
    assert.strictEqual(r.is_assisted, false, r.name);
    assert.ok(r.instructions.length > 60 && r.tips.length > 60, r.name);
    assert.strictEqual(EX.getTrainingIntent(r), 'strength', r.name);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(r.instructions + r.tips), 'no emoji in product text');
  });
  const v = EX.validateExerciseCatalog(EXERCISE_CATALOG);
  assert.strictEqual(v.ok, true);
  assert.deepStrictEqual(v.warnings.filter((w) => R.ROWS.some((r) => r.id === w.id)), []);
});

test('equipment-free: four join (47 in all); Bodyweight Step-Up needs a step and is an exclusion', () => {
  const bw = R.ROWS.filter((r) => r.equipment === 'Bodyweight').map((r) => r.id).sort();
  assert.deepStrictEqual(R.EQUIPMENT_FREE_IDS.concat(R.BODYWEIGHT_NOT_FREE_IDS).sort(), bw);
  assert.deepStrictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.slice(-4), R.EQUIPMENT_FREE_IDS);
  assert.strictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.length, 47);
  R.EQUIPMENT_FREE_IDS.forEach((id) => assert.ok(EF.isEquipmentFreeExercise(byId(EXERCISE_CATALOG, id))));
  R.ROWS.filter((r) => !R.EQUIPMENT_FREE_IDS.includes(r.id))
    .forEach((r) => assert.strictEqual(EF.isEquipmentFreeExercise(byId(EXERCISE_CATALOG, r.id)), false, r.name));
});

test('engine requirements: each row is equipment-free or has a requirement; Step-Up needs a step', () => {
  R.ROWS.forEach((r) => {
    const free = R.EQUIPMENT_FREE_IDS.includes(r.id);
    assert.strictEqual(!!PV.REQUIREMENTS[r.id], !free, r.name);
    assert.strictEqual(PV.canPerform(r.id, []), free, r.name + ' with nothing owned');
  });
  const can = (name, items) => PV.canPerform(R.ROWS.find((r) => r.name === name).id, PV.normalizeInventory(items));
  assert.strictEqual(can('Bodyweight Step-Up', ['step']), true);
  assert.strictEqual(can('Bodyweight Step-Up', ['dumbbells']), false);
  assert.strictEqual(can('Suitcase Carry', ['dumbbells']), true);
  assert.strictEqual(can('Floor Dumbbell Fly', ['dumbbells']), true);
  assert.strictEqual(can('Floor Dumbbell Fly', ['resistance_bands']), false);
  ['Band Face Pull', 'Band Glute Kickback', 'Standing Band Hip Adduction'].forEach((n) => {
    assert.strictEqual(can(n, ['resistance_bands']), false, n + ' needs the door anchor');
    assert.strictEqual(can(n, ['resistance_bands', 'door_anchor']), true, n);
  });
});

test('suitability: trainer decisions hold (carry, hinge drill, calf bent-knee, step-up)', () => {
  const g = (n) => EXERCISE_CATALOG.find((e) => e.name === n);
  const cls = (a, b) => EX.classifySuitability(g(a), g(b)).class;
  // Suitcase vs Farmer: related, never Best, symmetric.
  assert.strictEqual(cls('Farmer Carry', 'Suitcase Carry'), 'related');
  assert.strictEqual(cls('Suitcase Carry', 'Farmer Carry'), 'related');
  // A hinge drill is never a Best replacement for a loaded hinge, floor pull or single-leg hinge (either way).
  ['Romanian Deadlift', 'Dumbbell Romanian Deadlift', 'Conventional Deadlift', 'Single-Leg Romanian Deadlift', 'Kettlebell Swing']
    .forEach((n) => {
      assert.ok(['related', 'not_replacement'].includes(cls('Bodyweight Good Morning', n)), n);
      assert.ok(['related', 'not_replacement'].includes(cls(n, 'Bodyweight Good Morning')), n);
    });
  // The standing bent-knee raise is never a Best swap for any other calf raise.
  EXERCISE_CATALOG.filter((e) => /calf raise/i.test(e.name) && e.name !== 'Standing Bent-Knee Calf Raise')
    .forEach((e) => assert.ok(['related', 'not_replacement'].includes(cls('Standing Bent-Knee Calf Raise', e.name)), e.name));
  // Weighted and unweighted step-ups are the same movement.
  assert.ok(['direct', 'close'].includes(cls('Bodyweight Step-Up', 'Dumbbell Step-Up')));
  // Box Jump is a power exercise: it is never a step-up replacement (symmetric rule; owner decision pending).
  assert.strictEqual(cls('Box Jump', 'Bodyweight Step-Up'), 'not_replacement');
  assert.strictEqual(cls('Bodyweight Step-Up', 'Box Jump'), 'not_replacement');
});

test('Band Chest Press text: only instructions and tips change, both approved setups, with safety notes', () => {
  const t = R.TEXT_UPDATES[0];
  // The fixture catalog carries no text columns: the SQL is where the before and after text are pinned.
  assert.strictEqual(byId(LIVE, t.id).name, 'Band Chest Press');
  assert.notStrictEqual(t.instructions, t.beforeInstructions);
  const q = (x) => "'" + x.replace(/'/g, "''") + "'";
  [t.beforeInstructions, t.beforeTips, t.instructions, t.tips].forEach((x) => { assert.ok(SQL.includes(q(x))); assert.ok(REC.includes(q(x))); });
  assert.match(SQL, /UPDATE public\.exercises SET instructions = k_t0_i_after, tips = k_t0_t_after/);
  const text = (t.instructions + ' ' + t.tips).toLowerCase();
  assert.match(text, /anchor/, 'anchored setup');
  assert.match(text, /(upper back|behind (your|the) back|across (your|the) back)/, 'wrapped-behind-the-back setup');
  assert.match(text, /(secure|check|inspect|tug|pull test)/, 'safety check before pressing');
  assert.match(text, /(snap|release|let go|control)/, 'safe release / control note');
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(text));
});

test('recovery: generated from the same rows, deletes only the ten, restores alias and text, checks every id column', () => {
  assert.strictEqual(REC, G.buildRecovery());
  R.ROWS.forEach((r) => assert.ok(REC.includes(r.id), r.name));
  assert.strictEqual((REC.match(/DELETE FROM/g) || []).length, 1);
  assert.match(REC, /DELETE FROM public\.exercises WHERE id = ANY \(k_ids\);/);
  assert.deepStrictEqual((REC.replace(/^--.*$/gm, '').match(/UPDATE [a-z_.]+ SET [a-z_]+/gi)),
    ['UPDATE public.exercises SET aliases', 'UPDATE public.exercises SET instructions']);
  G.REF_COLUMNS.forEach(([t, c]) => assert.ok(REC.includes(t + '.' + c), t + '.' + c));
  G.REF_JSON.forEach(([t, c]) => assert.ok(REC.includes(t + '.' + c), t + '.' + c));
  assert.match(REC, /to_regclass\('public\.program_routine_variants'\)/);
  assert.match(REC, /the additions are in use/);
});
