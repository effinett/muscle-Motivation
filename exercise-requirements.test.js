'use strict';
// Shared equipment requirements (exercise-requirements.js, owner-approved
// 2026-12-17 and its follow-up). Four independent attributes: resistance type,
// physical requirements, difficulty/ability, and Program eligibility. One model
// serves the picker, equipment-free Programs, the adaptive engine and Swap.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ER = require('./exercise-requirements.js');
const EF = require('./exercise-filters.js');
const PV = require('./program-variants.js');
const { findSubstitutions } = require('./exercise-substitution.js');
const { EXERCISE_CATALOG: C } = require('./benchmarks/exercise-fixtures.js');

const sha = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
const byName = (n) => { const e = C.find((x) => x.name === n); assert.ok(e, n); return e; };
const isBodyweight = (e) => EF.getExerciseEquipment(e) === 'bodyweight';

const NEG_CHIN = '6debc9ed-70d0-4bc2-ae12-819d7c1a90de';
const without = (t, k) => { const o = {}; Object.keys(t).forEach((x) => { if (x !== k) o[x] = t[x]; }); return o; };

test('the pool moved verbatim; the requirement table moved verbatim except one documented row', () => {
  assert.equal(sha(ER.EQUIPMENT_FREE_EXERCISE_IDS), '21b016a4c439ed4529c15127e0da65288c856cf294ae0a3cf30748c7c1770080');
  // main a6e2119's table, minus Negative Chin-Up and the release 4 draft rows (pinned in
  // program-variants.test.js), is byte-identical; key order unchanged.
  const R4 = require('./benchmarks/home-catalog-additions-4.js').REQUIREMENT_ADDITIONS;
  const base = Object.keys(R4).reduce((t, k) => without(t, k), without(ER.REQUIREMENTS, NEG_CHIN));
  assert.equal(sha(base), '048de3a967942f1b810f44d58ef25dac14e58e16fbc45e665f4b89bfec05a60e');
  // The one correction (2026-12-17): its instructions start from a box or stair, so the support is required.
  assert.deepEqual(ER.REQUIREMENTS[NEG_CHIN], [['pull_up_bar', 'step']]);
  assert.match(byName('Negative Chin-Up').instructions || require('./benchmarks/home-catalog-additions-2.js').ROWS
    .find((r) => r.id === NEG_CHIN).instructions, /Stand on a sturdy box or stair/);
  // Every consumer reads the same objects: no second allowlist or table.
  assert.deepEqual([...EF.EQUIPMENT_FREE_EXERCISE_IDS], [...ER.EQUIPMENT_FREE_EXERCISE_IDS]);
  assert.equal(ER.EQUIPMENT_FREE_PROGRAM_POOL, ER.EQUIPMENT_FREE_EXERCISE_IDS);
  assert.equal(PV.REQUIREMENTS, ER.REQUIREMENTS);
  for (const t of [ER.EQUIPMENT_FREE_EXERCISE_IDS, ER.REQUIREMENTS, ER.APPARATUS, ER.NO_EQUIPMENT_OUTSIDE_POOL, ER.NOUNS]) assert.ok(Object.isFrozen(t));
});

test('the Negative Chin-Up correction narrows eligibility only, and the approved programming is unchanged', () => {
  const H = require('./benchmarks/muscle-gain-home.js');
  // The owner-approved programming (#182 c934efc, applied as p5_4 20261210212809). Corrected 2026-12-17:
  // this test first pinned 816941a1…, which is main's older pre-revision-4 draft, not the approved baseline.
  assert.equal(sha(H.generate({ revision: 4 })), '6fa52db0ce612f3cb2d47ce7f4179c58ada2045e4f6654616ff3fd290216534f');
  assert.equal(PV.canPerform(NEG_CHIN, ['pull_up_bar']), false, 'a bar alone is no longer enough');
  assert.equal(PV.canPerform(NEG_CHIN, ['pull_up_bar', 'step']), true);
  assert.equal(ER.noteFor(NEG_CHIN, 'Bodyweight'), 'Needs a pull-up bar and a step or sturdy box.');
});

test('no other file carries its own copy of the pool or the requirement table', () => {
  const dir = __dirname;
  const sources = fs.readdirSync(dir).filter((f) => /\.(js|html)$/.test(f) && !/\.test\.js$/.test(f) && f !== 'exercise-requirements.js');
  const poolId = '784a0508-84c3-42a6-98b1-c00cc780e5cd';            // first id of the pool
  const reqLine = "'5f9b8812-feca-4bbd-92ab-2df3a752ef39': [DB]";    // first row of the table
  for (const f of sources) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!s.includes(reqLine), f + ' repeats the requirement table');
    if (f === 'exercise-filters.js' || f === 'program-variants.js') assert.ok(!s.includes(poolId), f + ' repeats the pool');
  }
});

test('audit of all 187: every row has exactly one physical-requirement answer that matches its tag', () => {
  assert.equal(C.length, 187);
  const kinds = {};
  C.forEach((e) => {
    const r = ER.physicalRequirement(e.id);
    kinds[r.kind] = (kinds[r.kind] || 0) + 1;
    const tag = EF.getExerciseEquipment(e);
    if (r.kind === 'none') assert.equal(tag, 'bodyweight', e.name + ': needing nothing implies bodyweight resistance');
    if (r.kind === 'apparatus') assert.equal(tag, 'bodyweight', e.name);
    if (r.kind === 'unknown') assert.ok(['barbell', 'cable', 'machine', 'smith'].includes(tag), e.name + ' (' + tag + ') must be reviewed');
    if (r.kind === 'items') {
      // A home requirement always includes the item its own tag names (dumbbells, bands, kettlebell).
      const own = { dumbbell: 'dumbbells', band: 'resistance_bands', kettlebell: 'kettlebell' }[tag];
      if (own && e.name !== 'Band-Assisted Chin-Up') r.anyOf.forEach((o) => assert.ok(o.includes(own), e.name));
      r.anyOf.flat().forEach((item) => assert.ok(PV.ITEMS.includes(item), e.name + ': ' + item));
    }
  });
  assert.deepEqual(kinds, { none: 48, items: 60, apparatus: 6, unknown: 73 });
  // The tables never overlap: one answer per exercise.
  const sets = [Object.keys(ER.REQUIREMENTS), Object.keys(ER.APPARATUS), Object.keys(ER.NO_EQUIPMENT_OUTSIDE_POOL), [...ER.EQUIPMENT_FREE_EXERCISE_IDS]];
  const all = sets.flat();
  assert.equal(new Set(all).size, all.length);
  Object.keys(ER.NOUNS).sort().forEach((k) => assert.ok(PV.ITEMS.includes(k), k));
  PV.ITEMS.filter((i) => i !== 'full_gym').forEach((i) => assert.ok(ER.NOUNS[i], i));
});

test('the four attributes are independent: resistance, physical need, ability, Program eligibility', () => {
  const pistol = byName('Pistol Squat');
  assert.equal(isBodyweight(pistol), true);                                 // 1 resistance
  assert.equal(EF.needsNoEquipment(pistol), true);                          // 2 physical: needs nothing
  assert.equal(pistol.difficulty, 'advanced');                              // 3 difficulty
  assert.ok(PV.ABILITY_REQUIREMENTS[pistol.id]);                            // 3 ability gate
  assert.equal(EF.isEquipmentFreeExercise(pistol), false);                  // 4 not in the Program pool
  assert.equal(PV.allowedInSetup(pistol.id, 'bodyweight', []), false);     // adaptive bodyweight setup
  assert.equal(PV.canPerform(pistol.id, []), false);                        // home pilot eligibility unchanged
  assert.equal(ER.noteFor(pistol.id, pistol.equipment), null, 'it needs nothing, so it has no requirement note');
  // The reverse: in the pool means it needs nothing, never the other way round.
  C.filter((e) => EF.isEquipmentFreeExercise(e)).forEach((e) => assert.ok(EF.needsNoEquipment(e), e.name));
  const extra = C.filter((e) => EF.needsNoEquipment(e) && !EF.isEquipmentFreeExercise(e)).map((e) => e.name);
  assert.deepEqual(extra, ['Pistol Squat']);
});

test('notes are derived from the enforced rule and never claim more than it checks', () => {
  C.forEach((e) => {
    const note = ER.noteFor(e.id, e.equipment), r = ER.physicalRequirement(e.id);
    if (r.kind === 'none' || r.kind === 'unknown') assert.equal(note, null, e.name);
    if (r.kind === 'apparatus') assert.equal(note, r.note, e.name);
    if (r.kind === 'items' && note) {
      // Every item named in the note is one the rule actually requires for at least one option.
      Object.entries(ER.NOUNS).forEach(([item, noun]) => {
        if (note.includes(noun)) assert.ok(r.anyOf.some((o) => o.includes(item)), e.name + ': ' + noun);
      });
    }
  });
  // Every Bodyweight row that needs something says so.
  C.filter((e) => isBodyweight(e) && !EF.needsNoEquipment(e)).forEach((e) => assert.match(ER.noteFor(e.id, e.equipment) || '', /^Needs /, e.name));
  const n = (name) => ER.noteFor(byName(name).id, byName(name).equipment);
  assert.equal(n('Pull-Up'), 'Needs a pull-up bar.');
  assert.equal(n('Bench Dip'), 'Needs a flat bench.', 'was "a bench or sturdy support", broader than the rule');
  assert.equal(n('Dumbbell Press'), 'Needs a flat bench.', 'the tag already names the dumbbells');
  assert.equal(n('Band Row'), 'Needs a door anchor.');
  assert.equal(n('Band Chest Press'), null, 'bands alone are one approved setup');
  assert.equal(n('Goblet Squat'), null);
  assert.equal(n('Barbell Back Squat'), null, 'the tag names it; gym only');
  assert.equal(ER.noteFor('not-a-catalog-id', 'Bodyweight'), null);
});

test('the owner examples', () => {
  const pushUp = byName('Push-Up'), pullUp = byName('Pull-Up'), dips = byName('Dips'), benchDip = byName('Bench Dip');
  assert.ok(isBodyweight(pushUp) && EF.needsNoEquipment(pushUp) && EF.isEquipmentFreeExercise(pushUp));
  assert.ok(isBodyweight(pullUp) && !EF.needsNoEquipment(pullUp));
  assert.deepEqual(ER.requirementsFor(pullUp.id), [['pull_up_bar']]);
  assert.ok(isBodyweight(dips) && !EF.needsNoEquipment(dips));
  assert.match(ER.noteFor(dips.id, dips.equipment), /bars/);
  assert.equal(ER.requirementsFor(dips.id), null, 'no reviewed home option: gym only');
  assert.ok(isBodyweight(benchDip) && !EF.needsNoEquipment(benchDip));
});

test('picker: Bodyweight keeps its meaning; No equipment is the physical fact', () => {
  const ids = (f) => C.filter((e) => EF.exerciseMatchesFilters(e, f)).map((e) => e.id).sort();
  assert.deepEqual(ids({ equipment: ['bodyweight'] }), C.filter(isBodyweight).map((e) => e.id).sort());
  assert.equal(ids({ equipment: ['bodyweight'] }).length, 64);
  assert.deepEqual(ids({ equipment: ['no_equipment'] }), C.filter((e) => EF.needsNoEquipment(e)).map((e) => e.id).sort());
  assert.equal(ids({ equipment: ['no_equipment'] }).length, 48);
  assert.ok(ids({ equipment: ['no_equipment'] }).includes(byName('Pistol Squat').id));
  // OR within Equipment, AND across categories.
  const union = new Set([...ids({ equipment: ['dumbbell'] }), ...ids({ equipment: ['no_equipment'] })]);
  assert.deepEqual(ids({ equipment: ['dumbbell', 'no_equipment'] }), [...union].sort());
  const pull = ids({ equipment: ['no_equipment'], movements: ['vertical_pull'] });
  assert.ok(!pull.includes(byName('Pull-Up').id));
  assert.deepEqual(EF.activeChips({ equipment: ['no_equipment'] }), [{ category: 'equipment', key: 'no_equipment', label: 'No equipment' }]);
  // Customs carry no taxonomy and never pass No equipment.
  assert.equal(EF.exerciseMatchesFilters({ id: 'c1', name: 'My move', user_created: true }, { equipment: ['no_equipment'] }), false);
});

test('equipment-free Programs and equipment-free search keep the curated pool (Pistol stays out)', () => {
  const index = require('./exercise-core.js').createExerciseIndex(C);
  const r = EF.runDiscovery({ query: '', index, catalog: C, customs: [], filters: EF.emptyFilters(), equipmentFree: true, limit: 500 });
  const names = r.rows.map((x) => x.name);
  assert.equal(names.length, 47);
  assert.ok(!names.includes('Pistol Squat'));
  const q = EF.runDiscovery({ query: 'pistol squat', index, catalog: C, customs: [], filters: EF.emptyFilters(), equipmentFree: true });
  assert.ok(!q.rows.some((x) => x.name === 'Pistol Squat'), 'not found even by name inside an equipment-free session');
  const all = EF.runDiscovery({ query: 'pistol squat', index, catalog: C, customs: [], filters: { splits: [], movements: [], equipment: ['no_equipment'] } });
  assert.ok(all.rows.some((x) => x.name === 'Pistol Squat'), 'the general picker finds it under No equipment');
  assert.ok(EF.isEquipmentFreeProgram('bodyweight_foundations') && EF.isEquipmentFreeProgram('bodyweight_fat_loss'));
});

test('custom workouts: customs get no note, no requirement and no equipment-free status', () => {
  const custom = { id: 'u-1', name: 'Pistol Squat', user_created: true, equipment: 'Bodyweight', is_bodyweight: true };
  assert.equal(EF.needsNoEquipment(custom), false);
  assert.equal(EF.isEquipmentFreeExercise(custom), false);
  assert.equal(ER.noteFor(custom.id, custom.equipment), null);
  assert.equal(ER.physicalRequirement(custom.id).kind, 'unknown');
});

test('missing or ambiguous data never admits an exercise into a strict equipment-free prescription', () => {
  // A row claiming bodyweight but outside the reviewed pool.
  const unknown = { id: 'new-row', name: 'New Bodyweight Move', equipment: 'Bodyweight', is_bodyweight: true };
  assert.equal(EF.isEquipmentFreeExercise(unknown), false);
  assert.equal(PV.allowedInSetup(unknown.id, 'bodyweight', []), false);
  assert.equal(PV.canPerform(unknown.id, []), false);
  // A pool id whose row is not classified bodyweight, inactive, or custom.
  const pushUp = byName('Push-Up');
  assert.equal(EF.isEquipmentFreeExercise({ ...pushUp, equipment: 'Dumbbell', is_bodyweight: false }), false);
  assert.equal(EF.isEquipmentFreeExercise({ ...pushUp, is_active: false }), false);
  assert.equal(EF.isEquipmentFreeExercise({ ...pushUp, user_created: true }), false);
  for (const bad of [null, undefined, '', {}]) assert.equal(ER.isEquipmentFreeId(bad && bad.id), false);
});

test('fail closed when the requirement module is missing', () => {
  for (const file of ['exercise-filters.js', 'program-variants.js']) {
    const ctx = { console };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), ctx);
    if (file === 'exercise-filters.js') {
      assert.equal(ctx.ExerciseFilters.EQUIPMENT_FREE_EXERCISE_IDS.length, 0);
      assert.equal(ctx.ExerciseFilters.isEquipmentFreeExercise(byName('Push-Up')), false);
    } else {
      assert.equal(Object.keys(ctx.ProgramVariants.REQUIREMENTS).length, 0);
      assert.equal(ctx.ProgramVariants.canPerform(byName('Goblet Squat').id, ['dumbbells']), false);
      assert.equal(ctx.ProgramVariants.canPerform(byName('Goblet Squat').id, ['full_gym']), true);
    }
  }
});

test('adaptive engine: the bodyweight setup admits exactly the pool, for all 187', () => {
  const inventories = [[], ['dumbbells'], ['pull_up_bar', 'flat_bench', 'step'], ['full_gym']];
  C.forEach((e) => inventories.forEach((inv) => {
    assert.equal(PV.allowedInSetup(e.id, 'bodyweight', inv), ER.isEquipmentFreeId(e.id), e.name + ' ' + inv);
  }));
  // A bar at home admits the pull-up for a home setup, never for an equipment-free one.
  const pullUp = byName('Pull-Up').id;
  assert.equal(PV.allowedInSetup(pullUp, 'home', ['pull_up_bar']), true);
  assert.equal(PV.allowedInSetup(pullUp, 'home', ['dumbbells']), false);
  assert.equal(PV.allowedInSetup(pullUp, 'bodyweight', ['pull_up_bar']), false);
});

test('Swap with an equipment filter: every list over all 187 obeys the shared model', () => {
  const homeKit = ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'pull_up_bar', 'loop_band'];
  const filters = {
    bodyweight: (row) => !!row && PV.allowedInSetup(row.id, 'bodyweight', []),
    home: (row) => !!row && PV.allowedInSetup(row.id, 'home', homeKit)
  };
  let lists = 0, checked = 0;
  C.forEach((src) => {
    for (const [setup, f] of Object.entries(filters)) {
      const r = findSubstitutions({ name: src.name, exerciseId: src.id }, C, { candidateFilter: f, bestLimit: 99, otherLimit: 99 });
      const all = (r.best || []).concat(r.other || []);
      all.forEach((c) => {
        const id = c.id || c.exerciseId || (c.exercise && c.exercise.id);
        assert.ok(id, 'candidate id');
        checked++;
        if (setup === 'bodyweight') assert.ok(ER.isEquipmentFreeId(id), src.name + ' → ' + (c.name || id));
        else assert.ok(PV.canPerform(id, homeKit), src.name + ' → ' + (c.name || id));
      });
      lists++;
    }
  });
  assert.equal(lists, 374);
  assert.ok(checked > 1000, 'candidates checked: ' + checked);
});

/* ── The equipment line on the pre-workout sheet (2026-12-30) ───────────── */

const gear = (...names) => ER.gearFor(names.map((n) => { const e = C.find((x) => x.name === n); assert.ok(e, n); return { exercise_id: e.id, equipment: e.equipment }; }));

test('gear: benches, racks, bars and machines are named, once each, and nothing is invented', () => {
  assert.deepEqual(gear('Bench Press', 'Pull-Up', 'Lateral Raise'), ['barbell', 'bench', 'pull-up bar', 'dumbbells']);
  assert.deepEqual(gear('Barbell Back Squat', 'Leg Curl', 'Leg Press'), ['barbell', 'squat rack', 'machines']);
  assert.deepEqual(gear('Trap Bar Deadlift'), ['trap bar'], 'not a straight barbell');
  assert.deepEqual(gear('Overhead Press', 'Barbell Row', 'Skull Crusher'), ['barbell'], 'no rack or bench is claimed where the lift is also done without');
  assert.deepEqual(gear('Push-Up', 'Plank', 'Brisk Walk'), []);
  assert.deepEqual(ER.gearFor([{ exercise_id: 'custom', equipment: null }, { exercise_id: null }]), [], 'unknown claims nothing');
});

test('gear: one adjustable bench covers a flat one, and a choice is only shown when nothing else covers it', () => {
  assert.deepEqual(gear('Bench Press', 'Incline Dumbbell Press'), ['barbell', 'dumbbells', 'adjustable bench']);
  assert.deepEqual(gear('Bulgarian Split Squat'), ['dumbbells', 'bench or step']);
  assert.deepEqual(gear('Bulgarian Split Squat', 'Hip Thrust'), ['dumbbells', 'barbell', 'bench'], 'the later bench covers it');
  assert.deepEqual(gear('Band Chest Press'), ['resistance bands'], 'the door anchor is optional');
  assert.deepEqual(gear('Band Chest Press', 'Band Row'), ['resistance bands', 'door anchor']);
});

test('gear: every Program at every length names what each exercise needs, and equipment-free Programs name nothing', () => {
  const { PROGRAMS } = require('./benchmarks/program-sessions.js');
  const has = (list, w) => list.some((g) => g === w || (w === 'bench' && /bench/.test(g)));
  let lists = 0;
  for (const [slug, p] of Object.entries(PROGRAMS)) for (const [key, s] of Object.entries(p.sessions)) {
    const list = ER.gearFor(s.exercises.map((e) => ({ exercise_id: e.exercise_id, equipment: (C.find((c) => c.id === e.exercise_id) || {}).equipment })));
    lists++;
    if (/^bodyweight/.test(slug)) { assert.deepEqual(list, [], slug + ' ' + key); continue; }
    for (const e of s.exercises) {
      const r = ER.physicalRequirement(e.exercise_id), at = slug + ' ' + key + ' ' + e.name;
      (ER.GYM_GEAR[e.exercise_id] || []).forEach((g) => assert.ok(has(list, g.replace('_', ' ')), at + ' ' + g));
      if (r.kind === 'items' && r.anyOf.length === 1 && r.anyOf[0].includes('pull_up_bar')) assert.ok(has(list, 'pull-up bar'), at);
      if (r.kind === 'items' && r.anyOf.every((o) => o.some((i) => /bench|step/.test(i)))) assert.ok(has(list, 'bench'), at);
    }
  }
  assert.ok(lists > 60);
});

test('gear is a description only: it changes no availability, pool or note', () => {
  for (const id of Object.keys(ER.GYM_GEAR)) {
    assert.equal(ER.physicalRequirement(id).kind, 'unknown', id);
    assert.equal(ER.noteFor(id, 'Barbell'), null);
    assert.ok(C.some((c) => c.id === id), id);
  }
});
