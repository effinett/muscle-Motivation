/* Adaptive goal Programs engine (roadmap 4.3.9H, phase 2).
 * Locks: equipment ownership and the four test configurations (D1), the
 * fail-closed requirement table (R5), the equipment-free setup (R7),
 * equipment-independent experience rules applied to home only (R13, D3),
 * restructuring (R6), and the weekly evaluation (D2) — including that it
 * reproduces the gym baseline table in docs/adaptive-programs-plan.md §5. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const PV = require('./program-variants.js');
const EF = require('./exercise-filters.js');
const W = require('./workout-duration.js');
const { EXERCISES: LIVE_CATALOG } = require('./benchmarks/program-variants-catalog.js');
const ADDITIONS = require('./benchmarks/home-catalog-additions.js');
// The live snapshot plus the 4.3.9H phase 3 rows (live in production since 2026-12-04).
const CATALOG = Object.assign({}, LIVE_CATALOG);
// Plus catalog release 2 (live since 2026-12-05) and release 3 (draft, not applied).
for (const r of ADDITIONS.ROWS.concat(require('./benchmarks/home-catalog-additions-2.js').ROWS,
  require('./benchmarks/home-catalog-additions-3.js').ROWS)) {
  CATALOG[r.id] = { id: r.id, name: r.name, equipment: r.equipment, primary: r.primary_muscle,
    secondary: r.secondary_muscles, pattern: r.movement_pattern, difficulty: r.difficulty };
}
const { SESSIONS, PLANS } = require('./benchmarks/muscle-gain-duration-fixtures.js');
const BASE = JSON.parse(fs.readFileSync(require('./benchmarks/muscle-gain-baseline.js').FILE, 'utf8'));

const byName = {};
for (const e of Object.values(CATALOG)) byName[e.name] = e.id;
const id = (name) => { assert.ok(byName[name], 'catalog has ' + name); return byName[name]; };
const row = (name, sets, lo, hi, rest) => ({ name, exercise_id: id(name), sets, reps_low: lo || 8, reps_high: hi || 12, rest_sec: rest || 90, notes: '' });
const CONFIG = Object.fromEntries(PV.TEST_CONFIGURATIONS.map((c) => [c.id, c.items]));

// ── Equipment ownership (D1, R12) ──────────────────────────────────────────

test('inventory: implied items are added, unknown items ignored, full_gym means everything', () => {
  assert.deepStrictEqual(PV.normalizeInventory(['adjustable_bench']).items, ['adjustable_bench', 'flat_bench']);
  assert.deepStrictEqual(PV.normalizeInventory(['dumbbells', 'treadmill?', 'hacked']).items, ['dumbbells']);
  assert.strictEqual(PV.normalizeInventory('full_gym').fullGym, true);
  assert.strictEqual(PV.normalizeInventory(null).items.length, 0);
});

test('reference kit: only dumbbells are required; the kit and extras are optional', () => {
  assert.deepStrictEqual(PV.REFERENCE_KIT.required, ['dumbbells']);
  assert.strictEqual(PV.hasHomeMinimum(['dumbbells']), true);
  assert.strictEqual(PV.hasHomeMinimum(['adjustable_bench', 'resistance_bands', 'pull_up_bar']), false);
  for (const i of [...PV.REFERENCE_KIT.required, ...PV.REFERENCE_KIT.included, ...PV.REFERENCE_KIT.extras]) {
    assert.ok(PV.ITEMS.includes(i), i);
  }
});

test('the four test configurations nest A ⊂ B ⊂ C ⊂ D, C is the reference kit, D adds the extras', () => {
  const [A, B, C, D] = PV.TEST_CONFIGURATIONS.map((c) => c.items);
  const sub = (x, y) => x.every((i) => y.includes(i));
  assert.ok(sub(A, B) && sub(B, C) && sub(C, D));
  assert.deepStrictEqual(A, ['dumbbells']);
  assert.deepStrictEqual([...C].sort(), [...PV.REFERENCE_KIT.required, ...PV.REFERENCE_KIT.included].sort());
  assert.deepStrictEqual(D.filter((i) => !C.includes(i)).sort(), [...PV.REFERENCE_KIT.extras].sort());
});

// ── Per-exercise requirements (R5) ─────────────────────────────────────────

// Catalog release 4 (DRAFT, not applied) ships its requirement rows before its catalog rows. Only the
// reviewed draft rows may be absent from the catalog, exactly the reviewed entries, and only while absent.
const R4 = require('./benchmarks/home-catalog-additions-4.js');
const DRAFT_4 = Object.fromEntries(R4.ROWS.map((r) => [r.id, r]));
test('release 4 draft requirement rows are exactly the reviewed ones and not yet in the catalog', () => {
  R4.ROWS.forEach((r) => assert.ok(!CATALOG[r.id], r.name + ' is already in the catalog: drop the draft exception'));
  const inTable = Object.keys(PV.REQUIREMENTS).filter((k) => DRAFT_4[k]).sort();
  assert.deepStrictEqual(inTable, Object.keys(R4.REQUIREMENT_ADDITIONS).sort());
  inTable.forEach((k) => assert.deepStrictEqual(PV.REQUIREMENTS[k], R4.REQUIREMENT_ADDITIONS[k]));
});

test('requirement table: real catalog ids, known items, never duplicates the equipment-free allowlist', () => {
  const free = new Set(EF.EQUIPMENT_FREE_EXERCISE_IDS);
  for (const [exId, anyOf] of Object.entries(PV.REQUIREMENTS)) {
    const ex = CATALOG[exId] || DRAFT_4[exId];
    assert.ok(ex, 'unknown exercise ' + exId);
    assert.ok(!free.has(exId), ex.name + ' is equipment-free; it needs no requirement row');
    assert.ok(anyOf.length > 0);
    for (const allOf of anyOf) {
      assert.ok(allOf.length > 0, ex.name + ' has an empty requirement');
      for (const item of allOf) assert.ok(PV.ITEMS.includes(item), item);
    }
  }
});

test('canPerform fails closed and follows what the person owns', () => {
  assert.strictEqual(PV.canPerform(id('Inverted Row'), CONFIG.D), false, 'unreviewed → unavailable');
  assert.strictEqual(PV.canPerform(id('Barbell Back Squat'), CONFIG.D), false);
  assert.strictEqual(PV.canPerform(id('Barbell Back Squat'), 'full_gym'), true);
  assert.strictEqual(PV.canPerform(id('Push-Up'), []), true, 'equipment-free needs nothing');
  assert.strictEqual(PV.canPerform(id('Dumbbell Press'), CONFIG.A), false);
  assert.strictEqual(PV.canPerform(id('Dumbbell Press'), CONFIG.B), true);
  assert.strictEqual(PV.canPerform(id('Decline Push-Up'), CONFIG.A), false, 'feet need a bench or step');
  assert.strictEqual(PV.canPerform(id('Decline Push-Up'), CONFIG.B), true);
  assert.strictEqual(PV.canPerform(id('Bulgarian Split Squat'), ['dumbbells', 'step']), true);
  assert.strictEqual(PV.canPerform(id('Chin-Up'), CONFIG.C), false);
  assert.strictEqual(PV.canPerform(id('Chin-Up'), CONFIG.D), true);
  assert.strictEqual(PV.canPerform(id('Band Row'), ['resistance_bands']), false, 'needs the door anchor');
  assert.strictEqual(PV.canPerform(id('Band Triceps Extension'), ['resistance_bands']), false, 'a high-anchored pushdown');
  assert.strictEqual(PV.canPerform(id('Band Triceps Extension'), ['resistance_bands', 'door_anchor']), true);
});

test('bodyweight setup is genuinely equipment-free, whatever the person owns (R7)', () => {
  for (const exId of Object.keys(PV.REQUIREMENTS)) {
    assert.strictEqual(PV.allowedInSetup(exId, 'bodyweight', 'full_gym'), false, (CATALOG[exId] || DRAFT_4[exId]).name);
  }
  for (const exId of EF.EQUIPMENT_FREE_EXERCISE_IDS) {
    assert.strictEqual(PV.allowedInSetup(exId, 'bodyweight', []), true);
  }
  assert.strictEqual(PV.allowedInSetup(id('Inverted Row'), 'bodyweight', CONFIG.D), false);
});

// ── Experience rules (R2, R13, D3) ─────────────────────────────────────────

const session = () => [
  Object.assign(row('Bulgarian Split Squat', 4, 8, 12, 120), { beginner_option: row('Goblet Squat', 3, 10, 15, 90) }),
  row('Dumbbell Press', 4, 6, 12, 120),
  row('Bicep Curl', 3, 10, 15, 60),
  row('Plank', 2, 30, 60, 60)
];
const plan = { essential: [id('Bulgarian Split Squat'), id('Dumbbell Press')], minSets: { [id('Bulgarian Split Squat')]: 3, [id('Dumbbell Press')]: 3 } };

test('beginner: simpler option keeps the set count; ramp for the first 2 weeks of workouts; effort note', () => {
  const r = PV.applyExperience(session(), { experience: 'beginner', completedInProgram: 0, trainingDays: 3, plan });
  assert.deepStrictEqual(r.exercises.map((e) => [e.name, e.sets]), [
    ['Goblet Squat', 3], ['Dumbbell Press', 3], ['Bicep Curl', 2], ['Plank', 2]
  ]);
  assert.ok(r.exercises.every((e) => e.effort_note === 'Stop 2–3 reps short of failure.'));
  assert.ok(r.exercises.every((e) => !('beginner_option' in e)));
  assert.deepStrictEqual(r.changes.map((c) => c.type), ['beginner_option', 'ramp', 'ramp', 'ramp']);
});

test('beginner ramp ends after 2 × training-days completed workouts', () => {
  const r = PV.applyExperience(session(), { experience: 'beginner', completedInProgram: 6, trainingDays: 3, plan });
  assert.deepStrictEqual(r.exercises.map((e) => e.sets), [4, 4, 3, 2]);
  assert.deepStrictEqual(r.changes.map((c) => c.type), ['beginner_option']);
});

test('beginner ramp: an essential with no explicit minSets keeps the default floor of 3, by id or by name', () => {
  const ex = [row('Goblet Squat', 4), row('Dumbbell Row', 3), row('Bicep Curl', 3)];
  const byId = PV.applyExperience(ex, { experience: 'beginner', completedInProgram: 0, trainingDays: 3, plan: { essential: [id('Goblet Squat'), id('Dumbbell Row')] } });
  assert.deepStrictEqual(byId.exercises.map((e) => e.sets), [3, 3, 2]);
  const byName = PV.applyExperience(ex, { experience: 'beginner', completedInProgram: 0, trainingDays: 3, plan: { essential: ['Goblet Squat', 'Dumbbell Row'], minSets: { 'Goblet Squat': 2 } } });
  assert.deepStrictEqual(byName.exercises.map((e) => e.sets), [2, 3, 2]);
});

test('intermediate and advanced: no beginner option, no ramp, their own effort note', () => {
  for (const exp of ['intermediate', 'advanced']) {
    const r = PV.applyExperience(session(), { experience: exp, completedInProgram: 0, trainingDays: 3, plan });
    assert.deepStrictEqual(r.exercises.map((e) => [e.name, e.sets]), session().map((e) => [e.name, e.sets]));
    assert.strictEqual(r.changes.length, 0);
    assert.strictEqual(r.exercises[0].effort_note, PV.EXPERIENCE_RULES[exp].effort);
  }
});

test('unknown experience changes nothing and adds no note', () => {
  const r = PV.applyExperience(session(), { experience: 'elite', completedInProgram: 0, trainingDays: 3, plan });
  assert.deepStrictEqual(r.exercises, session());
});

test('experience rules never read equipment: gym, home and bodyweight sessions get the same rules', () => {
  const gym = [row('Barbell Back Squat', 4), row('Bench Press', 4), row('Lat Pulldown', 3)];
  const bodyweight = [row('Bodyweight Squat', 4), row('Push-Up', 4), row('Plank', 3)];
  for (const s of [gym, session(), bodyweight]) {
    const ctx = { experience: 'beginner', completedInProgram: 0, trainingDays: 4 };
    const a = PV.applyExperience(s, ctx);
    const b = PV.applyExperience(s, Object.assign({}, ctx, { inventory: 'full_gym', setup: 'gym' }));
    const c = PV.applyExperience(s, Object.assign({}, ctx, { inventory: [], setup: 'bodyweight' }));
    assert.deepStrictEqual(a, b);
    assert.deepStrictEqual(a, c);
    assert.deepStrictEqual(a.exercises.map((e) => e.sets), s.map((e) => (e.sets > 2 ? e.sets - 1 : e.sets)));
  }
});

test('pilot policy: experience rules apply to the home variant only (D3)', () => {
  assert.strictEqual(PV.experienceRulesApply('home'), true);
  assert.strictEqual(PV.experienceRulesApply('gym'), false);
  assert.strictEqual(PV.experienceRulesApply('bodyweight'), false);
  assert.strictEqual(PV.experienceRulesApply('gym', { experienceRulesSetups: ['home', 'gym'] }), true);
});

test('gym programming is unchanged: adapt on every locked gym session, as a beginner, changes nothing', () => {
  for (const cell of Object.values(BASE.cells)) {
    for (const s of cell.sessions) {
      const built = W.build(SESSIONS[s.key], PLANS[s.key], cell.length).exercises;
      const r = PV.adapt({ exercises: built }, { setup: 'gym', inventory: 'full_gym', experience: 'beginner', completedInProgram: 0, trainingDays: cell.days, plan: PLANS[s.key] });
      assert.deepStrictEqual(r.exercises, built, cell.days + 'x' + cell.length + ' ' + s.key);
      assert.strictEqual(r.changes.length, 0);
    }
  }
});

// ── Restructuring (R6) ─────────────────────────────────────────────────────

// A draft of how the home variant could restructure today's Upper A. Only to
// exercise the engine; the real home workouts are written in phase 4.
const UPPER_A_SLOTS = {
  [id('Bench Press')]: { options: [row('Dumbbell Press', 0, 6, 12, 120)], fallback: { type: 'option', exercise: row('Push-Up', 0, 8, 20, 90) } },
  [id('Barbell Row')]: { options: [row('Chest-Supported Dumbbell Row', 0, 8, 12, 90), row('Dumbbell Row', 0, 8, 12, 90)] },
  [id('Lat Pulldown')]: { options: [row('Chin-Up', 0, 5, 10, 120)], fallback: { type: 'move_sets', to: id('Barbell Row') } },
  [id('Face Pull')]: { options: [row('Band Pull-Apart', 0, 15, 20, 60), row('Rear Delt Fly', 0, 12, 20, 60)] },
  [id('Tricep Pushdown')]: { options: [row('Overhead Tricep Extension', 0, 10, 15, 60)] }
};

test('the same workout differs by what the person owns, and every result is possible (R12, R5)', () => {
  const built = W.build(SESSIONS.upper_a, PLANS.upper_a, 60).exercises;
  const out = {};
  for (const c of PV.TEST_CONFIGURATIONS) {
    // Equipment is the variable here; the chin-up ability is on record (since
    // 2026-12-06 ability gating applies to every level).
    const r = PV.adapt({ exercises: built }, { setup: 'home', inventory: c.items, slots: UPPER_A_SLOTS, experience: 'intermediate', lengthMin: 60, abilities: ['chin_up'] });
    out[c.id] = r.exercises.map((e) => e.name + ' ' + e.sets);
    const fails = PV.hardChecks({ setup: 'home', inventory: c.items, scheduleKeys: ['upper_a'], expectedKeys: ['upper_a'], sessions: [{ key: 'upper_a', exercises: r.exercises, fits: r.fits }] });
    assert.deepStrictEqual(fails, [], c.id);
    assert.deepStrictEqual(r.unresolved, [], c.id);
  }
  assert.deepStrictEqual(out.A, ['Push-Up 4', 'Dumbbell Row 5', 'Dumbbell Shoulder Press 3', 'Rear Delt Fly 3', 'Bicep Curl 3', 'Overhead Tricep Extension 3']);
  assert.deepStrictEqual(out.D, ['Dumbbell Press 4', 'Chest-Supported Dumbbell Row 4', 'Dumbbell Shoulder Press 3', 'Chin-Up 3', 'Band Pull-Apart 3', 'Bicep Curl 3', 'Overhead Tricep Extension 3']);
  assert.notDeepStrictEqual(out.A, out.B);
  assert.notDeepStrictEqual(out.C, out.D);
  // Without the ability on record, a bar alone does not give an intermediate chin-ups.
  const noAbility = PV.adapt({ exercises: built }, { setup: 'home', inventory: CONFIG.D, slots: UPPER_A_SLOTS, experience: 'intermediate', lengthMin: 60 });
  assert.ok(!noAbility.exercises.some((e) => e.name === 'Chin-Up'));
  assert.deepStrictEqual(noAbility.unresolved, []);
});

test('an equipment swap keeps the experience effort note, including a fallback option', () => {
  const built = [row('Bench Press', 4), row('Lat Pulldown', 3)];
  const slots = {
    [id('Bench Press')]: { options: [row('Dumbbell Press', 0)] },
    [id('Lat Pulldown')]: { options: [], fallback: { type: 'option', exercise: row('Chin-Up', 0, 5, 10) } }
  };
  const r = PV.adapt({ exercises: built }, { setup: 'home', inventory: CONFIG.D, slots, experience: 'intermediate', abilities: ['chin_up'] });
  assert.deepStrictEqual(r.exercises.map((e) => [e.name, e.effort_note]), [
    ['Dumbbell Press', 'Stop 1–2 reps short of failure.'], ['Chin-Up', 'Stop 1–2 reps short of failure.']
  ]);
});

test('a beginner option keeps its slot: equipment options and fallbacks still apply to it', () => {
  const built = [Object.assign(row('Pull-Up', 3, 5, 10), { beginner_option: row('Band Row', 0, 10, 15) }), row('Goblet Squat', 3)];
  const slots = { [id('Pull-Up')]: { options: [row('Dumbbell Row', 0, 8, 12)] } };
  const r = PV.adapt({ exercises: built }, { setup: 'home', inventory: CONFIG.A, slots, experience: 'beginner', completedInProgram: 99, trainingDays: 3 });
  assert.deepStrictEqual(r.exercises.map((e) => [e.name, e.sets]), [['Dumbbell Row', 3], ['Goblet Squat', 3]]);
  assert.deepStrictEqual(r.unresolved, []);
  assert.ok(r.exercises.every((e) => !('slot_id' in e)), 'internal slot_id never leaves adapt');
});

test('a swapped optional cardio block stays optional', () => {
  const walk = Object.assign(row('Incline Treadmill Walk', 1, 480, 900, 0), { tracking: 'time', optional: true });
  const slots = { [id('Incline Treadmill Walk')]: { options: [], fallback: { type: 'option', exercise: Object.assign(row('March in Place', 0, 480, 900, 0), { tracking: 'time' }) } } };
  const r = PV.adapt({ exercises: [row('Goblet Squat', 3), walk] }, { setup: 'home', inventory: CONFIG.A, slots, experience: 'intermediate' });
  assert.strictEqual(r.exercises[1].name, 'March in Place');
  assert.strictEqual(r.exercises[1].optional, true);
});

test('move_sets is capped at +2 sets per target and follows a target that was itself swapped', () => {
  const ex = [row('Bench Press', 4), row('Barbell Row', 3), row('Lat Pulldown', 3), row('Straight-Arm Pulldown', 3)];
  const slots = {
    [id('Barbell Row')]: { options: [row('Dumbbell Row', 0)] },
    [id('Lat Pulldown')]: { options: [], fallback: { type: 'move_sets', to: id('Barbell Row') } },
    [id('Straight-Arm Pulldown')]: { options: [], fallback: { type: 'move_sets', to: id('Barbell Row') } },
    [id('Bench Press')]: { options: [], fallback: { type: 'drop', reason: 'test: no press available' } }
  };
  const r = PV.adaptForEquipment(ex, { inventory: CONFIG.A, slots });
  assert.deepStrictEqual(r.exercises.map((e) => [e.name, e.sets]), [['Dumbbell Row', 5]]);
  assert.deepStrictEqual(r.changes.map((c) => c.type), ['swap', 'drop', 'move_sets', 'drop']);
  assert.strictEqual(r.changes[1].reason, 'test: no press available');
  assert.strictEqual(r.changes[3].reason, 'set limit reached on Dumbbell Row');
});

test('moved sets never take an exercise past EXERCISE_SETS_MAX; the slot uses its alternative instead', () => {
  assert.strictEqual(PV.EXERCISE_SETS_MAX, 5);
  const ex = [row('Dumbbell Row', 4), row('Lat Pulldown', 3)];
  const cap = PV.adaptForEquipment(ex, { inventory: CONFIG.A, slots: { [id('Lat Pulldown')]: { fallback: { type: 'move_sets', to: id('Dumbbell Row') } } } });
  assert.deepStrictEqual(cap.exercises.map((e) => [e.name, e.sets]), [['Dumbbell Row', 5]]);
  const alt = PV.adaptForEquipment([row('Dumbbell Row', 5), row('Lat Pulldown', 3)], { inventory: CONFIG.A,
    slots: { [id('Lat Pulldown')]: { fallback: { type: 'move_sets', to: id('Dumbbell Row'), else: row('Dumbbell Pullover', 0) } } } });
  const names = alt.exercises.map((e) => e.name);
  assert.ok(names.includes('Dumbbell Row'));
  assert.ok(!alt.exercises.some((e) => e.sets > 5));
});

test('an authored move_sets max can lower the +2 limit but never raise it', () => {
  const ex = [row('Dumbbell Row', 3), row('Lat Pulldown', 4)];
  const big = PV.adaptForEquipment(ex, { inventory: CONFIG.A, slots: { [id('Lat Pulldown')]: { fallback: { type: 'move_sets', to: id('Dumbbell Row'), max: 10 } } } });
  assert.deepStrictEqual(big.exercises.map((e) => [e.name, e.sets]), [['Dumbbell Row', 5]]);
  const small = PV.adaptForEquipment(ex, { inventory: CONFIG.A, slots: { [id('Lat Pulldown')]: { fallback: { type: 'move_sets', to: id('Dumbbell Row'), max: 1 } } } });
  assert.deepStrictEqual(small.exercises.map((e) => [e.name, e.sets]), [['Dumbbell Row', 4]]);
});

test('an exercise with no slot is removed and reported, never forced (fail closed)', () => {
  const ex = [row('Barbell Back Squat', 4), row('Goblet Squat', 3)];
  const before = JSON.stringify(ex);
  const r = PV.adaptForEquipment(ex, { inventory: CONFIG.D, slots: {} });
  assert.deepStrictEqual(r.exercises.map((e) => e.name), ['Goblet Squat']);
  assert.deepStrictEqual(r.unresolved, ['Barbell Back Squat']);
  assert.strictEqual(JSON.stringify(ex), before, 'input not mutated');
});

test('the duration recheck honours a plan that tightens the overrun tolerance, as WorkoutDuration.build does', () => {
  const ex = [row('Goblet Squat', 3, 8, 12, 90), row('Dumbbell Row', 3, 8, 12, 90), row('Dumbbell Press', 3, 8, 12, 90), row('Bicep Curl', 3, 8, 12, 90)];
  for (const plan of [{}, { overToleranceSec: 0 }]) {
    const built = W.build(ex, plan, 30);
    const r = PV.adapt({ exercises: built.exercises }, { setup: 'home', inventory: CONFIG.D, slots: {}, lengthMin: 30, plan });
    assert.strictEqual(r.fits, built.fits, JSON.stringify(plan));
  }
  assert.strictEqual(W.build(ex, { overToleranceSec: 0 }, 30).fits, false, 'the case actually exercises the tighter tolerance');
});

test('passing a whole build result rechecks duration against its own length; an unchecked session fails', () => {
  const ex = [row('Goblet Squat', 6, 8, 12, 180), row('Dumbbell Row', 6, 8, 12, 180), row('Dumbbell Press', 6, 8, 12, 180)];
  const built = W.build(ex, {}, 30);
  const r = PV.adapt(built, { setup: 'home', inventory: CONFIG.D, slots: {} });
  assert.strictEqual(r.lengthMin, 30);
  assert.strictEqual(r.fits, false);
  const unchecked = PV.hardChecks({ setup: 'home', inventory: CONFIG.D, scheduleKeys: [], expectedKeys: [], sessions: [{ key: 's', exercises: [row('Goblet Squat', 3)] }] });
  assert.deepStrictEqual(unchecked.map((f) => [f.kind, f.checked]), [['duration', false]]);
});

test('a session pushed past its length by restructuring is flagged, not cut', () => {
  const ex = [row('Goblet Squat', 6, 8, 12, 180), row('Dumbbell Row', 6, 8, 12, 180), row('Dumbbell Press', 6, 8, 12, 180)];
  const r = PV.adapt({ exercises: ex }, { setup: 'home', inventory: CONFIG.D, slots: {}, lengthMin: 30 });
  assert.strictEqual(r.fits, false);
  assert.strictEqual(r.exercises.length, 3);
});

// ── Weekly evaluation (D2) ─────────────────────────────────────────────────

// docs/adaptive-programs-plan.md §5: weekly direct working sets per group.
const GYM_DIRECT = {
  '2x30': [3, 6, 3, 0, 0, 5, 2, 0, 0, 2], '2x45': [4, 7, 6, 0, 0, 7, 5, 0, 0, 3],
  '2x60': [4, 10, 6, 3, 3, 7, 6, 0, 0, 3], '2x90': [7, 13, 10, 6, 6, 7, 8, 0, 6, 6],
  '3x30': [6, 9, 3, 0, 0, 8, 4, 0, 0, 2], '3x45': [7, 10, 9, 0, 0, 10, 8, 0, 0, 3],
  '3x60': [7, 16, 9, 3, 3, 10, 12, 0, 0, 3], '3x90': [10, 19, 16, 9, 9, 11, 14, 0, 6, 6],
  '4x30': [6, 11, 4, 0, 0, 8, 10, 2, 0, 2], '4x45': [8, 13, 5, 4, 4, 13, 12, 3, 4, 3],
  '4x60': [8, 14, 9, 6, 6, 17, 13, 3, 8, 9], '4x90': [16, 18, 16, 6, 6, 22, 15, 6, 13, 18],
  '5x30': [6, 13, 9, 2, 2, 10, 9, 2, 0, 2], '5x45': [11, 18, 12, 7, 7, 14, 11, 3, 4, 3],
  '5x60': [11, 18, 12, 8, 8, 17, 12, 3, 8, 15], '5x90': [19, 25, 20, 11, 9, 22, 14, 6, 13, 21],
  '6x30': [7, 14, 14, 4, 4, 10, 6, 4, 0, 2], '6x45': [14, 22, 18, 10, 10, 16, 7, 4, 4, 3],
  '6x60': [15, 22, 18, 10, 10, 20, 9, 4, 8, 18], '6x90': [20, 30, 24, 14, 15, 26, 11, 8, 11, 24]
};
const weekOf = (cell) => cell.sessions.map((s) => ({ key: s.key, exercises: s.exercises.map((e) => ({ exercise_id: e.exercise_id, sets: e.sets })) }));

test('the catalog snapshot covers every Muscle Gain exercise, including length-plan additions', () => {
  const ids = new Set();
  for (const k of Object.keys(SESSIONS)) SESSIONS[k].forEach((e) => ids.add(e.exercise_id));
  for (const k of Object.keys(PLANS)) (PLANS[k].add || []).forEach((a) => a.exercise && ids.add(a.exercise.exercise_id));
  for (const exId of ids) assert.ok(CATALOG[exId], exId);
});

test('evaluateWeek reproduces the gym baseline table in the plan, cell by cell', () => {
  for (const [k, expected] of Object.entries(GYM_DIRECT)) {
    const ev = PV.evaluateWeek(weekOf(BASE.cells[k]), CATALOG);
    assert.deepStrictEqual(PV.GROUPS.map((g) => ev.muscles[g].direct), expected, k);
    assert.deepStrictEqual(ev.unknown, [], k);
  }
});

test('indirect volume is a raw count; the 0.5 weight applies once, in effective volume', () => {
  const ev = PV.evaluateWeek([{ key: 'x', exercises: [{ exercise_id: id('Bench Press'), sets: 4 }, { exercise_id: id('Hammer Curl'), sets: 3 }] }], CATALOG);
  assert.deepStrictEqual(ev.muscles.Chest, { direct: 4, indirect: 0, effective: 4 });
  assert.deepStrictEqual(ev.muscles.Triceps, { direct: 0, indirect: 4, effective: 2 });
  assert.deepStrictEqual(ev.muscles.Biceps, { direct: 3, indirect: 0, effective: 3 }, 'Brachialis rolls into Biceps once, not as indirect');
});

test('cardio and mobility never count as training volume', () => {
  const ev = PV.evaluateWeek([{ key: 'x', exercises: [{ exercise_id: id('Incline Treadmill Walk'), sets: 1 }, { exercise_id: id('Cat-Cow'), sets: 2 }] }], CATALOG);
  assert.ok(PV.GROUPS.every((g) => ev.muscles[g].effective === 0));
  assert.deepStrictEqual(ev.patterns, {});
});

test('review triggers: none for an identical week; volume below 80%, a lost pattern and worse recovery are flagged', () => {
  const gym = PV.evaluateWeek(weekOf(BASE.cells['4x60']), CATALOG);
  assert.deepStrictEqual(PV.reviewTriggers(gym, gym), []);
  const lighter = weekOf(BASE.cells['4x60']).map((s) => ({ key: s.key, exercises: s.exercises.filter((e) => CATALOG[e.exercise_id].pattern !== 'vertical_pull') }));
  const t = PV.reviewTriggers(PV.evaluateWeek(lighter, CATALOG), gym);
  assert.ok(t.some((x) => x.kind === 'coverage' && x.pattern === 'vertical_pull'));
  const heavy = [{ key: 'a', exercises: [{ exercise_id: id('Goblet Squat'), sets: 12 }] }];
  const t2 = PV.reviewTriggers(PV.evaluateWeek(heavy, CATALOG), PV.evaluateWeek([{ key: 'a', exercises: [{ exercise_id: id('Goblet Squat'), sets: 6 }] }], CATALOG));
  assert.ok(t2.some((x) => x.kind === 'recovery' && x.group === 'Quads' && x.measure === 'session_sets'));
});

test('80% is a trigger boundary, not a target: at 80% nothing is raised, below it a review is', () => {
  const base = PV.evaluateWeek([{ key: 'a', exercises: [{ exercise_id: id('Goblet Squat'), sets: 10 }] }], CATALOG);
  const at = PV.evaluateWeek([{ key: 'a', exercises: [{ exercise_id: id('Goblet Squat'), sets: 8 }] }], CATALOG);
  const below = PV.evaluateWeek([{ key: 'a', exercises: [{ exercise_id: id('Goblet Squat'), sets: 7 }] }], CATALOG);
  assert.ok(!PV.reviewTriggers(at, base).some((x) => x.kind === 'volume'));
  const t = PV.reviewTriggers(below, base).filter((x) => x.kind === 'volume');
  assert.deepStrictEqual(t.map((x) => [x.group, x.share]), [['Quads', 0.7], ['Glutes', 0.7]], 'Goblet Squat also counts toward glutes, as a secondary');
});

test('back-to-back hard sessions for one muscle are counted, and two sessions form one pair', () => {
  const s = (sets) => ({ key: 'k', exercises: [{ exercise_id: id('Goblet Squat'), sets }] });
  assert.strictEqual(PV.evaluateWeek([s(6), s(6)], CATALOG).recovery.backToBack.Quads, 1);
  assert.strictEqual(PV.evaluateWeek([s(6), s(6), s(6)], CATALOG).recovery.backToBack.Quads, 3);
  assert.strictEqual(PV.evaluateWeek([s(6), s(2), s(6)], CATALOG).recovery.backToBack.Quads, 1);
});

test('hard checks: wrong split, a session that does not fit, an impossible exercise, an equipment-free breach', () => {
  const fails = PV.hardChecks({
    setup: 'home', inventory: CONFIG.A, scheduleKeys: ['full_a'], expectedKeys: ['full_a', 'full_b'],
    sessions: [{ key: 'full_a', fits: false, exercises: [row('Dumbbell Press', 3), row('Goblet Squat', 3)] }]
  });
  assert.deepStrictEqual(fails.map((f) => f.kind), ['split', 'duration', 'equipment']);
  const bw = PV.hardChecks({ setup: 'bodyweight', inventory: CONFIG.D, scheduleKeys: [], expectedKeys: [], sessions: [{ key: 's', fits: true, exercises: [row('Goblet Squat', 3), row('Push-Up', 3)] }] });
  assert.deepStrictEqual(bw.map((f) => [f.kind, f.exercise]), [['equipment_free', 'Goblet Squat']]);
});

// ── 4.3.9H phase 3 catalog additions ───────────────────────────────────────

const A = ADDITIONS.ID;

test('Band Leg Extension needs bands, the anchor fixed low and a supported seat; a chair counts only here', () => {
  assert.strictEqual(PV.canPerform(A.BAND_LEG_EXTENSION, ['resistance_bands', 'door_anchor']), false, 'no seat');
  assert.strictEqual(PV.canPerform(A.BAND_LEG_EXTENSION, ['resistance_bands', 'sturdy_chair']), false, 'no anchor');
  assert.strictEqual(PV.canPerform(A.BAND_LEG_EXTENSION, ['resistance_bands', 'door_anchor', 'sturdy_chair']), true);
  assert.strictEqual(PV.canPerform(A.BAND_LEG_EXTENSION, ['resistance_bands', 'door_anchor', 'adjustable_bench']), true);
  const usesChair = Object.entries(PV.REQUIREMENTS).filter(([, anyOf]) => anyOf.some((all) => all.includes('sturdy_chair'))).map(([exId]) => exId);
  assert.deepStrictEqual(usesChair, [A.BAND_LEG_EXTENSION], 'a chair never stands in for a bench elsewhere');
  assert.strictEqual(PV.canPerform(id('Dumbbell Press'), ['dumbbells', 'sturdy_chair']), false);
  assert.strictEqual(PV.canPerform(id('Bulgarian Split Squat'), ['dumbbells', 'sturdy_chair']), false);
});

test('Slider Leg Curl uses bodyweight resistance but is never equipment-free', () => {
  assert.strictEqual(CATALOG[A.SLIDER_LEG_CURL].equipment, 'Bodyweight');
  assert.ok(!EF.EQUIPMENT_FREE_EXERCISE_IDS.includes(A.SLIDER_LEG_CURL));
  assert.strictEqual(PV.canPerform(A.SLIDER_LEG_CURL, ['dumbbells']), false);
  assert.strictEqual(PV.canPerform(A.SLIDER_LEG_CURL, ['dumbbells', 'sliders']), true);
  assert.strictEqual(PV.allowedInSetup(A.SLIDER_LEG_CURL, 'bodyweight', ['sliders']), false);
});

test('the bodyweight calf raises and Brisk Walk need nothing and are allowed in the bodyweight setup', () => {
  for (const exId of ADDITIONS.EQUIPMENT_FREE_IDS) {
    assert.strictEqual(PV.canPerform(exId, []), true, CATALOG[exId].name);
    assert.strictEqual(PV.allowedInSetup(exId, 'bodyweight', []), true, CATALOG[exId].name);
    assert.ok(!(exId in PV.REQUIREMENTS));
  }
});

test('every equipment-needing addition has a requirement row; Floor Press needs only dumbbells', () => {
  const free = new Set(ADDITIONS.EQUIPMENT_FREE_IDS);
  for (const r of ADDITIONS.ROWS) if (!free.has(r.id)) assert.ok(PV.REQUIREMENTS[r.id], r.name);
  assert.strictEqual(PV.canPerform(A.DUMBBELL_FLOOR_PRESS, CONFIG.A), true);
  assert.strictEqual(PV.canPerform(A.DUMBBELL_PULLOVER, CONFIG.A), false, 'needs a bench');
  assert.strictEqual(PV.canPerform(A.BAND_LAT_PULLDOWN, CONFIG.C), true);
});

test('a step is an optional range-of-motion note on calf raises, offered only to someone who owns one', () => {
  const calf = row('Standing Bodyweight Calf Raise', 3, 12, 20, 45);
  const without = PV.adaptForEquipment([calf], { inventory: CONFIG.A, setup: 'home' }).exercises[0];
  assert.ok(!('variation_note' in without));
  const withStep = PV.adaptForEquipment([calf], { inventory: CONFIG.D, setup: 'home' }).exercises[0];
  assert.match(withStep.variation_note, /stair/);
  assert.strictEqual(withStep.exercise_id, A.STANDING_BW_CALF_RAISE, 'same exercise, never a swap');
  const bw = PV.adaptForEquipment([calf], { inventory: ['step'], setup: 'bodyweight' });
  assert.deepStrictEqual(bw.unresolved, []);
  const gym = PV.adaptForEquipment([calf], { inventory: 'full_gym', setup: 'gym' }).exercises[0];
  assert.ok(!('variation_note' in gym), 'gym output stays exactly as built');
});

test('household alternatives exist only for items where every requiring exercise is safe with them', () => {
  assert.deepStrictEqual(Object.keys(PV.HOUSEHOLD_ALTERNATIVES).sort(), ['sliders', 'step', 'sturdy_chair']);
  for (const item of ['flat_bench', 'adjustable_bench', 'door_anchor', 'dumbbells', 'resistance_bands', 'pull_up_bar']) {
    assert.ok(!(item in PV.HOUSEHOLD_ALTERNATIVES), item);
  }
});


test('Band Chest Press: bands with a door anchor, or bands alone (band behind the upper back)', () => {
  const BCP = '6d7b582c-02cd-4a69-9c4d-490c15a6abc2';
  assert.strictEqual(PV.canPerform(BCP, ['dumbbells', 'resistance_bands', 'door_anchor']), true);
  assert.strictEqual(PV.canPerform(BCP, ['dumbbells', 'resistance_bands']), true);
  assert.strictEqual(PV.canPerform(BCP, ['dumbbells']), false);
  assert.strictEqual(PV.canPerform(BCP, ['dumbbells', 'door_anchor']), false);
});

// ── Phase 6: one shared equipment gate for Swap and the picker ───────────────
test('phase 6: equipmentCandidateFilter is exactly allowedInSetup, fail-closed', () => {
  const rows = Object.values(CATALOG);
  for (const c of PV.TEST_CONFIGURATIONS) {
    for (const setup of ['home', 'bodyweight', 'gym']) {
      const f = PV.equipmentCandidateFilter(setup, c.items);
      for (const r of rows) assert.strictEqual(f(r), PV.allowedInSetup(r.id, setup, c.items), setup + ' ' + c.id + ' ' + r.name);
    }
  }
  const f = PV.equipmentCandidateFilter('home', CONFIG.D);
  assert.strictEqual(f(null), false);
  assert.strictEqual(f({ name: 'Push-Up' }), false, 'no id → not offered');
  assert.strictEqual(f({ id: id('Barbell Back Squat') }), false);
  assert.strictEqual(f({ id: id('Push-Up') }), true);
  assert.strictEqual(PV.equipmentCandidateFilter('bodyweight', 'full_gym')({ id: id('Barbell Back Squat') }), false,
    'the bodyweight setup stays equipment-free whatever is owned');
});

test('phase 6: the picker applies the same filter; omitted → unchanged', () => {
  const EXC = require('./exercise-core.js');
  const index = EXC.createExerciseIndex(Object.values(CATALOG));
  const customs = [{ id: 'c1', name: 'My Band Thing', category: 'Back' }];
  const run = (o) => EF.runDiscovery(Object.assign({ index, customs, limit: 400 }, o));
  const f = PV.equipmentCandidateFilter('home', CONFIG.D);
  for (const query of ['', 'press', 'row']) {
    const base = run({ query }), gated = run({ query, candidateFilter: f });
    assert.deepStrictEqual(run({ query, candidateFilter: 'nope' }).rows, base.rows, 'non-function ignored');
    const kept = base.rows.filter((r) => !r.isCustom && f(r.exercise) === true).map((r) => r.id);
    assert.deepStrictEqual(gated.rows.map((r) => r.id), kept, 'same order, only performable rows: ' + query);
    assert.ok(gated.rows.every((r) => !r.isCustom), 'customs excluded under the gate');
  }
});
