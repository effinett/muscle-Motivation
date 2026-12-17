'use strict';
// Shared equipment requirements (exercise-requirements.js, owner-approved
// 2026-12-17). "Bodyweight" is a resistance type; "equipment-free" means no
// equipment or apparatus is needed. One model serves the picker filters,
// equipment-free Programs, the adaptive engine and Swap's equipment filter.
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

test('the pool and the requirement table moved verbatim (hashes pinned to main a6e2119)', () => {
  assert.equal(sha(ER.EQUIPMENT_FREE_EXERCISE_IDS), '21b016a4c439ed4529c15127e0da65288c856cf294ae0a3cf30748c7c1770080');
  assert.equal(sha(ER.REQUIREMENTS), '30f2e10c1ab4aa5c172b2ba2a85f41f570e6537c64c93b8cdbb68bec85badd04');
  // Every consumer reads the same objects: no second allowlist or table.
  assert.deepEqual([...EF.EQUIPMENT_FREE_EXERCISE_IDS], [...ER.EQUIPMENT_FREE_EXERCISE_IDS]);
  assert.equal(PV.REQUIREMENTS, ER.REQUIREMENTS);
  assert.ok(Object.isFrozen(ER.EQUIPMENT_FREE_EXERCISE_IDS) && Object.isFrozen(ER.REQUIREMENTS) && Object.isFrozen(ER.NOTES));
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

test('all 187: Bodyweight and equipment-free are separate attributes, and every gap has a note', () => {
  assert.equal(C.length, 187);
  const bw = C.filter(isBodyweight), free = C.filter((e) => EF.isEquipmentFreeExercise(e));
  assert.equal(bw.length, 64);
  assert.equal(free.length, 47);
  free.forEach((e) => {
    assert.ok(isBodyweight(e), e.name + ': equipment-free implies bodyweight resistance');
    assert.equal(ER.noteFor(e.id), null, e.name + ' needs nothing, so it has no note');
  });
  const needs = bw.filter((e) => !EF.isEquipmentFreeExercise(e));
  assert.equal(needs.length, 17);
  needs.forEach((e) => assert.match(ER.noteFor(e.id) || '', /\S/, e.name + ' needs a requirement note'));
  // Notes exist only for those rows: never on an equipment-classified exercise.
  Object.keys(ER.NOTES).forEach((id) => {
    const e = C.find((x) => x.id === id);
    assert.ok(e && isBodyweight(e) && !EF.isEquipmentFreeExercise(e), id);
  });
});

test('the owner examples', () => {
  const pushUp = byName('Push-Up'), pullUp = byName('Pull-Up'), dips = byName('Dips'), benchDip = byName('Bench Dip');
  assert.ok(isBodyweight(pushUp) && EF.isEquipmentFreeExercise(pushUp));
  assert.ok(isBodyweight(pullUp) && !EF.isEquipmentFreeExercise(pullUp));
  assert.equal(ER.noteFor(pullUp.id), 'Needs a pull-up bar.');
  assert.deepEqual(ER.requirementsFor(pullUp.id), [['pull_up_bar']]);
  assert.ok(isBodyweight(dips) && !EF.isEquipmentFreeExercise(dips));
  assert.match(ER.noteFor(dips.id), /bars/);
  assert.equal(ER.requirementsFor(dips.id), null, 'no reviewed home option: gym only');
  assert.ok(isBodyweight(benchDip) && !EF.isEquipmentFreeExercise(benchDip));
  assert.match(ER.noteFor(benchDip.id), /bench/);
});

test('picker: Bodyweight keeps its meaning; No equipment is the reviewed pool', () => {
  const ids = (f) => C.filter((e) => EF.exerciseMatchesFilters(e, f)).map((e) => e.id).sort();
  assert.deepEqual(ids({ equipment: ['bodyweight'] }), C.filter(isBodyweight).map((e) => e.id).sort());
  assert.deepEqual(ids({ equipment: ['no_equipment'] }), C.filter((e) => EF.isEquipmentFreeExercise(e)).map((e) => e.id).sort());
  // OR within Equipment, AND across categories.
  const union = new Set([...ids({ equipment: ['dumbbell'] }), ...ids({ equipment: ['no_equipment'] })]);
  assert.deepEqual(ids({ equipment: ['dumbbell', 'no_equipment'] }), [...union].sort());
  const pull = ids({ equipment: ['no_equipment'], movements: ['vertical_pull'] });
  assert.ok(!pull.includes(byName('Pull-Up').id));
  assert.deepEqual(EF.activeChips({ equipment: ['no_equipment'] }), [{ category: 'equipment', key: 'no_equipment', label: 'No equipment' }]);
  // Customs carry no taxonomy and never pass No equipment.
  assert.equal(EF.exerciseMatchesFilters({ id: 'c1', name: 'My move', user_created: true }, { equipment: ['no_equipment'] }), false);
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
