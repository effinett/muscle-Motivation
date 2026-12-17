'use strict';
// Catalog proposal 4 (FITNESS REVIEW ONLY, owner-authorized 2026-12-17): six Front Raise and
// Upright Row family rows, validated synthetically. Nothing here is in the live catalog, the
// fixtures or any migration. docs/adaptive-programs-catalog-proposal-4.md is the review.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ES = require('./exercise-core.js');
const SUB = require('./exercise-substitution.js');
const PV = require('./program-variants.js');
const P = require('./benchmarks/catalog-proposal-4.js');
const { EXERCISE_CATALOG: C } = require('./benchmarks/exercise-fixtures.js');

// The exercise-core entries the release would add, applied to a sandboxed copy of the real engine.
const FAMILY_ADD = " 'cable upright row': 'upright-row', 'dumbbell upright row': 'upright-row', 'band upright row': 'upright-row'," +
  " 'cable front raise': 'front-raise', 'band front raise': 'front-raise', 'plate front raise': 'front-raise',";
const DETAIL_ADD = " 'plate front raise': { grip: 'plate' }, 'dumbbell upright row': { grip: 'independent' },";
// Catalog release 4 (PR #216) is the guarded implementation of this proposal. Once its package is in the
// repository, the "not yet anywhere" checks no longer apply and the two must agree instead.
const R4_FILE = path.join(__dirname, 'benchmarks', 'home-catalog-additions-4.js');
const R4 = fs.existsSync(R4_FILE) ? require(R4_FILE) : null;
const SUPERSEDED = R4 ? 'superseded by catalog release 4 (#216): see the agreement test' : false;
function patchedEngine() {
  let core = fs.readFileSync(path.join(__dirname, 'exercise-core.js'), 'utf8');
  const f1 = "'upright row': 'upright-row',", f2 = "'arnold press': { grip: 'rotating' },";
  assert.equal(core.split(f1).length, 2); assert.equal(core.split(f2).length, 2);
  core = core.replace(f1, f1 + FAMILY_ADD).replace(f2, f2 + DETAIL_ADD);
  const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(core, ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'exercise-substitution.js'), 'utf8'), ctx);
  return { ES: ctx.ExerciseIntelligence, SUB: ctx.ExerciseSubstitution };
}
const NEW = C.concat(P.ROWS);
const by = (n, cat = NEW) => { const e = cat.find((x) => x.name === n); assert.ok(e, n); return e; };
const norm = (s) => ES.normalizeExerciseName(s);

test('proposal only: no row is in the live catalog, the fixtures or any SQL', { skip: SUPERSEDED }, () => {
  assert.equal(C.length, 187);
  const ids = P.ROWS.map((r) => r.id);
  ids.forEach((id) => assert.ok(!C.some((e) => e.id === id), id));
  const sqlFiles = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p); else if (/\.sql$/.test(f.name)) sqlFiles.push(p);
    }
  })(path.join(__dirname, 'supabase'));
  sqlFiles.forEach((f) => { const s = fs.readFileSync(f, 'utf8'); ids.forEach((id) => assert.ok(!s.includes(id), f)); });
  const req = require('./exercise-filters.js').EQUIPMENT_FREE_EXERCISE_IDS;
  ids.forEach((id) => { assert.ok(!req.includes(id)); assert.equal(PV.REQUIREMENTS[id], undefined); });
});

test('rows are valid, match their family vocabulary and duplicate nothing', () => {
  const v = ES.validateExerciseCatalog(NEW);
  assert.equal(v.ok, true);
  assert.equal(v.errors.length, 0);
  const owned = new Map();
  C.forEach((e) => [e.name].concat(e.aliases || []).forEach((n) => owned.set(norm(n), e.name)));
  P.ROWS.forEach((r) => {
    [r.name].concat(r.aliases).forEach((n) => assert.ok(!owned.has(norm(n)), r.name + ': "' + n + '" is owned by ' + owned.get(norm(n))));
    const base = by(/Front Raise/.test(r.name) ? 'Front Raise' : 'Upright Row');
    for (const k of ['category', 'primary_muscle', 'movement_pattern', 'force_type', 'tracking_type', 'default_unit']) {
      assert.deepEqual(r[k], base[k], r.name + ' ' + k);
    }
    assert.deepEqual(r.secondary_muscles, base.secondary_muscles, r.name);
    assert.equal(r.is_bodyweight, false);
    assert.ok(r.instructions.length > 80 && r.tips.length > 80, r.name);
  });
  const all = P.ROWS.flatMap((r) => [r.name].concat(r.aliases).map(norm));
  assert.equal(new Set(all).size, all.length, 'no duplicates inside the proposal');
});

test('without the exercise-core entries the rows join no family (the release must ship them)', { skip: SUPERSEDED }, () => {
  P.PROPOSED_SUITABILITY.filter((s) => /Front Raise/.test(s.to)).forEach((s) => {
    assert.equal(ES.classifySuitability(by(s.from), by(s.to)).class, 'not_replacement', s.to);
  });
});

test('with the proposed entries, each relationship is the one proposed, in both directions', () => {
  const E = patchedEngine();
  P.PROPOSED_SUITABILITY.forEach((s) => {
    assert.equal(E.ES.classifySuitability(by(s.from), by(s.to)).class, s.class, s.from + ' → ' + s.to);
    assert.equal(E.ES.classifySuitability(by(s.to), by(s.from)).class, s.class, s.to + ' → ' + s.from);
  });
  // Not forced across movements: lateral raises and presses stay out of the front-raise family,
  // and the shrug / face pull / lateral raise stay out of the upright-row family.
  [['Cable Front Raise', 'Lateral Raise'], ['Band Front Raise', 'Dumbbell Shoulder Press'], ['Band Front Raise', 'Band Lateral Raise'],
   ['Band Upright Row', 'Lateral Raise'], ['Dumbbell Upright Row', 'Dumbbell Shrug']].forEach(([a, b]) => {
    assert.equal(E.ES.classifySuitability(by(a), by(b)).class, 'not_replacement', a + ' vs ' + b);
  });
  // Outside the family, each new row is classified exactly as its live family member is.
  ['Face Pull', 'Lateral Raise', 'Dumbbell Shrug', 'Rear Delt Fly', 'Dumbbell Shoulder Press'].forEach((other) => {
    for (const r of ['Cable Upright Row', 'Dumbbell Upright Row', 'Band Upright Row']) {
      assert.equal(E.ES.classifySuitability(by(r), by(other)).class, E.ES.classifySuitability(by('Upright Row'), by(other)).class, r + ' vs ' + other);
    }
    for (const r of ['Cable Front Raise', 'Band Front Raise', 'Plate Front Raise']) {
      assert.equal(E.ES.classifySuitability(by(r), by(other)).class, E.ES.classifySuitability(by('Front Raise'), by(other)).class, r + ' vs ' + other);
    }
  });
  const fr = E.SUB.findSubstitutions({ name: 'Front Raise', exerciseId: by('Front Raise').id }, NEW);
  assert.equal(JSON.stringify(fr.best.map((c) => c.name)), JSON.stringify(['Cable Front Raise', 'Band Front Raise', 'Plate Front Raise']));
  const ur = E.SUB.findSubstitutions({ name: 'Upright Row', exerciseId: by('Upright Row').id }, NEW);
  // Owner 2026-12-17: Dumbbell Upright Row is close (grip), so the direct Cable version leads, and the band
  // version (same movement, elastic load) ranks before the grip change, by the engine's existing rule.
  assert.equal(JSON.stringify(ur.best.map((c) => c.name)), JSON.stringify(['Cable Upright Row', 'Band Upright Row', 'Dumbbell Upright Row']));
});

test('containment: for all 187 existing exercises, the additions only join lists', () => {
  const E = patchedEngine();
  const existing = new Set(C.map((e) => e.id));
  let changed = 0;
  C.forEach((src) => {
    const before = SUB.findSubstitutions({ name: src.name, exerciseId: src.id }, C, { bestLimit: 99, otherLimit: 99 });
    const after = E.SUB.findSubstitutions({ name: src.name, exerciseId: src.id }, NEW, { bestLimit: 99, otherLimit: 99 });
    for (const tier of ['best', 'other']) {
      const kept = after[tier].filter((c) => existing.has(c.id)).map((c) => c.id + ':' + c.suitability);
      assert.equal(JSON.stringify(kept), JSON.stringify(before[tier].map((c) => c.id + ':' + c.suitability)), src.name + ' ' + tier);
      if (after[tier].length !== before[tier].length) changed++;
    }
  });
  assert.equal(changed, 2, 'only the Front Raise and Upright Row lists gain members');
});

test('the resolver finds each new name and alias, and old queries keep their exercise', () => {
  const E = patchedEngine();
  const idx = E.ES.createExerciseIndex(NEW);
  P.ROWS.forEach((r) => [r.name].concat(r.aliases).forEach((q) => {
    const res = idx.resolve(q);
    assert.equal(res.canonicalExerciseId, r.id, q);
    assert.equal(res.confidence, 'high', q);
  }));
  for (const [q, n] of [['front raise', 'Front Raise'], ['dumbbell front raise', 'Front Raise'], ['db front raise', 'Front Raise'],
    ['upright row', 'Upright Row'], ['barbell upright row', 'Upright Row'], ['lateral raise', 'Lateral Raise']]) {
    assert.equal(idx.resolve(q).canonicalExerciseId, by(n).id, q);
  }
});

test('requirements: three home versions, cable and plate stay gym-only, none equipment-free', () => {
  Object.values(P.PROPOSED_REQUIREMENTS).flat(2).forEach((item) => assert.ok(PV.ITEMS.includes(item), item));
  assert.deepEqual(Object.keys(P.PROPOSED_REQUIREMENTS).sort(),
    [P.ID.BAND_FRONT_RAISE, P.ID.DUMBBELL_UPRIGHT_ROW, P.ID.BAND_UPRIGHT_ROW].sort());
  // A band-only home gains a front raise and an upright row; the reference kit already has dumbbells.
  assert.equal(PV.canPerform(by('Front Raise').id, ['resistance_bands']), false, 'today: nothing for a band-only home');
});

test('release 4, when present, implements exactly this proposal', { skip: R4 ? false : 'release 4 not in this tree' }, () => {
  const strip = (r) => { const o = Object.assign({}, r); delete o.is_active; delete o.is_assisted; return o; };
  assert.deepEqual(R4.ROWS.map(strip), P.ROWS.map(strip));
  assert.deepEqual(R4.REQUIREMENT_ADDITIONS, P.PROPOSED_REQUIREMENTS);
  assert.deepEqual(R4.SUITABILITY, P.PROPOSED_SUITABILITY.map((x) => ({ from: x.from, to: x.to, class: x.class })));
});
