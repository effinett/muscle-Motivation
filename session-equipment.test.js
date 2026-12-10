/* Roadmap 4.3.9H phase 6 (DRAFT, activation off): the shared session equipment context.
 * Locks: parity with today's equipment-free rule; flag-off / non-adaptive sessions unchanged; entitlement
 * and setup validation fail closed; legacy NULL vs explicit empty inventory; one context drives Swap,
 * the picker, shortcuts, the fallback list and the final commit; customs are never proven. */

const test = require('node:test');
const assert = require('node:assert');
const SE = require('./session-equipment.js');
const PV = require('./program-variants.js');
const EF = require('./exercise-filters.js');
const EX = require('./exercise-core.js');
const ES = require('./exercise-substitution.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const CATALOG = EXERCISE_CATALOG;
const lookup = (id) => CATALOG.find((e) => e.id === id) || null;
const byName = (n) => { const e = CATALOG.find((x) => x.name === n); assert.ok(e, n); return e; };
const CONFIG = Object.fromEntries(PV.TEST_CONFIGURATIONS.map((c) => [c.id, c.items]));
const CUSTOM = { id: 'u-1', name: 'Sled Push', category: 'Custom', user_created: true };
const ON = { enabled: true, adaptive: true, entitled: true };
const adaptive = (o) => SE.resolveContext(Object.assign({}, ON, o));

/* ── 1. Parity: today's rule, and nothing new when activation is off ─────── */

test('equipment-free Program: exactly today\'s rule, whatever the flag, entitlement or profile says', () => {
  [{}, { enabled: true }, { enabled: true, adaptive: true, entitled: false }, { profile: { equipment: ['full_gym'] } }].forEach((extra) => {
    const c = SE.resolveContext(Object.assign({ equipmentFreeProgram: true }, extra));
    assert.strictEqual(c.kind, 'equipment_free');
    assert.strictEqual(c.restricted, true);
    CATALOG.forEach((e) => assert.strictEqual(SE.canUseRow(c, e), EF.isEquipmentFreeExercise(e), e.name));
    CATALOG.forEach((e) => assert.strictEqual(SE.canUseId(c, e.id, lookup), EF.isEquipmentFreeExercise(e), e.name));
    assert.strictEqual(SE.canUseRow(c, CUSTOM), false);
    assert.deepStrictEqual(SE.discoveryOptions(c), { equipmentFree: true });
    assert.strictEqual(c.message, 'This is an equipment-free workout — choose an exercise from the list.');
  });
});

test('flag off, not adaptive, or nothing given: unrestricted and the calls are unchanged', () => {
  [undefined, null, {}, { adaptive: true }, { enabled: true }, { enabled: 'true', adaptive: true, entitled: true },
    { enabled: true, adaptive: 1, entitled: true }, { enabled: false, adaptive: true, entitled: true, profile: { equipment: [] } }]
    .forEach((input) => {
      const c = SE.resolveContext(input);
      assert.strictEqual(c.kind, 'off', JSON.stringify(input));
      assert.strictEqual(c.restricted, false);
      assert.strictEqual(SE.candidateFilter(c), undefined);
      assert.deepStrictEqual(SE.discoveryOptions(c), {});
      assert.strictEqual(SE.canUseRow(c, CUSTOM), true, 'a custom is still allowed when nothing is restricted');
      assert.strictEqual(SE.checkSelection(c, { id: null }).ok, true);
      assert.strictEqual(SE.filterShortcuts(c, [{ exerciseId: 'x' }]).length, 1);
    });
});

/* ── 2. Entitlement and setup validation fail closed ─────────────────────── */

test('entitlement: only === true opens an adaptive session; every other value is blocked and denies everything', () => {
  [false, null, undefined, 'true', 1, 'yes', {}].forEach((entitled) => {
    const c = SE.resolveContext({ enabled: true, adaptive: true, entitled, profile: { equipment: ['full_gym'] } });
    assert.strictEqual(c.kind, 'blocked', String(entitled));
    assert.strictEqual(c.reason, 'not_entitled');
    CATALOG.forEach((e) => { assert.strictEqual(SE.canUseRow(c, e), false); assert.strictEqual(SE.canUseId(c, e.id, lookup), false); });
    assert.strictEqual(SE.checkSelection(c, { id: byName('Push-Up').id }, lookup).ok, false);
    assert.strictEqual(SE.filterShortcuts(c, [{ exerciseId: byName('Push-Up').id }], lookup).length, 0);
    assert.strictEqual(SE.filterRows(c, CATALOG).length, 0);
  });
});

test('setup override is validated before it reaches the helper: unknown, wrong case, wrong type → blocked', () => {
  ['', 'Gym', 'HOME', 'full_gym', 'outdoor', 'home ', 7, true, {}, [], ['home']].forEach((setup) => {
    const c = adaptive({ setup, profile: { equipment: ['dumbbells'] } });
    assert.strictEqual(c.kind, 'blocked', JSON.stringify(setup));
    assert.strictEqual(c.reason, 'invalid_setup');
    assert.strictEqual(SE.filterRows(c, CATALOG).length, 0);
  });
  // null / undefined mean "no override", not an invalid one.
  [null, undefined].forEach((setup) => assert.strictEqual(adaptive({ setup, profile: { equipment: ['dumbbells'] } }).kind, 'home'));
  assert.deepStrictEqual(SE.SETUPS.slice(), ['gym', 'home', 'bodyweight']);
});

/* ── 3. Legacy NULL versus an explicit empty inventory ───────────────────── */

test('profiles.equipment NULL / unset derives from gym_access, as today; home_basic has no inventory and asks', () => {
  [undefined, null].forEach((equipment) => {
    assert.strictEqual(adaptive({ profile: { equipment, gym_access: 'full_gym' } }).kind, 'gym');
    assert.strictEqual(adaptive({ profile: { equipment, gym_access: 'bodyweight' } }).kind, 'bodyweight');
    ['home_basic', null, undefined, '', 'something_else'].forEach((g) => {
      const c = adaptive({ profile: { equipment, gym_access: g } });
      assert.strictEqual(c.kind, 'blocked', String(g));
      assert.strictEqual(c.reason, 'equipment_not_set');
    });
    assert.strictEqual(adaptive({ profile: { equipment, gym_access: 'full_gym' } }).source, 'legacy_gym_access');
  });
  assert.strictEqual(adaptive({}).kind, 'blocked', 'no profile at all');
  assert.strictEqual(adaptive({ profile: null }).reason, 'equipment_not_set');
});

test('an explicit empty list is an answer ("I own nothing"), never the same as NULL', () => {
  const empty = adaptive({ profile: { equipment: [], gym_access: 'full_gym' } });
  const unset = adaptive({ profile: { equipment: null, gym_access: 'full_gym' } });
  assert.strictEqual(empty.kind, 'bodyweight', 'a full-gym label does not override an explicit "nothing"');
  assert.strictEqual(empty.source, 'profile_equipment');
  assert.strictEqual(unset.kind, 'gym');
  CATALOG.forEach((e) => assert.strictEqual(SE.canUseRow(empty, e), EF.isEquipmentFreeExercise(e), e.name));
  // Unknown items are ignored, so a list of only unknown items is also "nothing".
  assert.strictEqual(adaptive({ profile: { equipment: ['treadmill', 'x'] } }).kind, 'bodyweight');
});

test('the home setup applies only with the required kit; full_gym in the list means a gym; corrupt values block', () => {
  assert.strictEqual(adaptive({ profile: { equipment: ['dumbbells'] } }).kind, 'home');
  // Variant selection (the dumbbell minimum) is not exercise eligibility: any owned kit is a home.
  assert.strictEqual(adaptive({ profile: { equipment: ['resistance_bands', 'door_anchor'] } }).kind, 'home');
  assert.strictEqual(adaptive({ profile: { equipment: ['resistance_bands'] } }).kind, 'home');
  assert.strictEqual(adaptive({ profile: { equipment: ['full_gym'] } }).kind, 'gym');
  [{}, 'dumbbells', 5, true].forEach((equipment) => {
    const c = adaptive({ profile: { equipment } });
    assert.strictEqual(c.kind, 'blocked', JSON.stringify(equipment));
    assert.strictEqual(c.reason, 'invalid_equipment');
  });
});

test('today-only switch: applies to this session only, never writes, and cannot invent an inventory', () => {
  const profile = Object.freeze({ equipment: Object.freeze(['dumbbells']), gym_access: 'home_basic' });
  const input = Object.freeze({ enabled: true, adaptive: true, entitled: true, setup: 'gym', profile });
  assert.strictEqual(SE.resolveContext(input).kind, 'gym');
  assert.deepStrictEqual(profile.equipment, ['dumbbells'], 'the profile is untouched');
  assert.strictEqual(adaptive({ setup: 'bodyweight', profile }).kind, 'bodyweight');
  assert.strictEqual(adaptive({ setup: 'home', profile }).kind, 'home');
  // Home needs an explicit inventory with dumbbells: otherwise the equipment-free setup or a block.
  assert.strictEqual(adaptive({ setup: 'home', profile: { equipment: [] } }).kind, 'bodyweight');
  assert.strictEqual(adaptive({ setup: 'home', profile: { equipment: ['full_gym'] } }).reason, 'equipment_not_set', 'a gym answer cannot stand in for a home kit');
  assert.strictEqual(adaptive({ setup: 'home', profile: { equipment: ['resistance_bands'] } }).kind, 'home');
  assert.strictEqual(adaptive({ setup: 'home', profile: { equipment: null, gym_access: 'home_basic' } }).reason, 'equipment_not_set');
  assert.strictEqual(adaptive({ setup: 'bodyweight', profile: { equipment: null, gym_access: 'home_basic' } }).kind, 'bodyweight');
  // A corrupt equipment value is not rescued by an override.
  assert.strictEqual(adaptive({ setup: 'gym', profile: { equipment: 'dumbbells' } }).kind, 'blocked');
});

/* ── 4. One rule for every pick: four reference kits ─────────────────────── */

test('home context: every catalog exercise is allowed exactly as ProgramVariants.canPerform says, on all four kits', () => {
  PV.TEST_CONFIGURATIONS.forEach((cfg) => {
    const c = adaptive({ profile: { equipment: cfg.items } });
    assert.strictEqual(c.kind, 'home', cfg.label);
    CATALOG.forEach((e) => {
      const want = PV.canPerform(e.id, PV.normalizeInventory(cfg.items));
      assert.strictEqual(SE.canUseRow(c, e), want, cfg.label + ' ' + e.name);
      assert.strictEqual(SE.canUseRow(c, { id: e.id, name: e.name, exercise: e }), want, cfg.label + ' picker row ' + e.name);
      assert.strictEqual(SE.canUseId(c, e.id, lookup), want, cfg.label + ' id ' + e.name);
      assert.strictEqual(SE.checkSelection(c, { id: e.id }, lookup).ok, want, cfg.label + ' commit ' + e.name);
    });
  });
});

test('customs, unknown ids, missing lookups and name-only picks are never proven in a restricted session', () => {
  const home = adaptive({ profile: { equipment: CONFIG.D } });
  const free = SE.resolveContext({ equipmentFreeProgram: true });
  [home, free].forEach((c) => {
    assert.strictEqual(SE.canUseRow(c, CUSTOM), false);
    assert.strictEqual(SE.canUseRow(c, { id: 'u-1', isCustom: true, name: 'Sled Push' }), false);
    assert.strictEqual(SE.canUseRow(c, { id: byName('Push-Up').id, isCustom: true }), false);
    assert.strictEqual(SE.canUseRow(c, null), false);
    assert.strictEqual(SE.canUseRow(c, {}), false);
    assert.strictEqual(SE.canUseId(c, 'not-an-id', lookup), false);
    assert.strictEqual(SE.canUseId(c, byName('Push-Up').id), false, 'no lookup, nothing to prove');
    assert.strictEqual(SE.canUseId(c, '', lookup), false);
    assert.strictEqual(SE.canUseId(c, null, lookup), false);
    assert.strictEqual(SE.checkSelection(c, { id: null, isCustom: false }, lookup).ok, false, 'a typed name that did not resolve');
    assert.strictEqual(SE.checkSelection(c, { id: byName('Push-Up').id, isCustom: true }, lookup).ok, false);
    assert.strictEqual(SE.checkSelection(c, undefined, lookup).ok, false);
    assert.ok(SE.checkSelection(c, { id: null }, lookup).message.length > 10);
  });
  // The lookup may return a custom-shaped row: still refused.
  assert.strictEqual(SE.canUseId(home, 'u-1', () => CUSTOM), false);
  // Inactive rows are never equipment-free (today's rule) and so never allowed there.
  const inactive = Object.assign({}, byName('Push-Up'), { is_active: false });
  assert.strictEqual(SE.canUseRow(free, inactive), false);
});

test('final-selection result is a stable contract: reason and message for each block', () => {
  const home = adaptive({ profile: { equipment: CONFIG.A } });
  const bar = SE.checkSelection(home, { id: byName('Chin-Up').id }, lookup);
  assert.deepStrictEqual([bar.ok, bar.reason], [false, 'home']);
  assert.strictEqual(bar.message, SE.MESSAGES.home);
  const blocked = SE.checkSelection(adaptive({ entitled: false }), { id: byName('Push-Up').id }, lookup);
  assert.deepStrictEqual([blocked.ok, blocked.reason, blocked.message], [false, 'not_entitled', SE.MESSAGES.not_entitled]);
  assert.deepStrictEqual(SE.checkSelection(home, { id: byName('Push-Up').id }, lookup), { ok: true, reason: null, message: null });
  // Brand voice: no emoji, no exclamation.
  Object.values(SE.MESSAGES).forEach((m) => { assert.ok(!/[\u{1F300}-\u{1FAFF}!]/u.test(m), m); });
});

/* ── 5. The same context drives Swap, the picker, shortcuts and the fallback list ── */

test('Swap with the context filter offers only what the person can do, on every kit and source', () => {
  PV.TEST_CONFIGURATIONS.forEach((cfg) => {
    const c = adaptive({ profile: { equipment: cfg.items } });
    ['Barbell Back Squat', 'Bench Press', 'Lat Pulldown', 'Romanian Deadlift', 'Barbell Row', 'Push-Up', 'Face Pull'].forEach((n) => {
      const src = byName(n);
      const r = ES.findSubstitutions({ name: src.name, exerciseId: src.id }, CATALOG, { candidateFilter: SE.candidateFilter(c) });
      r.best.concat(r.other).forEach((cand) => assert.strictEqual(SE.canUseRow(c, cand), true, cfg.label + ' ' + n + ' -> ' + cand.name));
      const all = ES.findSubstitutions({ name: src.name, exerciseId: src.id }, CATALOG);
      assert.ok(r.best.length + r.other.length <= all.best.length + all.other.length);
    });
  });
});

test('picker discovery with the context: only allowed rows, no customs, whatever the query or filters', () => {
  const index = EX.createExerciseIndex(CATALOG);
  PV.TEST_CONFIGURATIONS.forEach((cfg) => {
    const c = adaptive({ profile: { equipment: cfg.items } });
    ['', 'press', 'row', 'squat', 'curl', 'sled', 'step up'].forEach((query) => {
      const d = EF.runDiscovery(Object.assign({ index, customs: [CUSTOM], query, limit: 400 }, SE.discoveryOptions(c)));
      d.rows.forEach((r) => {
        assert.strictEqual(r.isCustom, false);
        assert.strictEqual(SE.canUseRow(c, r), true, cfg.label + ' "' + query + '" ' + r.name);
      });
    });
  });
  const free = SE.resolveContext({ equipmentFreeProgram: true });
  const d = EF.runDiscovery(Object.assign({ index, customs: [CUSTOM], query: '', limit: 400 }, SE.discoveryOptions(free)));
  assert.deepStrictEqual(d.rows.map((r) => r.id).sort(), EF.EQUIPMENT_FREE_EXERCISE_IDS.slice().sort());
});

test('shortcuts and the fallback list use the same predicate; a customs-only list empties', () => {
  const c = adaptive({ profile: { equipment: CONFIG.B } });
  const items = CATALOG.map((e) => ({ exerciseId: e.id, name: e.name })).concat([{ exerciseId: null, customId: 'u-1', name: 'Sled Push', isCustom: true }]);
  const kept = SE.filterShortcuts(c, items, lookup);
  assert.deepStrictEqual(kept.map((i) => i.exerciseId).sort(), CATALOG.filter((e) => SE.canUseRow(c, e)).map((e) => e.id).sort());
  const library = CATALOG.map((e) => Object.assign({}, e)).concat([CUSTOM]);
  assert.deepStrictEqual(SE.filterRows(c, library).map((r) => r.id).sort(), CATALOG.filter((e) => SE.canUseRow(c, e)).map((e) => e.id).sort());
  assert.strictEqual(SE.filterShortcuts(c, [{ customId: 'u-1', isCustom: true }], lookup).length, 0);
  assert.strictEqual(SE.filterShortcuts(c, null, lookup).length, 0);
  assert.strictEqual(SE.filterRows(c, undefined).length, 0);
  // Not restricted: copies, nothing dropped.
  const off = SE.resolveContext({});
  assert.strictEqual(SE.filterRows(off, library).length, library.length);
  assert.notStrictEqual(SE.filterRows(off, library), library);
});

test('contexts are frozen and deterministic: same input, same answer; no input mutation', () => {
  const input = { enabled: true, adaptive: true, entitled: true, profile: { equipment: ['dumbbells', 'step'], gym_access: 'home_basic' } };
  const snapshot = JSON.stringify(input);
  const a = SE.resolveContext(input);
  const b = SE.resolveContext(input);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(JSON.stringify(input), snapshot);
  assert.ok(Object.isFrozen(a));
  assert.throws(() => { 'use strict'; a.kind = 'gym'; }, TypeError);
});

test('junk inputs never throw and every context is well-formed', () => {
  const junk = [undefined, null, 0, 1, '', 'x', 'gym', 'home', 'bodyweight', true, false, {}, [], ['dumbbells'], ['full_gym'], [null], [1, 2]];
  junk.forEach((enabled) => junk.forEach((adaptiveFlag) => junk.forEach((entitled) => junk.forEach((setup) => junk.forEach((equipment) => {
    const c = SE.resolveContext({ enabled, adaptive: adaptiveFlag, entitled, setup, profile: { equipment, gym_access: 'home_basic' } });
    assert.ok(['off', 'gym', 'equipment_free', 'bodyweight', 'home', 'blocked'].includes(c.kind));
    assert.strictEqual(c.restricted, c.kind !== 'off' && c.kind !== 'gym');
    if (c.restricted) assert.strictEqual(typeof c.message, 'string');
  })))));
});

test('module loaded without its dependencies fails closed: equipment-free denies all, adaptive blocks', () => {
  const vm = require('node:vm');
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'session-equipment.js'), 'utf8');
  const sandbox = { window: undefined };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  // No require, no ExerciseFilters, no ProgramVariants.
  vm.runInContext(src.replace(/\}\)\(typeof window !== 'undefined' \? window : globalThis\);\s*$/, '})(this);'), sandbox);
  const lone = sandbox.SessionEquipment;
  assert.ok(lone, 'the module still loads');
  const free = lone.resolveContext({ equipmentFreeProgram: true });
  assert.strictEqual(free.kind, 'equipment_free');
  CATALOG.forEach((e) => assert.strictEqual(lone.canUseRow(free, e), false, e.name));
  const a = lone.resolveContext({ enabled: true, adaptive: true, entitled: true, profile: { equipment: ['dumbbells'] } });
  assert.deepStrictEqual([a.kind, a.reason], ['blocked', 'engine_unavailable']);
  assert.strictEqual(lone.resolveContext({}).kind, 'off');
});

test('bands-only home: variant selection does not remove exercises the kit can perform', () => {
  const bands = adaptive({ profile: { equipment: ['resistance_bands'] } });
  assert.strictEqual(bands.kind, 'home');
  assert.strictEqual(PV.hasHomeMinimum(bands.inventory), false, 'no dumbbells — the Program variant would not be the dumbbell one');
  const curl = byName('Band Bicep Curl');
  assert.strictEqual(SE.canUseRow(bands, curl), true);
  assert.strictEqual(SE.canUseRow(bands, byName('Chin-Up')), false);
  CATALOG.forEach((e) => assert.strictEqual(SE.canUseRow(bands, e), PV.canPerform(e.id, bands.inventory), e.name));
  // A designated equipment-free Program and an explicit Bodyweight setup stay a strict allowlist with a gym kit.
  const kit = ['full_gym'];
  const freeProgram = SE.resolveContext({ enabled: true, adaptive: true, entitled: true, equipmentFreeProgram: true, profile: { equipment: kit } });
  const bodyweight = adaptive({ setup: 'bodyweight', profile: { equipment: kit } });
  [freeProgram, bodyweight].forEach((c) => CATALOG.forEach((e) => assert.strictEqual(SE.canUseRow(c, e), EF.isEquipmentFreeExercise(e), c.kind + ' ' + e.name)));
});
