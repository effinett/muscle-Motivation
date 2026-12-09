// nutrition.js — draft write-boundary edit path (flag-gated). No network, no DB.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const els = {};
function el(id) {
  if (!els[id]) els[id] = { id, value: '', innerHTML: '', textContent: '', style: {}, title: '',
    classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, appendChild() {}, options: [] };
  return els[id];
}
global.window = global;
global.document = { getElementById: el, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] };
global.supabaseClient = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1' } } } }) },
  from: () => { throw new Error('DB must not be touched'); } };
['food-core.js', 'food-quarantine.js', 'food-display.js', 'food-ranking.js', 'food-memory.js', 'food-meal.js', 'nutrition.js'].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), { filename: f });
});

const LOG = '11111111-1111-4111-8111-111111111111';
const manualRow = { id: LOG, source: 'manual', edit_revision: 4, name: 'Oats' };
const entry = (over) => Object.assign({ id: LOG, name: 'Oats', meal: 'breakfast', servings: 2, date: '2026-12-02',
  calories: 150, protein: 5, carbs: 27, fat: 3, src: null, existingSource: manualRow }, over);

function foodsTable(rev) {
  supabaseClient.from = (t) => {
    assert.strictEqual(t, 'foods');
    const q = { select() { return q; }, eq() { return q; },
      async maybeSingle() { return { data: rev == null ? null : { edit_revision: rev }, error: null }; } };
    return q;
  };
}
test.afterEach(() => { delete global.NU_WRITE_BOUNDARY; supabaseClient.from = () => { throw new Error('DB must not be touched'); }; });

test('flag off (default): the existing path runs and the route is never called', async () => {
  let fetched = false;
  global.fetch = async () => { fetched = true; return { json: async () => ({}) }; };
  supabaseClient.from = () => { throw new Error('legacy path reached'); };
  const res = await nuSaveLog('u1', entry());   // legacy pre-read hits the (stubbed) table directly
  assert.match(res.error.message, /Unable to read this food entry/);
  assert.strictEqual(fetched, false);
});

test('flag on: manual edit goes to the route with the loaded revision and the food revision', async () => {
  global.NU_WRITE_BOUNDARY = true;
  foodsTable(7);
  let sent = null;
  global.fetch = async (url, init) => { sent = { url, init }; return { json: async () => ({ status: 'saved', revision: '5' }) }; };
  const res = await nuSaveLog('u1', entry());
  assert.deepStrictEqual(res, { data: { id: LOG, edit_revision: '5' }, error: null });
  assert.strictEqual(sent.url, '/api/nutrition-write');
  assert.strictEqual(sent.init.headers.Authorization, 'Bearer tok');
  assert.deepStrictEqual(JSON.parse(sent.init.body), { protocol: 1, log_id: LOG, revision: '4', name: 'Oats', date: '2026-12-02',
    meal: 'breakfast', servings: 2, per_serving: { calories: 150, protein: 5, carbs: 27, fat: 3 }, food_revision: '7' });
});

test('flag on: provider log sends no food revision; absent manual definition is "absent"', async () => {
  global.NU_WRITE_BOUNDARY = true;
  let body;
  global.fetch = async (url, init) => { body = JSON.parse(init.body); return { json: async () => ({ status: 'saved', revision: '2' }) }; };
  await nuSaveLog('u1', entry({ existingSource: { id: LOG, source: 'usda', usda_fdc_id: '169756', edit_revision: 1 } }));
  assert.strictEqual('food_revision' in body, false);
  foodsTable(null);
  await nuSaveLog('u1', entry());
  assert.strictEqual(body.food_revision, 'absent');
});

test('flag on: conflicts and failures return an actionable error (the form stays open)', async () => {
  global.NU_WRITE_BOUNDARY = true;
  foodsTable(7);
  global.fetch = async () => ({ json: async () => ({ status: 'conflict', kind: 'log', message: 'This entry changed somewhere else.' }) });
  let res = await nuSaveLog('u1', entry());
  assert.deepStrictEqual([res.error.code, res.error.message], ['NU_BOUNDARY_CONFLICT', 'This entry changed somewhere else.']);
  global.fetch = async () => { throw new Error('offline'); };
  res = await nuSaveLog('u1', entry());
  assert.match(res.error.message, /still in the form/);
  res = await nuSaveLog('u1', entry({ existingSource: { id: LOG, source: 'manual' } }));
  assert.match(res.error.message, /Refresh/);
});

test('flag on: a fresh source pick and new logs keep the existing path (later slice)', async () => {
  global.NU_WRITE_BOUNDARY = true;
  let fetched = false;
  global.fetch = async () => { fetched = true; return { json: async () => ({}) }; };
  supabaseClient.from = () => { throw new Error('legacy path reached'); };
  await assert.rejects(() => nuSaveLog('u1', entry({ id: null })), /legacy path reached/);
  assert.strictEqual(fetched, false);
});
