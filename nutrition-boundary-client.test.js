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

test('flag on: new manual entry is an idempotent insert — the same id is reused after a lost response', async () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_boundaryInsertId = null;
  foodsTable(null);
  const bodies = [];
  let n = 0;
  global.fetch = async (url, init) => { bodies.push(JSON.parse(init.body)); n++;
    if (n === 1) throw new Error('response lost'); return { json: async () => ({ status: 'already_saved', revision: '1' }) }; };
  const e = entry({ id: null, existingSource: null, name: 'Shake' });
  const first = await nuSaveLog('u1', e);
  assert.match(first.error.message, /still in the form/);
  const second = await nuSaveLog('u1', e);
  assert.strictEqual(second.error, null);
  assert.strictEqual(bodies[0].log_id, bodies[1].log_id, 'retry reuses the id');
  assert.match(bodies[0].log_id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepStrictEqual([bodies[0].action, bodies[0].food_revision, 'revision' in bodies[0], 'source' in bodies[0]],
    ['insert', 'absent', false, false]);
  assert.strictEqual(nu_boundaryInsertId, null, 'a new id after success');
});

test('flag on: provider pick insert carries an explicit source; unknown sugar stays null, zero stays zero', async () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_boundaryInsertId = null;
  let body;
  global.fetch = async (u, init) => { body = JSON.parse(init.body); return { json: async () => ({ status: 'saved', revision: '1' }) }; };
  const src = { name: 'Banana, raw', usda_fdc_id: 173944, brand: null, serving_description: '1 medium', serving_amount: 1,
    serving_unit: 'medium', grams: 118, fiber: 0, sugar: null, raw: { fdcId: 173944, dataType: 'SR Legacy' } };
  const res = await nuSaveLog('u1', entry({ id: null, existingSource: null, name: 'Banana, raw', src }));
  assert.strictEqual(res.error, null);
  assert.deepStrictEqual(body.source, { source: 'usda', grams: 118, fiber: 0, sugar: null, usda_fdc_id: '173944',
    serving_description: '1 medium', serving_amount: 1, serving_unit: 'medium', data_type: 'SR Legacy', raw: src.raw });
  assert.strictEqual('food_revision' in body, false);
});

/* ── "Save as my own food" panel and flow ─────────────────────────────────── */
const usdaRow = { id: LOG, source: 'usda', usda_fdc_id: '169756', edit_revision: 3, name: 'Rice' };
function openEdit(row, perServing) {
  ['nuCalories', 'nuProtein', 'nuCarbs', 'nuFat'].forEach((id, i) => { el(id).value = String(perServing[i]); });
  el('nuName').value = row.name;
  global.nu_existingSource = row; global.nu_pendingSource = null;
  nuOwnReset({ calories: String(perServing[0]), protein: String(perServing[1]), carbs: String(perServing[2]), fat: String(perServing[3]) });
}
function ownFoods(map) {   // name -> { source, edit_revision }
  supabaseClient.from = (t) => {
    assert.strictEqual(t, 'foods');
    let name = null;
    const q = { select() { return q; }, eq(col, v) { if (col === 'name') name = v; return q; },
      async maybeSingle() { return { data: map[name] || null, error: null }; } };
    return q;
  };
}

test('panel: only for a changed provider entry with the flag on; explains the original stays unchanged', () => {
  openEdit(usdaRow, [200, 4, 45, 0.4]);
  nuOwnRefresh();
  assert.strictEqual(el('nuOwnFood').style.display, 'none', 'flag off');
  global.NU_WRITE_BOUNDARY = true;
  nuOwnRefresh();
  assert.strictEqual(el('nuOwnFood').style.display, 'none', 'values unchanged');
  el('nuCalories').value = '180';
  nuOwnRefresh();
  assert.strictEqual(el('nuOwnFood').style.display, 'block');
  assert.strictEqual(el('nuOwnMsg').textContent, 'Your changes apply to this entry only. The original USDA food stays unchanged.');
  assert.strictEqual(el('nuOwnSave').checked, false, 'unticked by default — no interruption');
  openEdit(Object.assign({}, usdaRow, { source: 'manual' }), [200, 4, 45, 0.4]);
  el('nuCalories').value = '180'; nuOwnRefresh();
  assert.strictEqual(el('nuOwnFood').style.display, 'none', 'manual entries already are their own food');
  openEdit(Object.assign({}, usdaRow, { source: 'off', gtin_upc: '0073' }), [200, 4, 45, 0.4]);
  el('nuCalories').value = '180'; nuOwnRefresh();
  assert.match(el('nuOwnMsg').textContent, /original Open Food Facts food stays unchanged/);
});

test('flow: ticking prefills a distinct name; save sends save_as with "absent"', async () => {
  global.NU_WRITE_BOUNDARY = true;
  openEdit(usdaRow, [200, 4, 45, 0.4]);
  el('nuCalories').value = '180'; nuOwnRefresh();
  ownFoods({});
  el('nuOwnSave').checked = true; nuOwnToggle();
  assert.strictEqual(el('nuOwnName').value, 'Rice (my version)');
  assert.deepStrictEqual(nuOwnSaveAs(), { name: 'Rice (my version)' });
  let body;
  global.fetch = async (u, init) => { body = JSON.parse(init.body); return { json: async () => ({ status: 'saved', revision: '4' }) }; };
  const res = await nuSaveLog('u1', entry({ name: 'Rice', calories: 180, protein: 4, carbs: 45, fat: 0.4,
    existingSource: usdaRow, saveAs: nuOwnSaveAs() }));
  assert.strictEqual(res.error, null);
  assert.deepStrictEqual(body.save_as, { name: 'Rice (my version)', food_revision: 'absent' });
  assert.strictEqual('food_revision' in body, false);
});

test('duplicates: an existing own food is named inline once, then updated version-aware', async () => {
  global.NU_WRITE_BOUNDARY = true;
  openEdit(usdaRow, [200, 4, 45, 0.4]);
  el('nuCalories').value = '180'; nuOwnRefresh();
  el('nuOwnSave').checked = true; nuOwnToggle();
  ownFoods({ 'Rice (my version)': { source: 'manual', edit_revision: 6 } });
  let calls = 0, body;
  global.fetch = async (u, init) => { calls++; body = JSON.parse(init.body); return { json: async () => ({ status: 'saved', revision: '4' }) }; };
  const e = entry({ name: 'Rice', calories: 180, existingSource: usdaRow, saveAs: { name: 'Rice (my version)' } });
  let res = await nuSaveLog('u1', e);
  assert.strictEqual(res.error.code, 'NU_OWN_NAME_NOTICE');
  assert.strictEqual(el('nuOwnNote').textContent, NU_OWN_TEXT.manual);
  assert.strictEqual(calls, 0, 'nothing sent before the member has seen the note');
  res = await nuSaveLog('u1', e);
  assert.strictEqual(res.error, null);
  assert.deepStrictEqual(body.save_as, { name: 'Rice (my version)', food_revision: '6' });
});

test('a database food name is never reused for a personal version', async () => {
  global.NU_WRITE_BOUNDARY = true;
  openEdit(usdaRow, [200, 4, 45, 0.4]);
  ownFoods({ Rice: { source: 'usda', edit_revision: 1 } });
  let calls = 0;
  global.fetch = async () => { calls++; return { json: async () => ({}) }; };
  for (let i = 0; i < 2; i++) {
    const res = await nuSaveLog('u1', entry({ name: 'Rice', existingSource: usdaRow, saveAs: { name: 'Rice' } }));
    assert.strictEqual(res.error.code, 'NU_OWN_NAME_NOTICE');
  }
  assert.strictEqual(calls, 0);
  assert.strictEqual(el('nuOwnNote').textContent, NU_OWN_TEXT.provider);
});
