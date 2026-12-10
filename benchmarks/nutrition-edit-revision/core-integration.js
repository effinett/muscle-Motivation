// End to end on a disposable DB: shared JS planner (nutrition-write-core.js + food-core.js +
// food-quarantine.js) → public.nutrition_apply_log_edit_v1 as service_role → stored row.
// Synthetic only. Usage: node core-integration.js <socket dir> <port> <superuser> <db>
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert');
const root = path.resolve(__dirname, '../..');
const core = require(path.join(root, 'food-core.js'));
const quarantine = require(path.join(root, 'food-quarantine.js'));
const panel = require(path.join(root, 'api/_panel.js'));
const { nwPlanEdit, nwPlanInsert } = require(path.join(root, 'nutrition-write-core.js'));
const [host, port, user, db] = process.argv.slice(2);
const A = 'a0000000-0000-4000-8000-00000000000a';
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

function sql(text) {
  const r = spawnSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', host, '-p', port, '-U', user, '-d', db, '-c', text],
    { encoding: 'utf8', env: { PATH: process.env.PATH } });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}
const COLS = 'id,servings,calories,protein,carbs,fat,grams,fiber,sugar,source,usda_fdc_id,gtin_upc,raw_source_data,food_id,edit_revision,values_modified';
function readRow(id) {  // as the route does: service role, scoped to the user
  const out = sql(`BEGIN; SET LOCAL ROLE service_role; SELECT row_to_json(t) FROM (SELECT ${COLS} FROM public.food_logs WHERE id=${q(id)} AND user_id=${q(A)}) t; COMMIT;`);
  const line = out.split('\n').find((l) => l.startsWith('{'));
  if (!line) return null;
  const r = JSON.parse(line);
  ['servings', 'calories', 'protein', 'carbs', 'fat', 'grams', 'fiber', 'sugar'].forEach((k) => { if (r[k] != null) r[k] = +r[k]; });
  return r;
}
const j = (v) => (v ? q(JSON.stringify(v)) + '::jsonb' : 'NULL');
function apply(plan) {
  const p = plan.rpc;
  const out = sql(`BEGIN; SET LOCAL ROLE service_role; SELECT public.nutrition_apply_log_edit_v1(${q(A)}, ${q(p.p_log_id)}, ${p.p_expected_revision},
    ${j(p.p_log)}, ${j(p.p_food)}, ${j(p.p_source)}); COMMIT;`);
  return JSON.parse(out.split('\n').find((l) => l.startsWith('{')));
}
function applyInsert(plan) {
  const p = plan.rpc;
  const out = sql(`BEGIN; SET LOCAL ROLE service_role; SELECT public.nutrition_insert_log_v1(${q(A)}, ${q(p.p_log_id)},
    ${j(p.p_log)}, ${j(p.p_food)}, ${j(p.p_source)}); COMMIT;`);
  return JSON.parse(out.split('\n').find((l) => l.startsWith('{')));
}
const deps = { core, quarantine, panel };

sql(`INSERT INTO public.food_logs (id,user_id,name,meal,date,servings,calories,protein,carbs,fat,grams,fiber,sugar,source,usda_fdc_id) VALUES
  ('ffffffff-0000-4000-8000-000000000001', ${q(A)}, 'Greek yogurt', 'snack', '2026-12-01', 1, 100, 17, 6, 0.7, 170, NULL, 6, 'manual', NULL),
  ('ffffffff-0000-4000-8000-000000000002', ${q(A)}, 'Banana', 'snack', '2026-12-01', 1, 105, 1.3, 27, 0.4, 118, 3.1, 14.4, 'usda', '173944')`);

// 1. Manual log, servings 1 → 1.5: shared math for macros and known supplemental totals.
let row = readRow('ffffffff-0000-4000-8000-000000000001');
let plan = nwPlanEdit(row, { protocol: 1, log_id: row.id, revision: String(row.edit_revision), name: 'Greek yogurt',
  date: '2026-12-01', meal: 'snack', servings: 1.5, per_serving: { calories: 100, protein: 17, carbs: 6, fat: 0.7 },
  food_revision: 'absent' }, deps);
assert.strictEqual(plan.ok, true);
assert.strictEqual(apply(plan).status, 'saved');
row = readRow('ffffffff-0000-4000-8000-000000000001');
const want = core.nuScaleMacros({ calories: 100, protein: 17, carbs: 6, fat: 0.7 }, 1.5);
assert.deepStrictEqual([row.calories, row.protein, row.carbs, row.fat, row.grams, row.fiber, row.sugar, row.values_modified],
  [want.calories, want.protein, want.carbs, want.fat, 255, null, 9, null]);
console.log('PASS I1 manual edit: stored values equal the shared core; unknown fiber stays NULL');

// 2. Provider log, servings-only change: not modified, link kept, provider provenance intact.
row = readRow('ffffffff-0000-4000-8000-000000000002');
plan = nwPlanEdit(row, { protocol: 1, log_id: row.id, revision: String(row.edit_revision), name: 'Banana', date: '2026-12-01',
  meal: 'snack', servings: 2, per_serving: { calories: 105, protein: 1.3, carbs: 27, fat: 0.4 } }, deps);
assert.strictEqual(apply(plan).status, 'saved');
row = readRow('ffffffff-0000-4000-8000-000000000002');
assert.deepStrictEqual([row.servings, row.calories, row.grams, row.fiber, row.sugar, row.values_modified, row.source, row.usda_fdc_id],
  [2, 210, 236, 6.2, 28.8, null, 'usda', '173944']);
console.log('PASS I2 provider servings change: rescaled by the shared core, not marked modified, provenance intact');

// 3. Provider log, personal macros + "save as your own food": modified, separate manual food.
plan = nwPlanEdit(row, { protocol: 1, log_id: row.id, revision: String(row.edit_revision), name: 'Banana (small)', date: '2026-12-01',
  meal: 'snack', servings: 2, per_serving: { calories: 90, protein: 1.1, carbs: 23, fat: 0.3 },
  save_as: { name: 'Banana (small)', food_revision: 'absent' } }, deps);
assert.strictEqual(apply(plan).status, 'saved');
row = readRow('ffffffff-0000-4000-8000-000000000002');
assert.deepStrictEqual([row.values_modified, row.source, row.calories], [true, 'usda', 180]);
assert.strictEqual(sql(`SELECT source || ':' || default_calories FROM public.foods WHERE id=${q(row.food_id)}`), 'manual:90');
console.log('PASS I3 personal version: marked modified, linked to a separate manual food, provider provenance kept');

// 4. A stale plan (computed from an old read) is refused by the database.
const stale = nwPlanEdit(Object.assign({}, row, { edit_revision: row.edit_revision }), { protocol: 1, log_id: row.id,
  revision: String(row.edit_revision), name: 'Banana (small)', date: '2026-12-01', meal: 'snack', servings: 3,
  per_serving: { calories: 90, protein: 1.1, carbs: 23, fat: 0.3 } }, deps);
sql(`UPDATE public.food_logs SET meal='lunch' WHERE id='ffffffff-0000-4000-8000-000000000002'`);  // a concurrent writer
assert.deepStrictEqual(apply(stale), { kind: 'log', status: 'conflict' });
console.log('PASS I4 a plan computed from a stale read is refused by the database');

// 5. New provider pick, planned with the shared core and panel rules: unknown sugar stored as NULL.
const pick = { protocol: 1, action: 'insert', log_id: 'ffffffff-0000-4000-8000-000000000010', name: 'Oats, rolled', date: '2026-12-05',
  meal: 'breakfast', servings: 1.5, per_serving: { calories: 150, protein: 5, carbs: 27, fat: 3 },
  source: { source: 'usda', usda_fdc_id: '173904', grams: 40, fiber: 4, sugar: null, data_type: 'SR Legacy' } };
let ip = nwPlanInsert(pick, deps);
assert.strictEqual(ip.ok, true, JSON.stringify(ip));
assert.strictEqual(applyInsert(ip).status, 'saved');
assert.strictEqual(applyInsert(nwPlanInsert(pick, deps)).status, 'already_saved', 'retry with the same id');
row = readRow('ffffffff-0000-4000-8000-000000000010');
assert.deepStrictEqual([row.calories, row.grams, row.fiber, row.sugar, row.values_modified, row.source],
  [225, 60, 6, null, false, 'usda']);
console.log('PASS I5 provider pick insert: shared math, unknown sugar NULL, not modified; retry is already_saved');

// 6. Quarantined and implausible picks never reach the database.
assert.strictEqual(nwPlanInsert(Object.assign({}, pick, { log_id: 'ffffffff-0000-4000-8000-000000000011',
  source: Object.assign({}, pick.source, { usda_fdc_id: '2758986' }) }), deps).status, 'quarantined');
assert.strictEqual(nwPlanInsert(Object.assign({}, pick, { log_id: 'ffffffff-0000-4000-8000-000000000012',
  per_serving: { calories: 1500, protein: 5, carbs: 27, fat: 3 } }), deps).status, 'implausible');
assert.strictEqual(sql(`SELECT count(*) FROM public.food_logs WHERE id IN ('ffffffff-0000-4000-8000-000000000011','ffffffff-0000-4000-8000-000000000012')`), '0');
console.log('PASS I6 quarantined and implausible provider picks are refused before the database');

// 7. Replacing a manual entry's source with a provider pick.
row = readRow('ffffffff-0000-4000-8000-000000000001');
const rp = nwPlanEdit(row, { protocol: 1, log_id: row.id, revision: String(row.edit_revision), name: 'Oats, rolled', date: '2026-12-01',
  meal: 'snack', servings: 1, per_serving: { calories: 150, protein: 5, carbs: 27, fat: 3 }, source: pick.source }, deps);
assert.strictEqual(apply(rp).status, 'saved');
row = readRow('ffffffff-0000-4000-8000-000000000001');
assert.deepStrictEqual([row.source, row.usda_fdc_id, row.grams, row.fiber, row.sugar, row.values_modified], ['usda', '173904', 40, 4, null, false]);
console.log('PASS I7 source replacement: provider provenance and null-aware totals written; not modified');
