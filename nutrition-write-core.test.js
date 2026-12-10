// nutrition-write-core.js — edit planning for the trusted nutrition write boundary.
// Pure: no network, no DB. Run via `npm test` (node --test).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const core = require('./food-core.js');
const quarantine = require('./food-quarantine.js');
const { nwPlanEdit, NW_EDIT_PROTOCOL } = require('./nutrition-write-core.js');

const deps = { core, quarantine };
const LOG = '11111111-1111-4111-8111-111111111111';

function row(over) {
  return Object.assign({ id: LOG, edit_revision: 4, servings: 1, calories: 150, protein: 5, carbs: 27, fat: 3,
    grams: 40, fiber: null, sugar: 0, source: 'manual', usda_fdc_id: null, gtin_upc: null, raw_source_data: null,
    food_id: null, values_modified: null }, over);
}
function req(over) {
  return Object.assign({ protocol: NW_EDIT_PROTOCOL, log_id: LOG, revision: '4', name: 'Oats', date: '2026-12-02',
    meal: 'breakfast', servings: 2, per_serving: { calories: 150, protein: 5, carbs: 27, fat: 3 },
    food_revision: 'absent' }, over);
}

test('quarantine rules version is pinned to the entries (bump NQ_RULES_VERSION when they change)', () => {
  const fp = crypto.createHash('sha256').update(JSON.stringify(quarantine.NQ_ENTRIES)).digest('hex');
  assert.deepStrictEqual([quarantine.NQ_RULES_VERSION, fp],
    ['2026-12-03.1', crypto.createHash('sha256').update(JSON.stringify([{
      key: 'usda:2758986', name: 'Mayonnaise, Regular (USDA Foundation)',
      reason: 'USDA record reports no calories, fat or carbs; logged as 0 kcal.', since: '2026-12-03',
      replacement: 'usda:171009' }])).digest('hex')]);
});

test('manual log: shared math, known totals rescale, unknown stays unknown, version-aware same-named food', () => {
  const out = nwPlanEdit(row(), req(), deps);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.rules_version, quarantine.NQ_RULES_VERSION);
  assert.deepStrictEqual(out.rpc, {
    p_log_id: LOG, p_expected_revision: 4,
    p_log: { name: 'Oats', date: '2026-12-02', meal: 'breakfast', servings: 2, calories: 300, protein: 10, carbs: 54,
      fat: 6, grams: 80, sugar: 0, food_link: 'reusable' },
    p_food: { name: 'Oats', mode: 'same_name', expected_revision: null, default_calories: 150, default_protein: 5, default_carbs: 27, default_fat: 3 },
    p_source: null,
  });
  assert.strictEqual('fiber' in out.rpc.p_log, false, 'unknown fiber must not be sent');
  assert.strictEqual('values_modified' in out.rpc.p_log, false, 'manual logs carry no provider comparison');
  assert.strictEqual(nwPlanEdit(row(), req({ food_revision: '7' }), deps).rpc.p_food.expected_revision, 7);
});

test('provider log: never touches a definition, keeps link; servings-only edit is not "modified"', () => {
  const usda = row({ source: 'usda', usda_fdc_id: '169756', name: 'Rice', calories: 200, protein: 4, carbs: 45, fat: 0.4,
    grams: 158, fiber: 0.6, sugar: null, values_modified: false });
  const same = nwPlanEdit(usda, req({ name: 'Rice', food_revision: undefined, per_serving: { calories: 200, protein: 4, carbs: 45, fat: 0.4 } }), deps);
  assert.strictEqual(same.ok, true);
  assert.strictEqual(same.rpc.p_food, null);
  assert.strictEqual(same.rpc.p_log.food_link, 'keep');
  assert.strictEqual('values_modified' in same.rpc.p_log, false);
  assert.deepStrictEqual([same.rpc.p_log.grams, same.rpc.p_log.fiber, 'sugar' in same.rpc.p_log], [316, 1.2, false]);
  const changed = nwPlanEdit(usda, req({ name: 'Rice', food_revision: undefined, per_serving: { calories: 180, protein: 4, carbs: 45, fat: 0.4 } }), deps);
  assert.strictEqual(changed.rpc.p_log.values_modified, true);
  assert.strictEqual(nwPlanEdit(usda, req({ name: 'Rice', food_revision: '1' }), deps).status, 'invalid_input',
    'a provider log cannot target a reusable definition implicitly');
});

test('save as your own food: separate manual definition for provider and manual logs', () => {
  const usda = row({ source: 'usda', usda_fdc_id: '169756', calories: 200, protein: 4, carbs: 45, fat: 0.4 });
  const out = nwPlanEdit(usda, req({ name: 'Rice (my version)', food_revision: undefined,
    per_serving: { calories: 180, protein: 4, carbs: 40, fat: 0.4 }, save_as: { name: 'Rice (my version)', food_revision: 'absent' } }), deps);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.rpc.p_log.food_link, 'reusable');
  assert.strictEqual(out.rpc.p_log.values_modified, true);
  assert.deepStrictEqual(out.rpc.p_food, { name: 'Rice (my version)', mode: 'save_as', expected_revision: null, default_calories: 180,
    default_protein: 4, default_carbs: 40, default_fat: 0.4 });
  for (const bad of [{ name: ' ', food_revision: 'absent' }, { name: 'x', food_revision: '0' }, { name: 'x' },
    { name: 'x', food_revision: 'absent', extra: 1 }, 'x']) {
    assert.strictEqual(nwPlanEdit(usda, req({ save_as: bad, food_revision: undefined }), deps).field, 'save_as');
  }
});

test('quarantined and community history keep their link; quarantine module missing fails closed', () => {
  const bad = row({ source: 'usda', usda_fdc_id: '2758986', calories: 0, protein: 0, carbs: 0, fat: 0 });
  const q = nwPlanEdit(bad, req({ food_revision: undefined }), deps);
  assert.deepStrictEqual([q.ok, q.rpc.p_log.food_link, q.rpc.p_food], [true, 'keep', null]);
  const off = nwPlanEdit(row({ source: 'off', gtin_upc: '00731234500015' }), req({ food_revision: undefined }), deps);
  assert.deepStrictEqual([off.rpc.p_log.food_link, off.rpc.p_food], ['keep', null]);
  assert.strictEqual(nwPlanEdit(row(), req(), { core }).status, 'unavailable');
  assert.strictEqual(nwPlanEdit(row(), req(), { core: {}, quarantine }).status, 'unavailable');
});

test('stale, missing and outdated-protocol requests are refused before any write', () => {
  assert.deepStrictEqual(nwPlanEdit(row({ edit_revision: 5 }), req(), deps), { ok: false, status: 'conflict', kind: 'log' });
  assert.deepStrictEqual(nwPlanEdit(null, req(), deps), { ok: false, status: 'not_found' });
  assert.strictEqual(nwPlanEdit(row(), req({ protocol: 0 }), deps).status, 'refresh_required');
  assert.strictEqual(nwPlanEdit(row(), Object.assign(req(), { protocol: undefined }), deps).status, 'refresh_required');
});

test('invalid stored servings with known totals stop the edit with the existing message', () => {
  const out = nwPlanEdit(row({ servings: 0 }), req(), deps);
  assert.strictEqual(out.status, 'invalid_stored_servings');
  assert.match(out.message, /invalid serving count/);
  assert.strictEqual(nwPlanEdit(row({ servings: 0, grams: null, sugar: null }), req(), deps).ok, true);
});

test('every malformed field is refused, never coerced', () => {
  const cases = [
    [{ log_id: 'x' }, 'log_id'], [{ revision: '0' }, 'revision'], [{ revision: 4 }, 'revision'],
    [{ revision: '99999999999999999' }, 'revision'], [{ name: '' }, 'name'], [{ name: 5 }, 'name'],
    [{ date: '12/02/2026' }, 'date'], [{ meal: 'brunch' }, 'meal'], [{ servings: 0 }, 'servings'],
    [{ servings: '2' }, 'servings'], [{ servings: Infinity }, 'servings'],
    [{ per_serving: { calories: 1, protein: 1, carbs: 1 } }, 'per_serving'],
    [{ per_serving: { calories: -1, protein: 1, carbs: 1, fat: 1 } }, 'calories'],
    [{ per_serving: { calories: '1', protein: 1, carbs: 1, fat: 1 } }, 'calories'],
    [{ per_serving: { calories: 1, protein: NaN, carbs: 1, fat: 1 } }, 'protein'],
    [{ user_id: 'spoof' }, 'request'], [{ food_revision: 'nope' }, 'food_revision'],
    [{ name: '\t\n' }, 'name'], [{ name: 'x'.repeat(201) }, 'name'], [{ servings: 10001 }, 'servings'],
    [{ servings: 1e-9 }, 'servings'], [{ per_serving: { calories: 1e7, protein: 1, carbs: 1, fat: 1 } }, 'calories'],
    [{ per_serving: { calories: 1.0000001, protein: 1, carbs: 1, fat: 1 } }, 'calories'],
  ];
  for (const [over, field] of cases) {
    const out = nwPlanEdit(row(), req(over), deps);
    assert.deepStrictEqual([out.ok, out.status, out.field], [false, 'invalid_input', field], JSON.stringify(over));
  }
  assert.strictEqual(nwPlanEdit(row(), null, deps).field, 'request');
  assert.strictEqual(nwPlanEdit(row(), [], deps).field, 'request');
});

/* ── inserts and source replacement (provider picks) ─────────────────────── */
const panel = require('./api/_panel.js');
const { nwPlanInsert } = require('./nutrition-write-core.js');
const fullDeps = { core, quarantine, panel };
const NEW = '22222222-2222-4222-8222-222222222222';
const banana = { source: 'usda', usda_fdc_id: '173944', brand: null, serving_description: '1 medium', serving_amount: 1,
  serving_unit: 'medium', grams: 118, fiber: 3.1, sugar: null, data_type: 'SR Legacy', raw: { fdcId: 173944 } };
function ins(over) {
  return Object.assign({ protocol: 1, action: 'insert', log_id: NEW, name: 'Banana, raw', date: '2026-12-04', meal: 'snack',
    servings: 2, per_serving: { calories: 105, protein: 1.3, carbs: 27, fat: 0.4 }, source: banana }, over);
}

test('insert, provider pick: shared math, null-aware fiber/sugar, provenance, no personal food', () => {
  const out = nwPlanInsert(ins(), fullDeps);
  assert.strictEqual(out.ok, true);
  assert.deepStrictEqual(out.rpc.p_log, { name: 'Banana, raw', date: '2026-12-04', meal: 'snack', servings: 2, calories: 210,
    protein: 2.6, carbs: 54, fat: 0.8, grams: 236, fiber: 6.2, sugar: null });
  assert.deepStrictEqual(out.rpc.p_source, { source: 'usda', usda_fdc_id: '173944', serving_description: '1 medium',
    serving_amount: 1, serving_unit: 'medium', raw: { fdcId: 173944 } });
  assert.strictEqual(out.rpc.p_food, null);
  assert.strictEqual(nwPlanInsert(ins({ source: Object.assign({}, banana, { sugar: 0 }) }), fullDeps).rpc.p_log.sugar, 0,
    'a reported zero stays zero');
});

test('insert, manual entry: unknown supplemental values are not invented; same-name personal food', () => {
  const out = nwPlanInsert(ins({ name: 'Shake', source: null, food_revision: 'absent',
    per_serving: { calories: 160, protein: 30, carbs: 4, fat: 3 } }), fullDeps);
  assert.deepStrictEqual(out.rpc.p_source, { source: 'manual' });
  assert.deepStrictEqual(['grams', 'fiber', 'sugar'].filter((k) => k in out.rpc.p_log), []);
  assert.deepStrictEqual([out.rpc.p_food.mode, out.rpc.p_food.expected_revision], ['same_name', null]);
  assert.strictEqual(nwPlanInsert(ins({ source: null }), fullDeps).field, 'food_revision');
});

test('integrity: quarantined identities and implausible provider panels are refused; manual entries never are', () => {
  const mayo = Object.assign({}, banana, { usda_fdc_id: '2758986', grams: 15, fiber: 0, sugar: 0 });
  assert.deepStrictEqual(nwPlanInsert(ins({ source: mayo, per_serving: { calories: 0, protein: 0, carbs: 0, fat: 0 } }), fullDeps),
    { ok: false, status: 'quarantined' });
  const zeroKcalLabel = { source: 'off', gtin_upc: '00731234500015', grams: 90, fiber: 0, sugar: 20, data_type: null };
  assert.deepStrictEqual(nwPlanInsert(ins({ source: zeroKcalLabel, per_serving: { calories: 0, protein: 3, carbs: 26, fat: 13 } }), fullDeps),
    { ok: false, status: 'implausible' });
  assert.strictEqual(nwPlanInsert(ins({ source: null, food_revision: 'absent', per_serving: { calories: 0, protein: 3, carbs: 26, fat: 13 } }),
    fullDeps).ok, true, 'manual values are the member\'s own');
  assert.strictEqual(nwPlanInsert(ins(), { core, quarantine }).status, 'unavailable', 'no plausibility rules → fail closed');
});

test('provider source objects are closed and explicit (v2: every supplemental value present)', () => {
  const bad = [Object.assign({}, banana, { sugar: undefined }), Object.assign({}, banana, { usda_fdc_id: '12;drop' }),
    Object.assign({}, banana, { extra: 1 }), Object.assign({}, banana, { source: 'manual' }), { source: 'off', grams: null, fiber: null, sugar: null },
    Object.assign({}, banana, { raw: [1] })];
  for (const src of bad) {
    const s = JSON.parse(JSON.stringify(src));
    if ('sugar' in src && src.sugar === undefined) delete s.sugar;
    assert.strictEqual(nwPlanInsert(ins({ source: s }), fullDeps).field, 'source', JSON.stringify(s));
  }
  assert.strictEqual(nwPlanInsert(ins({ action: 'edit' }), fullDeps).field, 'action');
});

test('edit with a fresh pick replaces provenance (food_link keep), checked like an insert', () => {
  const out = nwPlanEdit(row(), req({ source: banana, food_revision: undefined, name: 'Banana, raw', servings: 1,
    per_serving: { calories: 105, protein: 1.3, carbs: 27, fat: 0.4 } }), fullDeps);
  assert.strictEqual(out.ok, true);
  assert.deepStrictEqual([out.rpc.p_log.food_link, out.rpc.p_log.grams, out.rpc.p_log.fiber, out.rpc.p_log.sugar, out.rpc.p_source.source, out.rpc.p_food],
    ['keep', 118, 3.1, null, 'usda', null]);
  assert.strictEqual('values_modified' in out.rpc.p_log, false, 'the database marks fresh provider values as not modified');
  const mayo = Object.assign({}, banana, { usda_fdc_id: '2758986' });
  assert.strictEqual(nwPlanEdit(row(), req({ source: mayo, food_revision: undefined }), fullDeps).status, 'quarantined');
});

test('review fixes: control characters and a zero serving amount are refused, never passed on', () => {
  assert.strictEqual(nwPlanInsert(ins({ name: 'Bar\u0000' }), fullDeps).field, 'name');
  assert.strictEqual(nwPlanInsert(ins({ source: Object.assign({}, banana, { brand: 'A\u0007' }) }), fullDeps).field, 'source');
  assert.strictEqual(nwPlanInsert(ins({ source: Object.assign({}, banana, { serving_amount: 0 }) }), fullDeps).field, 'source');
  assert.strictEqual('values_modified' in nwPlanInsert(ins(), fullDeps).rpc.p_log, false, 'inserts never claim a marker');
});

test('review fix: provider panels with an unknown serving weight still get the weight-free checks', () => {
  const noWeight = (extra) => Object.assign({}, banana, { grams: null, fiber: null, sugar: null }, extra || {});
  const plan = (src, per) => nwPlanInsert(ins({ source: src, per_serving: per }), fullDeps);
  // A consistent panel passes and is stored with grams null (the marker that only these checks ran).
  const ok = plan(noWeight(), { calories: 105, protein: 1.3, carbs: 27, fat: 0.4 });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.rpc.p_log.grams, null);
  // Energy far from the macros, energy with no macros, and negative values are refused.
  assert.strictEqual(plan(noWeight(), { calories: 900, protein: 1, carbs: 2, fat: 0 }).status, 'implausible');
  assert.strictEqual(plan(noWeight(), { calories: 250, protein: 0, carbs: 0, fat: 0 }).status, 'implausible');
  assert.strictEqual(plan(noWeight({ fiber: -3 }), { calories: 105, protein: 1.3, carbs: 27, fat: 0.4 }).ok, false);
  // Label-derived (OFF) panels use the label rule.
  const off = { source: 'off', gtin_upc: '00731234500015', grams: null, fiber: null, sugar: null };
  assert.strictEqual(plan(off, { calories: 0, protein: 3, carbs: 26, fat: 13 }).status, 'implausible');
  assert.strictEqual(plan(off, { calories: 233, protein: 3, carbs: 26, fat: 13 }).ok, true);
});
