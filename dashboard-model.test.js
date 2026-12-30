// dashboard-model.test.js — Phase 4.3.4 CP3.
//
// The dashboard view-model is pure, so every priority rule and every
// missing-data fallback is testable without a browser. The binding rule these
// tests enforce is that the model NEVER fabricates: absent evidence must
// surface as hasData:false or a null focus insight, never as filler.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const DM = require('./dashboard-model.js');
const { snComputeSnapshot, snPlannedPerWeek, snWeekAdherence } = require('./snapshot.js');

const ROOT = __dirname;
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// A snapshot-shaped fixture. Deliberately built by hand (not by fetching) so
// the model is tested against the CONTRACT, not against a live query.
function snap(over) {
  return Object.assign({
    profile: {},
    weight: { current: null, change30: null, count: 0, goal: null },
    bodyFat: { current: null, count: 0 },
    waist: { current: null, count: 0 },
    nutrition: { today: { calories: 0, protein: 0, carbs: 0, fat: 0 },
                 week: { daysLogged: 0, avgCalories: null, avgProtein: null } },
    training: { trainedToday: false, streak: 0, thisWeekCount: 0,
                weekAdherence: { planned: null, completed: 0, ratio: null, met: null },
                lastWorkout: null },
  }, over || {});
}

/* ── A · TODAY priority ─────────────────────────────────────────────────── */

test('today: an unfinished session outranks everything else', () => {
  const t = DM.buildToday({
    snapshot: snap({ training: { trainedToday: true, thisWeekCount: 3 } }),
    inProgressWorkout: { id: 'w1', name: 'Upper Body' },
    program: { sessionLabel: 'Lower Body', href: 'workout.html?x', name: 'Muscle Gain' },
  });
  assert.strictEqual(t.state, 'resume');
  assert.strictEqual(t.title, 'Upper Body');
  assert.strictEqual(t.cta.label, 'Resume workout');
  assert.strictEqual(t.secondary.action, 'discard', 'discard stays reachable');
});

test('today: trained already → completed state with no primary CTA', () => {
  const t = DM.buildToday({
    snapshot: snap({ training: { trainedToday: true, lastWorkout: { name: 'Push Day' } } }),
    program: { sessionLabel: 'Pull Day', href: 'workout.html?x' },
  });
  assert.strictEqual(t.state, 'done');
  assert.strictEqual(t.title, 'Push Day');
  assert.strictEqual(t.status, 'Complete');
  assert.strictEqual(t.cta, null, 'no dominant CTA once the work is done');
  assert.strictEqual(t.secondary.href, 'workout.html', 'the picker is still reachable');
  // Today's session is already done, so this is not a repeat of it — the label
  // names what the action actually opens. Behaviour is unchanged.
  assert.strictEqual(t.secondary.label, 'Choose a workout');
});

test('today: the completed label belongs to the completed state alone', () => {
  const completed = DM.buildToday({
    snapshot: snap({ training: { trainedToday: true, lastWorkout: { name: 'Push Day' } } }),
  });
  const programmed = DM.buildToday({
    snapshot: snap(),
    program: { sessionLabel: 'Upper Body', name: 'Muscle Gain', href: 'workout.html?x' },
  });
  const noProgram = DM.buildToday({ snapshot: snap(), program: null });

  assert.strictEqual(completed.secondary.label, 'Choose a workout');
  // The programmed state proposes a session, so its alternate is still phrased
  // against that proposal — and it keeps START WORKOUT as the primary action.
  assert.strictEqual(programmed.cta.label, 'Start workout');
  assert.strictEqual(programmed.secondary.label, 'Choose a different workout');
  assert.strictEqual(noProgram.cta.label, 'Start workout', 'the open state is untouched');
  assert.strictEqual(noProgram.secondary, null);
  // The old wording is gone from every state.
  for (const t of [completed, programmed, noProgram]) {
    assert.ok(!/Train again/.test(JSON.stringify(t)));
  }
});

test('today: an active program surfaces the next session as the CTA', () => {
  const t = DM.buildToday({
    snapshot: snap(),
    program: { sessionLabel: 'Upper Body', name: 'Muscle Gain', href: 'workout.html?program=muscle_gain&session=upper&mode=progression' },
  });
  assert.strictEqual(t.state, 'start');
  assert.strictEqual(t.title, 'Upper Body');
  assert.strictEqual(t.status, 'Muscle Gain');
  assert.strictEqual(t.cta.label, 'Start workout');
  assert.match(t.cta.href, /mode=progression/);
});

test('today: multiple programs and none active → choosing is the action', () => {
  const t = DM.buildToday({ snapshot: snap(), program: { needsSelection: true } });
  assert.strictEqual(t.state, 'choose');
  assert.strictEqual(t.cta.href, 'profile.html#programs');
});

test('today: no program still offers training — never a dead end', () => {
  const t = DM.buildToday({ snapshot: snap(), program: null });
  assert.strictEqual(t.state, 'open');
  assert.strictEqual(t.cta.href, 'workout.html');
  assert.ok(!/store|buy|browse/i.test(t.cta.label), 'the fallback CTA is not a store link');
});

test('today: survives a completely absent snapshot', () => {
  const t = DM.buildToday({});
  assert.ok(t && t.state && t.title, 'still returns a renderable state');
  assert.strictEqual(t.state, 'open');
});

/* ── B · THIS WEEK ──────────────────────────────────────────────────────── */

test('week: completed vs planned when a target exists', () => {
  const w = DM.buildWeek({ snapshot: snap({
    training: { thisWeekCount: 3, streak: 2, weekAdherence: { planned: 4, completed: 3 } },
  }) });
  assert.strictEqual(w.hasData, true);
  assert.strictEqual(w.label, '3 of 4 workouts');
  assert.strictEqual(w.pct, 75);
  assert.strictEqual(w.complete, false);
});

test('week: meeting the target reads as complete', () => {
  const w = DM.buildWeek({ snapshot: snap({
    training: { thisWeekCount: 4, weekAdherence: { planned: 4, completed: 4 } },
  }) });
  assert.strictEqual(w.complete, true);
  assert.strictEqual(w.pct, 100);
});

test('week: no declared target → count only, never an invented denominator', () => {
  const w = DM.buildWeek({ snapshot: snap({
    training: { thisWeekCount: 2, weekAdherence: { planned: null, completed: 2 } },
  }) });
  assert.strictEqual(w.planned, null);
  assert.strictEqual(w.label, '2 workouts');
  assert.ok(!/\//.test(w.label), 'no fabricated "x / y"');
});

test('week: singular grammar and the zero case', () => {
  assert.strictEqual(DM.buildWeek({ snapshot: snap({ training: { thisWeekCount: 1 } }) }).label, '1 workout');
  assert.strictEqual(DM.buildWeek({ snapshot: snap({ training: { thisWeekCount: 0 } }) }).label, '0 workouts');
});

test('week: missing snapshot → hasData false, no numbers', () => {
  const w = DM.buildWeek({});
  assert.strictEqual(w.hasData, false);
  assert.strictEqual(w.completed, null);
  assert.strictEqual(w.label, null);
});

/* ── C · NUTRITION ──────────────────────────────────────────────────────── */

test('nutrition: calories left and protein progress against targets', () => {
  const n = DM.buildNutrition({
    snapshot: snap({ nutrition: { today: { calories: 1260, protein: 118 }, week: {} } }),
    profile: { target_calories: 2500, protein_target: 160 },
  });
  assert.strictEqual(n.hasData, true);
  assert.strictEqual(n.left, 1240);
  assert.strictEqual(n.over, false);
  assert.strictEqual(n.protein.consumed, 118);
  assert.strictEqual(n.protein.target, 160);
  assert.strictEqual(n.protein.pct, 74);
});

test('nutrition: over the target reports the overage, not a negative', () => {
  const n = DM.buildNutrition({
    snapshot: snap({ nutrition: { today: { calories: 2800, protein: 200 }, week: {} } }),
    profile: { target_calories: 2500, protein_target: 160 },
  });
  assert.strictEqual(n.over, true);
  assert.strictEqual(n.left, 300, 'magnitude only — the label carries the direction');
  assert.strictEqual(n.pct, 100, 'the bar never exceeds full');
});

test('nutrition: no calorie target → totals only, no computed "left"', () => {
  const n = DM.buildNutrition({
    snapshot: snap({ nutrition: { today: { calories: 900, protein: 60 }, week: {} } }),
    profile: {},
  });
  assert.strictEqual(n.hasTargets, false);
  assert.strictEqual(n.left, undefined, 'never invents a remaining figure');
  assert.strictEqual(n.consumed, 900);
});

test('nutrition: nothing logged is distinct from no data at all', () => {
  const empty = DM.buildNutrition({
    snapshot: snap({ nutrition: { today: { calories: 0, protein: 0 }, week: {} } }),
    profile: { target_calories: 2500 },
  });
  assert.strictEqual(empty.hasData, true);
  assert.strictEqual(empty.logged, false);

  const missing = DM.buildNutrition({ snapshot: null, profile: { target_calories: 2500 } });
  assert.strictEqual(missing.hasData, false);
});

/* ── D · FOCUS — evidence or nothing ────────────────────────────────────── */

test('focus: returns null when there is no snapshot at all', () => {
  assert.strictEqual(DM.buildFocus({}), null);
  assert.strictEqual(DM.buildFocus({ snapshot: null }), null);
});

test('focus: returns null when nothing is evidence-backed — no filler', () => {
  // Nutrition is on track, the streak is short, logging is healthy, and the
  // user has declared NO weekly training target — so there is no goal to count
  // toward and genuinely nothing to say.
  const f = DM.buildFocus({
    snapshot: snap({
      nutrition: { today: { calories: 1200, protein: 120 }, week: { daysLogged: 5 } },
      training: { thisWeekCount: 2, streak: 1,
        weekAdherence: { planned: null, completed: 2 } },
    }),
    profile: { target_calories: 2500, protein_target: 160 },
    hourOfDay: 12,
  });
  assert.strictEqual(f, null, 'silence beats a manufactured insight');
});

test('focus: a declared weekly target DOES earn a line when behind', () => {
  // Same scenario, but with a real target — the weekly goal is evidence-backed
  // and useful, so the seat is filled rather than left empty.
  const f = DM.buildFocus({
    snapshot: snap({
      nutrition: { today: { calories: 1200, protein: 120 }, week: { daysLogged: 5 } },
      training: { thisWeekCount: 2, streak: 1,
        weekAdherence: { planned: 4, completed: 2 } },
    }),
    profile: { target_calories: 2500, protein_target: 160 },
    hourOfDay: 12,
  });
  assert.strictEqual(f.id, 'week-remaining');
  assert.strictEqual(f.text, '2 workouts to hit your weekly goal.');
});

test('focus: protein behind, but only once late enough to act on', () => {
  const input = {
    snapshot: snap({ nutrition: { today: { calories: 800, protein: 40 }, week: { daysLogged: 5 } } }),
    profile: { target_calories: 2500, protein_target: 160 },
  };
  assert.strictEqual(DM.buildFocus(Object.assign({ hourOfDay: 9 }, input)), null,
    'not flagged first thing in the morning');
  const late = DM.buildFocus(Object.assign({ hourOfDay: 17 }, input));
  assert.strictEqual(late.id, 'protein-behind');
  assert.strictEqual(late.text, 'Protein is behind today.');
});

test('focus: is one short line, never a paragraph', () => {
  const cases = [
    { hourOfDay: 17, snapshot: snap({ nutrition: { today: { calories: 800, protein: 40 }, week: {} } }),
      profile: { target_calories: 2500, protein_target: 160 } },
    { hourOfDay: 12, snapshot: snap({ nutrition: { today: { calories: 3000, protein: 200 }, week: {} } }),
      profile: { target_calories: 2500, protein_target: 160 } },
    { hourOfDay: 12, snapshot: snap({ training: { thisWeekCount: 4, streak: 4, weekAdherence: { planned: 4, completed: 4 } },
      nutrition: { today: { calories: 2000, protein: 160 }, week: { daysLogged: 6 } } }),
      profile: { target_calories: 2500, protein_target: 160 } },
  ];
  for (const c of cases) {
    const f = DM.buildFocus(c);
    assert.ok(f, 'this case should produce an insight');
    assert.ok(f.text.length <= 48, `too long for a glanceable line: "${f.text}"`);
    assert.strictEqual((f.text.match(/\./g) || []).length, 1, 'a single sentence');
    assert.ok(['behind', 'good', 'neutral'].includes(f.tone));
  }
});

test('focus: never claims to be AI or coaching commentary', () => {
  const SRC = read('dashboard-model.js');
  const strings = SRC.match(/'[^']{4,}'/g) || [];
  for (const s of strings) {
    assert.ok(!/\b(AI|coach said|I think|I recommend|you should probably)\b/i.test(s),
      `focus copy must not present itself as AI reasoning: ${s}`);
  }
});

test('focus: priority — the most actionable evidence wins', () => {
  // Over calories AND a long streak: the actionable problem outranks the praise.
  const f = DM.buildFocus({
    snapshot: snap({
      nutrition: { today: { calories: 3000, protein: 200 }, week: { daysLogged: 6 } },
      training: { thisWeekCount: 5, streak: 9, weekAdherence: { planned: 4, completed: 5 } },
    }),
    profile: { target_calories: 2500, protein_target: 160 },
    hourOfDay: 20,
  });
  assert.strictEqual(f.id, 'calories-over');
});

/* ── E · PROGRESS ───────────────────────────────────────────────────────── */

test('progress: current weight plus its 30-day direction', () => {
  const p = DM.buildProgress({ snapshot: snap({
    weight: { current: 184.23, change30: -1.42, count: 9, goal: 175 },
  }) });
  assert.strictEqual(p.hasData, true);
  assert.strictEqual(p.current, 184.2);
  assert.strictEqual(p.change30, -1.4);
  assert.strictEqual(p.direction, 'down');
});

test('progress: no weigh-ins → honest empty state, still tappable', () => {
  const p = DM.buildProgress({ snapshot: snap() });
  assert.strictEqual(p.hasData, false);
  assert.strictEqual(p.href, 'weight-history.html');
  assert.strictEqual(p.current, undefined);
});

test('progress: a single weigh-in shows weight without a fabricated trend', () => {
  const p = DM.buildProgress({ snapshot: snap({ weight: { current: 200, change30: null, count: 1 } }) });
  assert.strictEqual(p.hasData, true);
  assert.strictEqual(p.change30, null);
  assert.strictEqual(p.direction, null);
});

test('progress: models only metrics with a real shared source', () => {
  const p = DM.buildProgress({ snapshot: snap({ weight: { current: 180, change30: 0, count: 3 } }) });
  for (const invented of ['steps', 'water', 'sleep']) {
    assert.ok(!(invented in p), `${invented} has no shared data source and must not be modelled`);
  }
});

/* ── E2 · PROGRESS SNAPSHOT: the sparkline gate ─────────────────────────────
 * `series` is the model's INSTRUCTION to draw. Null means "do not draw", so a
 * page can never decide to visualise history the evidence does not support. */

// n real weigh-ins spread evenly across `spanDays`, oldest first.
function weighIns(n, spanDays, startLbs) {
  const out = [];
  const step = n > 1 ? spanDays / (n - 1) : 0;
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(2026, 0, 1) + Math.round(i * step) * 86400000);
    out.push({ logged_on: d.toISOString().slice(0, 10), weight_lbs: (startLbs || 200) - i });
  }
  return out;
}
const withWeight = (over) => ({ snapshot: snap({ weight: over }) });

test('progress: zero weigh-ins never produce a change or a sparkline', () => {
  // A profile weight with no logged history is a starting value, not a series.
  const p = DM.buildProgress(withWeight({ current: 190, count: 0, change30: null, recent: [] }));
  assert.strictEqual(p.hasData, true, 'the profile weight is still shown');
  assert.strictEqual(p.entries, 0, 'but no real weigh-ins are claimed');
  assert.strictEqual(p.change30, null);
  assert.strictEqual(p.series, null, 'nothing to draw');
});

test('progress: one weigh-in shows the weight alone', () => {
  const p = DM.buildProgress(withWeight({
    current: 200, count: 1, change30: null, recent: weighIns(1, 0),
  }));
  assert.strictEqual(p.entries, 1);
  assert.strictEqual(p.change30, null, 'one point is not a change');
  assert.strictEqual(p.series, null, 'and certainly not a shape');
});

test('progress: two weigh-ins show the change but draw no sparkline', () => {
  // Two points can only ever be one straight segment, which says nothing the
  // change text does not already say in words, and more precisely.
  const p = DM.buildProgress(withWeight({
    current: 198, count: 2, change30: -2, recent: weighIns(2, 20),
  }));
  assert.strictEqual(p.change30, -2, 'the delta is real and still shown');
  assert.strictEqual(p.direction, 'down');
  assert.strictEqual(p.series, null, 'but one segment is not a shape');
  assert.strictEqual(DM.HOME_SPARK_MIN_POINTS, 3);
});

test('progress: three weigh-ins draw at ANY spacing — there is no span gate', () => {
  // The third point is where the line starts carrying information of its own.
  // Spacing is irrelevant to eligibility: three real measurements are three
  // real measurements.
  for (const span of [21, 7, 3, 2, 1]) {
    const recent = weighIns(3, span);
    const p = DM.buildProgress(withWeight({
      current: 198, count: 3, change30: -2, recent,
    }));
    assert.ok(Array.isArray(p.series), `3 entries over ${span}d must draw`);
    assert.strictEqual(p.series.length, 3);
    assert.deepStrictEqual(p.series, recent, 'the exact real rows, unmodified');
  }
  const src = fs.readFileSync(path.join(__dirname, 'dashboard-model.js'), 'utf8');
  assert.ok(!/HOME_SPARK_MIN_SPAN|daysBetween|SPAN_DAYS/.test(src),
    'no span gate or date-difference helper exists to reintroduce one');
  // The threshold compares a COUNT and nothing else.
  assert.match(src, /pts\.length < HOME_SPARK_MIN_POINTS \? null : pts/);
});

test('progress: eligibility is judged on the existing window, never widened', () => {
  // Three lifetime weigh-ins with only two inside the trailing-30-day series
  // draw nothing — the window is not stretched to reach the threshold.
  const p = DM.buildProgress(withWeight({
    current: 198, count: 3, change30: -2, recent: weighIns(2, 12),
  }));
  assert.strictEqual(p.entries, 3, 'three exist on record');
  assert.strictEqual(p.series, null, 'but only two are recent, so nothing is drawn');
  // The series the model consumes is exactly what the snapshot supplies.
  const recent = weighIns(3, 12);
  assert.deepStrictEqual(
    DM.buildProgress(withWeight({ current: 198, count: 9, recent })).series, recent,
    'no filtering, resampling or padding of its own');
});

test('progress: the sparkline threshold gates the DRAWING and nothing else', () => {
  // It is a Home presentation policy, not a weight semantic. Crossing it must
  // change exactly one field: whether there is a series to draw.
  const recent = weighIns(2, 21);  // below the threshold
  const over = weighIns(3, 21);    // at it
  const below = DM.buildProgress(withWeight({ current: 198, count: 3, change30: -2, recent }));
  const above = DM.buildProgress(withWeight({ current: 198, count: 3, change30: -2, recent: over }));

  const differing = Object.keys(above).filter(
    (k) => JSON.stringify(above[k]) !== JSON.stringify(below[k]));
  assert.deepStrictEqual(differing, ['series'],
    `only \`series\` may differ across the threshold — got ${differing.join(', ')}`);

  // Named explicitly: current weight, the change, its direction and the
  // destination are all identical on both sides.
  for (const k of ['hasData', 'current', 'unit', 'entries', 'change30', 'direction', 'href']) {
    assert.deepStrictEqual(below[k], above[k], `${k} is unaffected by the threshold`);
  }
});

test('progress: the threshold lives in Home only — the weight domain is clean', () => {
  const weight = fs.readFileSync(path.join(__dirname, 'weight.js'), 'utf8');

  // No presentation gate leaked into the shared weight module.
  for (const name of ['HOME_SPARK_MIN_POINTS', 'HOME_SPARK_MIN_SPAN_DAYS',
    'MIN_SPAN', 'sparklineSeries']) {
    assert.ok(!weight.includes(name), `${name} must not exist in weight.js`);
  }
  // wlSparklinePoints refuses a single point for a GEOMETRIC reason — two
  // points are the minimum that define a line — not because of any policy.
  assert.ok(!/>=\s*7|\b7\s*\)/.test(
    (weight.match(/function wlSparklinePoints[\s\S]*?\n\}/) || [''])[0]),
    'geometry carries no span rule');

  // change30 is computed with no reference to the threshold at all: same logs,
  // same number, whatever Home decides to draw.
  const W = require('./weight.js');
  const day = (n) => {
    const d = new Date(); d.setDate(d.getDate() - n);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const clustered = [{ logged_on: day(0), weight_lbs: 198 },
    { logged_on: day(1), weight_lbs: 199 }, { logged_on: day(2), weight_lbs: 200 }];
  assert.strictEqual(W.wlStats(clustered, null).change30, -2,
    'the change is unaffected by any drawing decision');
  assert.strictEqual(W.wlRecentSeries(clustered, 30).length, 3,
    'and the shared window still returns every real row');
});

test('progress: the sparkline never contains a point that was not logged', () => {
  const recent = weighIns(5, 28);
  const p = DM.buildProgress(withWeight({ current: 196, count: 5, change30: -4, recent }));
  assert.strictEqual(p.series.length, recent.length,
    'no padding, no resampling, no interpolation to a fixed point count');
  for (const pt of p.series) {
    assert.ok(recent.some((r) => r.logged_on === pt.logged_on && r.weight_lbs === pt.weight_lbs),
      `${pt.logged_on} must be a real logged row`);
  }
});

test('progress: a missing series degrades to no sparkline, never a guess', () => {
  // An older snapshot shape (pre-`recent`) simply draws nothing.
  const p = DM.buildProgress(withWeight({ current: 200, count: 8, change30: -3 }));
  assert.strictEqual(p.series, null);
  assert.strictEqual(p.change30, -3, 'the change still renders from the shared stat');
});

/* ── Assembly + total-degradation ───────────────────────────────────────── */

test('model: assembles every section and degrades safely with no input', () => {
  const m = DM.buildDashboardModel({});
  assert.ok(m.today && m.week && m.nutrition && m.progress, 'all sections present');
  assert.strictEqual(m.focus, null);
  assert.strictEqual(m.week.hasData, false);
  assert.strictEqual(m.nutrition.hasData, false);
  assert.strictEqual(m.progress.hasData, false);
  assert.ok(m.today.cta, 'the primary action always exists');
});

test('model: owns no fetching, no DOM and no intelligence of its own', () => {
  const SRC = read('dashboard-model.js');
  assert.ok(!/supabaseClient|\bfetch\s*\(/.test(SRC), 'no data access');
  assert.ok(!/document\.|window\./.test(SRC), 'no DOM access');
  assert.ok(!/\bcaches\s*\.|navigator\s*\.\s*serviceWorker/.test(SRC), 'no worker/cache access');
});

/* ── Shared snapshot additions ──────────────────────────────────────────── */

test('snapshot: planned-per-week never invents a target', () => {
  assert.strictEqual(snPlannedPerWeek(4), 4);
  assert.strictEqual(snPlannedPerWeek('5'), 5);
  assert.strictEqual(snPlannedPerWeek(9), 7, 'capped at a week');
  for (const v of [0, null, undefined, '', 'x', -2]) {
    assert.strictEqual(snPlannedPerWeek(v), null, `${String(v)} → null, not a default`);
  }
});

test('snapshot: week adherence reports ratio only against a real target', () => {
  assert.deepStrictEqual(snWeekAdherence(3, 4), { planned: 4, completed: 3, ratio: 0.75, met: false });
  assert.deepStrictEqual(snWeekAdherence(4, 4), { planned: 4, completed: 4, ratio: 1, met: true });
  assert.deepStrictEqual(snWeekAdherence(2, 0), { planned: null, completed: 2, ratio: null, met: null });
  assert.strictEqual(snWeekAdherence(-1, 3).completed, 0, 'negative completions clamp to zero');
});

test('snapshot: the addition is additive — the existing shape is untouched', () => {
  const s = snComputeSnapshot({
    profile: { goal: 'fatloss', target_calories: 2200, training_days: 4 },
    weightLogs: [], bfLogs: [], msLogs: [], foodRows: [],
    workouts: [], today: '2026-08-10',
  });
  for (const k of ['generatedAt', 'profile', 'weight', 'bodyFat', 'waist', 'nutrition', 'training']) {
    assert.ok(k in s, `existing key ${k} still present`);
  }
  for (const k of ['trainedToday', 'streak', 'thisWeekCount', 'lastWorkout']) {
    assert.ok(k in s.training, `existing training.${k} still present`);
  }
  assert.ok(s.training.weekAdherence, 'weekAdherence added');
  assert.strictEqual(s.training.weekAdherence.planned, 4);
  assert.strictEqual(s.profile.training_days, 4, 'training_days exposed for reuse');
});

test('snapshot: thisWeekCount and weekAdherence.completed agree', () => {
  const s = snComputeSnapshot({
    profile: { training_days: 3 },
    weightLogs: [], bfLogs: [], msLogs: [], foodRows: [],
    workouts: [{ date: '2026-08-10' }, { date: '2026-08-09' }],
    today: '2026-08-10',
  });
  assert.strictEqual(s.training.weekAdherence.completed, s.training.thisWeekCount);
});

/* ── Home no longer hosts administrative actions ────────────────────────── */

test('home: configuration and commerce have left the primary hierarchy', () => {
  const html = read('app.html');
  assert.ok(!/Recalculate Goals/.test(html), 'goal configuration moved to Profile');
  assert.ok(!/id="recalcModal"/.test(html), 'the recalculate modal is no longer on Home');
  assert.ok(!/manageBilling|membershipSection/.test(html), 'billing moved to Profile');
  assert.ok(!/\$49|\$59|\$39/.test(html), 'the static price list is gone from Home');
  assert.ok(!/signOut\(\)/.test(html), 'Sign Out moved to Profile');
  assert.match(html, /href="profile\.html"/, 'Home links to the secondary destination');
});

test('home: those actions all exist on Profile', () => {
  const html = read('profile.html');
  // 'store.html' left this list 2026-11-24 (Effi, one Programs path): Profile's
  // Programs entry is Train's Programs pane, and buying starts from a Program's
  // own page (checkout.html). Billing management stays on Profile.
  for (const needle of ['Recalculate Goals', 'recalcModal', 'manageBilling', 'signOut()', 'workout.html?pane=programs']) {
    assert.ok(html.includes(needle), `profile.html provides ${needle}`);
  }
});

test('home: consumes shared state and drops the food-resolution stack', () => {
  const html = read('app.html');
  for (const dep of ['food-core.js', 'food-display.js', 'nutrition.js']) {
    assert.ok(!html.includes(dep), `Home no longer loads ${dep}`);
  }
  for (const dep of ['snapshot.js', 'dashboard-model.js', 'program-state.js']) {
    assert.ok(html.includes(dep), `Home loads ${dep}`);
  }
  // No nu*/fd* helper may remain — that was the reason those files were loaded.
  assert.ok(!/\bnu[A-Z]\w*\s*\(/.test(html), 'no nutrition-module helper calls remain');
  assert.ok(!/\bfd[A-Z]\w*\s*\(/.test(html), 'no food-display helper calls remain');
});

test('home: one snapshot pass replaces the per-metric loaders', () => {
  const html = read('app.html');
  for (const gone of ['loadRecentActivity', 'loadTrainedToday', 'loadStreak',
    'loadNutritionSummary', 'loadRecentWeighIns', 'loadSnapshotExtras']) {
    assert.ok(!html.includes(gone), `${gone} removed`);
  }
  const snapCalls = html.match(/buildUserSnapshot\(/g) || [];
  assert.strictEqual(snapCalls.length, 1, 'exactly one snapshot call');
  // The only remaining direct queries are the two things snapshot does not model.
  const froms = html.match(/\.from\('([a-z_]+)'\)/g) || [];
  assert.deepStrictEqual([...new Set(froms)], [".from('workouts')"],
    'Home queries only the in-progress workout directly');
});

/* ── Home redesign (2026-12-28) ─────────────────────────────────────────── */

test('nutrition: carbs and fat come from the snapshot and the saved targets', () => {
  const n = DM.buildNutrition({
    profile: { target_calories: 3000, protein_target: 200, carb_target: 370, fat_target: 80 },
    snapshot: { nutrition: { today: { calories: 1950, protein: 142, carbs: 223.6, fat: 96 } } },
  });
  assert.deepStrictEqual(n.carbs, { consumed: 224, target: 370, pct: 60 });
  assert.deepStrictEqual(n.fat, { consumed: 96, target: 80, pct: 100 }, 'the bar caps, the number does not');
});

test('nutrition: a missing macro target stays null and is never invented', () => {
  const n = DM.buildNutrition({
    profile: { target_calories: 2400 },
    snapshot: { nutrition: { today: { calories: 500, protein: 30 } } },
  });
  assert.deepStrictEqual(n.carbs, { consumed: 0, target: null, pct: 0 });
  assert.deepStrictEqual(n.fat, { consumed: 0, target: null, pct: 0 });
});

test('initials: first and last name, one name, and no usable name', () => {
  assert.strictEqual(DM.initials('Ada Fixture'), 'AF');
  assert.strictEqual(DM.initials('  ada  mary   fixture '), 'AF');
  assert.strictEqual(DM.initials('Ada'), 'AD');
  assert.strictEqual(DM.initials('élodie o’neil'), 'ÉO');
  for (const none of [null, undefined, '', '   ', '--', 42]) {
    assert.strictEqual(DM.initials(none), null, 'the header keeps its icon');
  }
});

/* ── The browser fetcher ──────────────────────────────────────────────── */
// The Node exports leave the fetchers out, so load the scripts as Home does. A
// helper removed from a sibling file would otherwise only show up as empty cards.
test('snapshot: the scripts Home loads can fetch and compute a snapshot together', async () => {
  const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
  const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const home = read('app.html'), used = [...home.matchAll(/<script src="([\w-]+\.js)"/g)].map((m) => m[1]);
  const files = ['progression.js', 'schedules.js', 'weight.js', 'metrics.js', 'snapshot.js'].filter((f) => used.includes(f));
  assert.ok(files.includes('metrics.js') && files.includes('snapshot.js'));
  const rows = { body_weight_logs: [{ id: 'w', logged_on: '2026-12-15', weight_lbs: 200 }], measurement_logs: [{ id: 'm', logged_on: '2026-12-15', waist_in: 34 }] };
  const asked = [];
  const from = (t) => { asked.push(t); const q = { then: (a, b) => Promise.resolve({ data: rows[t] || [], error: null }).then(a, b) }; for (const m of ['select', 'eq', 'order', 'limit', 'gte', 'lte', 'single', 'is', 'not']) q[m] = () => q; return q; };
  const box = { console, supabaseClient: { from }, setTimeout };
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  for (const f of files) vm.runInContext(read(f), box, { filename: f });
  const snap = await box.buildUserSnapshot('u', { profile: { id: 'u' } });
  assert.ok(snap && asked.includes('measurement_logs'));
  assert.match(JSON.stringify(snap), /34/, 'the waist entry reached the snapshot');
});
