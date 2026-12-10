// nutrition.js — editing a logged food's servings keeps grams/fiber/sugar consistent.
// A plain edit (no fresh source pick) used to rescale calories/protein/carbs/fat but
// leave grams/fiber/sugar at the old totals. These tests pin the correction:
// known totals rescale by new/old servings, unknown (null) values stay unknown,
// nothing is written when the current row cannot be read, and a fresh source pick
// or a new log never takes this path. Run via `npm test` (node --test). No network, no DB.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

/* ── minimal browser globals (same harness as food-quarantine.test.js) ── */
const els = {};
function el(id) {
  if (!els[id]) els[id] = { id, value: '', innerHTML: '', textContent: '', style: {}, title: '',
    classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, appendChild() {}, options: [] };
  return els[id];
}
global.window = global;
global.document = { getElementById: el, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] };
global.fetch = async () => { throw new Error('no network in these tests'); };
global.supabaseClient = {
  auth: { getSession: async () => ({ data: { session: { access_token: 't', user: { id: 'u1' } } } }) },
  from: () => { throw new Error('DB must not be touched'); },
};
['food-core.js', 'food-quarantine.js', 'food-display.js', 'food-ranking.js', 'food-memory.js', 'food-meal.js', 'nutrition.js'].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), { filename: f });
});

// A fake food_logs table: `current` answers the pre-read, `writes` records each write.
function fakeLogs(current, opts) {
  opts = opts || {};
  const calls = { reads: 0, writes: [] };
  supabaseClient.from = function (table) {
    assert.strictEqual(table, 'food_logs');
    let mode = null, payload = null, cols = null;
    const q = {
      select(c) { if (!mode) { mode = 'read'; cols = c; } return q; },
      update(v) { mode = 'update'; payload = v; return q; },
      insert(v) { mode = 'insert'; payload = v; return q; },
      eq() { return q; },
      async maybeSingle() {
        calls.reads++;
        assert.strictEqual(cols, 'servings, grams, fiber, sugar');
        if (opts.readThrows) throw new Error('network down');
        if (opts.readError) return { data: null, error: { message: 'denied' } };
        return { data: current, error: null };
      },
      async single() { calls.writes.push({ mode, row: payload }); return { data: Object.assign({ id: 'log1' }, payload), error: null }; },
    };
    return q;
  };
  return calls;
}
const origUpsert = nuUpsertFood;
test.beforeEach(() => { global.nuUpsertFood = async () => null; });
test.afterEach(() => { global.nuUpsertFood = origUpsert; supabaseClient.from = () => { throw new Error('DB must not be touched'); }; });

/* ── the pure rescale rule ─────────────────────────────────────────────── */
test('known totals rescale by new/old servings', () => {
  assert.deepStrictEqual(nuRescaleServingTotals({ servings: 2, grams: 80, fiber: 4, sugar: 18 }, 1),
    { grams: 40, fiber: 2, sugar: 9 });
  assert.deepStrictEqual(nuRescaleServingTotals({ servings: 1, grams: 28.5, fiber: 1.1, sugar: 0 }, 1.5),
    { grams: 42.8, fiber: 1.7, sugar: 0 });
});

test('unknown values stay unknown (never become 0)', () => {
  assert.deepStrictEqual(nuRescaleServingTotals({ servings: 2, grams: null, fiber: 4, sugar: undefined }, 3), { fiber: 6 });
  assert.deepStrictEqual(nuRescaleServingTotals({ servings: 2, grams: '', fiber: 'n/a', sugar: null }, 3), null);
});

test('nothing to write when servings are unchanged or unusable', () => {
  assert.strictEqual(nuRescaleServingTotals({ servings: 2, grams: 80 }, 2), null);
  assert.strictEqual(nuRescaleServingTotals({ servings: 0, grams: 80 }, 1), null);
  assert.strictEqual(nuRescaleServingTotals({ servings: null, grams: 80 }, 1), null);
  assert.strictEqual(nuRescaleServingTotals({ servings: 2, grams: 80 }, 0), null);
  assert.strictEqual(nuRescaleServingTotals(null, 1), null);
});

/* ── nuSaveLog edit path ───────────────────────────────────────────────── */
test('a plain servings edit writes rescaled grams/fiber/sugar alongside the macros', async () => {
  const calls = fakeLogs({ servings: 2, grams: 80, fiber: 4, sugar: 18 });
  const res = await nuSaveLog('u1', { id: 'log1', name: 'Granola Bar', date: '2026-12-01', meal: 'breakfast',
    servings: 1, calories: 190, protein: 4, carbs: 29, fat: 7 });
  assert.ifError(res.error);
  assert.strictEqual(calls.reads, 1);
  assert.strictEqual(calls.writes.length, 1);
  const row = calls.writes[0].row;
  assert.strictEqual(calls.writes[0].mode, 'update');
  assert.deepStrictEqual([row.calories, row.protein, row.carbs, row.fat], [190, 4, 29, 7]);
  assert.deepStrictEqual([row.grams, row.fiber, row.sugar], [40, 2, 9]);
  ['source', 'usda_fdc_id', 'gtin_upc', 'raw_source_data', 'serving_amount', 'serving_unit', 'serving_description']
    .forEach((k) => assert.ok(!Object.hasOwn(row, k), k + ' must not be written on a plain edit'));
});

test('a plain edit of a manual food (no grams/fiber/sugar stored) writes none of them', async () => {
  const calls = fakeLogs({ servings: 1, grams: null, fiber: null, sugar: null });
  await nuSaveLog('u1', { id: 'log1', name: 'My Shake', date: '2026-12-01', meal: 'snack', servings: 2, calories: 200 });
  const row = calls.writes[0].row;
  ['grams', 'fiber', 'sugar'].forEach((k) => assert.ok(!Object.hasOwn(row, k)));
});

test('a failed or missing read stops the edit before any food or log write', async () => {
  for (const opts of [{ readError: true }, { readThrows: true }, {}]) {
    const calls = fakeLogs(null, opts);
    let foodWrites = 0;
    global.nuUpsertFood = async () => { foodWrites++; return null; };
    const origErr = console.error; console.error = () => {};
    try {
      const res = await nuSaveLog('u1', { id: 'log1', name: 'Granola Bar', date: '2026-12-01', meal: 'breakfast', servings: 1, calories: 190 });
      assert.ok(res.error);
      assert.match(res.error.message, /try again/i);
      assert.strictEqual(calls.writes.length, 0);
      assert.strictEqual(foodWrites, 0);
    } finally { console.error = origErr; }
  }
});

test('an unusable stored serving count with known totals stops the edit', async () => {
  const calls = fakeLogs({ servings: 0, grams: 80, fiber: null, sugar: null });
  const origErr = console.error; console.error = () => {};
  try {
    const res = await nuSaveLog('u1', { id: 'log1', name: 'Granola Bar', servings: 1, calories: 190 });
    assert.ok(res.error);
    assert.strictEqual(res.error.code, 'NU_INVALID_STORED_SERVINGS');
    assert.match(res.error.message, /search.*again.*delete.*re-log/i);
    assert.strictEqual(calls.writes.length, 0);
  } finally { console.error = origErr; }
});

test('the edit form explains how to recover from invalid stored servings', async () => {
  fakeLogs({ servings: 0, grams: 80, fiber: null, sugar: null });
  el('nuFoodId').value = 'log1'; el('nuName').value = 'Granola Bar';
  el('nuMeal').value = 'breakfast'; el('nuServings').value = '1';
  el('nuCalories').value = '190'; el('nuProtein').value = '4';
  el('nuCarbs').value = '29'; el('nuFat').value = '7';
  nu_pendingSource = null; nu_existingSource = null;
  const messages = [];
  const origToast = global.showToast, origErr = console.error;
  global.showToast = message => messages.push(message); console.error = () => {};
  try {
    await nuSave();
    assert.match(messages[0], /search.*again.*delete.*re-log/i);
  } finally { global.showToast = origToast; console.error = origErr; }
});

test('an edit with a fresh source pick uses the source values and skips the read', async () => {
  const calls = fakeLogs({ servings: 2, grams: 999, fiber: 999, sugar: 999 });
  await nuSaveLog('u1', { id: 'log1', name: 'Oats', date: '2026-12-01', meal: 'breakfast', servings: 2,
    calories: 379, protein: 13, carbs: 68, fat: 7,
    src: { usda_fdc_id: '100001', name: 'Oats', grams: 100, fiber: 10, sugar: 1 } });
  assert.strictEqual(calls.reads, 0);
  const row = calls.writes[0].row;
  assert.deepStrictEqual([row.grams, row.fiber, row.sugar], [200, 20, 2]);
});

test('a new log never reads an existing row', async () => {
  const calls = fakeLogs({ servings: 2, grams: 80 });
  await nuSaveLog('u1', { name: 'My Shake', date: '2026-12-01', meal: 'snack', servings: 1, calories: 200 });
  assert.strictEqual(calls.reads, 0);
  assert.strictEqual(calls.writes[0].mode, 'insert');
});

test('a quarantined source is still refused before any read or write', async () => {
  const calls = fakeLogs({ servings: 2, grams: 80 });
  const res = await nuSaveLog('u1', { id: 'log1', name: 'Mayo', servings: 1, calories: 680, src: { usda_fdc_id: 2758986 } });
  assert.ok(res.error);
  assert.strictEqual(calls.reads, 0);
  assert.strictEqual(calls.writes.length, 0);
});
