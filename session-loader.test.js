/* Roadmap 4.3.9H phase 6 (draft, activation off) — the session loader against the real Muscle Gain home
 * fixtures: variant rows shaped like program_routine_variants. Nothing is fetched or written. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const PV = require('./program-variants.js');
const SE = require('./session-equipment.js');
const SL = require('./session-loader.js');
const H = require('./benchmarks/muscle-gain-home.js');
const { SESSIONS, PLANS } = require('./benchmarks/muscle-gain-duration-fixtures.js');

const HOME = H.generate();
const KEYS = H.SESSION_KEYS;
const VARIANTS = Object.freeze(KEYS.map((k) => Object.freeze({
  id: 'v-' + k, program_routine_id: 'pr-' + k, setup: 'home', routine_id: 'rt-' + k,
  length_plan: HOME[k].plan, slot_spec: HOME[k].slots })));
const PROFILE = Object.freeze({ equipment: Object.freeze(['dumbbells', 'resistance_bands']), gym_access: 'home_basic',
  workout_minutes: 45, training_days: 3, training_experience: 'beginner' });
const key = KEYS[0];
const base = (over) => Object.freeze(Object.assign({ enabled: true, entitled: true, programSlug: 'muscle_gain', sessionKey: key,
  programRoutineId: 'pr-' + key, variants: VARIANTS, profile: PROFILE }, over || {}));
const load = (over) => SL.loadSession(base(over));

test('activation off (as shipped) and equipment-free Programs: the baseline, unchanged, whatever else is true', () => {
  [undefined, false, 'true', 1, null].forEach((enabled) => {
    const r = load({ enabled });
    assert.deepStrictEqual([r.status, r.setup, r.variant, r.reason], ['baseline', 'gym', null, 'off']);
    assert.deepStrictEqual(Object.assign({}, r.adaptContext), { setup: 'gym', lengthMin: 45 });
  });
  const free = load({ equipmentFreeProgram: true });
  assert.deepStrictEqual([free.status, free.reason, free.context.kind], ['baseline', 'equipment_free_program', 'equipment_free']);
  assert.strictEqual(SL.loadSession().status, 'baseline');
});

test('a home profile gets the variant for THIS session with the home plan context', () => {
  const r = load();
  assert.deepStrictEqual([r.status, r.setup, r.context.kind], ['variant', 'home', 'home']);
  assert.strictEqual(r.variant.id, 'v-' + key);
  assert.deepStrictEqual(Object.assign({}, r.identity), { key: 'muscle_gain:' + key, programSlug: 'muscle_gain', sessionKey: key,
    setup: 'home', programRoutineId: 'pr-' + key, variantId: 'v-' + key, routineId: 'rt-' + key });
  const c = r.adaptContext;
  assert.deepStrictEqual([c.setup, c.lengthMin, c.experience, c.trainingDays], ['home', 45, 'beginner', 3]);
  assert.deepStrictEqual(c.inventory.items, ['dumbbells', 'resistance_bands']);
  assert.strictEqual(c.slots, VARIANTS[0].slot_spec);
});

test('frequency, usual length, experience and equipment each reach the plan context; a chosen length is today only', () => {
  assert.strictEqual(load({ profile: Object.assign({}, PROFILE, { workout_minutes: 90 }) }).adaptContext.lengthMin, 90);
  assert.strictEqual(load({ profile: Object.assign({}, PROFILE, { workout_minutes: null }) }).adaptContext.lengthMin, 60, 'unset usual length = 60');
  assert.strictEqual(load({ lengthMin: 30 }).adaptContext.lengthMin, 30, 'today\'s chip wins');
  assert.strictEqual(load({ lengthMin: 50 }).adaptContext.lengthMin, 45, 'a length that is not offered is ignored');
  [['advanced', 'advanced'], ['intermediate', 'intermediate'], ['expert', null], [undefined, null]].forEach(([x, want]) =>
    assert.strictEqual(load({ profile: Object.assign({}, PROFILE, { training_experience: x }) }).adaptContext.experience, want));
  [[2, 2], [6, 6], [7, null], ['4', 4], [null, null]].forEach(([x, want]) =>
    assert.strictEqual(load({ profile: Object.assign({}, PROFILE, { training_days: x }) }).adaptContext.trainingDays, want));
  assert.strictEqual(load({ profile: Object.assign({}, PROFILE, { equipment: ['dumbbells'] }) }).adaptContext.inventory.items.join(), 'dumbbells');
});

test('identity does not depend on the setup: switching setup keeps the same session and day', () => {
  const home = load();
  const gym = load({ requestedSetup: 'gym' });
  assert.strictEqual(gym.status, 'baseline');
  assert.strictEqual(home.identity.key, gym.identity.key);
  assert.strictEqual(gym.identity.variantId, null);
  assert.notStrictEqual(home.identity.setup, gym.identity.setup);
  KEYS.forEach((k) => assert.strictEqual(SL.loadSession(base({ sessionKey: k, programRoutineId: 'pr-' + k })).identity.key, 'muscle_gain:' + k));
});

test('today-only setup: validated, never written, and a started workout keeps the setup it began with', () => {
  assert.strictEqual(load({ requestedSetup: 'gym' }).setup, 'gym');
  assert.strictEqual(load({ requestedSetup: 'home' }).status, 'variant');
  const bw = load({ requestedSetup: 'bodyweight' });
  assert.deepStrictEqual([bw.status, bw.reason], ['blocked', 'no_variant_for_setup'], 'no bodyweight variants exist yet: never a silent gym session');
  assert.strictEqual(bw.message, SL.MESSAGES.no_variant_for_setup);
  ['outdoors', '', 'HOME', 7, {}].forEach((x) => assert.deepStrictEqual([load({ requestedSetup: x }).status, load({ requestedSetup: x }).reason], ['blocked', 'invalid_setup'], JSON.stringify(x)));
  // Started: the stored setup wins; a new request is ignored; nothing stored stays "no choice".
  const started = load({ started: true, storedSetup: 'home', requestedSetup: 'gym' });
  assert.deepStrictEqual([started.status, started.setup], ['variant', 'home']);
  assert.strictEqual(load({ started: true, storedSetup: 'gym', requestedSetup: 'home' }).status, 'baseline');
  assert.strictEqual(load({ started: true, requestedSetup: 'gym' }).setup, 'home', 'no stored choice: the profile decides, a late request is ignored');
  assert.deepStrictEqual(Object.assign({}, SL.resolveToday({ started: true, storedSetup: 'home', requested: 'gym' })), { setup: 'home', locked: true, source: 'stored' });
  assert.deepStrictEqual(Object.assign({}, SL.resolveToday({ requested: 'gym' })), { setup: 'gym', locked: false, source: 'requested' });
});

test('NULL vs empty equipment, gym profiles and invalid lists keep the SessionEquipment contract', () => {
  const eq = (equipment, gym_access) => load({ profile: Object.assign({}, PROFILE, { equipment, gym_access }) });
  assert.strictEqual(eq(null, 'full_gym').status, 'baseline', 'unset derives from gym_access, as today');
  assert.strictEqual(eq(undefined, 'home_basic').reason, 'equipment_not_set');
  const none = eq([], 'full_gym');
  assert.deepStrictEqual([none.status, none.reason], ['blocked', 'no_variant_for_setup'], '[] is an answer: owns nothing, never the gym');
  assert.strictEqual(eq(['full_gym'], 'bodyweight').status, 'baseline');
  assert.strictEqual(eq('dumbbells', 'full_gym').reason, 'invalid_equipment');
  // A bands-only home keeps its home variant (variant selection is not the dumbbell minimum).
  assert.strictEqual(eq(['resistance_bands'], 'home_basic').status, 'variant');
});

test('unmanaged and legacy sessions, and Programs without variants, are the baseline untouched', () => {
  const legacy = load({ sessionKey: 'push', programRoutineId: 'pr-push' });
  assert.deepStrictEqual([legacy.status, legacy.reason, legacy.setup], ['baseline', 'gym_only_session', 'gym']);
  const none = load({ variants: [] });
  assert.deepStrictEqual([none.status, none.reason], ['baseline', 'no_variants']);
  // Even with a home-only profile, an unmanaged session is not blocked or rewritten.
  assert.strictEqual(load({ variants: [], profile: { equipment: [], gym_access: 'bodyweight' } }).status, 'baseline');
});

test('fails closed: variants that could not load, no entitlement, a missing variant row, a missing engine', () => {
  const lost = load({ variants: null });
  assert.deepStrictEqual([lost.status, lost.reason, lost.message], ['blocked', 'variants_unavailable', SL.MESSAGES.variants_unavailable]);
  assert.strictEqual(load({ variants: undefined }).status, 'blocked');
  assert.strictEqual(load({ variants: undefined, enabled: false }).status, 'baseline', 'flag off: a failed load changes nothing');
  [undefined, false, 'true', 1, null].forEach((entitled) => assert.deepStrictEqual([load({ entitled }).status, load({ entitled }).reason], ['blocked', 'not_entitled']));
  const partial = load({ variants: VARIANTS.filter((v) => v.program_routine_id !== 'pr-' + key).concat([Object.assign({}, VARIANTS[1], { program_routine_id: 'pr-other', setup: 'home' })]) });
  assert.strictEqual(partial.status, 'baseline', 'a session with no variant rows of its own is gym-only');
  const wrongSetup = load({ variants: VARIANTS.map((v) => Object.assign({}, v, { setup: 'bodyweight' })) });
  assert.deepStrictEqual([wrongSetup.status, wrongSetup.reason], ['blocked', 'variant_missing']);
});

test('the answer is frozen and no input is mutated', () => {
  const input = base();
  const before = JSON.stringify(input);
  const r = SL.loadSession(input);
  assert.strictEqual(JSON.stringify(input), before);
  assert.ok(Object.isFrozen(r) && Object.isFrozen(r.identity) && Object.isFrozen(r.adaptContext));
  assert.throws(() => { 'use strict'; r.status = 'x'; }, TypeError);
});

test('build: a variant session is exactly the engine run on the variant; the baseline is the gym build, unchanged', () => {
  KEYS.forEach((k) => {
    const r = SL.loadSession(base({ sessionKey: k, programRoutineId: 'pr-' + k }));
    const viaLoader = SL.build(r, HOME[k].routine, null);
    const direct = PV.adaptSession(HOME[k].routine, HOME[k].plan, { setup: 'home', inventory: r.adaptContext.inventory,
      experience: 'beginner', trainingDays: 3, lengthMin: 45, slots: HOME[k].slots });
    assert.deepStrictEqual(viaLoader, direct, k);
    assert.ok(viaLoader.exercises.length > 0, k);
  });
  // Baseline (gym): same as the gym build on the gym fixtures.
  const gk = Object.keys(SESSIONS).find((k) => PLANS[k]);
  const g = SL.loadSession(base({ requestedSetup: 'gym', lengthMin: 60 }));
  assert.deepStrictEqual(SL.build(g, SESSIONS[gk], PLANS[gk]), PV.adaptSession(SESSIONS[gk], PLANS[gk], { setup: 'gym', lengthMin: 60 }));
  assert.strictEqual(SL.build({ status: 'blocked', adaptContext: null }, [], null), null);
  assert.strictEqual(SL.build(null, [], null), null);
});

test('the loader never decides equipment itself and stays inert', () => {
  const src = fs.readFileSync('session-loader.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/canPerform|hasHomeMinimum|normalizeInventory|equipmentCandidateFilter/.test(src), 'equipment comes from SessionEquipment only');
  assert.ok(!/\b(fetch|localStorage|sessionStorage|document\.|window\.|supabase|Date\.now|new Date)\b/.test(src));
  assert.ok(SE.resolveContext && PV.adaptSession);
});

test('setupOptions: gym baseline plus each variant setup for THIS session; nothing to switch without variants', () => {
  assert.deepStrictEqual(SL.setupOptions(VARIANTS, 'pr-' + key), ['gym', 'home']);
  assert.deepStrictEqual(SL.setupOptions(VARIANTS, 'pr-other'), []);
  assert.deepStrictEqual(SL.setupOptions([], 'pr-' + key), []);
  assert.deepStrictEqual(SL.setupOptions(null, 'pr-' + key), [], 'a failed variant load offers no switch');
  const dup = VARIANTS.concat([VARIANTS[0]]);
  assert.deepStrictEqual(SL.setupOptions(dup, 'pr-' + key), ['gym', 'home'], 'a setup is listed once');
  assert.deepStrictEqual(SL.setupOptions([{ program_routine_id: 'pr-' + key, setup: 7 }], 'pr-' + key), []);
});

test('fitOf: personalized only for a session in the weekly plan; unknown schedule is standard', () => {
  const SLm = require('./session-loader.js');
  assert.equal(SLm.fitOf({ sessionKey: 'full_a', scheduleKeys: ['full_a', 'full_b'] }), 'personalized');
  assert.equal(SLm.fitOf({ sessionKey: 'full_a', scheduleKeys: ['upper_a', 'lower_a'] }), 'standard');
  for (const k of [undefined, null, 'full_a', {}]) assert.equal(SLm.fitOf({ sessionKey: 'full_a', scheduleKeys: k }), 'standard');
});
