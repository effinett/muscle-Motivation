/* Muscles on custom exercises: the Train page's add, edit and list paths. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('./muscle-groups.js');
const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');

/* ── custom exercises on the Train page ──────────────────────────────── */
// The page's own functions, lifted out and run against a small stand-in database.
const EL = require('./exercise-custom.js');
const vm = require('node:vm');
const TRAIN = read('workout.html');
function fn(name) {
  const m = new RegExp(`(?:async )?function ${name}\\(`).exec(TRAIN);
  assert.ok(m, name);
  let d = 0, i = TRAIN.indexOf('{', m.index);
  const start = i;
  do { if (TRAIN[i] === '{') d++; if (TRAIN[i] === '}') d--; i++; } while (d);
  assert.ok(i > start);
  return TRAIN.slice(m.index, i);
}
function train(o = {}) {
  const els = {}, picked = [], toasts = [];
  const db = { user_exercises: (o.rows || []).map((r) => ({ archived_at: null, category: null, user_id: 'u', ...(o.old ? {} : { muscle_kind: null, primary_muscle: null, secondary_muscles: [] }), ...r })) };
  const writes = [];
  const supabaseClient = { from(t) {
    let op = 'select', body = {}, cols = '', one = false; const f = [];
    const q = {
      select(c) { cols = c || ''; return q; }, order() { return q; }, single() { one = true; return q; }, eq(k, v) { f.push((r) => r[k] === v); return q; },
      insert(b) { op = 'insert'; body = b; return q; }, update(b) { op = 'update'; body = b; return q; },
      then(a, b) { return Promise.resolve().then(() => {
        if (o.old && /muscle/.test(cols + Object.keys(body))) return { data: null, error: { code: op === 'select' ? '42703' : 'PGRST204' } };
        if (op !== 'select') { if (o.fail) return { data: null, error: { message: 'offline' } }; writes.push([op, { ...body }]); }
        let hit = db[t].filter((r) => f.every((x) => x(r)));
        if (op === 'insert') { hit = [{ id: 'n' + db[t].length, archived_at: null, category: null, ...body }]; db[t].push(hit[0]); }
        if (op === 'update') hit.forEach((r) => Object.assign(r, body));
        const out = hit.map((r) => ({ ...r }));
        return { data: one ? out[0] || null : out, error: null };
      }).then(a, b); },
    };
    return q;
  } };
  const box = { esc: String, supabaseClient, currentUser: { id: 'u' }, ExerciseCustom: EL, MuscleGroups: G, console, writes, picked, toasts, choose: null,
    MusclePicker: { mount: (el, x) => { const v = G.clean(x.value); return { value: () => box.choose || v }; } },
    MMSheet: { open(el, x) { box.sheet = x; }, close() { const s = box.sheet; box.sheet = null; if (s && s.onClose) s.onClose(); } },
    document: { getElementById: (id) => (els[id] = els[id] || { innerHTML: '', value: '', textContent: '' }) },
    lucide: { createIcons() {} }, renderCustomManager() {}, showToast(m) { toasts.push(m); }, loadExerciseLibrary: async () => {},
    selectExercise: async (name, id, muscles) => { picked.push([name, muscles]); await box.saveUserExercise(name, muscles); } };
  vm.createContext(box);
  vm.runInContext('var customExercises = [], editingCustomId = null, customMusclePicker = null, customMuscles = false, exerciseLibrary = [{ id: "c1", name: "Bench Press" }];\n' +
    ['customColumns', 'loadCustomRows', 'customLifecycleCtx', 'upsertLocalCustom', 'saveUserExercise', 'customRowHtml', 'openCustomForm', 'openCustomEdit', 'openCustomNew', 'closeCustomEditModal', 'submitCustomEdit'].map(fn).join('\n'), box);
  return { box, db, writes, picked, toasts, els, async load() { const r = await box.loadCustomRows(); box.customExercises = r.data; return r; },
    async submit(name, muscles) { els.customEditInput.value = name; box.choose = muscles ? G.clean(muscles) : null; await box.submitCustomEdit(); return els.customEditError.textContent; } };
}
const CHEST = { muscle_kind: 'muscle', primary_muscle: 'Chest', secondary_muscles: ['Triceps'] };

test('custom exercise: added with muscles, added without, and without the columns', async () => {
  const t = train(); await t.load();
  t.box.openCustomNew('Floor Press');
  assert.strictEqual(await t.submit('Floor Press', CHEST), '');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.db.user_exercises[0])), { id: 'n0', archived_at: null, category: null, user_id: 'u', name: 'Floor Press', ...CHEST });
  t.box.openCustomNew('Odd Lift'); await t.submit('Odd Lift');
  assert.ok(!('muscle_kind' in t.writes.at(-1)[1]), 'nothing chosen, nothing written');
  await t.box.saveUserExercise('Quick Add');
  assert.deepStrictEqual(Object.keys(t.writes.at(-1)[1]), ['user_id', 'name'], 'the one-tap add is unchanged');
  const old = train({ old: true, rows: [{ id: 'a', name: 'Mine' }] });
  assert.strictEqual((await old.load()).data.length, 1);
  assert.strictEqual(old.box.customMuscles, false);
  await old.box.saveUserExercise('Quick Add');
  assert.strictEqual(old.db.user_exercises.length, 2);
  assert.match(old.box.customRowHtml({ id: 'a', name: 'Mine' }), /Custom exercise/);
  old.box.openCustomEdit('a'); assert.strictEqual(await old.submit('Mine Two'), '');
  assert.strictEqual(old.db.user_exercises[0].name, 'Mine Two');
});

test('custom exercise: muscles can be chosen later, without touching the name or the log', async () => {
  const t = train({ rows: [{ id: 'a', name: 'Mine' }, { id: 'b', name: 'Other' }] }); await t.load();
  assert.match(t.box.customRowHtml(t.box.customExercises[0]), /Muscles not chosen/);
  t.box.openCustomEdit('a'); assert.strictEqual(await t.submit('Mine', CHEST), '');
  assert.ok(!('name' in t.writes[0][1]));
  assert.match(t.box.customRowHtml(t.box.customExercises[0]), /Chest, also works Triceps/);
  t.box.openCustomEdit('a'); await t.submit('Mine');
  assert.strictEqual(t.writes.length, 1, 'no change, no write');
  t.box.openCustomEdit('a'); await t.submit('Mine B', { muscle_kind: 'cardio' });
  assert.deepStrictEqual([t.db.user_exercises[0].name, t.db.user_exercises[0].muscle_kind, t.db.user_exercises[0].primary_muscle], ['Mine B', 'cardio', null]);
  t.box.openCustomEdit('a'); assert.match(await t.submit('Other', CHEST), /already/i);
  assert.strictEqual(t.db.user_exercises[0].muscle_kind, 'cardio', 'a refused name saves nothing');
});

test('custom exercise: a taken name, an archived one and a failed save', async () => {
  const t = train({ rows: [{ id: 'a', name: 'Mine' }, { id: 'z', name: 'Old One', archived_at: '2026-01-01' }] }); await t.load();
  t.box.openCustomNew('Mine'); assert.match(await t.submit('Mine', CHEST), /already have/);
  t.box.openCustomNew('x'); assert.match(await t.submit('bench press', CHEST), /built-in/);
  assert.match(await t.submit('  '), /name/);
  assert.deepStrictEqual([t.writes.length, t.picked.length], [0, 0]);
  t.box.openCustomNew('Old One'); await t.submit('Old One', CHEST);
  assert.deepStrictEqual([t.db.user_exercises.length, t.db.user_exercises[1].archived_at, t.db.user_exercises[1].primary_muscle], [2, null, 'Chest'], 'restored, not duplicated');
  const off = train({ rows: [{ id: 'a', name: 'Mine' }], fail: true }); await off.load();
  off.box.openCustomEdit('a'); assert.match(await off.submit('Mine', CHEST), /Could not save/);
  off.box.openCustomNew('New'); await off.submit('New', CHEST);
  assert.deepStrictEqual(off.picked.map((p) => p[0]), ['New'], 'the workout still gets the exercise');
});

test('custom muscles stay out of search, Programs and suggestions', () => {
  for (const f of ['exercise-core.js', 'exercise-filters.js', 'exercise-substitution.js', 'program-variants.js', 'exercise-custom.js']) assert.ok(!/muscle_kind|MuscleGroups/.test(read(f)), f);
  assert.ok(!/muscle/.test(fn('upsertLocalCustom')));
});
