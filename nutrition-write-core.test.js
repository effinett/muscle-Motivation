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
    p_food: { name: 'Oats', expected_revision: null, default_calories: 150, default_protein: 5, default_carbs: 27, default_fat: 3 },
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
  assert.deepStrictEqual(out.rpc.p_food, { name: 'Rice (my version)', expected_revision: null, default_calories: 180,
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
