// food-quarantine.js — known-inaccurate external foods, and the reuse paths
// that must refuse to re-log them (favorites, recents, Your foods, quick-add
// chips, saved meals, Copy Yesterday) while history stays untouched.
// Also pins the verified replacement for the quarantined mayonnaise
// (USDA SR Legacy 171009, fetched 2026-12-03): per-100 g panel and portions.
// Run via `npm test` (node --test). No network, no database.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const nq = require('./food-quarantine.js');

/* ── minimal browser globals (same harness as nutrition-own-foods.test.js) ── */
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

const BAD_MAYO = 2758986;
const GOOD_MAYO = 171009;

/* ── the list itself ─────────────────────────────────────────────────── */
test('every quarantine entry is well-formed', () => {
  assert.ok(nq.NQ_ENTRIES.length >= 1);
  nq.NQ_ENTRIES.forEach((e) => {
    assert.match(e.key, /^(usda:\d+|gtin:\d+)$/);
    assert.ok(e.name && e.reason, 'name and reason are required');
    assert.match(e.since, /^\d{4}-\d{2}-\d{2}$/);
    if (e.replacement) assert.match(e.replacement, /^(usda:\d+|gtin:\d+)$/);
    assert.ok(!nq.nqIsQuarantined(e.replacement || 'none'), 'a replacement is never itself quarantined');
  });
});

test('nqKey recognises every food shape the API and the app use', () => {
  const k = 'usda:' + BAD_MAYO;
  assert.strictEqual(nq.nqKey({ fdcId: BAD_MAYO }), k);                       // raw USDA / trimmed pool
  assert.strictEqual(nq.nqKey({ usda_fdc_id: String(BAD_MAYO) }), k);         // food_logs, foods, saved-meal items
  assert.strictEqual(nq.nqKey({ fdc_id: BAD_MAYO }), k);                      // user_food_favorites
  assert.strictEqual(nq.nqKey({ food_key: k }), k);                           // merged own-food rows
  assert.strictEqual(nq.nqKey({ raw_food: { fdcId: BAD_MAYO } }), k);         // snapshot with payload only
  assert.strictEqual(nq.nqKey({ gtin_upc: '0012345' }), 'gtin:12345');        // barcode identity
  assert.strictEqual(nq.nqKey({ name: 'My Shake' }), null);                   // manual food: never quarantined
  assert.ok(nq.nqIsQuarantined({ usda_fdc_id: BAD_MAYO }));
  assert.ok(!nq.nqIsQuarantined({ usda_fdc_id: GOOD_MAYO }));
});

/* ── server entry points ─────────────────────────────────────────────── */
test('search pools and barcode refuse a quarantined id even with a complete panel', () => {
  const { usablePanel } = require('./api/usda-search.js')._internals;
  const panel = [[1008, 680], [1003, 0.96], [1005, 0.57], [1004, 74.85]].map(([nutrientId, value]) => ({ nutrientId, value }));
  assert.strictEqual(usablePanel({ fdcId: BAD_MAYO, dataType: 'Foundation', foodNutrients: panel }), false);
  assert.strictEqual(usablePanel({ fdcId: GOOD_MAYO, dataType: 'SR Legacy', foodNutrients: panel }), true);
});

test('prototype names are not quarantine entries', () => {
  for (const key of ['constructor', '__proto__', 'toString']) {
    assert.strictEqual(nq.nqEntry(key), null);
    assert.strictEqual(nq.nqEntry({ food_key: key }), null);
  }
});

test('conflicting identities cannot mask a quarantined USDA record', () => {
  for (const food of [
    { usda_fdc_id: GOOD_MAYO, fdc_id: BAD_MAYO },
    { food_key: 'usda:' + GOOD_MAYO, fdcId: BAD_MAYO },
    { usda_fdc_id: GOOD_MAYO, raw_food: { fdcId: BAD_MAYO } },
    { raw_food: { fdcId: GOOD_MAYO }, raw_source_data: { fdcId: BAD_MAYO } },
  ]) assert.ok(nq.nqIsQuarantined(food));
});

test('cached barcode responses are checked before opening the food card', async () => {
  const originalFetch = global.fetch;
  const originalPick = global.nuPickUsda;
  const originalRender = global.nuRenderUsdaResults;
  const originalStop = global.nuStopScanner;
  const picked = [];
  global.nuPickUsda = (i) => picked.push(i);
  global.nuRenderUsdaResults = () => {};
  global.nuStopScanner = () => {};
  try {
    global.fetch = async () => ({ ok: true, json: async () => ({ food: { fdcId: BAD_MAYO, description: 'Cached bad food' } }) });
    await nuBarcodeLookup('123456789012');
    assert.deepStrictEqual(picked, []);
    assert.match(el('nuScanStatus').textContent, /not found/i);
    global.fetch = async () => ({ ok: true, json: async () => ({ food: { fdcId: GOOD_MAYO, description: 'Good food', nutrients: {} } }) });
    await nuBarcodeLookup('123456789013');
    assert.deepStrictEqual(picked, [0]);
  } finally {
    global.fetch = originalFetch; global.nuPickUsda = originalPick;
    global.nuRenderUsdaResults = originalRender; global.nuStopScanner = originalStop;
  }
});

test('stale search responses, in-memory cache, selection and AI logging reject quarantined food', async () => {
  const bad = { fdcId: BAD_MAYO, description: 'Bad food', nutrients: {} };
  const good = { fdcId: GOOD_MAYO, description: 'Good food', nutrients: {} };
  const origFetch = global.fetch, origToast = global.showToast;
  const origOpen = global.nuOpenUsdaCard;
  let opened = 0;
  global.showToast = () => {};
  global.nuOpenUsdaCard = () => { opened++; };
  try {
    global.fetch = async () => ({ ok: true, json: async () => ({ foods: [bad, good], community: [] }) });
    assert.deepStrictEqual((await nuUsdaSearch('cached test')).map((f) => f.fdcId), [GOOD_MAYO]);
    nuQueryCachePut('old cache', [bad, good], []);
    assert.deepStrictEqual((await nuUsdaSearch('old cache')).map((f) => f.fdcId), [GOOD_MAYO]);
    nu_usdaResults = [nuNormalizeUsdaFood(bad)];
    nuPickUsda(0);
    await nuQuickAdd('usda', 0);
    assert.strictEqual(opened, 0);
    await assert.rejects(nuAiLogItems([{ food: nuNormalizeUsdaFood(bad), perUnit: {} }], 'lunch', '2026-12-06'), /data issue/);
  } finally { global.fetch = origFetch; global.showToast = origToast; global.nuOpenUsdaCard = origOpen; }
});

test('missing quarantine module blocks external reuse and search but permits manual entries', async () => {
  const original = global.nqIsQuarantined;
  const originalFetch = global.fetch;
  const originalSave = global.nuSaveLog;
  let fetches = 0;
  const writes = [];
  global.nqIsQuarantined = undefined;
  global.fetch = async () => { fetches++; throw new Error('must not fetch'); };
  global.nuSaveLog = async (_uid, entry) => { writes.push(entry.name); return { data: { id: '1' }, error: null }; };
  try {
    for (const item of [{ usda_fdc_id: BAD_MAYO }, { food_key: 'usda:' + BAD_MAYO },
      { gtin_upc: '00123456789012' }, { raw_food: { fdcId: BAD_MAYO } }, { source: 'usda' }]) {
      assert.ok(nuQuarantined(item));
    }
    assert.ok(!nuQuarantined({ name: 'Manual shake', source: 'manual' }));
    await assert.rejects(nuUsdaSearch('mayo'), /checks are unavailable/i);
    await nuBarcodeLookup('123456789012');
    assert.match(el('nuScanStatus').textContent, /checks are unavailable/i);
    assert.equal(fetches, 0);
    const report = {};
    const count = await nuLogSavedMeal({ items: [
      { name: 'External', usda_fdc_id: BAD_MAYO },
      { name: 'Manual shake', source: 'manual' },
    ] }, 'lunch', '2026-12-06', report);
    assert.equal(count, 1);
    assert.deepStrictEqual(writes, ['Manual shake']);
    assert.match(nuSkippedNote(report), /checks are unavailable/i);
  } finally {
    global.nqIsQuarantined = original;
    global.fetch = originalFetch;
    global.nuSaveLog = originalSave;
  }
});

test('missing quarantine module blocks a direct external save before any write', async () => {
  const original = global.nqIsQuarantined;
  global.nqIsQuarantined = undefined;
  try {
    const result = await nuSaveLog('u1', { src: { usda_fdc_id: BAD_MAYO } });
    assert.match(result.error.message, /checks are unavailable/i);
  } finally { global.nqIsQuarantined = original; }
});

test('missing quarantine module blocks stale selections and shows search error', async () => {
  const originalCheck = global.nqIsQuarantined;
  const originalToast = global.showToast;
  const originalOpen = global.nuOpenUsdaCard;
  const notices = [];
  let opened = 0;
  global.nqIsQuarantined = undefined;
  global.showToast = (message) => notices.push(message);
  global.nuOpenUsdaCard = () => { opened++; };
  try {
    nu_usdaResults = [nuNormalizeUsdaFood({ fdcId: GOOD_MAYO, description: 'Old result', nutrients: {} })];
    nu_ownMatches = [{ name: 'Old favorite', usda_fdc_id: GOOD_MAYO }];
    nuPickUsda(0);
    nuPickOwn(0);
    await nuQuickAdd('usda', 0);
    await nuQuickAdd('own', 0);
    assert.strictEqual(opened, 0);
    assert.strictEqual(notices.length, 4);
    assert.ok(notices.every((message) => /checks are unavailable/i.test(message)));
    await nuRunUsdaSearch('mayo');
    assert.match(el('nuUsdaStatus').textContent, /checks are unavailable/i);
    assert.deepStrictEqual(nu_usdaResults, []);
  } finally {
    global.nqIsQuarantined = originalCheck;
    global.showToast = originalToast;
    global.nuOpenUsdaCard = originalOpen;
  }
});

test('missing quarantine module preflights all AI items before writing', async () => {
  const originalCheck = global.nqIsQuarantined;
  const originalSave = global.nuSaveLog;
  let writes = 0;
  global.nqIsQuarantined = undefined;
  global.nuSaveLog = async () => { writes++; return { data: {}, error: null }; };
  try {
    await assert.rejects(nuAiLogItems([
      { food: { name: 'Manual', source: 'manual' }, perUnit: {} },
      { food: { name: 'External', usda_fdc_id: GOOD_MAYO }, perUnit: {} },
    ], 'lunch', '2026-12-06'), /checks are unavailable/i);
    assert.strictEqual(writes, 0);
  } finally { global.nqIsQuarantined = originalCheck; global.nuSaveLog = originalSave; }
});

test('missing quarantine module allows manual insert and historical edit', async () => {
  const originalCheck = global.nqIsQuarantined;
  const originalUpsert = global.nuUpsertFood;
  const originalFrom = global.supabaseClient.from;
  const writes = [];
  global.nqIsQuarantined = undefined;
  global.nuUpsertFood = async () => null;
  global.supabaseClient.from = (table) => {
    assert.equal(table, 'food_logs');
    const q = { insert(row) { writes.push(['insert', row]); return q; },
      update(row) { writes.push(['update', row]); return q; },
      eq() { return q; }, select() { return q; },
      async maybeSingle() { return { data: { servings: 1, grams: null, fiber: null, sugar: null }, error: null }; },
      async single() { return { data: { id: '1' }, error: null }; } };
    return q;
  };
  try {
    const manual = { name: 'Manual shake', calories: 120, protein: 20, carbs: 5, fat: 2, servings: 1 };
    assert.ifError((await nuSaveLog('u1', manual)).error);
    assert.ifError((await nuSaveLog('u1', { ...manual, id: 'existing' })).error);
    assert.deepStrictEqual(writes.map(([op]) => op), ['insert', 'update']);
    assert.ok(writes.every(([, row]) => !Object.hasOwn(row, 'source')));
  } finally {
    global.nqIsQuarantined = originalCheck;
    global.nuUpsertFood = originalUpsert;
    global.supabaseClient.from = originalFrom;
  }
});

test('editing a quarantined historical log never creates an identity-free reusable food', async () => {
  const originalFrom = global.supabaseClient.from;
  const originalClose = global.nuCloseModal;
  const originalToast = global.showToast;
  const writes = [];
  global.supabaseClient.from = (table) => {
    const q = { upsert(row) { writes.push([table, 'upsert', row]); return q; },
      update(row) { writes.push([table, 'update', row]); return q; },
      eq() { return q; }, select() { return q; },
      async maybeSingle() { return { data: { servings: 1, grams: null, fiber: null, sugar: null }, error: null }; },
      async single() { return { data: { id: '1' }, error: null }; } };
    return q;
  };
  global.nuCloseModal = () => {};
  global.showToast = () => {};
  try {
    el('nuFoodId').value = 'existing'; el('nuName').value = 'Mayonnaise';
    el('nuMeal').value = 'lunch'; el('nuServings').value = '1';
    el('nuCalories').value = '100'; el('nuProtein').value = '0';
    el('nuCarbs').value = '0'; el('nuFat').value = '10';
    nu_pendingSource = null;
    nu_existingSource = { id: 'existing', name: 'Mayonnaise', usda_fdc_id: BAD_MAYO };
    await nuSave();
    assert.deepStrictEqual(writes.map(([table, op]) => [table, op]), [['food_logs', 'update']]);
    assert.ok(!Object.hasOwn(writes[0][2], 'food_id'), 'preserves stored food link');
    assert.ok(!Object.hasOwn(writes[0][2], 'source'), 'preserves stored provenance');
    writes.length = 0;
    const originalCheck = global.nqIsQuarantined;
    global.nqIsQuarantined = undefined;
    try {
      await nuSave();
      assert.deepStrictEqual(writes.map(([table, op]) => [table, op]), [['food_logs', 'update']]);
      assert.ok(!Object.hasOwn(writes[0][2], 'food_id'));
    } finally { global.nqIsQuarantined = originalCheck; }
    writes.length = 0;
    nu_existingSource = null; el('nuName').value = 'Manual shake';
    await nuSave();
    assert.deepStrictEqual(writes.map(([table, op]) => [table, op]), [['foods', 'upsert'], ['food_logs', 'update']]);
  } finally {
    global.supabaseClient.from = originalFrom;
    global.nuCloseModal = originalClose;
    global.showToast = originalToast;
    nu_existingSource = null;
  }
});

test('new community food retains GTIN provenance through the normal save path', async () => {
  const originalSave = global.nuSaveLog, originalClose = global.nuCloseModal, originalToast = global.showToast;
  let saved;
  global.nuSaveLog = async (_uid, entry) => { saved = entry; return { data: { id: '1' }, error: null }; };
  global.nuCloseModal = () => {}; global.showToast = () => {};
  try {
    el('nuFoodId').value = ''; el('nuName').value = 'Community food'; el('nuMeal').value = 'lunch';
    el('nuServings').value = '1'; el('nuCalories').value = '100';
    el('nuProtein').value = '0'; el('nuCarbs').value = '25'; el('nuFat').value = '0';
    nu_pendingSource = { name: 'Community food', gtin_upc: '123456789012', raw: { source: 'off' } };
    await nuSave();
    assert.ok(saved, 'the normal logging path ran');
    assert.strictEqual(saved.src.gtin_upc, '123456789012');
    assert.strictEqual(saved.src.raw.source, 'off');
  } finally {
    global.nuSaveLog = originalSave; global.nuCloseModal = originalClose; global.showToast = originalToast;
    nu_pendingSource = null;
  }
});

test('community log retains provenance without creating a name-only reusable food', async () => {
  const originalUpsert = global.nuUpsertFood, originalFrom = global.supabaseClient.from;
  let row, upserts = 0;
  global.nuUpsertFood = async () => { upserts++; return 'bad'; };
  global.supabaseClient.from = () => ({ insert(value) { row = value; return this; },
    select() { return this; }, async single() { return { data: { id: '1' }, error: null }; } });
  try {
    const src = { name: 'Community food', gtin_upc: '123456789012', raw: { source: 'off' } };
    await nuSaveLog('u1', { name: src.name, src, calories: 100, meal: 'lunch', date: '2026-12-07' });
    assert.equal(upserts, 0);
    assert.equal(row.food_id, null);
    assert.equal(row.source, 'off');
    assert.equal(row.gtin_upc, src.gtin_upc);
    assert.equal(row.raw_source_data.source, 'off');
    el('nuCalories').value = '100'; el('nuProtein').value = '0'; el('nuCarbs').value = '25'; el('nuFat').value = '0';
    nu_pendingSource = src;
    const favorite = nuFavCandidate();
    assert.equal(favorite.food_key, 'gtin:123456789012');
    assert.equal(favorite.source, 'off');
    assert.equal(nuFavToItem(favorite).gtin_upc, src.gtin_upc);
    assert.equal(nuFavToItem(favorite).source, 'off');
  } finally { global.nuUpsertFood = originalUpsert; global.supabaseClient.from = originalFrom; nu_pendingSource = null; }
});

test('community saved-meal replay keeps GTIN and honors quarantine', async () => {
  const originalSave = global.nuSaveLog, originalCheck = global.nqIsQuarantined;
  const writes = [];
  global.nuSaveLog = async (_uid, entry) => { writes.push(entry); return { data: {}, error: null }; };
  const item = { name: 'Community food', source: 'off', gtin_upc: '123456789012', calories: 100 };
  try {
    await nuLogSavedMeal({ items: [item] }, 'lunch', '2026-12-07');
    assert.equal(writes[0].src.gtin_upc, item.gtin_upc);
    assert.equal(writes[0].src.source, 'off');
    assert.equal(writes[0].src.raw, null, 'a missing source panel is not fabricated');
    global.nqIsQuarantined = (x) => x && x.gtin_upc === item.gtin_upc;
    const report = {};
    await nuLogSavedMeal({ items: [item] }, 'lunch', '2026-12-07', report);
    assert.equal(writes.length, 1);
    assert.deepStrictEqual(report.skipped, [item.name]);
  } finally { global.nuSaveLog = originalSave; global.nqIsQuarantined = originalCheck; }
});

test('saved USDA chip retains identity on save; manual and quarantined chips remain safe', async () => {
  const originalSave = global.nuSaveLog, originalClose = global.nuCloseModal, originalToast = global.showToast;
  const saves = [], notices = [];
  global.nuSaveLog = async (_uid, entry) => { saves.push(entry); return { data: {}, error: null }; };
  global.nuCloseModal = () => {}; global.showToast = (message) => notices.push(message);
  try {
    el('nuFoodId').value = ''; el('nuMeal').value = 'lunch';
    nu_recentFoods = [
      { name: 'Good USDA', usda_fdc_id: GOOD_MAYO, default_calories: 100, brand: 'Brand' },
      { name: 'Manual food', default_calories: 150 },
      { name: 'Bad USDA', usda_fdc_id: BAD_MAYO, default_calories: 100 },
    ];
    nuPickSaved(0);
    assert.equal(nuFavCandidate().calories, 100);
    await nuSave();
    assert.equal(saves[0].src.usda_fdc_id, GOOD_MAYO);
    assert.equal(saves[0].src.brand, 'Brand');
    nuPickSaved(1); await nuSave();
    assert.equal(saves[1].src, null);
    nuPickSaved(2);
    assert.equal(saves.length, 2);
    assert.ok(notices.some((message) => /data issue/i.test(message)));
  } finally {
    global.nuSaveLog = originalSave; global.nuCloseModal = originalClose; global.showToast = originalToast;
    nu_pendingSource = null; nu_recentFoods = [];
  }
});

test('renamed community log favorite retains GTIN and source', () => {
  const previous = nu_editSource;
  try {
    nu_pendingSource = null;
    nu_editSource = { name: 'Old name', source: 'off', gtin_upc: '123456789012' };
    el('nuName').value = 'New name';
    const favorite = nuFavCandidate();
    assert.equal(favorite.food_name, 'New name');
    assert.equal(favorite.food_key, 'gtin:123456789012');
    assert.equal(favorite.source, 'off');
  } finally { nu_editSource = previous; }
});

test('community replay with an incomplete raw panel uses saved values rather than an empty card', () => {
  const openModal = global.nuOpenFoodModal, openCard = global.nuOpenUsdaCard, showForm = global.nuShowForm;
  let cards = 0;
  global.nuOpenFoodModal = () => {}; global.nuOpenUsdaCard = () => { cards++; }; global.nuShowForm = () => {};
  try {
    nuOpenModalWithFood({ name: 'Community', source: 'off', gtin_upc: '123456789012',
      raw_food: { source: 'off' }, calories: 150, protein: 4, carbs: 20, fat: 5 });
    assert.equal(cards, 0);
    assert.equal(+el('nuCalories').value, 150);
    assert.equal(nu_pendingSource.gtin_upc, '123456789012');
  } finally {
    global.nuOpenFoodModal = openModal; global.nuOpenUsdaCard = openCard; global.nuShowForm = showForm;
    nu_pendingSource = null;
  }
});

test('editing a community log preserves its food link and provenance without a name-only upsert', async () => {
  const originalUpsert = global.nuUpsertFood, originalFrom = global.supabaseClient.from;
  let row, upserts = 0;
  global.nuUpsertFood = async () => { upserts++; return 'bad'; };
  global.supabaseClient.from = () => ({ update(value) { row = value; return this; },
    eq() { return this; }, select() { return this; },
    async maybeSingle() { return { data: { servings: 1, grams: null, fiber: null, sugar: null }, error: null }; },
    async single() { return { data: { id: '1' }, error: null }; } });
  try {
    await nuSaveLog('u1', { id: '1', name: 'Edited community food', calories: 100,
      existingSource: { source: 'off', gtin_upc: '123456789012' } });
    assert.equal(upserts, 0);
    assert.ok(!Object.hasOwn(row, 'food_id'));
    assert.ok(!Object.hasOwn(row, 'source'));
    assert.ok(!Object.hasOwn(row, 'gtin_upc'));
  } finally { global.nuUpsertFood = originalUpsert; global.supabaseClient.from = originalFrom; }
});

test('recent community foods with the same name keep distinct GTIN identities', async () => {
  const originalFrom = global.supabaseClient.from;
  global.supabaseClient.from = () => ({ select() { return this; }, eq() { return this; },
    order() { return this; }, async limit() { return { data: [
      { name: 'Bar', source: 'off', gtin_upc: '00123456789012', servings: 1 },
      { name: 'Bar', source: 'off', gtin_upc: '00123456789013', servings: 1 },
    ], error: null }; } });
  try {
    const recent = await nuFetchRecentLogged('u1', 10);
    assert.deepStrictEqual(recent.map((f) => f.food_key), ['gtin:123456789012', 'gtin:123456789013']);
    assert.ok(recent.every((f) => f.source === 'off'));
  } finally { global.supabaseClient.from = originalFrom; }
});

test('modal preserves historical identity across rename and reset for safe editing', async () => {
  const prev = { open: global.nuOpenFoodModal, form: global.nuShowForm,
    preview: global.nuUpdateTotalPreview, toast: global.showToast, from: global.supabaseClient.from };
  const notices = [];
  let writes = 0;
  global.nuOpenFoodModal = () => {};
  global.nuShowForm = () => {};
  global.nuUpdateTotalPreview = () => {};
  global.showToast = (s) => notices.push(s);
  global.supabaseClient.from = () => { writes++; throw new Error('must not write'); };
  try {
    nu_favorites = []; nu_favKeys = {};
    nuOpenModal({ id: 'old', source: 'usda', usda_fdc_id: BAD_MAYO,
      name: 'Bad mayonnaise', meal: 'lunch', servings: 1 });
    assert.strictEqual(nu_existingSource.usda_fdc_id, BAD_MAYO);
    el('nuName').value = 'Renamed mayonnaise';
    await nuToggleFavorite();
    assert.strictEqual(writes, 0);
    assert.match(notices[0], /data issue/i);
    nuOpenModal({ id: 'gtin-only', source: 'manual', gtin_upc: '00123456789012', name: 'Old food' });
    assert.strictEqual(nu_existingSource.gtin_upc, '00123456789012');
    assert.strictEqual(nu_editSource, null, 'GTIN-only entries do not acquire a USDA favorite identity');
    nuResetModalState();
    assert.strictEqual(nu_existingSource, null);
  } finally {
    global.nuOpenFoodModal = prev.open; global.nuShowForm = prev.form;
    global.nuUpdateTotalPreview = prev.preview; global.showToast = prev.toast;
    global.supabaseClient.from = prev.from;
  }
});

test('safe replacement changes both reusable link and log provenance', async () => {
  const prevUpsert = global.nuUpsertFood, prevFrom = global.supabaseClient.from;
  const rows = [];
  global.nuUpsertFood = async (_uid, _food, src) => { assert.equal(src.usda_fdc_id, GOOD_MAYO); return 'new-food'; };
  global.supabaseClient.from = () => {
    const q = { update(row) { rows.push(row); return q; }, eq() { return q; },
      select() { return q; }, async single() { return { data: { id: '1' }, error: null }; } };
    return q;
  };
  try {
    const result = await nuSaveLog('u1', { id: 'old', name: 'Replacement', servings: 1,
      existingSource: { usda_fdc_id: BAD_MAYO }, src: { usda_fdc_id: GOOD_MAYO } });
    assert.ifError(result.error);
    assert.strictEqual(rows[0].food_id, 'new-food');
    assert.strictEqual(rows[0].usda_fdc_id, String(GOOD_MAYO));
  } finally { global.nuUpsertFood = prevUpsert; global.supabaseClient.from = prevFrom; }
});

test('AI logging preflights all items before writing any food', async () => {
  const original = global.nuSaveLog;
  let writes = 0;
  global.nuSaveLog = async () => { writes++; return { data: {}, error: null }; };
  try {
    await assert.rejects(nuAiLogItems([
      { food: { name: 'Good', usda_fdc_id: GOOD_MAYO }, perUnit: {} },
      { food: { name: 'Bad', usda_fdc_id: BAD_MAYO }, perUnit: {} },
    ], 'lunch', '2026-12-06'), /data issue/);
    assert.strictEqual(writes, 0);
  } finally { global.nuSaveLog = original; }
});

/* ── reuse paths ─────────────────────────────────────────────────────── */
test('favorites + recents (Your foods, chips, one-tap, Quick Log suggestions) drop it', () => {
  const favs = [{ food_name: 'Mayonnaise, Regular', fdc_id: BAD_MAYO, calories: 0 },
    { food_name: 'Oats', fdc_id: 1, calories: 150 }];
  const recents = [{ name: 'Mayonnaise, Regular', usda_fdc_id: String(BAD_MAYO), calories: 0, food_key: 'usda:' + BAD_MAYO },
    { name: 'Egg', usda_fdc_id: '2', calories: 70 }];
  const merged = nuMergeOwnFoods(favs, recents);
  assert.deepStrictEqual(merged.map((r) => r.name), ['Oats', 'Egg']);
});

test('quick-add chips (foods table) drop it', async () => {
  const rows = [{ id: 'a', name: 'Mayonnaise, Regular', usda_fdc_id: String(BAD_MAYO), default_calories: 0 },
    { id: 'b', name: 'Rice', usda_fdc_id: '3', default_calories: 200 },
    { id: 'c', name: 'My Shake', usda_fdc_id: null, default_calories: 250 }];
  const q = { select() { return q; }, eq() { return q; }, order() { return q; }, limit: async () => ({ data: rows, error: null }) };
  const prev = global.supabaseClient.from;
  global.supabaseClient.from = () => q;
  try {
    const out = await nuFetchRecentFoods('u1', 10);
    assert.deepStrictEqual(out.map((r) => r.id), ['b', 'c']);
  } finally { global.supabaseClient.from = prev; }
});

test('saved meals / Copy Yesterday log the rest, skip it, and say which', async () => {
  const saved = [];
  global.nuSaveLog = async (uid, entry) => { saved.push(entry); return { data: { id: 'x' }, error: null }; };
  const report = {};
  const n = await nuLogSavedMeal({ items: [
    { name: 'Mayonnaise, Regular', usda_fdc_id: BAD_MAYO, calories: 0, protein: 1.3, carbs: 0, fat: 0, servings: 2 },
    { name: 'Turkey sandwich', usda_fdc_id: null, calories: 350, protein: 25, carbs: 30, fat: 12, servings: 1 },
  ] }, 'lunch', '2026-12-03', report);
  assert.strictEqual(n, 1, 'only the valid food is logged');
  assert.deepStrictEqual(saved.map((e) => e.name), ['Turkey sandwich']);
  assert.deepStrictEqual(report.skipped, ['Mayonnaise, Regular']);
  assert.match(nuSkippedNote(report), /Mayonnaise, Regular .*log it again from search/);
  assert.strictEqual(nuSkippedNote({ skipped: [] }), '');
});

test('history is never rewritten: the log view only tags the row', () => {
  const html = fs.readFileSync(path.join(__dirname, 'nutrition.html'), 'utf8');
  assert.match(html, /<script src="food-quarantine\.js"><\/script>\s*\n?\s*<script src="food-telemetry\.js">/, 'loaded before nutrition.js');
  assert.match(html, /if \(nuQuarantineReady\(\) && nuQuarantined\(l\)\) sub\.push\('<span class="ai-est-badge"[^>]*>Data issue<\/span>'\)/);
  const nutrition = fs.readFileSync(path.join(__dirname, 'nutrition.js'), 'utf8');
  assert.ok(!/from\('food_logs'\)\s*\.update\([^)]*quarantin/i.test(nutrition), 'no code path rewrites a log for quarantine');
});

/* ── verified replacement: USDA SR Legacy 171009, conversions ────────── */
// Exactly as fetched from api.nal.usda.gov/fdc/v1/food/171009 on 2026-12-03.
const MAYO_171009 = {
  fdcId: GOOD_MAYO, description: 'Salad dressing, mayonnaise, regular', dataType: 'SR Legacy', brand: '',
  servingSize: null, servingSizeUnit: '', householdServing: '', group: 'generic',
  nutrients: { kcal: 680, protein: 0.96, carbs: 0.57, fat: 74.85, fiber: 0, sugar: 0.57 },
};
const MAYO_PORTIONS_RAW = [
  { sequenceNumber: 1, amount: 1, gramWeight: 13.8, modifier: 'tbsp', measureUnit: { name: 'undetermined' } },
  { sequenceNumber: 2, amount: 1, gramWeight: 220, modifier: 'cup', measureUnit: { name: 'undetermined' } },
  { sequenceNumber: 3, amount: 1, gramWeight: 10, modifier: 'packet', measureUnit: { name: 'undetermined' } },
];

test('replacement mayonnaise passes every validation rule', () => {
  const { panelSane, computedEnergyPlausible } = require('./api/_panel.js');
  const p = Object.assign({}, MAYO_171009.nutrients, { alcohol: 0 });
  assert.ok(panelSane(p) && computedEnergyPlausible(p));
});

test('replacement mayonnaise: tablespoon, cup, packet and gram conversions', () => {
  const { trimPortions } = require('./api/usda-food.js')._internals;
  const portions = trimPortions({ dataType: 'SR Legacy', foodPortions: MAYO_PORTIONS_RAW });
  assert.deepStrictEqual(portions.map((p) => [p.label, p.gramWeight]), [['1 tbsp', 13.8], ['1 cup', 220], ['1 packet', 10]]);

  const f = nuNormalizeUsdaFood(MAYO_171009);
  const opts = nuBuildServingOptions(f, portions);
  const by = (label) => opts.find((o) => o.label === label);
  // 1 tbsp = 13.8 g → 680 × 0.138 = 93.8 kcal, 10.3 g fat
  assert.deepStrictEqual(by('1 tbsp (14 g)').perUnit, nuScalePer100(MAYO_171009.nutrients, 13.8));
  assert.strictEqual(by('1 tbsp (14 g)').grams, 13.8);
  assert.strictEqual(Math.round(by('1 tbsp (14 g)').perUnit.calories), 94);
  assert.strictEqual(by('1 tbsp (14 g)').perUnit.fat, 10.3);
  // 2 tbsp = 27.6 g ≈ 188 kcal (quantity multiplies the per-unit values)
  assert.strictEqual(Math.round(nuScaleMacros(by('1 tbsp (14 g)').perUnit, 2).calories), 188);
  // cup 220 g = 1,496 kcal; packet 10 g = 68 kcal; 100 g = 680; 30 g custom = 204
  assert.strictEqual(Math.round(by('1 cup (220 g)').perUnit.calories), 1496);
  assert.strictEqual(Math.round(by('1 packet (10 g)').perUnit.calories), 68);
  assert.strictEqual(Math.round(by('100 g').perUnit.calories), 680);
  assert.strictEqual(Math.round(nuScalePer100(MAYO_171009.nutrients, 30).calories), 204);
  // the default serving a search/Your-foods pick opens on is the tablespoon, not 100 g
  assert.strictEqual(nuDefaultServingKey(f, opts, portions), opts[0].key);
  assert.strictEqual(opts[0].label, '1 tbsp (14 g)');
});
