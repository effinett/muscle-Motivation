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
test.afterEach(() => { delete global.NU_WRITE_BOUNDARY; global.nu_boundaryIntents = {}; nu_boundaryBatches.clear(); global.nu_addIntent = null; supabaseClient.from = () => { throw new Error('DB must not be touched'); }; });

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
  global.nu_boundaryIntents = {};
  foodsTable(null);
  const bodies = [];
  let n = 0;
  global.fetch = async (url, init) => { bodies.push(JSON.parse(init.body)); n++;
    if (n === 1) throw new Error('response lost'); return { json: async () => ({ status: 'already_saved', revision: '1' }) }; };
  const e = entry({ id: null, existingSource: null, name: 'Shake', intent: 'add:t1' });
  const first = await nuSaveLog('u1', e);
  assert.match(first.error.message, /still in the form/);
  const second = await nuSaveLog('u1', e);
  assert.strictEqual(second.error, null);
  assert.strictEqual(bodies[0].log_id, bodies[1].log_id, 'retry reuses the id');
  assert.match(bodies[0].log_id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepStrictEqual([bodies[0].action, bodies[0].food_revision, 'revision' in bodies[0], 'source' in bodies[0]],
    ['insert', 'absent', false, false]);
  assert.deepStrictEqual(nu_boundaryIntents, {}, 'the pending intent is dropped after success');
});

test('insert identity is scoped to one entry: a different entry never reuses a lost response\'s id', async () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_boundaryIntents = {};
  foodsTable(null);
  const sent = [];
  const committed = new Set();    // what the server would really hold
  let lose = true;
  global.fetch = async (url, init) => {
    const b = JSON.parse(init.body); sent.push(b);
    const had = committed.has(b.log_id); committed.add(b.log_id);
    if (lose) { lose = false; throw new Error('response lost after commit'); }
    return { json: async () => ({ status: had ? 'already_saved' : 'saved', revision: '1' }) };
  };
  const a = entry({ id: null, existingSource: null, name: 'Shake', intent: 'add:a' });
  const b = entry({ id: null, existingSource: null, name: 'Banana', intent: 'add:b' });
  assert.match((await nuSaveLog('u1', a)).error.message, /still in the form/);   // A committed, response lost
  assert.strictEqual((await nuSaveLog('u1', b)).error, null);                   // a different entry
  assert.notStrictEqual(sent[0].log_id, sent[1].log_id, 'B gets its own id');
  assert.strictEqual(committed.size, 2, 'both entries are really saved — B is not reported as saved by A\'s row');
  assert.strictEqual((await nuSaveLog('u1', a)).error, null);                   // identical retry of A
  assert.strictEqual(sent[2].log_id, sent[0].log_id, 'identical retry still reuses A\'s id');
  assert.strictEqual(committed.size, 2, 'and does not create a duplicate');
});

test('insert identity: a changed entry after a lost response gets a new id; identical batch items stay separate', async () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_boundaryIntents = {};
  foodsTable(null);
  const sent = [];
  let lose = true;
  global.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body));
    if (lose) { lose = false; throw new Error('response lost'); }
    return { json: async () => ({ status: 'saved', revision: '1' }) };
  };
  await nuSaveLog('u1', entry({ id: null, existingSource: null, name: 'Shake', calories: 200, intent: 'add:x' }));
  await nuSaveLog('u1', entry({ id: null, existingSource: null, name: 'Shake', calories: 250, intent: 'add:x' }));   // edited before retry
  assert.notStrictEqual(sent[0].log_id, sent[1].log_id, 'edited entry is a different logical entry');
  const same = (k) => entry({ id: null, existingSource: null, name: 'Egg', intent: k });
  await nuSaveLog('u1', same('add:e1')); await nuSaveLog('u1', same('add:e1'));                       // saved, then the same intent again
  assert.notStrictEqual(sent[2].log_id, sent[3].log_id, 'a saved entry never lends its id to the next identical entry');
});

test('snapshot keeps a known personal-edit marker when the optional extras read fails (Saved Meals / Copy Yesterday)', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const base = { servings: 1, calories: 200, protein: 4, carbs: 45, fat: 0.4, source: 'usda', usda_fdc_id: 169756,
    brand: null, gtin_upc: null, serving_amount: 1, serving_unit: 'cup' };
  const edited = { ...base, id: 'a', name: 'Rice', values_modified: true };
  const untouched = { ...base, id: 'b', name: 'Oats', usda_fdc_id: 173904, values_modified: false };
  const unknown = { ...base, id: 'c', name: 'Egg', usda_fdc_id: 748967, values_modified: null };
  const failures = {
    'read error': () => ({ select() { return this; }, in: async () => ({ data: null, error: new Error('permission denied') }) }),
    'thrown': () => ({ select() { return this; }, in: async () => { throw new Error('network'); } }),
  };
  for (const [label, q] of Object.entries(failures)) {
    supabaseClient.from = () => q();
    const items = await nuSnapshotMealItems([edited, untouched, unknown]);
    assert.strictEqual(items[0].source, 'manual', label + ': the edited entry replays as the member\'s own food');
    assert.strictEqual(items[0].usda_fdc_id, null, label);
    assert.strictEqual(items[0].own_version, true, label);
    assert.match(items[0].food_key, /^mine:/, label);
    assert.strictEqual(items[0].calories, 200, label + ': the member\'s values are kept');
    assert.strictEqual(items[1].source, 'usda', label + ': an unmodified entry keeps provider identity');
    assert.strictEqual('values_modified' in items[1], false, label);
    assert.strictEqual(items[2].source, 'usda', label + ': unknown history stays unknown, never promoted to modified');
    assert.strictEqual(items[2].own_version, undefined, label);
  }
  // Successful read: the same outcome (no regression).
  supabaseClient.from = () => ({ select() { return this; }, in: async () => ({ data: [{ id: 'a', values_modified: true, fiber: 0, sugar: null }], error: null }) });
  const ok = await nuSnapshotMealItems([edited]);
  assert.deepStrictEqual([ok[0].source, ok[0].own_version, ok[0].fiber, ok[0].sugar], ['manual', true, 0, null]);
});

test('flag on: provider pick insert carries an explicit source; unknown sugar stays null, zero stays zero', async () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_boundaryIntents = {};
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

/* ── provider vs personal values across surfaces ─────────────────────────── */
function logsTable(rows, seen) {
  supabaseClient.from = (t) => {
    assert.strictEqual(t, 'food_logs');
    const q = { select(cols) { seen.cols = cols; return q; }, eq() { return q; }, in() { return q; }, order() { return q; },
      limit() { return Promise.resolve({ data: rows, error: null }); }, then(r) { return Promise.resolve({ data: rows, error: null }).then(r); } };
    return q;
  };
}
const providerRow = { name: 'Rice', brand: null, source: 'usda', usda_fdc_id: '169756', gtin_upc: null, serving_amount: 1,
  serving_unit: 'cup', servings: 1, calories: 200, protein: 4, carbs: 45, fat: 0.4, raw_source_data: { fdcId: 169756 } };

test('recents: an edited entry is the member\'s own food, separate from the untouched provider food', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const seen = {};
  logsTable([Object.assign({}, providerRow, { calories: 180, values_modified: true }), Object.assign({}, providerRow, { values_modified: false })], seen);
  const out = await nuFetchRecentLogged('u1', 10);
  assert.match(seen.cols, /values_modified/);
  assert.strictEqual(out.length, 2, 'never merged with the provider food');
  const mine = out.find((r) => r.own_version);
  assert.deepStrictEqual([mine.calories, mine.usda_fdc_id, mine.raw_food, mine.source, mine.provider_ref],
    [180, null, null, 'manual', { source: 'usda', usda_fdc_id: '169756' }]);
  const orig = out.find((r) => !r.own_version);
  assert.deepStrictEqual([orig.calories, orig.usda_fdc_id], [200, '169756']);
  delete global.NU_WRITE_BOUNDARY;
  logsTable([providerRow], seen);
  await nuFetchRecentLogged('u1', 10);
  assert.doesNotMatch(seen.cols, /values_modified/, 'flag off: the (not yet existing) column is never requested');
});

test('saved meals: an edited item replays as the member\'s values, with no provider payload or mark', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const seen = {};
  logsTable([{ id: 'l1', fiber: 2, sugar: null, grams: 158, serving_description: '1 cup', raw_source_data: { fdcId: 169756 }, values_modified: true },
    { id: 'l2', fiber: 1, sugar: 0, grams: 100, serving_description: null, raw_source_data: { fdcId: 1 }, values_modified: false }], seen);
  const items = await nuSnapshotMealItems([Object.assign({ id: 'l1' }, providerRow, { calories: 180 }),
    Object.assign({ id: 'l2' }, providerRow, { name: 'Oats', usda_fdc_id: '1' })]);
  assert.deepStrictEqual([items[0].own_version, items[0].usda_fdc_id, items[0].raw_food, items[0].calories, items[0].source],
    [true, null, null, 180, 'manual']);
  assert.ok(!('raw_source_data' in items[0]) && !('raw' in items[0]));
  assert.deepStrictEqual([items[1].own_version, items[1].usda_fdc_id, 'values_modified' in items[1]], [undefined, '1', false]);
});

test('favorites: starring an edited provider entry saves the member\'s own food, not the provider food', () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_pendingSource = null;
  global.nu_editSource = { log_id: LOG, name: 'Rice', source: 'usda', usda_fdc_id: '169756' };
  el('nuName').value = 'Rice';
  openEdit(usdaRow, [200, 4, 45, 0.4]);
  el('nuName').value = 'Rice';
  assert.strictEqual(nuFavCandidate().source, 'usda', 'unedited: the provider food');
  el('nuCalories').value = '180';
  const fav = nuFavCandidate();
  assert.deepStrictEqual([fav.source, fav.fdc_id, fav.calories], ['custom', null, 180]);
  global.nu_editSource = null;
});

test('labels: "Your version" in Your foods and "Your values" on edited daily entries; AI Quick Log unaffected', () => {
  const html = fs.readFileSync(path.join(__dirname, 'nutrition.html'), 'utf8');
  assert.match(html, /if \(l\.values_modified === true\) sub\.push\('<span class="ai-est-badge" title="You edited these values — the original database food is unchanged">Your values<\/span>'\)/);
  const js = fs.readFileSync(path.join(__dirname, 'nutrition.js'), 'utf8');
  assert.match(js, /it\.own_version \? \['Your version'\] : \[\]/);
  const ai = js.slice(js.indexOf('async function nuAiLogItems'), js.indexOf('async function nuAiLogItems') + 2500);
  assert.doesNotMatch(ai, /own_version|nuPersonalVersion|from\('foods'\)/, 'AI Quick Log resolves provider data only');
});

test('a community food reopened in the editable form saves changed values as the member\'s own, never as Open Food Facts', () => {
  global.NU_WRITE_BOUNDARY = true;
  global.nu_pendingSource = { name: 'Granola bar', source: 'off', gtin_upc: '00731234500015' };
  ['nuCalories', 'nuProtein', 'nuCarbs', 'nuFat'].forEach((id, i) => { el(id).value = String([190, 4, 29, 7][i]); });
  nuPendingBaselineCapture();
  assert.strictEqual(nuPendingCustomized(), false, 'unchanged: still the community food');
  el('nuCalories').value = '150';
  assert.strictEqual(nuPendingCustomized(), true);
  const js = fs.readFileSync(path.join(__dirname, 'nutrition.js'), 'utf8');
  assert.match(js, /if \(src && window\.NU_WRITE_BOUNDARY === true && nuPendingCustomized\(\)\) src = null;/);
  assert.strictEqual((js.match(/nuPendingBaselineCapture\(\);/g) || []).length, 2, 'both editable reopen paths capture a baseline');
  global.nu_pendingSource = null; nuPendingBaselineCapture();
  assert.strictEqual(nuPendingCustomized(), false);
});

/* ── Retry safety: one id per logical add intent and per batch position ───────────────────────── */
// A stand-in for the route: dedupes by log id BEFORE it looks at any revision (as nutrition_insert_log_v1
// does), then checks the reusable food's revision, which every committed manual insert advances.
function server() {
  const st = { rows: new Map(), rev: new Map(), sent: [], reads: 0, loseAfterCommit: new Set(), loseOnce: 0 };
  supabaseClient.from = (t) => {
    assert.strictEqual(t, 'foods');
    let name = null;
    const q = { select() { return q; }, eq(c, v) { if (c === 'name') name = v; return q; },
      async maybeSingle() { st.reads++; return { data: st.rev.has(name) ? { edit_revision: st.rev.get(name) } : null, error: null }; } };
    return q;
  };
  global.fetch = async (url, init) => {
    const b = JSON.parse(init.body); st.sent.push(b);
    let status;
    if (st.rows.has(b.log_id)) status = 'already_saved';
    else {
      const cur = st.rev.has(b.name) ? String(st.rev.get(b.name)) : 'absent';
      if (b.food_revision != null && b.food_revision !== cur) return { json: async () => ({ status: 'conflict', kind: 'food', message: 'changed' }) };
      st.rows.set(b.log_id, b); st.rev.set(b.name, (st.rev.get(b.name) || 0) + 1); status = 'saved';
    }
    if (st.loseAfterCommit.has(st.sent.length)) throw new Error('response lost after commit');   // 1-based send number
    return { json: async () => ({ status, revision: '1' }) };
  };
  return st;
}
const manual = (name, intent, over) => entry(Object.assign({ id: null, existingSource: null, name, intent }, over));

test('retry (a): a lost response after commit re-sends the ORIGINAL request, not a re-read one — no duplicate', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server(); st.loseAfterCommit.add(1);
  const e = manual('Shake', 'add:a');
  assert.match((await nuSaveLog('u1', e)).error.message, /still in the form/);
  assert.strictEqual(st.rows.size, 1, 'the first attempt committed (and advanced the food revision)');
  const readsBefore = st.reads;
  assert.strictEqual((await nuSaveLog('u1', e)).error, null, 'the retry succeeds instead of conflicting on the moved revision');
  assert.strictEqual(st.rows.size, 1, 'still exactly one entry');
  assert.strictEqual(st.reads, readsBefore, 'the retry did not re-read the food revision');
  assert.deepStrictEqual(st.sent[1], st.sent[0], 'the retry body is the original request, byte for byte');
});

test('negative control (a): a retry that loses the original identity duplicates — the simulator catches it', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server(); st.loseAfterCommit.add(1);
  await nuSaveLog('u1', manual('Shake', 'add:a1'));            // committed, response lost
  const r = await nuSaveLog('u1', manual('Shake', 'add:a2'));  // a retry that lost the original identity
  assert.strictEqual(r.error, null);
  assert.strictEqual(st.rows.size, 2, 'a fresh id plus the re-read revision stores the entry twice');
});

test('retry (b): simultaneous independent entries with identical payloads stay separate', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server();
  const results = await Promise.all([nuSaveLog('u1', manual('Egg', 'add:p', { id: null })),
    nuSaveLog('u1', manual('Egg', 'add:q', { id: null }))]);
  assert.ok(results.every((r) => r.error == null || r.error.code === 'NU_BOUNDARY_CONFLICT'));
  // Both read the same revision, so the second is refused by the revision check, never merged into the first:
  assert.ok(new Set(st.sent.map((b) => b.log_id)).size === 2, 'two intents, two ids');
  const again = await nuSaveLog('u1', manual('Egg', 'add:r'));
  assert.strictEqual(again.error, null);
  assert.ok(new Set(st.sent.map((b) => b.log_id)).size === 3, 'an intentional identical entry later is its own entry');
});

test('retry (b): nuSave called twice at once never shares one intent; a failed save hands its intent back', async () => {
  global.NU_WRITE_BOUNDARY = true;
  global.showToast = () => {}; global.MMSheet = { open() {}, close() {} };
  global.CustomEvent = function () {}; global.dispatchEvent = () => {};
  global.nu_modalDate = '2026-12-02'; global.nu_pendingSource = null; global.nu_existingSource = null;
  const set = { nuName: 'Egg', nuMeal: 'breakfast', nuServings: '1', nuCalories: '70', nuProtein: '6', nuCarbs: '0', nuFat: '5', nuFoodId: '' };
  Object.keys(set).forEach((k) => { el(k).value = set[k]; });
  const st = server();
  await Promise.all([nuSave(), nuSave()]);
  assert.strictEqual(new Set(st.sent.map((b) => b.log_id)).size, st.sent.length, 'concurrent saves carry different ids');
  // A failed save: the same add retried keeps its id.
  global.nu_boundaryIntents = {}; st.sent.length = 0; st.rows.clear(); st.rev.clear(); st.loseAfterCommit.add(1);
  await nuSave();
  await nuSave();
  assert.strictEqual(st.sent[0].log_id, st.sent[1].log_id, 'the retry of a failed save re-sends the same add');
  assert.strictEqual(st.rows.size, 1);
  await nuSave();   // saved already: this is a NEW add, deliberately identical
  assert.strictEqual(st.rows.size, 2, 'an intentional identical entry after a saved one is a second entry');
});

const mealItems = (names) => names.map((n) => ({ name: n, servings: 1, calories: 50, protein: 1, carbs: 5, fat: 1 }));

test('retry (c): a partially saved Saved Meal batch resumes — completed items are never added twice', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server(); st.loseAfterCommit.add(2);   // item B commits, its response is lost
  const meal = { id: 'sm1', items: mealItems(['Rice', 'Chicken', 'Broccoli']) };
  await assert.rejects(nuLogSavedMeal(meal, 'lunch', '2026-12-02'), /still in the form/);
  assert.strictEqual(st.rows.size, 2, 'Rice and Chicken committed');
  const n = await nuLogSavedMeal(meal, 'lunch', '2026-12-02');
  assert.strictEqual(n, 3);
  assert.strictEqual(st.rows.size, 3, 'the retry finished the batch: three entries, no duplicates');
  assert.strictEqual(st.sent.filter((b) => b.name === 'Rice').length, 1, 'Rice was not re-sent');
  assert.strictEqual(new Set(st.sent.filter((b) => b.name === 'Chicken').map((b) => b.log_id)).size, 1, 'Chicken reused its id');
  assert.strictEqual(nu_boundaryBatches.size, 0, 'a finished batch leaves no records');
});

test('retry (c): identical foods inside one batch are separate entries, and adding the same meal again is a new add', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server();
  const meal = { id: 'sm2', items: mealItems(['Egg', 'Egg', 'Egg']) };
  st.rev.set('Egg', 0);   // revisions advance per commit, so each position reads the then-current value
  await nuLogSavedMeal(meal, 'breakfast', '2026-12-02');
  assert.strictEqual(st.rows.size, 3, 'three identical items are three entries');
  await nuLogSavedMeal(meal, 'breakfast', '2026-12-02');
  assert.strictEqual(st.rows.size, 6, 'after a completed batch, the same meal added again is intentional');
});

test('negative control (c): without the batch records every retry would re-add the finished items', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server(); st.loseAfterCommit.add(2);
  const meal = { id: 'sm3', items: mealItems(['Rice', 'Chicken']) };
  await assert.rejects(nuLogSavedMeal(meal, 'lunch', '2026-12-02'));
  nu_boundaryBatches.clear();   // what the old client had: no memory of the batch
  await nuLogSavedMeal(meal, 'lunch', '2026-12-02').catch(() => {});
  assert.ok(st.sent.filter((b) => b.name === 'Rice').length > 1, 'Rice is re-sent when the batch memory is lost');
});

test('retry (c): AI Quick Log batch resumes at the unsaved position', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server(); st.loseAfterCommit.add(2);
  const food = (n) => ({ name: n, usda_fdc_id: null, brand: null, raw: null });
  const items = ['Oats', 'Milk', 'Banana'].map((n) => ({ food: food(n), servings: 1, perUnit: { calories: 100, protein: 3, carbs: 20, fat: 1 } }));
  await assert.rejects(nuAiLogItems(items, 'breakfast', '2026-12-02'));
  assert.strictEqual(st.rows.size, 2);
  assert.strictEqual(await nuAiLogItems(items, 'breakfast', '2026-12-02'), 3);
  assert.strictEqual(st.rows.size, 3);
  assert.strictEqual(st.sent.filter((b) => b.name === 'Oats').length, 1);
});

test('Copy Yesterday retry keeps its snapshot when optional reads would fail', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server();
  st.loseAfterCommit.add(2);
  const foods = supabaseClient.from;
  let extrasUnavailable = false, extraReads = 0;
  supabaseClient.from = (table) => {
    if (table === 'foods') return foods(table);
    assert.strictEqual(table, 'food_logs');
    return { select() { return this; }, async in(_column, ids) {
      extraReads++;
      if (extrasUnavailable) return { error: 'temporary read failure' };
      return { data: ids.map((id) => ({ id, grams: 100, fiber: 3, raw_source_data: { dataType: 'Foundation' } })) };
    } };
  };
  const rows = [
    { id: 'y1', meal: 'breakfast', source: 'usda', usda_fdc_id: 1001, name: 'Oats', servings: 1, calories: 150 },
    { id: 'y2', meal: 'lunch', source: 'usda', usda_fdc_id: 1002, name: 'Milk', servings: 1, calories: 100 },
    { id: 'y3', meal: 'dinner', source: 'usda', usda_fdc_id: 1003, name: 'Rice', servings: 1, calories: 200 },
  ];
  await assert.rejects(nuCopyLoggedMeals('2026-12-03', rows));
  assert.strictEqual(st.rows.size, 2);
  assert.strictEqual(extraReads, 3, 'all meals were snapshotted before the first write');
  extrasUnavailable = true;
  rows[2].name = 'Changed after the copy started';
  assert.deepStrictEqual(await nuCopyLoggedMeals('2026-12-03', rows), { total: 3, skipped: [] });
  assert.strictEqual(st.rows.size, 3);
  assert.strictEqual(extraReads, 3, 'a retry must never redo optional reads');
  assert.strictEqual(st.sent.filter((b) => b.name === 'Oats').length, 1);
  assert.deepStrictEqual(st.sent[2], st.sent[1], 'the uncertain position replays its original request');
  assert.strictEqual(st.sent[3].name, 'Rice', 'unattempted positions use the original snapshot too');
  assert.strictEqual(st.sent[3].source.grams, 100);
  assert.strictEqual(nu_boundaryBatches.size, 0);
});

test('large Saved Meal retains its active positions beyond the modal size and time limits', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server();
  const total = NU_BOUNDARY_PENDING_MAX + 1;
  const meal = { id: 'large', items: mealItems(Array.from({ length: total }, (_, i) => 'Food ' + i)) };
  st.loseAfterCommit.add(total);
  const run = () => nuLogSavedMeal(meal, 'lunch', '2026-12-03');
  await assert.rejects(run());
  assert.strictEqual(st.rows.size, total);
  const now = Date.now;
  try {
    Date.now = () => now() + NU_BOUNDARY_INTENT_TTL + 1;
    assert.strictEqual(await run(), total);
  } finally {
    Date.now = now;
  }
  assert.strictEqual(st.rows.size, total);
  assert.strictEqual(st.sent.length, total + 1);
  assert.deepStrictEqual(st.sent[total], st.sent[total - 1]);
  assert.strictEqual(nu_boundaryBatches.size, 0);
});

test('definite refusals drop the intent so the retry re-reads; ambiguous failures keep it', async () => {
  global.NU_WRITE_BOUNDARY = true;
  const st = server(); st.rev.set('Shake', 3);
  st.rev.set('Shake', 4); const e = manual('Shake', 'add:z');
  foodsTable(3);   // stale read → conflict
  global.fetch = async () => ({ json: async () => ({ status: 'conflict', kind: 'food', message: 'changed' }) });
  await nuSaveLog('u1', e);
  assert.deepStrictEqual(nu_boundaryIntents, {}, 'a refusal stored nothing; its request is not replayed');
  global.fetch = async () => ({ json: async () => ({ status: 'unavailable' }) });
  await nuSaveLog('u1', e);
  assert.strictEqual(Object.keys(nu_boundaryIntents).length, 1, 'an unknown outcome keeps the original request');
});
