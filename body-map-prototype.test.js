/* Body map prototype (docs/prototypes/body-map): mappings and numbers.
 * The prototype is not deployed; these keep its rules true until its modules
 * move into the app. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'docs/prototypes/body-map');
const R = require(DIR + '/regions.js');
const M = require(DIR + '/measurements.js');
const T = require(DIR + '/training.js');
const Chart = require(DIR + '/chart.js');
const Demo = require(DIR + '/demo-data.js');
const BodyMap = require('./body-map.js');
const PV = require('./program-variants.js');
const { EXERCISES } = require('./benchmarks/program-variants-catalog.js');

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
      if (c.at[view]) assert.ok(names(mode, c.key, view).length, `${c.key} has a callout with nothing to light on the ${view}`);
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
  // The rear chest is a level slice, never the whole back.
  for (const x of R.musclesOf('measurements', 'chest', 'back')) assert.deepStrictEqual(x.clip, [164, 198]);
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
});

test('each muscle is drawn once per side, so nothing hides under another', () => {
  for (const view of ['front', 'back']) {
    const half = BodyMap.figureSVG(view).split('scale(-1 1)')[0];
    const all = [...half.matchAll(/data-muscle="([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(new Set(all).size, all.length, view);
  }
});

/* ── exercise catalog ────────────────────────────────────────────────── */
test('every catalog muscle word is mapped, and agrees with ProgramVariants', () => {
  for (const ex of Object.values(EXERCISES)) for (const w of [ex.primary, ...ex.secondary]) assert.ok(w in R.CATALOG, `${ex.name}: ${w}`);
  const word = { Quads: 'quads' };
  for (const [w, g] of Object.entries(PV.MUSCLE_GROUPS)) assert.strictEqual(R.CATALOG[w], word[g] || g.toLowerCase(), w);
});

test('the demo lifts match the real catalog', () => {
  for (const [id, m] of Object.entries(Demo.CATALOG)) {
    const real = EXERCISES[id];
    assert.deepStrictEqual([m.name, m.primary, m.secondary, m.pattern], [real.name, real.primary, real.secondary, real.pattern]);
  }
});

/* ── training numbers ────────────────────────────────────────────────── */
const CAT = {
  bench: { name: 'Bench', primary: 'Chest', secondary: ['Triceps', 'Front Delts', 'Shoulders'], pattern: 'horizontal_push', tracking: 'weight_reps' },
  push: { name: 'Pushdown', primary: 'Triceps', secondary: [], pattern: 'isolation', tracking: 'weight_reps' },
  pull: { name: 'Pull-Up', primary: 'Lats', secondary: ['Upper Back'], pattern: 'vertical_pull', tracking: 'bodyweight_reps' },
  assist: { name: 'Assisted Dip', primary: 'Triceps', secondary: ['Chest'], pattern: 'vertical_push', tracking: 'weight_reps', assisted: true },
  carry: { name: 'Carry', primary: 'Traps', secondary: ['Grip'], pattern: 'carry', tracking: 'distance' },
  stretch: { name: 'Stretch', primary: 'Glutes', secondary: [], pattern: 'mobility', tracking: 'time' },
};
const set = (w, r, o) => ({ weight_lbs: w, reps: r, completed: true, is_warmup: false, ...o });
const wk = (date, ...ex) => ({ id: date, date, name: 'W', completed: true, exercises: ex.map(([id, ...sets]) => ({ name: id, exercise_id: CAT[id] ? id : null, user_exercise_id: CAT[id] ? null : id, sets })) });

test('direct and assisting sets stay apart and each set counts once', () => {
  const w = [wk('2026-12-14', ['bench', set(45, 10, { is_warmup: true }), set(100, 10), set(100, 8), set(100, 6, { completed: false })], ['push', set(50, 10)])];
  const chest = T.analyze(w, CAT, 'chest', 30, TODAY), tri = T.analyze(w, CAT, 'triceps', 30, TODAY), sh = T.analyze(w, CAT, 'shoulders', 30, TODAY);
  assert.deepStrictEqual([chest.direct, chest.assisting, chest.volume], [2, 0, 1800]);
  assert.deepStrictEqual([tri.direct, tri.assisting, tri.volume], [1, 2, 500]);
  assert.deepStrictEqual([sh.direct, sh.assisting], [0, 2]);      // two shoulder words, still one count
});

test('unfinished workouts, stretches and custom exercises are not guessed at', () => {
  const w = [{ ...wk('2026-12-10', ['bench', set(100, 10)]), completed: false }, wk('2026-12-14', ['stretch', set(0, 30)], ['mystery', set(20, 10)])];
  assert.strictEqual(T.analyze(w, CAT, 'chest', 0, TODAY).direct, 0);
  assert.strictEqual(T.analyze(w, CAT, 'glutes', 0, TODAY).direct, 0);
  assert.strictEqual(T.analyze(w, CAT, 'chest', 0, TODAY).unmapped, 1);
});

test('volume leaves out bodyweight, assisted and unit-less sets, and says how many', () => {
  const a = T.analyze([wk('2026-12-14', ['assist', set(40, 8)], ['push', set(50, 10)])], CAT, 'triceps', 30, TODAY);
  assert.deepStrictEqual([a.direct, a.volume, a.setsWithoutLoad], [2, 500, 1]);
  const b = T.analyze([wk('2026-12-14', ['carry', set(60, 40)], ['pull', set(0, 8)])], CAT, 'back', 30, TODAY);
  assert.deepStrictEqual([b.direct, b.volume, b.setsWithoutLoad], [2, 0, 2]);
});

test('two sessions on one day are one training day; short history has no weekly rate', () => {
  const w = [wk('2026-12-14', ['push', set(50, 10)]), { ...wk('2026-12-14', ['push', set(50, 10)]), id: 'b' }];
  const a = T.analyze(w, CAT, 'triceps', 30, TODAY);
  assert.deepStrictEqual([a.days, a.direct, a.perWeek], [1, 2, null]);
});

test('weekly points: whole weeks, real zeros, current week marked, none before the first workout', () => {
  const w = [wk('2026-11-24', ['push', set(50, 10)]), wk('2026-12-08', ['push', set(50, 10), set(50, 10)])];
  const p = T.weekly(w, CAT, 'triceps', 'sets', 0, TODAY);
  assert.deepStrictEqual(p.map((x) => x.value), [1, 0, 2, 0]);
  assert.deepStrictEqual(p.map((x) => x.partial), [false, false, false, true]);
  assert.strictEqual(new Date(p[0].day * 864e5).getUTCDay(), 1);
  assert.deepStrictEqual(T.weekly(w, CAT, 'chest', 'sets', 0, TODAY), []);
  assert.strictEqual(new Date(T.weekly(w, CAT, 'triceps', 'sets', 14, TODAY)[0].day * 864e5).toISOString().slice(0, 10), '2026-12-07');
});

test('strength is one exercise at a time, by what its numbers mean', () => {
  const w = [wk('2026-12-07', ['push', set(50, 10), set(60, 5)], ['pull', set(0, 8), set(0, 6)], ['assist', set(50, 8), set(40, 6)], ['carry', set(60, 40)])];
  assert.strictEqual(T.strength(w, CAT, 'push', 0, TODAY).points[0].value, 70);      // 60 × 5, Epley
  assert.strictEqual(T.strength(w, CAT, 'pull', 0, TODAY).points[0].value, 8);
  assert.strictEqual(T.strength(w, CAT, 'assist', 0, TODAY).points[0].value, 40);    // less help is stronger
  assert.strictEqual(T.strength(w, CAT, 'carry', 0, TODAY).kind, null);
  assert.strictEqual(T.record(w, CAT, 'push', TODAY).text, '60 lb × 5');
  assert.strictEqual(T.record(w, CAT, 'assist', TODAY).text, '40 lb assist × 6');
  assert.strictEqual(T.record(w, CAT, 'carry', TODAY), null);
});

/* ── measurement numbers ─────────────────────────────────────────────── */
test('an entry with no side never becomes a left or right value', () => {
  const arm = R.get('measurements', 'arm'), logs = [{ id: 1, logged_on: '2026-12-01', arm_in: 15 }];
  assert.deepStrictEqual(['single', 'left', 'right'].map((s) => M.columnFor(arm, s)), ['arm_in', 'arm_left_in', 'arm_right_in']);
  assert.strictEqual(M.series(logs, 'arm_left_in').length, 0);
  assert.strictEqual(M.series(logs, 'arm_right_in').length, 0);
  assert.strictEqual(M.columnFor(R.get('measurements', 'waist'), 'left'), 'waist_in');
});

test('summaries for none, one and many entries', () => {
  const s = (rows) => M.summary(M.series(rows.map(([d, v], i) => ({ id: i, logged_on: d, waist_in: v })), 'waist_in'));
  assert.strictEqual(s([]).current, null);
  assert.deepStrictEqual([s([['2026-12-01', 34]]).current, s([['2026-12-01', 34]]).sincePrevious], [34, null]);
  const many = s([['2026-12-10', 33.5], ['2026-11-01', 35], ['2026-12-01', 33.4]]);
  assert.deepStrictEqual([many.current, many.sincePrevious.change, many.sinceStart.change], [33.5, 0.1, -1.5]);
});

test('columns marked live are exactly the ones the app reads today', () => {
  const live = require('./metrics.js').MS_SITES.map((x) => x.key).sort();
  assert.deepStrictEqual(R.MEASUREMENTS.filter((c) => c.live).map((c) => c.column).sort(), live);
});

test('the graph scale is never tighter than its minimum span, and counts start at zero', () => {
  const a = Chart.scale([33.5, 33.6], { minSpan: 2 });
  assert.ok(a.hi - a.lo >= 2 && a.lo <= 33.5 && a.hi >= 33.6);
  assert.strictEqual(Chart.scale([5, 12], { zero: true }).lo, 0);
  assert.ok(Chart.scale([0], { zero: true }).hi > 0);
});

/* ── isolation ───────────────────────────────────────────────────────── */
test('demo data and the prototype stay out of the app', () => {
  assert.match(fs.readFileSync('.vercelignore', 'utf8'), /^docs\/$/m);
  for (const f of fs.readdirSync(__dirname).filter((n) => /\.(html|js|json|webmanifest)$/.test(n) && n !== path.basename(__filename))) {
    assert.ok(!/prototypes\/body-map|BodyDemo/.test(fs.readFileSync(f, 'utf8')), f);
  }
  for (const f of fs.readdirSync(DIR).filter((n) => /\.(js|html)$/.test(n))) {
    assert.ok(!/supabase|fetch\(|XMLHttpRequest/i.test(fs.readFileSync(path.join(DIR, f), 'utf8')), f);
  }
});
