/* Roadmap 4.3.9H catalog release 2 — the seven additions and the one alias move
 * (applied 2026-12-05 as version 20261205231336). Proves the reviewed rows, the migration and its
 * recovery, the fixture, the equipment-free list and the engine all agree, that
 * the rows follow the catalog's classification rules, and how exercise
 * resolution behaves before and after the alias move. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const crypto = require('node:crypto');
const R = require('./benchmarks/home-catalog-additions-2.js');
const G = require('./benchmarks/build-home-catalog-migration-2.js');
const EF = require('./exercise-filters.js');
const EX = require('./exercise-core.js');
const PV = require('./program-variants.js');
// Release 3 is a draft (not applied): release 2's state is the live 177 rows, without it.
const EXERCISE_CATALOG = require('./benchmarks/home-catalog-additions-3.js').withoutRelease3(require('./benchmarks/exercise-fixtures.js').EXERCISE_CATALOG);

const SQL = fs.readFileSync(G.FILE, 'utf8');
const REC = fs.readFileSync(G.RECOVERY_FILE, 'utf8');
const LIVE = R.withoutRelease2(EXERCISE_CATALOG);
const norm = (x) => EX.normalizeExerciseName(x);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// The reviewed fingerprints of the two files (docs/adaptive-programs-catalog-release-2.md).
// The migration was applied to production 2026-12-05 (owner-approved) as version
// 20261205231336; supabase_migrations.schema_migrations records this exact text (its
// sha256 was checked after applying and equals MIGRATION_SHA256). The header line still
// reads "PENDING — not applied" because that is the applied text; changing a byte would
// break the match with production. The recovery script stays unapplied in pending/.
const MIGRATION_SHA256 = '15a31caaced5d5fc9671526a96de76b8bb860b04b520c7919e495b218fe12c42';
const RECOVERY_SHA256 = '1921453292d83c1a56cc314bb415d131d5307b396833fbe94c19f41f63befe72';

test('both files are exactly what the generator builds, and match the reviewed fingerprints', () => {
  assert.strictEqual(SQL, G.build());
  assert.strictEqual(REC, G.buildRecovery());
  assert.strictEqual(sha(SQL), MIGRATION_SHA256);
  assert.strictEqual(sha(REC), RECOVERY_SHA256);
  assert.ok(G.FILE.endsWith('supabase/migrations/20261205231336_phase_439h_home_catalog_additions_2.sql'));
  assert.ok(G.RECOVERY_FILE.endsWith('supabase/pending/phase_439h_home_catalog_additions_2_recovery.sql'));
  // Applied: the migration sits in supabase/migrations under its version; only the
  // (unapplied) recovery stays in pending/.
  assert.deepStrictEqual(fs.readdirSync('supabase/migrations').filter((f) => /additions_2/.test(f)),
    ['20261205231336_phase_439h_home_catalog_additions_2.sql']);
  assert.deepStrictEqual(fs.readdirSync('supabase/pending').filter((f) => /additions_2/.test(f)),
    ['phase_439h_home_catalog_additions_2_recovery.sql']);
});

test('the migration inserts the seven and updates only the one alias list; no delete, DDL or other table', () => {
  const body = SQL.replace(/^--.*$/gm, '').replace(/CREATE TEMP TABLE _h4_\w+ ON COMMIT DROP AS/g, '');
  assert.strictEqual((SQL.match(/CREATE TEMP TABLE/g) || []).length, 2);
  assert.doesNotMatch(body, /\b(DELETE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|CREATE (POLICY|TABLE public|INDEX|FUNCTION))\b/i);
  assert.deepStrictEqual(body.match(/INSERT INTO [a-z_.]+/gi), ['INSERT INTO public.exercises']);
  assert.deepStrictEqual(body.match(/UPDATE [a-z_.]+ SET [a-z_]+/gi), ['UPDATE public.exercises SET aliases']);
  assert.match(body, /UPDATE public\.exercises SET aliases = k_from_after\s+WHERE id = k_from_id AND aliases = k_from_before;/);
});

test('the preflight pins the live 170-row state: count, Bodyweight count, id md5 and every full row', () => {
  assert.strictEqual(LIVE.length, 170);
  assert.strictEqual(G.md5Ids(LIVE.map((e) => e.id)), G.BEFORE.md5);
  assert.strictEqual(LIVE.filter((e) => e.equipment === 'Bodyweight').length, G.BEFORE.bodyweight);
  assert.match(SQL, /k_before +CONSTANT int +:= 170;/);
  assert.match(SQL, /k_after +CONSTANT int +:= 177;/);
  assert.match(SQL, /k_bw_after +CONSTANT int +:= 59;/);
  assert.ok(SQL.includes("k_md5_after  CONSTANT text := '" + G.md5Ids(EXERCISE_CATALOG.map((e) => e.id)) + "'"));
  assert.ok(SQL.includes("k_fp_before  CONSTANT text := '" + G.BEFORE.fullFp + "'"));
  // FRESH aborts on any change to any existing row since the reviewed read.
  assert.match(SQL, /IF v_fp IS DISTINCT FROM k_fp_before THEN\s+RAISE EXCEPTION/);
});

test('seven rows, unique ids and names, lowercase aliases, no collision except the one moved alias', () => {
  assert.strictEqual(R.ROWS.length, 7);
  assert.strictEqual(new Set(R.ROWS.map((r) => r.id)).size, 7);
  assert.strictEqual(new Set(R.ROWS.map((r) => r.name)).size, 7);
  const live = new Map();
  LIVE.forEach((e) => [e.name].concat(e.aliases || []).forEach((t) => live.set(norm(t), e.id)));
  const mine = R.ROWS.flatMap((r) => [r.name].concat(r.aliases)).map(norm);
  assert.strictEqual(new Set(mine).size, mine.length, 'a proposed token repeats');
  const clashes = mine.filter((t) => live.has(t));
  assert.deepStrictEqual(clashes, [norm(R.ALIAS_MOVE.alias)], 'only the moved alias exists today');
  assert.strictEqual(live.get(norm(R.ALIAS_MOVE.alias)), R.ALIAS_MOVE.fromId);
  R.ROWS.forEach((r) => r.aliases.forEach((a) => assert.strictEqual(a, a.toLowerCase(), r.name)));
});

test('the alias move: exactly one alias leaves Dumbbell Row; its id, name and every other field stay', () => {
  const live = LIVE.find((e) => e.id === R.ALIAS_MOVE.fromId);
  const now = EXERCISE_CATALOG.find((e) => e.id === R.ALIAS_MOVE.fromId);
  assert.deepStrictEqual(live.aliases, R.ALIAS_MOVE.fromBefore);
  assert.deepStrictEqual(now.aliases, R.ALIAS_MOVE.fromAfter);
  assert.deepStrictEqual(Object.assign({}, now, { aliases: null }), Object.assign({}, live, { aliases: null }));
  assert.ok(R.ROWS.find((r) => r.id === R.ALIAS_MOVE.toId).aliases.includes(R.ALIAS_MOVE.alias));
  // The migration proves it in SQL too: the rest of the row is unchanged.
  assert.match(SQL, /the alias move changed another column/);
});

test('resolver before and after: the moved alias now names the two-arm row; Dumbbell Row stays reachable', () => {
  const before = EX.createExerciseIndex(LIVE);
  const after = EX.createExerciseIndex(EXERCISE_CATALOG);
  const name = (idx, q) => { const r = idx.resolve(q); return r.canonicalExerciseId ? EXERCISE_CATALOG.find((e) => e.id === r.canonicalExerciseId).name : null; };
  const cases = {
    'bent over dumbbell row': ['Dumbbell Row', 'Dumbbell Bent-Over Row'],
    'dumbbell bent over row': ['Dumbbell Row', 'Dumbbell Bent-Over Row'],
    'dumbbell bent-over row': ['Dumbbell Row', 'Dumbbell Bent-Over Row'],
    'two arm dumbbell row': [null, 'Dumbbell Bent-Over Row'],
    'db row': ['Dumbbell Row', 'Dumbbell Row'],
    'one arm dumbbell row': ['Dumbbell Row', 'Dumbbell Row'],
    'single arm dumbbell row': ['Dumbbell Row', 'Dumbbell Row'],
    'dumbbell row': ['Dumbbell Row', 'Dumbbell Row'],
    'bent over row': ['Barbell Row', 'Barbell Row'],
    'barbell bent over row': ['Barbell Row', 'Barbell Row'],
    'chin up': ['Chin-Up', 'Chin-Up'],
    'assisted chin up': ['Chin-Up', 'Band-Assisted Chin-Up'],
    'negative chin up': [null, 'Negative Chin-Up'],
    'close grip push up': [null, 'Close-Grip Push-Up'],
    'hamstring walkout': [null, 'Hamstring Walkout'],
    'dumbbell hip thrust': [null, 'Dumbbell Hip Thrust'],
    'floor pullover': [null, 'Floor Dumbbell Pullover'],
    'assisted pull up': ['Assisted Pull-Up', 'Assisted Pull-Up']
  };
  Object.entries(cases).forEach(([q, [b, a]]) => {
    assert.strictEqual(name(before, q), b, 'before: ' + q);
    assert.strictEqual(name(after, q), a, 'after: ' + q);
  });
});

test('ids, history, saved workouts and progression are keyed by id: no stored reference uses alias text', () => {
  // Release 1 established the full list of columns that store an exercises.id;
  // release 2 checks the same list before any recovery.
  assert.strictEqual(G.REF_COLUMNS.length + G.REF_JSON.length, 8);
  // The picker saves the canonical name and id, never the alias it matched (exercise-core).
  const after = EX.createExerciseIndex(EXERCISE_CATALOG);
  const r = after.resolve('bent over dumbbell row');
  assert.strictEqual(r.canonicalName, 'Dumbbell Bent-Over Row');
  // Dumbbell Row keeps its id, so every logged set, PR, favorite and saved
  // workout that points at it is unchanged.
  assert.ok(EXERCISE_CATALOG.some((e) => e.id === R.ALIAS_MOVE.fromId && e.name === 'Dumbbell Row'));
});

test('classification: tags describe resistance; the assisted chin-up is classified like Assisted Pull-Up', () => {
  R.ROWS.forEach((r) => {
    assert.strictEqual(r.equipment === 'Bodyweight', r.is_bodyweight, r.name);
    assert.ok(['Dumbbell', 'Band', 'Bodyweight'].includes(r.equipment), r.name);
    assert.ok(EX.MOVEMENT_PATTERNS.includes(r.movement_pattern), r.name);
    assert.strictEqual(r.is_active, true);
    assert.strictEqual(r.is_assisted, false, r.name + ': band assistance is not a logged counterweight');
    assert.ok(r.instructions.length > 60 && r.tips.length > 60, r.name);
    assert.strictEqual(EX.getTrainingIntent(r), 'strength', r.name);
  });
  const v = EX.validateExerciseCatalog(EXERCISE_CATALOG);
  assert.strictEqual(v.ok, true);
  assert.deepStrictEqual(v.warnings.filter((w) => R.ROWS.some((r) => r.id === w.id)), []);
});

test('equipment-free: Hamstring Walkout and Close-Grip Push-Up join (43 at release 2); Negative Chin-Up is an exclusion', () => {
  const bw = R.ROWS.filter((r) => r.equipment === 'Bodyweight').map((r) => r.id).sort();
  assert.deepStrictEqual(R.EQUIPMENT_FREE_IDS.concat(R.BODYWEIGHT_NOT_FREE_IDS).sort(), bw);
  // Release 3 (draft) appends four more after these two: the list is 47 with it, 43 without.
  const at = EF.EQUIPMENT_FREE_EXERCISE_IDS.indexOf(R.EQUIPMENT_FREE_IDS[0]);
  assert.deepStrictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.slice(at, at + 2), R.EQUIPMENT_FREE_IDS);
  assert.strictEqual(at + 2, 43);
  R.EQUIPMENT_FREE_IDS.forEach((id) => assert.ok(EF.isEquipmentFreeExercise(EXERCISE_CATALOG.find((e) => e.id === id))));
  R.ROWS.filter((r) => !R.EQUIPMENT_FREE_IDS.includes(r.id))
    .forEach((r) => assert.strictEqual(EF.isEquipmentFreeExercise(EXERCISE_CATALOG.find((e) => e.id === r.id)), false, r.name));
});

test('engine requirements: a loop band (not any band) for the assisted chin-up; a bar and a step for negatives', () => {
  R.ROWS.forEach((r) => {
    const free = R.EQUIPMENT_FREE_IDS.includes(r.id);
    assert.strictEqual(!!PV.REQUIREMENTS[r.id], !free, r.name);
    assert.strictEqual(PV.canPerform(r.id, []), free, r.name + ' with nothing owned');
  });
  const can = (id, items) => PV.canPerform(id, PV.normalizeInventory(items));
  assert.strictEqual(can(R.ID.BAND_ASSISTED_CHIN_UP, ['pull_up_bar', 'resistance_bands', 'door_anchor']), false);
  assert.strictEqual(can(R.ID.BAND_ASSISTED_CHIN_UP, ['pull_up_bar', 'loop_band']), true);
  assert.strictEqual(can(R.ID.BAND_ASSISTED_CHIN_UP, ['loop_band']), false);
  // Corrected 2026-12-17: the instructions start from a box or stair, so a bar alone is not enough.
  assert.strictEqual(can(R.ID.NEGATIVE_CHIN_UP, ['pull_up_bar']), false);
  assert.strictEqual(can(R.ID.NEGATIVE_CHIN_UP, ['pull_up_bar', 'step']), true);
  assert.strictEqual(can(R.ID.DUMBBELL_HIP_THRUST, ['dumbbells']), false, 'the thrust needs a bench');
  assert.strictEqual(can(R.ID.DUMBBELL_HIP_THRUST, ['dumbbells', 'adjustable_bench']), true);
  assert.strictEqual(can(R.ID.FLOOR_DUMBBELL_PULLOVER, ['dumbbells']), true);
  assert.strictEqual(can(R.ID.DUMBBELL_BENT_OVER_ROW, ['dumbbells']), true);
});

test('negative chin-ups need a demonstrated ability: never chosen automatically without it', () => {
  const gate = PV.ABILITY_REQUIREMENTS[R.ID.NEGATIVE_CHIN_UP];
  assert.ok(gate && gate.ability && /top/.test(gate.note) && /platform|box|stair/.test(gate.note));
  const row = (id, name) => ({ name, exercise_id: id, sets: 3, reps_low: 3, reps_high: 6, rest_sec: 120, notes: '' });
  const chin = '9daedcaa-e007-488f-8a4d-17957361b10e';
  const slots = { [chin]: { options: [row(R.ID.NEGATIVE_CHIN_UP, 'Negative Chin-Up')] } };
  const ex = [row('c06a8a91-151b-428d-9144-9e9730ca4652', 'Dumbbell Row'), Object.assign(row(chin, 'Chin-Up'), {
    beginner_option: Object.assign(row(R.ID.BAND_ASSISTED_CHIN_UP, 'Band-Assisted Chin-Up'), { written_needs_ability: true }) })];
  const base = { setup: 'home', inventory: ['dumbbells', 'pull_up_bar', 'step'], slots, experience: 'beginner', completedInProgram: 99, trainingDays: 3 };
  assert.ok(!PV.adapt({ exercises: ex }, base).exercises.some((e) => e.name === 'Negative Chin-Up'), 'no ability on record');
  const yes = PV.adapt({ exercises: ex }, Object.assign({}, base, { abilities: [gate.ability] }));
  assert.ok(yes.exercises.some((e) => e.name === 'Negative Chin-Up'), 'with the ability on record');
});

test('every addition has a curated family and resolves to itself by name and alias', () => {
  const want = {
    'Dumbbell Bent-Over Row': 'row', 'Floor Dumbbell Pullover': 'pullover', 'Dumbbell Hip Thrust': 'hip-thrust',
    'Hamstring Walkout': 'leg-curl', 'Band-Assisted Chin-Up': 'pull-up', 'Negative Chin-Up': 'pull-up',
    'Close-Grip Push-Up': 'push-up'
  };
  const idx = EX.createExerciseIndex(EXERCISE_CATALOG);
  R.ROWS.forEach((r) => {
    assert.strictEqual(EX.getExerciseFamily(r), want[r.name], r.name);
    EXERCISE_CATALOG.filter((e) => EX.getExerciseFamily(e) === want[r.name])
      .forEach((e) => assert.strictEqual(e.movement_pattern, r.movement_pattern, r.name + ' vs ' + e.name));
    assert.strictEqual(idx.resolve(r.name).canonicalExerciseId, r.id, r.name);
    r.aliases.forEach((a) => assert.strictEqual(idx.resolve(a).canonicalExerciseId, r.id, r.name + ' via "' + a + '"'));
  });
});

test('suitability: walkout is close to a leg curl (hip-extension difference), never direct', () => {
  const by = (n) => EXERCISE_CATALOG.find((e) => e.name === n);
  const c = (a, b) => EX.classifySuitability(by(a), by(b));
  assert.strictEqual(c('Leg Curl', 'Hamstring Walkout').class, 'close');
  assert.ok(c('Slider Leg Curl', 'Hamstring Walkout').differences.includes('emphasis'));
  assert.strictEqual(c('Close-Grip Bench Press', 'Close-Grip Push-Up').class, 'close');
  assert.strictEqual(c('Close-Grip Push-Up', 'Knee Push-Up').class, 'close', 'the beginner regression');
  assert.strictEqual(c('Chin-Up', 'Band-Assisted Chin-Up').class, 'close');
  assert.strictEqual(c('Chin-Up', 'Negative Chin-Up').class, 'close');
  // Proposal §3.1 intended direct (same bent-over row, dumbbells); the earlier 'close' came only from the
  // word "Bent" in one name. The QA-02 model records the position for every row (roadmap §10.16c).
  assert.strictEqual(c('Barbell Row', 'Dumbbell Bent-Over Row').class, 'direct');
  assert.strictEqual(c('Straight-Arm Pulldown', 'Floor Dumbbell Pullover').class, 'close');
  assert.ok(c('Dumbbell Pullover', 'Floor Dumbbell Pullover').differences.includes('range_of_motion'));
  assert.strictEqual(c('Hip Thrust', 'Dumbbell Hip Thrust').class, 'close');
});

test('recovery: generated from the same rows, deletes only the seven, restores the alias, checks every id column', () => {
  const body = REC.replace(/^--.*$/gm, '');
  assert.deepStrictEqual(body.match(/\b(DELETE FROM|INSERT INTO|UPDATE) [a-z_.]+/gi), ['DELETE FROM public.exercises', 'UPDATE public.exercises']);
  assert.doesNotMatch(body, /\b(ALTER|DROP|TRUNCATE|GRANT|REVOKE|COMMIT|ROLLBACK)\b/i);
  assert.match(body, /DELETE FROM public\.exercises WHERE id = ANY \(k_ids\);/);
  assert.match(body, /UPDATE public\.exercises SET aliases = k_from_before WHERE id = k_from_id AND aliases = k_from_after;/);
  R.ROWS.forEach((r) => assert.ok(REC.includes("'" + r.id + "'"), r.name));
  ['workout_exercises.exercise_id', 'personal_records.exercise_id', 'user_exercise_favorites.exercise_id',
    'user_exercise_progressions.from_exercise_id', 'user_exercise_progressions.to_exercise_id',
    'workout_templates.exercises', 'program_workouts.exercises', 'program_routines.length_plan']
    .forEach((c) => assert.ok(body.includes("'" + c + "'"), c + ' is checked'));
});
