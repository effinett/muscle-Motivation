// Isolated nutrition persistence + RLS validation (handoff: docs/cloud-database-validation-handoff.md).
//
// Drives the REAL persistence functions of nutrition.js (from the checkout named
// by MM_APP_DIR) against a disposable PostgreSQL loaded with the reviewed schema
// (extract-schema.js), through pg-shim.js: non-superuser `authenticator` login,
// SET LOCAL ROLE authenticated|anon, synthetic JWT claims. All users and foods
// are synthetic. Never point this at a shared or production database.
//
//   MM_APP_DIR=/path/to/pr185-checkout MM_PGHOST=/socket/dir MM_PGPORT=5434 \
//   MM_PGDB=nutr_val MM_PGSUPER=mmsuper MM_EVIDENCE=/tmp/nutrition-db.jsonl \
//   node --test benchmarks/nutrition-db/run.js
//
// Not a *.test.js file on purpose: `npm test` must never need a database.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { createShim } = require('./pg-shim.js');

const APP = process.env.MM_APP_DIR;
const HOST = process.env.MM_PGHOST, PORT = process.env.MM_PGPORT || '5434';
const DB = process.env.MM_PGDB || 'nutr_val', SUPER = process.env.MM_PGSUPER;
const EVIDENCE = process.env.MM_EVIDENCE || null;
if (!APP || !HOST || !SUPER) throw new Error('set MM_APP_DIR, MM_PGHOST and MM_PGSUPER');

const A = '11111111-1111-4111-8111-111111111111';   // synthetic member A
const B = '22222222-2222-4222-8222-222222222222';   // synthetic member B
const GHOST = '33333333-3333-4333-8333-333333333333'; // valid JWT sub, no auth.users row
const D1 = '2026-12-01', D2 = '2026-12-02';
const BAD_MAYO = '2758986';                          // real quarantine entry (food-quarantine.js)
const OFF_GTIN = '00731234500015';                   // synthetic community barcode
const OFF_BAD_GTIN = '00731234500022';               // synthetic barcode, quarantined by a TEST-ONLY entry

/* ── evidence ─────────────────────────────────────────────────────────── */
let current = 'setup';
const evidence = [];
function record(e) { evidence.push(Object.assign({ case: current }, e)); }
function assertion(name, expected, actual, pass) {
  evidence.push({ case: current, assertion: name, expected: expected, actual: actual, pass: !!pass });
}
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = canon(v[k]); }); return o; }
  return v;
}
function check(name, actual, expected) {
  // Values from the app's VM realm carry foreign prototypes; compare plain JSON values.
  if (actual && typeof actual === 'object') actual = JSON.parse(JSON.stringify(actual));
  const pass = JSON.stringify(canon(actual)) === JSON.stringify(canon(expected));
  assertion(name, expected, actual, pass);
  assert.deepStrictEqual(actual, expected, name);
}
test.after(function () {
  if (EVIDENCE) fs.writeFileSync(EVIDENCE, evidence.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n');
});

/* ── database setup (superuser only for the auth.users stub and resets) ─ */
function su(sql) {
  const r = spawnSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', HOST, '-p', PORT, '-U', SUPER, '-d', DB, '-c', sql],
    { encoding: 'utf8', env: { PATH: process.env.PATH } });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}
su('TRUNCATE public.food_logs, public.foods, public.saved_meals, public.user_food_favorites, auth.users CASCADE');
su("INSERT INTO auth.users(id) VALUES ('" + A + "'), ('" + B + "')");
function count(table, where) { return +su('SELECT count(*) FROM public.' + table + (where ? ' WHERE ' + where : '')); }

/* ── load the app code under test into isolated contexts ─────────────── */
const shim = createShim({ conn: { host: HOST, port: PORT, db: DB, user: 'authenticator' }, log: record });
function makeContext(files, quarantineSource) {
  const els = {};
  function el(id) {
    if (!els[id]) els[id] = { id: id, value: '', innerHTML: '', textContent: '', style: {}, title: '',
      classList: { add() {}, remove() {}, toggle() {} }, focus() {}, setAttribute() {}, appendChild() {}, options: [] };
    return els[id];
  }
  const toasts = [];
  const ctx = {
    console: { log() {}, warn() {}, error: function () { record({ consoleError: Array.from(arguments).map(String).join(' ') }); } },
    document: { getElementById: el, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } },
    fetch: async function () { throw new Error('no network'); },
    supabaseClient: shim.client, showToast: function (m) { toasts.push(m); },
    setTimeout, clearTimeout, Promise, Date, JSON, Math,
  };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  files.forEach(function (f) {
    let src = fs.readFileSync(path.join(APP, f), 'utf8');
    if (f === 'food-quarantine.js' && quarantineSource) src = quarantineSource(src);
    vm.runInContext(src, ctx, { filename: f });
  });
  return { ctx: ctx, el: el, toasts: toasts };
}
const CORE = ['food-core.js', 'food-quarantine.js', 'food-display.js', 'food-ranking.js', 'food-memory.js', 'food-meal.js', 'nutrition.js'];
// TEST-ONLY quarantine entry for a synthetic barcode, injected in memory so the
// community (GTIN) reuse refusals can be exercised. The real list has no GTIN entry.
const app = makeContext(CORE, function (src) {
  return src.replace('var NQ_ENTRIES = [', "var NQ_ENTRIES = [\n  { key: 'gtin:" + OFF_BAD_GTIN.replace(/^0+/, '') +
    "', name: 'SYNTHETIC test food', reason: 'test-only entry', since: '2026-12-07' },");
});
const X = app.ctx;
const offRaw = { source: 'off', code: OFF_GTIN, description: 'Synthetic Granola Bar', nutrients: { kcal: 190 } };
function offSrc(gtin) {
  return { name: 'Synthetic Granola Bar', source: 'off', gtin_upc: gtin, brand: 'Test Brand', serving_unit: 'g',
    serving_amount: 40, serving_description: '1 bar (40 g)', grams: 40, fiber: 2, sugar: 9, raw: Object.assign({}, offRaw, { code: gtin }) };
}
function usdaSrc(fdc, name) {
  return { usda_fdc_id: fdc, name: name, brand: null, serving_unit: 'g', serving_amount: 100, serving_description: '100 g',
    grams: 100, fiber: 0, sugar: 0, raw: { fdcId: +fdc, description: name } };
}

const ids = {};
// Minimal valid rows per table (every NOT NULL column without a default), so a
// denial can only come from RLS, never from a missing column or constraint.
const VALID = { food_logs: { name: 'x', meal: 'snack' }, foods: { name: 'x' }, saved_meals: { name: 'x', items: [] },
  user_food_favorites: { food_key: 'custom:x', food_name: 'x' } };

test('T00 harness: identity, roles and isolation', async function () {
  current = 'T00';
  check('quarantine module loaded', typeof X.nqIsQuarantined, 'function');
  check('test-only GTIN entry active', X.nqIsQuarantined({ gtin_upc: OFF_BAD_GTIN }), true);
  check('real mayo entry active', X.nqIsQuarantined({ usda_fdc_id: BAD_MAYO }), true);
  shim.as('authenticated', A);
  const who = shim.raw("SELECT json_agg(json_build_object('user', current_user, 'uid', auth.uid(), 'super', (SELECT rolsuper FROM pg_roles WHERE rolname=current_user), 'bypassrls', (SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user), 'owner', (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid='public.food_logs'::regclass)))");
  check('session runs as non-owner authenticated, no superuser/bypassrls',
    who.data[0], { user: 'authenticated', uid: A, super: false, bypassrls: false, owner: 'mm_owner' });
  const login = su("SELECT rolsuper::text||','||rolbypassrls::text FROM pg_roles WHERE rolname='authenticator'");
  check('login role authenticator is not superuser and cannot bypass RLS', login, 'false,false');
});

test('T01 OFF food log insert keeps source, GTIN and payload; creates no identity-free foods row', async function () {
  current = 'T01';
  shim.as('authenticated', A);
  const before = count('foods');
  const res = await X.nuSaveLog(A, { name: 'Synthetic Granola Bar', date: D1, meal: 'breakfast', servings: 2,
    calories: 190, protein: 4, carbs: 29, fat: 7, src: offSrc(OFF_GTIN) });
  check('insert error', res.error, null);
  ids.off = res.data.id;
  const r = res.data;
  check('stored provenance', [r.source, r.gtin_upc, r.usda_fdc_id, r.food_id], ['off', OFF_GTIN, null, null]);
  check('stored snapshot macros (2 servings)', [+r.calories, +r.protein, +r.carbs, +r.fat, +r.grams], [380, 8, 58, 14, 80]);
  check('raw payload preserved', r.raw_source_data, Object.assign({}, offRaw, { code: OFF_GTIN }));
  check('no foods definition created for a community food', count('foods'), before);
});

test('T02 historical edit of the OFF log keeps provenance; reopen returns it', async function () {
  current = 'T02';
  shim.as('authenticated', A);
  const res = await X.nuSaveLog(A, { id: ids.off, name: 'Synthetic Granola Bar', date: D1, meal: 'breakfast', servings: 1,
    calories: 190, protein: 4, carbs: 29, fat: 7, src: null,
    existingSource: { source: 'off', gtin_upc: OFF_GTIN } });
  check('update error', res.error, null);
  check('provenance after edit', [res.data.source, res.data.gtin_upc, res.data.food_id], ['off', OFF_GTIN, null]);
  check('macros after edit', [+res.data.calories, +res.data.protein], [190, 4]);
  check('payload after edit', res.data.raw_source_data && res.data.raw_source_data.code, OFF_GTIN);
  // Servings edit 2 -> 1. Before the #187 fix a plain edit left grams/fiber/sugar at the
  // 2-serving totals (pre-existing on main); with the fix they rescale. The branch under
  // test decides which behaviour is expected, and the evidence records which one ran.
  if (typeof X.nuRescaleServingTotals === 'function') {
    check('fix present: grams/fiber/sugar rescaled on a servings edit', [+res.data.grams, +res.data.fiber, +res.data.sugar], [40, 2, 9]);
  } else {
    check('known pre-fix behaviour: grams/fiber/sugar not rescaled on a servings edit', [+res.data.grams, +res.data.fiber, +res.data.sugar], [80, 4, 18]);
  }
  const logs = await X.nuFetchLogs(A, D1);
  const row = logs.find(function (l) { return l.id === ids.off; });
  check('reopen (nuFetchLogs) source/gtin', [row.source, row.gtin_upc], ['off', OFF_GTIN]);
  check('no foods row after edit', count('foods'), 0);
});

test('T03 USDA log saves provenance and reuses one foods definition per FDC id', async function () {
  current = 'T03';
  shim.as('authenticated', A);
  const a = await X.nuSaveLog(A, { name: 'Synthetic Oats', date: D1, meal: 'breakfast', servings: 1,
    calories: 379, protein: 13, carbs: 68, fat: 7, src: usdaSrc('100001', 'Synthetic Oats') });
  check('first USDA save error', a.error, null);
  ids.usda = a.data.id;
  check('USDA provenance', [a.data.source, a.data.usda_fdc_id], ['usda', '100001']);
  const b = await X.nuSaveLog(A, { name: 'Synthetic Oats', date: D2, meal: 'breakfast', servings: 0.5,
    calories: 379, protein: 13, carbs: 68, fat: 7, src: usdaSrc('100001', 'Synthetic Oats') });
  check('second USDA save error', b.error, null);
  check('one foods row for the FDC id', count('foods', "usda_fdc_id='100001' AND source='usda'"), 1);
  check('both logs point at the same foods row', a.data.food_id === b.data.food_id && a.data.food_id != null, true);
  ids.usda2 = b.data.id;
});

test('T04 manual food saves with default provenance; plain (user_id,name) upsert reuses it', async function () {
  current = 'T04';
  shim.as('authenticated', A);
  const a = await X.nuSaveLog(A, { name: 'My Protein Shake', date: D1, meal: 'snack', servings: 1, calories: 200, protein: 30, carbs: 8, fat: 4 });
  check('manual save error', a.error, null);
  ids.manual = a.data.id;
  check('manual provenance defaults', [a.data.source, a.data.usda_fdc_id, a.data.gtin_upc], ['manual', null, null]);
  const b = await X.nuSaveLog(A, { name: 'My Protein Shake', date: D2, meal: 'snack', servings: 1, calories: 210, protein: 31, carbs: 8, fat: 4 });
  check('second manual save error', b.error, null);
  check('one manual foods row', count('foods', "name='My Protein Shake'"), 1);
  check('definition updated to latest per-serving values', +su("SELECT default_calories FROM public.foods WHERE name='My Protein Shake'"), 210);
  check('first log keeps its own snapshot', +su("SELECT calories FROM public.food_logs WHERE id='" + ids.manual + "'"), 200);
});

test('T05 quarantined identities are refused before any write', async function () {
  current = 'T05';
  shim.as('authenticated', A);
  const n = count('food_logs');
  const m = await X.nuSaveLog(A, { name: 'Bad Mayo', date: D1, meal: 'lunch', servings: 1, calories: 680, protein: 1, carbs: 1, fat: 75,
    src: usdaSrc(BAD_MAYO, 'Bad Mayo') });
  check('USDA quarantined save refused', !!(m.error && /data issue/i.test(m.error.message)), true);
  const g = await X.nuSaveLog(A, { name: 'Synthetic Bad Bar', date: D1, meal: 'lunch', servings: 1, calories: 100, protein: 1, carbs: 1, fat: 1,
    src: offSrc(OFF_BAD_GTIN) });
  check('community (GTIN) quarantined save refused', !!g.error, true);
  check('no rows written', count('food_logs'), n);
});

test('T06 favorites: OFF favorite created, reused and loaded; quarantined favorite refused', async function () {
  current = 'T06';
  shim.as('authenticated', A);
  X.nu_favorites = null; X.nu_favKeys = {};
  X.nu_pendingSource = offSrc(OFF_GTIN); X.nu_editSource = null; X.nu_existingSource = null;
  app.el('nuCalories').value = '190'; app.el('nuProtein').value = '4'; app.el('nuCarbs').value = '29'; app.el('nuFat').value = '7';
  await X.nuToggleFavorite();
  const key = X.nqKey({ gtin_upc: OFF_GTIN });
  const rows = JSON.parse(su("SELECT coalesce(json_agg(f),'[]') FROM (SELECT food_key, source, gtin_upc, fdc_id, calories::float, raw_food->>'code' AS code FROM public.user_food_favorites WHERE user_id='" + A + "') f"));
  check('favorite row', rows, [{ food_key: key, source: 'off', gtin_upc: OFF_GTIN, fdc_id: null, calories: 190, code: OFF_GTIN }]);
  // Reuse: the same upsert path again must not duplicate (plain unique (user_id, food_key)).
  const again = await shim.client.from('user_food_favorites').upsert(Object.assign({ user_id: A }, X.nuFavCandidate()), { onConflict: 'user_id,food_key' }).select('food_key').single();
  check('re-upsert error', again.error, null);
  check('still one favorite', count('user_food_favorites', "user_id='" + A + "'"), 1);
  X.nu_favorites = null;
  const loaded = await X.nuLoadFavorites(true);
  check('loaded favorite keeps provenance', [loaded[0].source, loaded[0].gtin_upc], ['off', OFF_GTIN]);
  // Quarantined candidate: refused before any write.
  X.nu_pendingSource = offSrc(OFF_BAD_GTIN);
  const n = count('user_food_favorites');
  await X.nuToggleFavorite();
  check('quarantined favorite not written', count('user_food_favorites'), n);
  check('member told why', app.toasts[app.toasts.length - 1], X.nuQuarantineMessage());
  X.nu_pendingSource = null;
});

test('T07 recents and own-foods never offer quarantined history; history itself is untouched', async function () {
  current = 'T07';
  shim.as('authenticated', A);
  // Pre-quarantine history (as it would exist for members who logged before the entry).
  const hist = await shim.client.from('food_logs').insert({ user_id: A, name: 'Bad Mayo', date: '2026-11-30', meal: 'lunch', servings: 1,
    calories: 680, protein: 1, carbs: 1, fat: 75, source: 'usda', usda_fdc_id: BAD_MAYO }).select('id').single();
  check('historical insert error', hist.error, null);
  ids.mayo = hist.data.id;
  const fd = await shim.client.from('foods').insert({ user_id: A, name: 'Bad Mayo', source: 'usda', usda_fdc_id: BAD_MAYO, default_calories: 680 }).select('id').single();
  check('historical foods insert error', fd.error, null);
  const histGtin = await shim.client.from('food_logs').insert({ user_id: A, name: 'Synthetic Bad Bar', date: '2026-11-30', meal: 'snack', servings: 1,
    calories: 100, protein: 1, carbs: 1, fat: 1, source: 'off', gtin_upc: OFF_BAD_GTIN }).select('id').single();
  check('historical community insert error', histGtin.error, null);
  const histNoId = await shim.client.from('food_logs').insert({ user_id: A, name: 'Old Community Snack', date: '2026-11-29', meal: 'snack', servings: 1,
    calories: 120, protein: 2, carbs: 20, fat: 3, source: 'off' }).select('id').single();
  check('historical identity-free community insert error', histNoId.error, null);

  const recentFoods = await X.nuFetchRecentFoods(A, 12);
  check('quick-add chips exclude quarantined foods row', recentFoods.some(function (f) { return f.usda_fdc_id === BAD_MAYO; }), false);
  check('quick-add chips still show good foods', recentFoods.map(function (f) { return f.name; }).sort(), ['My Protein Shake', 'Synthetic Oats']);
  const recents = await X.nuFetchRecentLogged(A, 20);
  const merged = X.nuMergeOwnFoods(await X.nuLoadFavorites(true), recents);
  const names = merged.map(function (m) { return m.name; });
  check('own foods exclude both quarantined identities', names.includes('Bad Mayo') || names.includes('Synthetic Bad Bar'), false);
  check('own foods keep the good community food (log-based)', names.includes('Synthetic Granola Bar'), true);
  // No GTIN was ever stored, so quarantine cannot detect it; it is simply not offered (no identity key).
  check('identity-free historical community food is not offered as a recent (no identity key, not a detection)', names.includes('Old Community Snack'), false);
  check('quarantined history rows untouched', count('food_logs', "id IN ('" + ids.mayo + "','" + histGtin.data.id + "') AND calories IN (680,100)"), 2);
  ids.histGtin = histGtin.data.id;
});

test('T08 saved meal: snapshot, persist, replay mixed items skipping only quarantined ones', async function () {
  current = 'T08';
  shim.as('authenticated', A);
  const rows = (await X.nuFetchLogs(A, D1)).concat((await X.nuFetchLogs(A, '2026-11-30')));
  const items = await X.nuSnapshotMealItems(rows);
  const byName = {};
  items.forEach(function (it) { byName[it.name] = it; });
  check('snapshot keeps OFF identity', [byName['Synthetic Granola Bar'].source, byName['Synthetic Granola Bar'].gtin_upc, byName['Synthetic Granola Bar'].raw_food && byName['Synthetic Granola Bar'].raw_food.code], ['off', OFF_GTIN, OFF_GTIN]);
  check('snapshot keeps USDA identity', [byName['Synthetic Oats'].source, byName['Synthetic Oats'].usda_fdc_id], ['usda', '100001']);
  const saved = await X.nuUpsertSavedMeal('Synthetic Mixed Meal', items);
  check('saved meal id returned', typeof saved.id, 'string');
  const meals = await X.nuFetchSavedMeals();
  check('one saved meal', meals.length, 1);
  check('items round-trip value-for-value (jsonb normalises key order)', canon(meals[0].items), canon(items));
  // Replay into a new day.
  const report = {};
  const n0 = count('food_logs');
  const logged = await X.nuLogSavedMeal(meals[0], 'dinner', '2026-12-03', report);
  check('replay skipped exactly the quarantined items', (report.skipped || []).sort(), ['Bad Mayo', 'Synthetic Bad Bar']);
  check('replay logged the rest', logged, items.length - 2);
  check('rows written', count('food_logs') - n0, items.length - 2);
  const rep = JSON.parse(su("SELECT json_object_agg(name, json_build_array(source, gtin_upc, usda_fdc_id, calories::float, food_id IS NULL)) FROM public.food_logs WHERE date='2026-12-03'"));
  check('replayed OFF keeps provenance, no foods row', rep['Synthetic Granola Bar'], ['off', OFF_GTIN, null, 190, true]);
  check('replayed USDA keeps provenance', rep['Synthetic Oats'].slice(0, 4), ['usda', null, '100001', 379]);
  check('replayed manual saves as manual', rep['My Protein Shake'].slice(0, 3), ['manual', null, null]);
  // Re-save under the same name replaces items (plain unique (user_id, name)).
  const kept = items.filter(function (it) { return it.name !== 'Bad Mayo'; });
  await X.nuUpsertSavedMeal('Synthetic Mixed Meal', kept);
  check('still one saved meal after re-save', count('saved_meals'), 1);
  check('items replaced', +su("SELECT jsonb_array_length(items) FROM public.saved_meals"), kept.length);
});

test('T09 logged values are snapshots: later definition changes never rewrite history', async function () {
  current = 'T09';
  shim.as('authenticated', A);
  const before = su("SELECT calories::text FROM public.food_logs WHERE id='" + ids.usda + "'");
  await shim.client.from('foods').update({ default_calories: 999 }).eq('user_id', A).eq('usda_fdc_id', '100001');
  await shim.client.from('user_food_favorites').update({ calories: 999 }).eq('user_id', A);
  check('food_logs calories unchanged', su("SELECT calories::text FROM public.food_logs WHERE id='" + ids.usda + "'"), before);
});

test('T10 cross-user isolation on all four tables (member B)', async function () {
  current = 'T10';
  shim.as('authenticated', B);
  check('B sees none of A\'s logs via the app', (await X.nuFetchLogs(A, D1)).length, 0);
  const tables = VALID;
  for (const t of Object.keys(tables)) {
    const sel = await shim.client.from(t).select('id').eq('user_id', A);
    check(t + ': B select A rows', [sel.error, sel.data.length], [null, 0]);
    const upd = await shim.client.from(t).update(t === 'user_food_favorites' ? { food_name: 'hijack' } : { name: 'hijack' }).eq('user_id', A).select('id');
    check(t + ': B update A rows affects 0', [upd.error, upd.data.length], [null, 0]);
    const del = await shim.client.from(t).delete().eq('user_id', A).select('id');
    check(t + ': B delete A rows affects 0', [del.error, del.data.length], [null, 0]);
    const spoof = await shim.client.from(t).insert(Object.assign({ user_id: A }, tables[t])).select('id');
    check(t + ': B insert as A denied by RLS', spoof.error && spoof.error.code, '42501');
    const own = await shim.client.from(t).insert(Object.assign({ user_id: B }, tables[t])).select('id');
    check(t + ': B own insert allowed', own.error, null);
    // Moving an own row to another user is denied by WITH CHECK.
    const move = await shim.client.from(t).update({ user_id: A }).eq('user_id', B).select('id');
    check(t + ': B cannot reassign own row to A', move.error && move.error.code, '42501');
  }
  // A cannot upsert into B's favorite key space either: conflict targets are per user.
  shim.as('authenticated', A);
  const ownFav = await shim.client.from('user_food_favorites').upsert({ user_id: A, food_key: 'custom:x', food_name: 'mine' }, { onConflict: 'user_id,food_key' }).select('user_id');
  check('same food_key for a different user is a separate row', [ownFav.error, ownFav.data[0].user_id], [null, A]);
  check('A rows intact after B attempts', count('food_logs', "user_id='" + A + "' AND name='hijack'"), 0);
});

test('T11 anonymous role sees nothing and cannot write', async function () {
  current = 'T11';
  shim.as('anon');
  for (const t of Object.keys(VALID)) {
    const sel = await shim.client.from(t).select('id');
    check(t + ': anon select', [sel.error, sel.data.length], [null, 0]);
    const ins = await shim.client.from(t).insert(Object.assign({ user_id: A }, VALID[t])).select('id');
    check(t + ': anon insert denied by RLS', ins.error && ins.error.code, '42501');
    const upd = await shim.client.from(t).update({ user_id: A }).eq('user_id', A).select('id');
    check(t + ': anon update affects 0', [upd.error, upd.data.length], [null, 0]);
  }
  check('anon app read', (await X.nuFetchLogs(A, D1)).length, 0);
});

test('T12 constraint and foreign-key failures surface as errors, nothing written', async function () {
  current = 'T12';
  shim.as('authenticated', A);
  const n = count('food_logs');
  const meal = await shim.client.from('food_logs').insert({ user_id: A, name: 'x', meal: 'brunch' }).select('id');
  check('meal check', meal.error && meal.error.code, '23514');
  const fk = await shim.client.from('food_logs').insert({ user_id: A, name: 'x', meal: 'snack', food_id: '44444444-4444-4444-8444-444444444444' }).select('id');
  check('food_id foreign key', fk.error && fk.error.code, '23503');
  const nn = await shim.client.from('food_logs').insert({ user_id: A, meal: 'snack' }).select('id');
  check('name not null', nn.error && nn.error.code, '23502');
  shim.as('authenticated', GHOST);
  const ghost = await shim.client.from('food_logs').insert({ user_id: GHOST, name: 'x', meal: 'snack' }).select('id');
  check('user must exist in auth.users', ghost.error && ghost.error.code, '23503');
  shim.as('authenticated', A);
  const dupMeal = await shim.client.from('saved_meals').insert({ user_id: A, name: 'Synthetic Mixed Meal', items: [] }).select('id');
  check('saved meal name unique per user', dupMeal.error && dupMeal.error.code, '23505');
  const partial = shim.raw("INSERT INTO public.foods(user_id, name, source, usda_fdc_id) VALUES ('" + A + "', 'p', 'usda', '100001') ON CONFLICT (user_id, usda_fdc_id) DO NOTHING");
  check('partial index is not a usable bare ON CONFLICT target (client avoids it)', partial.error && partial.error.code, '42P10');
  check('nothing written', count('food_logs'), n);
});

test('T13 transaction rollback leaves no partial writes', async function () {
  current = 'T13';
  shim.as('authenticated', A);
  const n = count('food_logs');
  const r = shim.raw("INSERT INTO public.food_logs(user_id, name, meal) VALUES ('" + A + "', 'tx-1', 'snack'); " +
    "INSERT INTO public.food_logs(user_id, name, meal) VALUES ('" + A + "', 'tx-2', 'brunch')");
  check('second statement fails', r.error && r.error.code, '23514');
  check('first statement rolled back', count('food_logs'), n);
  check('no tx rows', count('food_logs', "name LIKE 'tx-%'"), 0);
});

test('T14 source=off accepted verbatim; no trigger or default rewrites provenance', async function () {
  current = 'T14';
  shim.as('authenticated', A);
  // Exact expected user triggers on the nutrition tables. Baseline schema: none. A run that applies
  // a reviewed pending migration names its triggers explicitly (table.trigger, comma-separated), so
  // any missing, extra or renamed trigger still fails.
  const expectedTriggers = (process.env.MM_EXPECTED_USER_TRIGGERS || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean).sort().join(',');
  check('user triggers on nutrition tables are exactly the expected set', su("SELECT coalesce(string_agg(tgrelid::regclass::text || '.' || tgname, ',' ORDER BY tgrelid::regclass::text || '.' || tgname), '') FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.food_logs'::regclass,'public.foods'::regclass,'public.saved_meals'::regclass,'public.user_food_favorites'::regclass)").replace(/public\./g, ''), expectedTriggers);
  const odd = await shim.client.from('food_logs').insert({ user_id: A, name: 'src-check', meal: 'snack', source: 'off', gtin_upc: OFF_GTIN, calories: 1.25 }).select('source, gtin_upc, calories');
  check('stored as sent', [odd.data[0].source, odd.data[0].gtin_upc, +odd.data[0].calories], ['off', OFF_GTIN, 1.25]);
  check('no source check constraint exists (documented, not a gap introduced by #185)', +su("SELECT count(*) FROM pg_constraint WHERE conrelid='public.food_logs'::regclass AND contype='c' AND pg_get_constraintdef(oid) ILIKE '%source%'"), 0);
});

test('T15 missing quarantine module fails safe: no external food is saved or reused', async function () {
  current = 'T15';
  shim.as('authenticated', A);
  const bare = makeContext(CORE.filter(function (f) { return f !== 'food-quarantine.js'; }));
  const Y = bare.ctx;
  check('module absent', typeof Y.nqIsQuarantined, 'undefined');
  const n = count('food_logs');
  const u = await Y.nuSaveLog(A, { name: 'Synthetic Oats', date: D2, meal: 'lunch', servings: 1, calories: 379, protein: 13, carbs: 68, fat: 7, src: usdaSrc('100001', 'Synthetic Oats') });
  check('USDA save refused without checks', !!(u.error && /unavailable/i.test(u.error.message)), true);
  const o = await Y.nuSaveLog(A, { name: 'Synthetic Granola Bar', date: D2, meal: 'lunch', servings: 1, calories: 190, protein: 4, carbs: 29, fat: 7, src: offSrc(OFF_GTIN) });
  check('OFF save refused without checks', !!o.error, true);
  const m = await Y.nuSaveLog(A, { name: 'Manual Without Checks', date: D2, meal: 'lunch', servings: 1, calories: 50, protein: 1, carbs: 1, fat: 1 });
  check('manual entry still allowed', m.error, null);
  check('only the manual row was written', count('food_logs') - n, 1);
  const meals = await Y.nuFetchSavedMeals();
  const report = {};
  const k = await Y.nuLogSavedMeal(meals[0], 'dinner', '2026-12-04', report);
  check('saved-meal replay logs only manual items without checks', [k, report.skipped.length], [1, meals[0].items.length - 1]);
  const own = Y.nuMergeOwnFoods(await Y.nuLoadFavorites(true), await Y.nuFetchRecentLogged(A, 20));
  check('own foods offer no external identity without checks', own.every(function (f) { return !f.usda_fdc_id && !f.gtin_upc && f.source !== 'off' && f.source !== 'usda'; }), true);
});
