/* exercise-muscle-match.test.js — what an uncounted exercise trains, from its name (docs/exercise-search-review.md).
 * Real catalog snapshot, invented workout logs. Nothing here touches a database. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const X = require('./exercise-muscle-match.js');
const T = require('./training-stats.js');
const G = require('./muscle-groups.js');
const E = require('./exercise-core.js');
const { EXERCISE_CATALOG: CAT } = require('./benchmarks/exercise-fixtures.js');

const TODAY = '2026-12-30', match = X.create(CAT);
const cat = (name) => CAT.find((e) => e.name === name);
const set = (w, r, o) => ({ weight_lbs: w, reps: r, completed: true, is_warmup: false, ...o });
const byName = (name, ...sets) => ({ exercise_name: name, exercise_id: null, user_exercise_id: null, workout_sets: sets });
const byCustom = (id, ...sets) => ({ ...byName('as typed then', ...sets), user_exercise_id: id });
const byCatalog = (name, ...sets) => ({ ...byName(name, ...sets), exercise_id: cat(name).id });
const own = (id, name, o) => ({ id, name, archived_at: null, muscle_kind: null, primary_muscle: null, secondary_muscles: [], ...o });
const wk = (date, ...list) => ({ id: date, date, name: 'W', completed: true, workout_exercises: list });
const prep = (workouts, customs = [], on = true) => T.prepare({ workouts, catalog: CAT, customs, ...(on ? { match } : {}) });
const direct = (h, g) => T.analyze(h, g, 0, TODAY).direct;
const left = (h) => T.unmapped(h, 0, TODAY).map((u) => [u.name, u.sets]);
const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };

/* ── the matcher ─────────────────────────────────────────────────────── */
test('every catalog name and alias finds its own exercise or asks; none finds another', () => {
  const asks = [];
  for (const e of CAT) {
    assert.deepStrictEqual([match(e.name).status, match(e.name).row], ['sure', e], e.name);
    for (const a of e.aliases || []) {
      const m = match(a);
      if (m.status === 'sure') assert.strictEqual(m.row, e, a); else asks.push(a);
    }
  }
  // The name says another muscle than the exercise's main one, so a person decides.
  assert.deepStrictEqual(asks.sort(), ['chest dips', 'chest supported db row', 'chest supported machine row', 'forearm plank', 'glute bridge walkout', 'reverse pec deck fly', 'side forearm plank']);
});

test('no name or alias answers for two exercises (a catalog change that breaks this must be looked at)', () => {
  const owner = {};
  for (const e of CAT) for (const n of [e.name, ...(e.aliases || [])]) {
    const k = E.buildExerciseLookupKey(n);
    assert.ok(!(k in owner) || owner[k] === e.name, `${n}: ${owner[k]} and ${e.name}`);
    owner[k] = e.name;
  }
});

test('case, punctuation, plurals and short forms are the same name', () => {
  for (const [typed, name] of [['bench  press', 'Bench Press'], ['Cable Curls', 'Cable Curl'], ['DB Bench Press', 'Dumbbell Press'], ['T Bar Rows', 'T-Bar Row'],
    ['Pull ups', 'Pull-Up'], ['PUSH-UPS', 'Push-Up'], ['RDL', 'Romanian Deadlift'], ['Farmer’s Walk', 'Farmer Carry'], ['Lat Raise', 'Lateral Raise']]) {
    assert.deepStrictEqual([match(typed).status, match(typed).row && match(typed).row.name], ['sure', name], typed);
  }
});

test('anything less than the same name is never sure', () => {
  for (const n of ['Bench', 'Curl', 'Rows', 'Hip Abduction', 'EZ Bar Curl', 'Machine Chest Fly', 'Preacher Curl Machine', 'Smith Machine Incline Press', 'Chest Dips', 'Pul Up', 'Benchpress 2']) assert.notStrictEqual(match(n).status, 'sure', n);
  for (const n of ['Landmine Press', 'Stairmaster', 'Wrist Curl', '', '   ', null, undefined, {}]) assert.deepStrictEqual([match(n).status, match(n).row], ['none', null], String(n));
  // Two muscles are possible: shown as choices, not counted for either.
  assert.deepStrictEqual(match('Smith Machine Incline Press').options.map((o) => o.primary_muscle), ['Chest', 'Shoulders']);
});

/* ── counting with it ────────────────────────────────────────────────── */
test('switched off, nothing changes, and only Progress offers a preview', () => {
  const log = [wk('2026-12-01', byName('DB Bench Press', set(50, 10)), byName('bench press', set(100, 5)), byCustom('c1', set(20, 10)))], customs = [own('c1', 'Bench Press')];
  const off = prep(log, customs, false);
  assert.strictEqual(direct(off, 'chest'), 1);
  assert.deepStrictEqual(left(off), [['Bench Press', 1], ['DB Bench Press', 1]]);
  assert.deepStrictEqual(T.matched(off, 0, TODAY), []);
  for (const f of fs.readdirSync(__dirname).filter((x) => /\.(html|js)$/.test(x) && !/^body-progress\.js$|^weight-history\.html$|^exercise-muscle-match|^training-stats\.js$|\.test\.js$/.test(x))) {
    assert.ok(!/ExerciseMuscleMatch|exercise-muscle-match/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
  }
});

test('a custom exercise with a catalog name, and old rows with an alias, are counted and listed', () => {
  const h = prep([wk('2026-12-01', byCustom('c1', set(100, 5), set(100, 5)), byName('DB Bench Press', set(50, 10)), byName('Landmine Press', set(40, 8)), byName('Chest Dips', set(0, 8)))], [own('c1', 'Bench Press')]);
  assert.deepStrictEqual([direct(h, 'chest'), T.analyze(h, 'triceps', 0, TODAY).assisting], [3, 3]);
  assert.deepStrictEqual(left(h), [['Chest Dips', 1], ['Landmine Press', 1]]);
  assert.deepStrictEqual(T.matched(h, 0, TODAY).map((m) => [m.name, m.customId, m.matched.via, m.matched.like, m.sets]),
    [['Bench Press', 'c1', 'name', 'Bench Press', 2], ['DB Bench Press', null, 'alias', 'Dumbbell Press', 1]]);
});

test('what the person chose always wins, "none of these" included', () => {
  const log = [wk('2026-12-01', byCustom('c1', set(100, 5)))];
  const back = prep(log, [own('c1', 'Bench Press', { muscle_kind: 'muscle', primary_muscle: 'Back' })]);
  assert.deepStrictEqual([direct(back, 'chest'), direct(back, 'back'), T.matched(back, 0, TODAY).length], [0, 1, 0]);
  const none = prep(log, [own('c1', 'Bench Press', { muscle_kind: 'other' })]);
  assert.deepStrictEqual([direct(none, 'chest'), left(none).length, T.matched(none, 0, TODAY).length], [0, 0, 0]);
});

test('their choice also answers for their archived exercise with the identical name; two different choices answer nothing', () => {
  const log = [wk('2026-12-01', byCustom('old', set(100, 5)), byCustom('new', set(100, 5)))];
  const a = own('new', 'Bench Press', { muscle_kind: 'muscle', primary_muscle: 'Shoulders' }), b = own('old', 'bench-press', { archived_at: '2026-01-01' });
  for (const list of [[a, b], [b, a]]) {
    const h = prep(log, list);
    assert.deepStrictEqual([direct(h, 'shoulders'), direct(h, 'chest'), T.matched(h, 0, TODAY)[0].matched.via], [2, 0, 'own']);
  }
  const other = own('third', 'Bench Press', { archived_at: '2026-02-01', muscle_kind: 'muscle', primary_muscle: 'Chest' });
  assert.deepStrictEqual(left(prep(log, [a, b, other])), [['bench-press', 1]], 'not settled by the catalog behind their back');
});

test('an id the lists do not have stays reported', () => {
  const h = prep([wk('2026-12-01', { ...byName('Bench Press', set(100, 5)), exercise_id: 'gone' }, { ...byName('Bench Press', set(100, 5)), user_exercise_id: 'gone' })]);
  assert.deepStrictEqual([direct(h, 'chest'), left(h)], [0, [['Bench Press', 2]]]);
});

test('histories are not joined: records, trends and names stay apart', () => {
  const h = prep([wk('2026-12-01', byCustom('c1', set(300, 5)), byCatalog('Bench Press', set(100, 5)))], [own('c1', 'Bench Press')]);
  assert.strictEqual(direct(h, 'chest'), 2);
  assert.strictEqual(T.analyze(h, 'chest', 0, TODAY).exercises.length, 2);
  assert.deepStrictEqual([T.record(h, cat('Bench Press').id, TODAY).load, T.record(h, 'c:c1', TODAY).load], [100, 300]);
});

test('numbers whose meaning a name cannot prove give sets, never volume or a trend', () => {
  const h = prep([wk('2026-12-01', byCustom('p', set(45, 60)), byCustom('a', set(60, 8)), byCustom('b', set(100, 5)))], [own('p', 'Front Plank'), own('a', 'Assisted Dips'), own('b', 'BB Bench Press')]);
  assert.deepStrictEqual([direct(h, 'core'), T.analyze(h, 'core', 0, TODAY).volume, T.strength(h, 'c:p', 0, TODAY).kind], [1, 0, null]);
  assert.deepStrictEqual([direct(h, 'triceps'), T.analyze(h, 'triceps', 0, TODAY).volume, T.strength(h, 'c:a', 0, TODAY).kind], [1, 0, null]);
  assert.deepStrictEqual([direct(h, 'chest'), T.analyze(h, 'chest', 0, TODAY).volume], [1, 500]);
});

test('cardio and stretching found by name leave the list without adding a set to any muscle', () => {
  const h = prep([wk('2026-12-01', byName('Running', set(0, 20)), byName('Cat Camel', set(0, 10)))]);
  for (const g of G.GROUPS) assert.deepStrictEqual([direct(h, g.key), T.analyze(h, g.key, 0, TODAY).assisting], [0, 0], g.key);
  assert.deepStrictEqual(left(h), []);
});

test('on 400 invented logs: the log is untouched, no set counts twice, no earlier number changes, and every set is accounted for', () => {
  let n = 7; const rnd = (k) => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % k; };
  const names = CAT.flatMap((e) => [e.name, ...(e.aliases || [])]).concat(['Landmine Press', 'Bench', 'Curl', 'Chest Dips', 'Mystery', '']);
  const groups = G.GROUPS.map((g) => g.key), kinds = [{}, {}, {}, { muscle_kind: 'muscle', primary_muscle: 'Back' }, { muscle_kind: 'cardio' }];
  let recovered = 0;
  for (let run = 0; run < 400; run++) {
    const customs = Array.from({ length: 6 }, (_, i) => own('c' + i, names[rnd(names.length)], { ...kinds[rnd(kinds.length)], archived_at: rnd(3) ? null : '2026-01-01' }));
    const logs = Array.from({ length: 4 }, (_, i) => wk('2026-12-0' + (i + 1), ...Array.from({ length: 5 }, () => {
      const sets = Array.from({ length: 1 + rnd(4) }, () => set(rnd(200), 1 + rnd(12), { completed: rnd(5) > 0, is_warmup: rnd(6) === 0 }));
      return [() => byName(names[rnd(names.length)], ...sets), () => byCustom('c' + rnd(6), ...sets), () => byCatalog(CAT[rnd(CAT.length)].name, ...sets)][rnd(3)]();
    })));
    const data = freeze({ workouts: logs, customs });                       // any write to it throws
    const a = prep(data.workouts, data.customs, false), b = prep(data.workouts, data.customs);
    const sum = (list) => list.reduce((s, x) => s + x.sets, 0);
    const total = logs.reduce((s, w) => s + w.workout_exercises.reduce((m, r) => m + T.workingSets(r.workout_sets).length, 0), 0);
    const found = T.matched(b, 0, TODAY);
    assert.strictEqual(sum(T.unmapped(b, 0, TODAY)) + sum(found), sum(T.unmapped(a, 0, TODAY)), 'uncounted before = found + still uncounted');
    assert.strictEqual(b.sessions.reduce((s, w) => s + w.items.reduce((m, i) => m + i.sets.length, 0), 0), total);
    const before = groups.map((g) => T.analyze(a, g, 0, TODAY)), after = groups.map((g) => T.analyze(b, g, 0, TODAY));
    assert.ok(after.reduce((s, x) => s + x.direct, 0) <= total, 'a set is direct for one muscle at most');
    const keys = new Set(found.map((f) => f.key));
    after.forEach((x, i) => {
      const was = (list) => list.filter((e) => !keys.has(e.key)).map((e) => [e.key, e.sets]).sort();
      assert.deepStrictEqual(was(x.exercises), was(before[i].exercises), groups[i]);
      assert.strictEqual(x.direct - before[i].direct, sum(x.exercises.filter((e) => keys.has(e.key))));
      assert.ok(x.direct + x.assisting <= total, 'direct and assisting never overlap');
    });
    recovered += sum(found);
  }
  assert.ok(recovered > 1000, 'the check saw real matches: ' + recovered);
});

test('Progress preview can be reversed without persisting suggestions or counting typos', () => {
  const log = [wk(TODAY, byCustom('a', set(20, 8)), byCustom('b', set(10, 6)))];
  const customs = [own('a', 'DB Bench Press'), own('b', 'Bench prses')];
  const before = JSON.stringify([log, customs]);
  const trial = prep(log, customs);
  assert.equal(direct(trial, 'chest'), 1);
  assert.equal(T.matched(trial, 0, TODAY).length, 1);
  assert.deepEqual(left(trial), [['Bench prses', 1]]);
  assert.equal(direct(prep(log, customs, false), 'chest'), 0);
  assert.equal(JSON.stringify([log, customs]), before);
});

test('Progress click previews and reverses the displayed matches with no storage API', () => {
  const src = fs.readFileSync(path.join(__dirname, 'body-progress.js'), 'utf8');
  const part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
  const data = { catalog: CAT, customs: [own('a', 'DB Bench Press')],
    workouts: [wk(TODAY, byCustom('a', set(50, 8)), byName('Bench prses', set(30, 8)))] };
  const log = { data, history: T.prepare(data) };
  const context = { log, T, global: { ExerciseMuscleMatch: X, ExerciseIntelligence: E },
    today: () => TODAY, plural: (n, word) => n + ' ' + word, more: (k, t, body) => t + body,
    esc: String, on: String, b: { id: 'bpPreviewMatches' }, $: () => null,
    render() {}, announce() {} };
  const vm = require('node:vm');
  vm.runInNewContext(part('function uncounted()', 'function trainingChart('), context);
  const click = () => vm.runInNewContext('(function(){' +
    part("if (b.id === 'bpPreviewMatches')", 'if (b.dataset.classify)') + '})()', context);
  const initial = context.uncounted();
  assert.match(initial, /Preview exercise matches/);
  assert.match(initial, /Not counted yet \(2 set/);
  click();
  assert.match(context.uncounted(), /End match preview/);
  assert.match(context.uncounted(), /Dumbbell Press/);
  assert.match(context.uncounted(), /Not counted yet \(1 set/);
  click();
  assert.equal(context.uncounted(), initial);
});
