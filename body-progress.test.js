/* Progress body map: what each region means, the numbers, the reads and writes,
 * and the page wiring. The figure itself: body-map.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = require('./body-regions.js');
const M = require('./body-measures.js');
const G = require('./muscle-groups.js');
const T = require('./training-stats.js');
const Chart = require('./body-chart.js');
const Store = require('./body-store.js');
const Demo = require('./docs/prototypes/body-map/demo-data.js');
const BodyMap = require('./body-map.js');
const PV = require('./program-variants.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
const { migrationFile, migrationSql } = require('./benchmarks/migration-file.js');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const PAGE = read('weight-history.html');
const TODAY = '2026-12-16';
const names = (mode, key, view) => R.musclesOf(mode, key, view).map((m) => m.name).sort();
const drawn = (view) => [...new Set([...BodyMap.figureSVG(view).matchAll(/data-muscle="([^"]+)"/g)].map((m) => m[1]))].sort();

/* ── regions ─────────────────────────────────────────────────────────── */
test('the region list is exactly what body-map.js draws', () => {
  for (const view of ['front', 'back']) assert.deepStrictEqual([...R.MUSCLES[view]].sort(), drawn(view));
});

test('nine measurements and twelve training groups, each naming only drawn muscles', () => {
  assert.deepStrictEqual(R.MEASUREMENTS.map((c) => c.label).sort(),
    ['Calves', 'Chest', 'Forearms', 'Hips', 'Neck', 'Shoulders', 'Thighs', 'Upper arms', 'Waist']);
  assert.deepStrictEqual(R.TRAINING.map((c) => c.label).sort(),
    ['Back', 'Biceps', 'Calves', 'Chest', 'Core', 'Forearms', 'Glutes', 'Hamstrings', 'Neck', 'Quadriceps', 'Shoulders', 'Triceps']);
  for (const mode of ['measurements', 'training']) for (const c of R.list(mode)) {
    for (const view of ['front', 'back']) {
      for (const n of names(mode, c.key, view)) assert.ok(R.MUSCLES[view].includes(n), `${mode} ${c.key} ${view} ${n}`);
      if (c.at[view]) assert.ok(names(mode, c.key, view).length || c.tape, `${c.key} has a callout with nothing to show on the ${view}`);
    }
    assert.ok(c.at[c.home], `${c.key} has no callout on its home view`);
  }
});

test('within a mode, no muscle belongs to two categories', () => {
  for (const mode of ['measurements', 'training']) for (const view of ['front', 'back']) {
    const seen = {};
    for (const c of R.list(mode)) for (const n of names(mode, c.key, view)) {
      assert.ok(!seen[n], `${mode} ${view}: ${n} is in ${seen[n]} and ${c.key}`);
      seen[n] = c.key;
    }
  }
});

test('measurement regions and what each leaves out', () => {
  const m = (k, v) => names('measurements', k, v);
  assert.deepStrictEqual(m('neck', 'front'), ['neck']);
  assert.deepStrictEqual(m('neck', 'back'), ['neck']);
  assert.deepStrictEqual(m('shoulders', 'front'), ['front-shoulder', 'side-shoulder']);
  assert.deepStrictEqual(m('shoulders', 'back'), ['rear-shoulder', 'side-shoulder']);
  assert.deepStrictEqual(m('chest', 'front'), ['chest', 'upper-chest']);
  assert.deepStrictEqual(m('arm', 'front'), ['biceps', 'triceps']);
  assert.deepStrictEqual(m('arm', 'back'), ['triceps-long', 'triceps-outer']);
  assert.deepStrictEqual(m('forearm', 'front'), ['forearm-inner', 'forearm-outer']);
  assert.deepStrictEqual(m('waist', 'front'), ['abs-1', 'abs-2', 'abs-3', 'abs-4', 'obliques']);
  assert.deepStrictEqual(m('hips', 'back'), ['glutes', 'upper-glutes']);
  assert.deepStrictEqual(m('thigh', 'back'), ['inner-hamstring', 'outer-hamstring']);
  assert.ok(m('thigh', 'front').includes('adductors'));
  // Behind, the chest is a tape around the body: nothing on the back lights up.
  const chest = R.get('measurements', 'chest');
  assert.deepStrictEqual(m('chest', 'back'), []);
  assert.ok(chest.tape && chest.at.back && chest.column === 'chest_in');
  assert.deepStrictEqual([R.labelIn(chest, 'front'), R.labelIn(chest, 'back')], ['Chest', 'Chest circumference']);
  for (const c of [...R.MEASUREMENTS, ...R.TRAINING]) if (c !== chest) assert.strictEqual(R.labelIn(c, 'back'), c.label);
  // No tape measurement for single muscles.
  for (const bad of ['back', 'lats', 'traps', 'biceps', 'triceps', 'quads', 'hamstrings', 'abs', 'obliques']) assert.strictEqual(R.get('measurements', bad), null);
});

test('training groups and what each leaves out', () => {
  const t = (k, v) => names('training', k, v);
  assert.deepStrictEqual(t('back', 'back'), ['lats', 'lower-back', 'lower-traps', 'rotator-cuff', 'upper-traps']);
  assert.deepStrictEqual(t('biceps', 'front'), ['biceps']);
  assert.deepStrictEqual(t('biceps', 'back'), []);
  assert.deepStrictEqual(t('triceps', 'back'), ['triceps-long', 'triceps-outer']);
  assert.deepStrictEqual(t('quads', 'front'), ['rectus-femoris', 'vastus-lateralis', 'vastus-medialis']);
  assert.deepStrictEqual(t('hamstrings', 'front'), []);
  assert.deepStrictEqual(t('core', 'front'), ['abs-1', 'abs-2', 'abs-3', 'abs-4', 'obliques']);
  assert.deepStrictEqual(t('glutes', 'back'), ['glutes', 'upper-glutes']);
  assert.deepStrictEqual(t('neck', 'front'), ['neck']);
  assert.ok(!t('calves', 'front').includes('shin'));
  assert.strictEqual(R.get('training', 'traps'), null);
});

test('a tap resolves per mode, and a part-lit muscle only inside its slice', () => {
  assert.strictEqual(R.categoryAt('measurements', 'front', 'biceps', 210), 'arm');
  assert.strictEqual(R.categoryAt('training', 'front', 'biceps', 210), 'biceps');
  assert.strictEqual(R.categoryAt('training', 'back', 'lats', 230), 'back');
  assert.strictEqual(R.categoryAt('measurements', 'back', 'lats', 180), 'chest');
  assert.strictEqual(R.categoryAt('measurements', 'back', 'lats', 230), null);
  for (const mode of ['measurements', 'training']) assert.strictEqual(R.categoryAt(mode, 'front', 'knee', 510), null);
});

test('mode change carries only unambiguous selections', () => {
  const to = (k, last) => R.carry('training', k, last);
  assert.deepStrictEqual(['biceps', 'triceps', 'quads', 'hamstrings', 'core', 'glutes'].map((k) => to(k, null)), ['arm', 'arm', 'thigh', 'thigh', 'waist', 'hips']);
  assert.strictEqual(to('back', null), null);
  assert.strictEqual(to('back', 'waist'), 'waist');
  assert.strictEqual(R.carry('measurements', 'arm', null), null);
  assert.strictEqual(R.carry('measurements', 'arm', 'triceps'), 'triceps');
  assert.strictEqual(R.carry('measurements', 'thigh', null), null);
  for (const mode of ['measurements', 'training']) {
    const other = mode === 'training' ? 'measurements' : 'training';
    for (const [from, dest] of Object.entries(R.EQUIVALENT[mode])) assert.ok(R.get(mode, from) && R.get(other, dest), from);
  }
});

test('callouts keep their order and a minimum gap', () => {
  const out = R.layout([{ key: 'a', y: 100 }, { key: 'b', y: 110 }, { key: 'c', y: 115 }, { key: 'd', y: 390 }], 60, 34, 400);
  assert.ok(out.b - out.a >= 60 && out.c - out.b >= 60 && out.d - out.c >= 60);
  assert.ok(out.a >= 34 && out.d <= 400);
  // One that needs more room gets it on both sides.
  const tall = R.layout([{ key: 'a', y: 100 }, { key: 'b', y: 110, h: 80 }, { key: 'c', y: 115 }], 60, 34, 400);
  assert.ok(tall.b - tall.a >= 70 && tall.c - tall.b >= 70);
  const low = R.layout([{ key: 'a', y: 380 }, { key: 'b', y: 390, h: 80 }], 60, 34, 400);
  assert.ok(low.b <= 390 && low.b - low.a >= 70);
});

test('menus list every region once, and training names match muscle-groups.js', () => {
  for (const mode of ['measurements', 'training']) assert.deepStrictEqual(R.ordered(mode).map((c) => c.key).sort(), R.list(mode).map((c) => c.key).sort());
  assert.deepStrictEqual(R.ordered('training').map((c) => [c.key, c.label]), G.GROUPS.map((g) => [g.key, g.label]));
});

test('each muscle is drawn once per side, so nothing hides under another', () => {
  for (const view of ['front', 'back']) {
    const half = BodyMap.figureSVG(view).split('scale(-1 1)')[0];
    const all = [...half.matchAll(/data-muscle="([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(new Set(all).size, all.length, view);
  }
});

/* ── muscle groups ───────────────────────────────────────────────────── */
test('every catalog muscle word is mapped, and agrees with ProgramVariants', () => {
  assert.strictEqual(EXERCISE_CATALOG.length, 187);
  for (const ex of EXERCISE_CATALOG) for (const w of [ex.primary_muscle, ...(ex.secondary_muscles || [])]) assert.ok(w in G.CATALOG, `${ex.name}: ${w}`);
  for (const [w, g] of Object.entries(PV.MUSCLE_GROUPS)) assert.strictEqual(G.groupOf(w), g.toLowerCase(), w);
  for (const g of G.GROUPS) assert.strictEqual(G.groupOf(g.word), g.key);
});

test('words outside the twelve groups are never forced into one', () => {
  for (const w of ['Adductors', 'Hip Flexors', 'Diaphragm', 'Full Body', 'Legs', 'Something new', undefined]) assert.strictEqual(G.groupOf(w), null, w);
});

test('a custom exercise is unknown until someone chooses, and kinds without a muscle count for none', () => {
  assert.strictEqual(G.fromCustom({ name: 'x', muscle_kind: null, primary_muscle: null, secondary_muscles: [] }), null);
  assert.strictEqual(G.fromCustom({ name: 'x' }), null, 'a database without the columns');
  const roles = (row) => G.GROUPS.map((g) => G.role(G.fromCustom({ name: 'x', ...row }), g.key)).filter(Boolean);
  assert.deepStrictEqual(roles({ muscle_kind: 'muscle', primary_muscle: 'Quads', secondary_muscles: ['Glutes', 'Quads'] }).sort(), ['assisting', 'direct']);
  assert.deepStrictEqual(roles({ muscle_kind: 'full_body', secondary_muscles: ['Quads', 'Shoulders'] }), ['assisting', 'assisting']);
  for (const k of ['mobility', 'cardio', 'other']) assert.deepStrictEqual(roles({ muscle_kind: k, secondary_muscles: ['Quads'] }), [], k);
});

test('what a form saves always satisfies the table check', () => {
  const c = G.clean;
  assert.deepStrictEqual(c({ muscle_kind: 'muscle', primary_muscle: 'Chest', secondary_muscles: ['Triceps', 'Chest', 'Triceps', 'Pecs'] }),
    { muscle_kind: 'muscle', primary_muscle: 'Chest', secondary_muscles: ['Triceps'] });
  assert.deepStrictEqual(c({ muscle_kind: 'muscle', primary_muscle: 'Pecs', secondary_muscles: ['Chest'] }), { muscle_kind: null, primary_muscle: null, secondary_muscles: [] });
  assert.deepStrictEqual(c({ muscle_kind: 'cardio', primary_muscle: 'Chest', secondary_muscles: ['Chest'] }), { muscle_kind: 'cardio', primary_muscle: null, secondary_muscles: [] });
  assert.deepStrictEqual(c({ muscle_kind: 'full_body', secondary_muscles: ['Quads'] }), { muscle_kind: 'full_body', primary_muscle: null, secondary_muscles: ['Quads'] });
  assert.deepStrictEqual(c(null), { muscle_kind: null, primary_muscle: null, secondary_muscles: [] });
  // The same words and kinds as the pending migration.
  const sql = migrationSql('progress_measurements_and_custom_muscles');
  assert.deepStrictEqual(sql.match(/ARRAY\[('Chest'[^\]]+)\]/)[1].replace(/'/g, '').split(',').sort(), G.GROUPS.map((g) => g.word).sort());
  for (const k of G.KINDS) assert.ok(sql.includes(`'${k.key}'`), k.key);
  assert.strictEqual(G.describe({ muscle_kind: 'muscle', primary_muscle: 'Quads', secondary_muscles: ['Glutes', 'Core'] }), 'Quadriceps, also works Core and Glutes');
  assert.strictEqual(G.describe({}), 'Muscles not chosen');
});

/* ── training numbers ────────────────────────────────────────────────── */
const ex = (id, name, primary, secondary, pattern, tracking, o) => ({ id, name, primary_muscle: primary, secondary_muscles: secondary, movement_pattern: pattern, tracking_type: tracking, ...o });
const CAT = [
  ex('bench', 'Bench Press', 'Chest', ['Triceps', 'Front Delts', 'Shoulders'], 'horizontal_push', 'weight_reps'),
  ex('push', 'Rope Pushdown', 'Triceps', [], 'isolation', 'weight_reps'),
  ex('pull', 'Pull-Up', 'Lats', ['Upper Back'], 'vertical_pull', 'bodyweight_reps'),
  ex('assist', 'Assisted Dip', 'Triceps', ['Chest'], 'vertical_push', 'weight_reps', { is_assisted: true }),
  ex('carry', 'Farmer Carry', 'Traps', ['Grip'], 'carry', 'distance'),
  ex('stretch', 'Stretch', 'Glutes', [], 'mobility', 'time'),
  ex('run', 'Treadmill Run', 'Full Body', ['Calves'], 'gait', 'time_distance'),
  ex('adduct', 'Hip Adduction', 'Adductors', ['Glutes'], 'isolation', 'weight_reps'),
];
const CUSTOM = [
  { id: 'cu1', name: 'Landmine Press', archived_at: null, muscle_kind: 'muscle', primary_muscle: 'Shoulders', secondary_muscles: ['Chest'] },
  { id: 'cu2', name: 'Mystery Lift', archived_at: null, muscle_kind: null, primary_muscle: null, secondary_muscles: [] },
  { id: 'cu3', name: 'Sauna Stretch', archived_at: '2026-01-01', muscle_kind: 'mobility', primary_muscle: null, secondary_muscles: [] },
];
const set = (w, r, o) => ({ weight_lbs: w, reps: r, completed: true, is_warmup: false, ...o });
const row = (id, ...sets) => {
  const cu = CUSTOM.find((c) => c.id === id), ca = CAT.find((c) => c.id === id);
  return { exercise_name: (cu || ca || { name: id }).name, exercise_id: ca ? id : null, user_exercise_id: cu ? id : null, workout_sets: sets };
};
const wk = (date, ...list) => ({ id: date, date, name: 'W', completed: true, workout_exercises: list.map((x) => (Array.isArray(x) ? row(...x) : x)) });
const prep = (workouts, customs = CUSTOM) => T.prepare({ workouts, catalog: CAT, customs });

test('direct and assisting sets stay apart and each set counts once', () => {
  const h = prep([wk('2026-12-14', ['bench', set(45, 10, { is_warmup: true }), set(100, 10), set(100, 8), set(100, 6, { completed: false })], ['push', set(50, 10)])]);
  const chest = T.analyze(h, 'chest', 30, TODAY), tri = T.analyze(h, 'triceps', 30, TODAY), sh = T.analyze(h, 'shoulders', 30, TODAY);
  assert.deepStrictEqual([chest.direct, chest.assisting, chest.volume], [2, 0, 1800]);
  assert.deepStrictEqual([tri.direct, tri.assisting, tri.volume], [1, 2, 500]);
  assert.deepStrictEqual([sh.direct, sh.assisting], [0, 2]);      // two shoulder words, still one count
});

test('unfinished workouts, stretches, cardio and unknown exercises are not guessed at', () => {
  const h = prep([{ ...wk('2026-12-10', ['bench', set(100, 10)]), completed: false },
    wk('2026-12-14', ['stretch', set(0, 30)], ['run', set(0, 20)], ['cu2', set(20, 10), set(20, 10)], ['Never Heard Of It', set(5, 5)], ['adduct', set(50, 10)])]);
  for (const g of G.GROUPS) {
    const a = T.analyze(h, g.key, 0, TODAY);
    assert.deepStrictEqual([a.direct, a.assisting], g.key === 'glutes' ? [0, 1] : [0, 0], g.key);
  }
  assert.deepStrictEqual(T.unmapped(h, 0, TODAY).map((u) => [u.name, u.customId, u.sets]), [['Mystery Lift', 'cu2', 2], ['Never Heard Of It', null, 1]]);
  assert.deepStrictEqual(T.unmapped(h, 1, TODAY), [], 'outside the range');
});

test('choosing a muscle for a custom exercise moves its whole history, once', () => {
  const log = [wk('2025-03-01', ['cu2', set(20, 10)]), wk('2026-12-14', ['cu2', set(20, 10), set(20, 10)])];
  const as = (o) => prep(log, [{ ...CUSTOM[1], ...o }]);
  const counts = (h) => G.GROUPS.map((g) => T.analyze(h, g.key, 0, TODAY)).reduce((s, a) => [s[0] + a.direct, s[1] + a.assisting], [0, 0]);
  assert.deepStrictEqual(counts(as({})), [0, 0]);
  const back = as({ muscle_kind: 'muscle', primary_muscle: 'Back', secondary_muscles: ['Biceps'] });
  assert.deepStrictEqual(counts(back), [3, 3]);
  assert.strictEqual(T.unmapped(back, 0, TODAY).length, 0);
  assert.deepStrictEqual(counts(as({ muscle_kind: 'muscle', primary_muscle: 'Core', secondary_muscles: [] })), [3, 0], 'changed again: the old group keeps nothing');
  const cardio = as({ muscle_kind: 'cardio' });
  assert.deepStrictEqual([counts(cardio), T.unmapped(cardio, 0, TODAY).length], [[0, 0], 0], 'classified, so no longer reported');
  assert.strictEqual(T.setsOf(back, 'cu2'), 3);
});

test('rows from before ids match on an identical name only', () => {
  const old = (name) => ({ exercise_name: name, exercise_id: null, user_exercise_id: null, workout_sets: [set(100, 5)] });
  const h = prep([wk('2025-01-05', old('bench press'), old('Landmine-Press'), old('Bench'), old('BB Bench Press'), old(null))]);
  assert.strictEqual(T.analyze(h, 'chest', 0, TODAY).direct, 1);
  assert.strictEqual(T.analyze(h, 'shoulders', 0, TODAY).direct, 1);
  assert.deepStrictEqual(T.unmapped(h, 0, TODAY).map((u) => u.name).sort(), ['BB Bench Press', 'Bench', 'Unnamed exercise']);
  // The old row and the new one are the same exercise, so they share one history.
  const both = prep([wk('2025-01-05', old('Rope Pushdown')), wk('2026-12-14', ['push', set(120, 5)])]);
  assert.strictEqual(T.analyze(both, 'triceps', 0, TODAY).exercises.length, 1);
  // An archived and an active exercise with one name: the active one answers.
  const twins = [{ ...CUSTOM[0], id: 'old', archived_at: '2025-01-01', primary_muscle: 'Chest', secondary_muscles: [] }, CUSTOM[0]];
  for (const list of [twins, [...twins].reverse()]) assert.strictEqual(T.analyze(prep([wk('2025-01-05', old('Landmine Press'))], list), 'shoulders', 0, TODAY).direct, 1);
});

test('an id the lists do not have is reported, never matched by name', () => {
  const h = prep([wk('2026-12-14', { exercise_name: 'Bench Press', exercise_id: 'gone', user_exercise_id: null, workout_sets: [set(100, 5)] })]);
  assert.strictEqual(T.analyze(h, 'chest', 0, TODAY).direct, 0);
  assert.strictEqual(T.unmapped(h, 0, TODAY)[0].name, 'Bench Press');
});

test('volume leaves out bodyweight, assisted and unit-less sets, and says how many', () => {
  const a = T.analyze(prep([wk('2026-12-14', ['assist', set(40, 8)], ['push', set(50, 10)])]), 'triceps', 30, TODAY);
  assert.deepStrictEqual([a.direct, a.volume, a.setsWithoutLoad], [2, 500, 1]);
  const b = T.analyze(prep([wk('2026-12-14', ['carry', set(60, 40)], ['pull', set(0, 8)])]), 'back', 30, TODAY);
  assert.deepStrictEqual([b.direct, b.volume, b.setsWithoutLoad], [2, 0, 2]);
});

test('two sessions on one day are one training day; short history has no weekly rate', () => {
  const a = T.analyze(prep([wk('2026-12-14', ['push', set(50, 10)]), { ...wk('2026-12-14', ['push', set(50, 10)]), id: 'b' }]), 'triceps', 30, TODAY);
  assert.deepStrictEqual([a.days, a.direct, a.perWeek], [1, 2, null]);
});

test('a workout dated ahead of today is not counted yet', () => {
  const h = prep([wk('2026-12-20', ['push', set(50, 10)])]);
  assert.deepStrictEqual([T.analyze(h, 'triceps', 0, TODAY).direct, T.analyze(h, 'triceps', 0, TODAY).lastTrained], [0, null]);
  assert.deepStrictEqual(T.weekly(h, 'triceps', 'sets', 0, TODAY).weeks, []);
});

test('a period starts on the day it says: this week from Sunday, and seven days are seven', () => {
  // TODAY is Wednesday Dec 16. The week began on Sunday Dec 13, like Home's.
  const h = prep(['2026-12-16', '2026-12-13', '2026-12-12', '2026-12-10', '2026-12-09', '2026-11-17', '2026-11-16', '2026-09-18', '2026-09-17'].map((d) => wk(d, ['push', set(50, 10)])));
  assert.deepStrictEqual(['week', 7, 30, 90, 0].map((p) => T.analyze(h, 'triceps', p, TODAY).direct), [2, 4, 6, 8, 9]);
  assert.strictEqual(T.analyze(h, 'triceps', 'week', '2026-12-12').direct, 3, 'Saturday still belongs to the week before');
  assert.strictEqual(T.analyze(h, 'triceps', 'week', '2026-12-20').direct, 0, 'a new week starts at zero');
  assert.match(read('snapshot.js'), /function snWeekStart[\s\S]{0,160}d\.setDate\(d\.getDate\(\) - d\.getDay\(\)\)/, 'Home still counts from Sunday');
});

test('weekly points: finished weeks, real zeros, the week in progress apart, none before the first workout', () => {
  const h = prep([wk('2026-11-24', ['push', set(50, 10)]), wk('2026-12-08', ['push', set(50, 10), set(50, 10)])]);
  const p = T.weekly(h, 'triceps', 'sets', 0, TODAY), iso = (x) => new Date(x.day * 864e5).toISOString().slice(0, 10);
  assert.deepStrictEqual(p.weeks.map((x) => [iso(x), x.value]), [['2026-11-22', 1], ['2026-11-29', 0], ['2026-12-06', 2]], 'a week without a set is a zero');
  assert.deepStrictEqual([iso(p.current), p.current.value], ['2026-12-13', 0], 'and the unfinished week is not on the line');
  assert.deepStrictEqual(T.weekly(h, 'chest', 'sets', 0, TODAY).weeks.map((x) => x.value), [0, 0, 0]);
  assert.deepStrictEqual(T.weekly(h, 'triceps', 'sets', 14, TODAY).weeks.map(iso), ['2026-12-06'], 'only weeks the range holds whole');
  // Saturday is still in progress; on Sunday the week has become a result.
  const sat = T.weekly(h, 'triceps', 'sets', 0, '2026-12-12'), sun = T.weekly(h, 'triceps', 'sets', 0, '2026-12-13');
  assert.deepStrictEqual([sat.weeks.length, sat.current.value, sun.weeks.length, sun.current.value], [2, 2, 3, 0]);
  const fresh = T.weekly(prep([wk('2026-12-14', ['push', set(50, 10)])]), 'triceps', 'volume', 0, TODAY);
  assert.deepStrictEqual([fresh.weeks, fresh.current.value], [[], 500], 'a first week has no line yet');
});

test('strength is one exercise at a time, by what its numbers mean', () => {
  const h = prep([wk('2026-12-07', ['push', set(50, 10), set(60, 5)], ['pull', set(0, 8), set(0, 6)], ['assist', set(50, 8), set(40, 6)], ['carry', set(60, 40)], ['cu1', set(0, 12), set(60, 5)])]);
  const first = (k) => T.strength(h, k, 0, TODAY).points[0].value;
  assert.deepStrictEqual([first('push'), first('pull'), first('assist'), first('c:cu1')], [70, 8, 40, 70]);   // 60 × 5, Epley; less help is stronger
  assert.strictEqual(T.strength(h, 'carry', 0, TODAY).kind, null);
  const text = (k) => T.record(h, k, TODAY).text;
  assert.deepStrictEqual([text('push'), text('assist'), text('pull')], ['60 lb × 5', '40 lb assist × 6', '8 reps']);
  assert.strictEqual(T.record(h, 'carry', TODAY), null);
  assert.strictEqual(T.record(prep([wk('2026-12-07', ['cu1', set(null, 12)])]), 'c:cu1', TODAY), null, 'reps without a weight have no known unit');
  const twice = prep([wk('2026-12-07', ['push', set(50, 10)]), { ...wk('2026-12-07', ['push', set(80, 10)]), id: 'b' }]);
  assert.strictEqual(T.strength(twice, 'push', 0, TODAY).points.length, 1, 'one point per day');
});

test('ten years of training stay fast', () => {
  const workouts = [];
  for (let i = 0; i < 2600; i++) workouts.push({ ...wk(new Date(Date.parse(TODAY) - i * 1.4 * 864e5).toISOString().slice(0, 10), ...['bench', 'push', 'pull', 'assist', 'carry', 'cu1', 'cu2'].map((k) => [k, set(100, 8), set(100, 8), set(100, 8), set(100, 8)])), id: 'w' + i });
  const t0 = process.hrtime.bigint(), h = prep(workouts);
  for (const g of G.GROUPS) T.analyze(h, g.key, 0, TODAY);
  T.weekly(h, 'chest', 'volume', 0, TODAY); T.unmapped(h, 0, TODAY);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.strictEqual(T.analyze(h, 'chest', 0, TODAY).direct, 2600 * 4);
  assert.ok(ms < 2000, `${ms} ms`);
});

/* ── measurement numbers ─────────────────────────────────────────────── */
test('an entry with no side never becomes a left or right value', () => {
  const arm = R.get('measurements', 'arm'), logs = [{ id: 1, logged_on: '2026-12-01', arm_in: 15 }];
  assert.deepStrictEqual(M.columnsOf(arm), ['arm_in', 'arm_left_in', 'arm_right_in']);
  assert.strictEqual(M.series(logs, 'arm_left_in').length, 0);
  assert.strictEqual(M.series(logs, 'arm_right_in').length, 0);
  assert.strictEqual(M.columnFor(R.get('measurements', 'waist'), 'left'), 'waist_in');
});

test('regions and columns are one list, and the seven old columns stay first', () => {
  assert.deepStrictEqual(R.MEASUREMENTS.flatMap(M.columnsOf).sort(), [...M.COLUMNS].sort());
  assert.strictEqual(M.COLUMNS.length, 17);
  const schema = read('supabase/schema/current-schema.sql').match(/CREATE TABLE public\."measurement_logs" \(([\s\S]*?)\);/)[1];
  // The recorded schema has the ten new ones exactly when their migration is filed as applied.
  const waits = path.basename(path.dirname(migrationFile('progress_measurements_and_custom_muscles'))) === 'pending';
  assert.deepStrictEqual([...schema.matchAll(/"(\w+_in)"/g)].map((m) => m[1]).sort(), [...(waits ? M.BASE_COLUMNS : M.COLUMNS)].sort());
  const sql = migrationSql('progress_measurements_and_custom_muscles');
  for (const c of M.ADDED_COLUMNS) assert.ok(sql.includes(`'${c}'`), c);
});

test('summaries for none, one and many entries', () => {
  const s = (rows, u) => M.summary(M.series(rows.map(([d, v], i) => ({ id: i, logged_on: d, waist_in: v })), 'waist_in', u));
  assert.strictEqual(s([]).current, null);
  assert.deepStrictEqual([s([['2026-12-01', 34]]).current, s([['2026-12-01', 34]]).sincePrevious], [34, null]);
  const many = s([['2026-12-10', 33.5], ['2026-11-01', 35], ['2026-12-01', 33.4]]);
  assert.deepStrictEqual([many.current, many.sincePrevious.change, many.sinceStart.change], [33.5, 0.1, -1.5]);
});

test('every 0.1 cm and every 0.1 inch comes back exactly as typed', () => {
  for (let i = 1; i < 5080; i++) { const cm = i / 10; assert.strictEqual(M.show(M.read(String(cm), 'cm').inches, 'cm'), cm, `${cm} cm`); }
  for (let i = 1; i < 2000; i++) { const v = i / 10; assert.strictEqual(M.show(M.read(String(v), 'in').inches, 'in'), v, `${v} in`); }
  assert.strictEqual(M.read('38.1', 'cm').inches, 15);
  assert.strictEqual(M.read('85,5', 'cm').inches, M.read('85.5', 'cm').inches, 'a decimal comma');
});

test('a change is the difference between the two numbers shown, in either unit', () => {
  const logs = [{ id: 1, logged_on: '2026-12-01', waist_in: M.read('85.0', 'cm').inches }, { id: 2, logged_on: '2026-12-10', waist_in: M.read('84.4', 'cm').inches }];
  assert.strictEqual(M.summary(M.series(logs, 'waist_in', 'cm')).sincePrevious.change, -0.6);
  const inch = M.series(logs, 'waist_in', 'in');
  assert.strictEqual(M.summary(inch).sincePrevious.change, Math.round((inch[1].value - inch[0].value) * 10) / 10);
});

test('numbers the database would refuse are refused with the right unit', () => {
  for (const bad of ['0', '-3', 'abc', '12abc', '1e3', '200', '.']) assert.ok(M.read(bad, 'in').error, bad);
  for (const bad of ['0', '508', '0.01']) assert.match(M.read(bad, 'cm').error, /507\.9 centimeters/, bad);
  assert.match(M.read('200', 'in').error, /199\.9 inches/);
  assert.deepStrictEqual(M.read('  ', 'in'), { blank: true });
  for (const ok of [['199.9', 'in'], ['507.9', 'cm'], ['.5', 'in'], ['33.', 'in']]) assert.ok(M.read(...ok).inches > 0 && M.read(...ok).inches < 200, ok.join(' '));
});

test('a limb opens on its newest entry, whichever side that is', () => {
  const arm = R.get('measurements', 'arm'), l = (d, o) => ({ id: d, logged_on: d, ...o });
  assert.strictEqual(M.defaultSide([], arm), 'single');
  assert.strictEqual(M.defaultSide([l('2026-01-01', { arm_in: 15 })], arm), 'single');
  assert.strictEqual(M.defaultSide([l('2026-01-01', { arm_in: 15 }), l('2026-02-01', { arm_right_in: 15 })], arm), 'right');
  assert.strictEqual(M.defaultSide([l('2026-02-01', { arm_in: 15, arm_left_in: 15 })], arm), 'single');
});

test('the graph scale is never tighter than its minimum span, and counts start at zero', () => {
  const a = Chart.scale([33.5, 33.6], { minSpan: 2 });
  assert.ok(a.hi - a.lo >= 2 && a.lo <= 33.5 && a.hi >= 33.6);
  assert.strictEqual(Chart.scale([5, 12], { zero: true }).lo, 0);
  assert.ok(Chart.scale([0], { zero: true }).hi > 0);
});

/* ── reads and writes ────────────────────────────────────────────────── */
// A stand-in for supabase-js over arrays. `old` = the database before the migration.
function client(tables, o = {}) {
  const calls = [];
  const NEW = { measurement_logs: M.ADDED_COLUMNS, user_exercises: ['muscle_kind', 'primary_muscle', 'secondary_muscles'] };
  const from = (t) => {
    const f = []; let op = 'select', body, soft, cols = '', range, sort = [], counted = false;
    const q = {
      select(c, x) { cols = c; counted = !!(x && x.count); return q; },
      eq(k, v) { f.push((r) => r[k] === v); return q; }, is(k, v) { f.push((r) => (r[k] ?? null) === v); return q; },
      gte(k, v) { f.push((r) => r[k] >= v); return q; }, lte(k, v) { f.push((r) => r[k] <= v); return q; },
      order(k, x) { sort.push([k, x && x.ascending === false ? -1 : 1]); return q; }, range(a, b) { range = [a, b]; return q; },
      update(b) { op = 'update'; body = b; return q; }, delete() { op = 'delete'; return q; },
      upsert(b, x) { op = 'upsert'; body = b; soft = x.ignoreDuplicates; assert.strictEqual(x.onConflict, 'user_id,logged_on'); return q; },
      then(a, b) { return Promise.resolve().then(run).then(a, b); },
    };
    function run() {
      const used = op === 'select' ? cols : Object.keys(body || {}).join(',');
      calls.push({ t, op, body, range });
      if (o.error) return { data: null, error: o.error };
      const miss = o.old && (NEW[t] || []).find((c) => used.includes(c));
      if (miss) return { data: null, error: { code: op === 'select' ? '42703' : 'PGRST204', message: miss } };
      let hit = tables[t].filter((r) => f.every((x) => x(r)));
      if (op === 'update') {
        if (t === 'measurement_logs' && hit.some((r) => !M.hasValue({ ...r, ...body }))) {
          return { data: null, error: { code: '23514', message: `violates check constraint "measurement_logs_${o.old ? 'any_site' : 'has_value'}_check"` } };
        }
        hit.forEach((r) => Object.assign(r, body));
      }
      if (op === 'delete') {
        const keep = !o.old ? hit.filter((r) => M.ADDED_COLUMNS.some((c) => r[c] != null)) : [];
        keep.forEach((r) => { M.BASE_COLUMNS.forEach((c) => { r[c] = null; }); r.note = null; });
        hit = hit.filter((r) => !keep.includes(r));
        tables[t] = tables[t].filter((r) => !hit.includes(r));
      }
      if (op === 'upsert') { let r = tables[t].find((x) => x.user_id === body.user_id && x.logged_on === body.logged_on); if (r && soft) return { data: [], error: null }; if (r) Object.assign(r, body); else tables[t].push(r = { id: 'n' + tables[t].length, ...body }); hit = [r]; }
      if (op !== 'select') return { data: hit.map((r) => ({ id: r.id })), error: null };
      hit = [...hit].sort((x, y) => sort.reduce((s, [k, d]) => s || (x[k] < y[k] ? -d : x[k] > y[k] ? d : 0), 0));
      const count = hit.length;
      if (range) hit = hit.slice(range[0], Math.min(range[1] + 1, range[0] + (o.max || 1000)));
      return { data: hit, error: null, count: counted ? count : null };
    }
    return q;
  };
  // delete_measurement_log and the delete guard, as the migration defines them (the SQL itself is tested on PostgreSQL).
  const rpc = async (fn, a) => {
    calls.push({ op: 'rpc', fn, a });
    if (o.error) return { data: null, error: o.error };
    if (o.old || o.unlisted) return { data: null, error: { code: 'PGRST202', message: fn } };
    const r = tables.measurement_logs.find((x) => x.id === a.p_id);
    if (!r) return { data: 'missing', error: null };
    const same = M.COLUMNS.concat('note').every((c) => (r[c] ?? null) === (a.p_seen[c] ?? null));
    if (same) tables.measurement_logs = tables.measurement_logs.filter((x) => x !== r);
    return { data: same ? 'deleted' : 'changed', error: null };
  };
  return { from, rpc, calls };
}
const me = (rows) => rows.map((r, i) => ({ id: 'r' + i, user_id: 'u', ...r }));

test('store: reads the new columns, or says the database does not have them yet', async () => {
  const rows = me([{ logged_on: '2026-12-01', waist_in: 34 }]);
  const now = await Store.create(client({ measurement_logs: rows }), 'u').loadLogs();
  assert.deepStrictEqual([now.extended, now.rows.length], [true, 1]);
  const before = await Store.create(client({ measurement_logs: rows }, { old: true }), 'u').loadLogs();
  assert.deepStrictEqual([before.extended, before.rows.length], [false, 1]);
  await assert.rejects(Store.create(client({ measurement_logs: rows }, { error: { message: 'offline' } }), 'u').loadLogs());
});

test('store: a long log is read whole, however small the server page is, and only once', async () => {
  const workouts = me(Array.from({ length: 1234 }, (_, i) => ({ date: '2026-01-01', completed: true, workout_exercises: [], n: i })));
  for (const max of [1000, 150]) {
    const c = client({ workouts, exercises: [], user_exercises: [] }, { max });
    const d = await Store.create(c, 'u').loadTraining();
    assert.strictEqual(d.workouts.length, 1234, `page limit ${max}`);
    assert.strictEqual(new Set(d.workouts.map((w) => w.id)).size, 1234);
  }
  const only = client({ workouts: workouts.concat({ id: 'x', user_id: 'other', completed: true }, { id: 'y', user_id: 'u', completed: false }), exercises: [], user_exercises: [] });
  assert.strictEqual((await Store.create(only, 'u').loadTraining()).workouts.length, 1234);
});

test('store: an incomplete read is an error, not a smaller total', async () => {
  const c = client({ measurement_logs: me([{ logged_on: '2026-12-01' }]) }), real = c.from;
  c.from = (t) => { const q = real(t), then = q.then; q.then = (a, b) => then.call(q, (r) => ({ ...r, count: 5 })).then(a, b); return q; };
  await assert.rejects(Store.create(c, 'u').loadLogs(), /incomplete/);
});

test('store: custom muscles are optional until the database has them', async () => {
  const t = { workouts: [], exercises: [], user_exercises: me([{ name: 'x', archived_at: null }]) };
  assert.strictEqual((await Store.create(client(t, { old: true }), 'u').loadTraining()).canClassify, false);
  const s = Store.create(client(t), 'u');
  assert.strictEqual((await s.loadTraining()).canClassify, true);
  await s.saveMuscles('r0', G.clean({ muscle_kind: 'muscle', primary_muscle: 'Back' }));
  assert.strictEqual(t.user_exercises[0].primary_muscle, 'Back');
  await assert.rejects(s.saveMuscles('nope', G.clean({ muscle_kind: 'cardio' })), /not found/);
});

test('store: saving one measurement leaves the rest of that day alone', async () => {
  const t = { measurement_logs: me([{ logged_on: '2026-12-01', waist_in: 34, arm_in: 15, note: 'am' }]) }, c = client(t), s = Store.create(c, 'u');
  await s.saveLog('2026-12-01', { calf_left_in: 15.2 }, undefined, t.measurement_logs[0]);
  await s.saveLog('2026-12-01', { neck_in: 15 }, undefined, null);                       // this device had not seen the entry
  assert.deepStrictEqual((({ waist_in, arm_in, note, calf_left_in, neck_in }) => [waist_in, arm_in, note, calf_left_in, neck_in])(t.measurement_logs[0]), [34, 15, 'am', 15.2, 15]);
  assert.strictEqual(t.measurement_logs.length, 1);
  assert.ok(!('note' in c.calls.at(-1).body), 'an untouched note is not written');
  await s.saveLog('2026-12-02', { waist_in: 33.9, neck_in: null }, '', null);
  assert.deepStrictEqual([t.measurement_logs.length, 'neck_in' in t.measurement_logs[1]], [2, false]);
  await assert.rejects(s.saveLog('2026-12-09', {}, 'note only', { id: 'gone' }), (e) => /deleted on another device/.test(e.says));
  // The entry was deleted on another device: what was typed is still saved.
  await s.saveLog('2026-12-03', { waist_in: 33 }, undefined, { id: 'gone' });
  assert.strictEqual(t.measurement_logs[2].waist_in, 33);
});

test('store: deleting one measurement removes the day only when nothing is left', async () => {
  const t = { measurement_logs: me([{ logged_on: '2026-12-01', waist_in: 34, arm_in: 15 }, { logged_on: '2026-12-02', waist_in: 34 }, { logged_on: '2026-12-03', waist_in: 34 }]) };
  const s = Store.create(client(t), 'u'), seen = t.measurement_logs.map((r) => ({ ...r }));
  await s.clearColumn(seen[0], 'waist_in');
  assert.deepStrictEqual([t.measurement_logs.length, t.measurement_logs[0].waist_in, t.measurement_logs[0].arm_in], [3, null, 15]);
  await s.clearColumn(seen[1], 'waist_in');
  assert.deepStrictEqual(t.measurement_logs.map((r) => r.id), ['r0', 'r2']);
  t.measurement_logs[1].calf_in = 15;                                                     // added elsewhere since this page loaded
  await s.clearColumn(seen[2], 'waist_in');
  assert.deepStrictEqual([t.measurement_logs[1].waist_in, t.measurement_logs[1].calf_in], [null, 15]);
});

const day = () => ({ measurement_logs: me([{ logged_on: '2026-12-01', waist_in: 34, calf_in: 15, note: 'am' }, { logged_on: '2026-12-02', waist_in: 34 }]) });
const ops = (c) => c.calls.map((x) => x.op);
const shown = (t, i = 0) => ({ ...t.measurement_logs[i] });

// What another device can do between the question and the answer, on either database and in either unit.
const CM = M.read('86.4', 'cm').inches;
const DBS = [false, true];
const alone = (row, old) => ({ measurement_logs: me([{ logged_on: '2026-12-01', ...row }]), old });
async function refusedUntouched(t, old, act, what) {
  const now = JSON.stringify(t.measurement_logs);
  await assert.rejects(act(Store.create(client(t, { old }), 'u')), (e) => e.changed === true && /nothing was (deleted|saved)/.test(e.says), `${what}, old ${old}`);
  assert.strictEqual(JSON.stringify(t.measurement_logs), now, `${what}, old ${old}: untouched`);
}

test('store: one measurement that was corrected elsewhere is not deleted, alone or among others', async () => {
  for (const old of DBS) for (const column of old ? ['waist_in'] : ['waist_in', 'calf_in', 'arm_left_in', 'arm_right_in']) for (const others of [{}, { neck_in: 15, note: 'am' }]) for (const was of [34, CM]) {
    const t = alone({ [column]: was, ...others }, old), seen = shown(t), what = `${column} with ${Object.keys(others)}`;
    t.measurement_logs[0][column] = was - 0.05;                                            // the smallest correction a person can make
    await refusedUntouched(t, old, (s) => s.clearColumn(seen, column), what);
    await Store.create(client(t, { old }), 'u').clearColumn(shown(t), column);             // seen and confirmed again
    const r = t.measurement_logs[0];
    assert.deepStrictEqual(others.neck_in ? [r[column], r.neck_in, r.note] : r, others.neck_in ? [null, 15, 'am'] : undefined, what);
  }
});

test('store: deleting one measurement keeps what another device added', async () => {
  for (const old of DBS) {
    let t = alone({ waist_in: 34 }, old), seen = shown(t);
    Object.assign(t.measurement_logs[0], { neck_in: 15, note: 'theirs' });
    await Store.create(client(t, { old }), 'u').clearColumn(seen, 'waist_in');
    assert.deepStrictEqual((({ waist_in, neck_in, note }) => [waist_in, neck_in, note])(t.measurement_logs[0]), [null, 15, 'theirs']);
    t = alone({ waist_in: 34, neck_in: 15 }, old); seen = shown(t);
    t.measurement_logs[0].neck_in = null;                                                  // now it is the only one: the day would go
    await refusedUntouched(t, old, (s) => s.clearColumn(seen, 'waist_in'), 'the others were removed');
    t = alone({ waist_in: 34, note: null }, old); seen = shown(t);
    t.measurement_logs[0].note = 'theirs';                                                 // the day would take that note with it
    await refusedUntouched(t, old, (s) => s.clearColumn(seen, 'waist_in'), 'a note was written');
    t.measurement_logs[0].waist_in = null; t.measurement_logs[0].neck_in = 15;
    await Store.create(client(t, { old }), 'u').clearColumn(seen, 'waist_in');             // already cleared there: done
    assert.strictEqual(t.measurement_logs[0].neck_in, 15);
  }
});

test('store: an edit never overwrites a number or note that changed since the form opened', async () => {
  for (const old of DBS) {
    for (const [what, patch, note, change] of [['corrects the waist', { waist_in: 35 }, undefined, { waist_in: 33 }], ['empties the waist', { waist_in: null }, undefined, { waist_in: 33 }],
      ['writes a note', {}, 'mine', { note: 'theirs' }], ['adds a neck', { neck_in: 15 }, undefined, { neck_in: 16 }], ['corrects a number removed there', { waist_in: 35 }, undefined, { waist_in: null }]]) {
      const t = alone({ waist_in: 34, hips_in: 40, note: null }, old), seen = shown(t);
      Object.assign(t.measurement_logs[0], change);
      await refusedUntouched(t, old, (s) => s.saveLog('2026-12-01', patch, note, seen), what);
      await Store.create(client(t, { old }), 'u').saveLog('2026-12-01', patch, note, shown(t));
      const r = t.measurement_logs[0];
      Object.keys(patch).forEach((c) => assert.strictEqual(r[c], patch[c], what));
      assert.deepStrictEqual([r.hips_in, r.note], [40, note || r.note], what);
    }
    // A day this page took for empty.
    const t = alone({ waist_in: 33 }, old);
    await refusedUntouched(t, old, (s) => s.saveLog('2026-12-01', { waist_in: 35 }, undefined, null), 'an entry made meanwhile');
    // Another part of the day changed: both stay.
    const both = alone({ waist_in: 34 }, old), seen = shown(both);
    both.measurement_logs[0].neck_in = 15;
    await Store.create(client(both, { old }), 'u').saveLog('2026-12-01', { waist_in: 35 }, undefined, seen);
    assert.deepStrictEqual([both.measurement_logs[0].waist_in, both.measurement_logs[0].neck_in], [35, 15]);
    // The first try arrived and only its answer was lost: trying again is fine.
    await Store.create(client(both, { old }), 'u').saveLog('2026-12-01', { waist_in: 35 }, undefined, seen);
    await Store.create(client(both, { old }), 'u').saveLog('2026-12-01', { waist_in: 35 }, undefined, null);
    // Emptied here, and everything else emptied there.
    const last = alone({ waist_in: 34, neck_in: 15 }, old), had = shown(last);
    last.measurement_logs[0].neck_in = null;
    await refusedUntouched(last, old, (s) => s.saveLog('2026-12-01', { waist_in: null }, undefined, had), 'nothing would be left');
  }
});

test('store: the comparison travels with the write, so nothing fits in between', async () => {
  const sent = [], c = client(day()), from = c.from;
  c.from = (t) => { const q = from(t); for (const k of ['update', 'delete', 'eq', 'is', 'gte', 'lte']) { const f = q[k]; q[k] = (...a) => { sent.push([k, ...a.map((x) => typeof x === 'object' && x ? Object.keys(x) : x)]); return f(...a); }; } return q; };
  await Store.create(c, 'u').clearColumn(day().measurement_logs[0], 'waist_in');
  assert.deepStrictEqual(sent, [['update', ['waist_in', 'updated_at']], ['eq', 'id', 'r0'], ['eq', 'user_id', 'u'], ['gte', 'waist_in', 34 - 1e-6], ['lte', 'waist_in', 34 + 1e-6]]);
});

test('store: a full delete goes through the database function, and plainly only without the newer columns', async () => {
  let t = day(), c = client(t);
  await Store.create(c, 'u').deleteLog(shown(t));
  assert.deepStrictEqual([t.measurement_logs.map((r) => r.id), ops(c)], [['r1'], ['select', 'rpc']], 'never a plain delete, which the database would only half do');
  assert.deepStrictEqual(c.calls[1].a, { p_id: 'r0', p_seen: { note: 'am', waist_in: 34, calf_in: 15 } });
  t = day(); c = client(t, { old: true });
  delete t.measurement_logs[0].calf_in;
  const row = shown(t);
  await Store.create(c, 'u').deleteLog(row);
  assert.deepStrictEqual([t.measurement_logs.length, ops(c)], [1, ['select', 'delete']]);
  await Store.create(c, 'u').deleteLog(row);                                             // already gone: nothing to complain about
  await Store.create(c, 'u').clearColumn({ id: 'r1', waist_in: 34 }, 'waist_in');
  assert.strictEqual(t.measurement_logs.length, 0);
  await assert.rejects(Store.create(client(day(), { error: { message: 'offline' } }), 'u').deleteLog(row));
});

test('store: a day that changed since it was shown is not deleted, on either database', async () => {
  const changes = [['another device added a calf', { calf_right_in: 15.2 }], ['changed the waist', { waist_in: 33 }], ['removed the waist', { waist_in: null, neck_in: 15 }],
    ['added a neck', { neck_in: 15 }], ['wrote a note', { note: 'pm' }], ['removed the note', { note: null }]];
  for (const old of [false, true]) for (const [what, change] of changes) {
    if (old && 'calf_right_in' in change) continue;
    const t = day(); if (old) delete t.measurement_logs[0].calf_in;
    const seen = shown(t); Object.assign(t.measurement_logs[0], change);
    const now = JSON.stringify(t);
    await assert.rejects(Store.create(client(t, { old }), 'u').deleteLog(seen), (e) => e.changed === true && /nothing was deleted/.test(e.says), `${what}, old ${old}`);
    assert.strictEqual(JSON.stringify(t), now, `${what}, old ${old}: untouched`);
    await Store.create(client(t, { old }), 'u').deleteLog(shown(t));
    assert.strictEqual(t.measurement_logs.length, 1, `${what}, old ${old}: after seeing it, it goes`);
  }
  // Opened before the database change: the page never showed the calf, so it may not delete it.
  const t = day(), { calf_in, ...seen } = shown(t);
  await assert.rejects(Store.create(client(t), 'u').deleteLog(seen), (e) => e.changed);
  assert.deepStrictEqual(shown(t), { ...seen, calf_in });
});

test('store: if the database changes in the middle of a delete, the page says what really happened', async () => {
  const t = { measurement_logs: me([{ logged_on: '2026-12-01', waist_in: 34, note: 'am' }]) }, o = { old: true }, c = client(t, o), from = c.from;
  let n = 0;
  c.from = (x) => { if (++n === 2) { o.old = false; t.measurement_logs[0].calf_in = 15; } return from(x); };
  await assert.rejects(Store.create(c, 'u').deleteLog(shown(t)), (e) => e.changed && /older numbers from this day are gone/.test(e.says) && !/nothing was deleted/.test(e.says));
  assert.deepStrictEqual([t.measurement_logs[0].waist_in, t.measurement_logs[0].calf_in], [null, 15]);
});

test('store: when the function cannot be reached nothing is deleted, not even in part', async () => {
  for (const act of [(s, r) => s.deleteLog(r), (s, r) => s.clearColumn({ id: r.id, waist_in: 34 }, 'waist_in')]) {
    const t = day(), c = client(t, { unlisted: true }), now = JSON.stringify(t);
    await assert.rejects(act(Store.create(c, 'u'), shown(t)), (e) => /Nothing was changed/.test(e.says) && !e.changed);
    assert.deepStrictEqual([JSON.stringify(t), ops(c)], [now, ['select', 'rpc']]);
  }
});

test('a migration file is found waiting or applied, and a missing or doubled one is an error', () => {
  const os = require('node:os'), name = 'progress_measurements_and_custom_muscles', root = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  try {
    for (const d of ['pending', 'migrations']) fs.mkdirSync(path.join(root, d));
    assert.throws(() => migrationFile(name, root), /found 0/);
    fs.writeFileSync(path.join(root, 'pending', name + '_recovery.sql'), '');
    fs.writeFileSync(path.join(root, 'migrations', `20270101000000_other_${name}.sql`), '');
    assert.throws(() => migrationFile(name, root), /found 0/);
    fs.writeFileSync(path.join(root, 'pending', name + '.sql'), 'x');
    assert.strictEqual(path.basename(path.dirname(migrationFile(name, root))), 'pending');
    fs.renameSync(path.join(root, 'pending', name + '.sql'), path.join(root, 'migrations', `20270101000000_${name}.sql`));
    assert.strictEqual(migrationSql(name, root), 'x');
    fs.writeFileSync(path.join(root, 'pending', name + '.sql'), 'x');
    assert.throws(() => migrationFile(name, root), /found 2/);
  } finally { fs.rmSync(root, { recursive: true }); }
});

/* ── page wiring ─────────────────────────────────────────────────────── */
test('progress: loads the modules in order and keeps every way to log, edit and delete', () => {
  const order = ['weight.js', 'progression.js', 'exercise-log.js', 'muscle-groups.js', 'muscle-picker.js', 'body-regions.js', 'body-measures.js', 'training-stats.js', 'body-map.js', 'body-avatar.js', 'body-chart.js', 'body-store.js', 'body-progress.js'];
  const at = order.map((f) => PAGE.indexOf(`<script src="${f}"></script>`));
  assert.ok(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), at.join());
  for (const f of ['body-map.css', 'body-progress.css', 'muscle-picker.css']) assert.ok(PAGE.indexOf(`href="${f}"`) > PAGE.indexOf('href="app-shell.css"'), f);
  for (const fn of ['bodyProgress.openLog', 'wlOpenModal', 'bfOpenModal']) {
    assert.ok(PAGE.includes(`onclick="logPick(${fn})"`), `Log entry offers ${fn}`);
    assert.ok(PAGE.includes(`class="mm-pill" onclick="${fn}()"`), `${fn} has its own button`);
  }
  for (const fn of ['editEntry', 'deleteEntry', 'editBfEntry', 'deleteBfEntry', 'editMsEntry', 'deleteMsEntry']) {
    assert.match(PAGE, new RegExp(`function ${fn}\\(btn\\)`));
    assert.ok(PAGE.includes(`'${fn}'`), `${fn} is wired to a row`);
  }
  for (const id of ['bpMode', 'bpView', 'bpUnits', 'bpPeriod', 'bpCaption', 'bpTurn', 'bpStage', 'bpPanel', 'bpStatus', 'bpSheet']) for (const src of [PAGE, read('docs/prototypes/body-map/index.html')]) assert.ok(src.includes(`id="${id}"`), id);
});

test('progress: the figure opens on this week, apart from the graph, with nothing laid over it', () => {
  const js = read('body-progress.js');
  assert.match(js, /period: 'week'/);
  assert.match(js, /PERIODS = \[\['week', [^\]]+\], \[7, [^\]]+\], \[30, [^\]]+\], \[90, /);
  // A week in progress is never a point, so there is no dashed line to it.
  assert.ok(!/partial|is-open/.test(read('body-chart.js') + js + read('body-progress.css')));
  assert.match(js, /This week so far/);
  assert.match(js, /id = group \+ range \+ day/, 'numbers are not carried over midnight');
  // The way back to the other view sits under the stage, not inside it.
  for (const html of [PAGE, read('docs/prototypes/body-map/index.html')]) assert.match(html, /<div id="bpStage"><\/div>\s*<div class="bp-foot">[^]*?id="bpTurn"/);
  assert.ok(!/bp-turn/.test(read('body-avatar.js')));
});

test('progress: the page hands every store call on whole, so a full delete stays one', () => {
  for (const [name, fn] of Object.entries(Store.create({}, 'u'))) {
    const at = PAGE.indexOf(`${name}: function (`), line = PAGE.slice(at, PAGE.indexOf('}', at));
    const lists = [...line.matchAll(/\(([^()]*)\)/g)].map((m) => m[1]);
    assert.ok(at > 0 && line.includes(`store.${name}(`), name);
    assert.deepStrictEqual([lists[1], lists[0].split(',').filter(Boolean).length], [lists[0], fn.length], name);
  }
});

test('progress: enlarged text moves the labels below the figure, and never on a normal phone', () => {
  const css = fs.readFileSync(path.join(__dirname, 'body-map.css'), 'utf8');
  const big = css.slice(css.indexOf('@media (max-width: 300px)'), css.indexOf('@media (max-width: 230px)'));
  assert.match(big, /\.bp-lines \{ display: none; \}/);
  assert.match(big, /\.bp-label \{ position: static; transform: none; \}/);
  assert.match(PAGE, /@media \(max-width: 300px\) \{ \.prog-top[^}]*flex-wrap: wrap/);
  assert.doesNotMatch(css.replace(big, ''), /position: static/);
});

test('progress: a long log can always be opened in full', () => {
  assert.match(PAGE, /open \? rows : rows\.slice\(0, LOG_PREVIEW\)/);
  assert.match(PAGE, /'Show all ' \+ rows\.length/);
});

test('progress: app tokens only, direction is never good or bad, motion can be off', () => {
  for (const f of ['body-progress.css', 'muscle-picker.css']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), `${f} has a raw colour`);
    for (const t of css.matchAll(/var\((--mm-[\w-]+)/g)) assert.ok(new RegExp(`${t[1]}:`).test(read('app-shell.css')), t[1]);
  }
  assert.match(read('body-progress.css'), /prefers-reduced-motion: reduce/);
  assert.ok(!/--mm-(success|danger|warning)|recover|readiness|imbalance/i.test(read('body-progress.css') + read('body-progress.js')));
});

/* ── isolation ───────────────────────────────────────────────────────── */
test('the preview runs the app modules, and its invented data stays out of the app', () => {
  const dir = 'docs/prototypes/body-map', html = read(dir + '/index.html');
  assert.match(read('.vercelignore'), /^docs\/$/m);
  for (const f of ['body-regions', 'body-measures', 'body-avatar', 'body-chart', 'body-progress', 'training-stats', 'muscle-groups', 'muscle-picker']) assert.ok(html.includes(`src="../../../${f}.js"`), f);
  assert.ok(!html.includes('body-store.js') && !html.includes('app-config'));
  for (const f of fs.readdirSync(__dirname).filter((n) => /\.(html|js|json|webmanifest)$/.test(n) && n !== path.basename(__filename))) {
    assert.ok(!/prototypes\/body-map|BodyDemo/.test(read(f)), f);
  }
  for (const f of fs.readdirSync(path.join(__dirname, dir)).filter((n) => /\.(js|html)$/.test(n))) assert.ok(!/supabase|fetch\(|XMLHttpRequest/i.test(read(dir + '/' + f)), f);
});

test('the demo lifts match the real catalog', () => {
  for (const m of Demo.CATALOG) {
    const real = EXERCISE_CATALOG.find((r) => r.id === m.id);
    assert.deepStrictEqual([m.name, m.primary_muscle, m.secondary_muscles, m.movement_pattern], [real.name, real.primary_muscle, real.secondary_muscles, real.movement_pattern]);
  }
});
