'use strict';
// Beginner ramp exposure (ramp-exposure.js): which saved workouts count toward
// the rampWeeks × trainingDays threshold. Synthetic data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./ramp-exposure.js');
const PV = require('./program-variants.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const byName = (n) => { const e = EXERCISE_CATALOG.find((x) => x.name === n); assert.ok(e, n); return e; };
const PATTERN = {}; EXERCISE_CATALOG.forEach((e) => { PATTERN[e.id] = e.movement_pattern; });
const KEYS = ['full_a', 'full_b', 'full_c', 'upper_a', 'lower_a', 'push', 'pull', 'legs'];
const CTX = { programSlug: 'muscle_gain', sessionKeys: KEYS, patternOf: (id) => PATTERN[id] || null };

const done = (n, of) => Array.from({ length: of }, (_, i) => ({ reps: 10, completed: i < n }));
// A full-body day: squat 3, horizontal push 3, horizontal pull 3, curl 2 → 11 prescribed sets.
function ex(name, target, n) { return { exercise_id: byName(name).id, target_sets: target, sets: done(n, target) }; }
function workout(id, day, over) {
  return Object.assign({ id, program_slug: 'muscle_gain', session_key: 'full_a', date: day, completed: true,
    exercises: [ex('Goblet Squat', 3, 3), ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] }, over || {});
}

test('a fully completed Program session qualifies', () => {
  const r = R.evaluate(workout('w1', '2026-12-01'), CTX);
  assert.equal(r.qualifies, true, JSON.stringify(r));
  assert.equal(r.prescribed, 11);
});

test('two-thirds boundary: 6 and 7 of 12 do not count, 8 of 12 does', () => {
  // 8/11 < 2/3 (7.33 needed → 8 passes); build exact boundaries instead.
  const nine = workout('a', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 2), ex('Dumbbell Press', 3, 2), ex('Dumbbell Row', 3, 2), ex('Bicep Curl', 3, 0)] });
  assert.equal(R.evaluate(nine, CTX).reason, 'too_few_sets', '6 of 12 is half');
  const eight = workout('b', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 2), ex('Dumbbell Press', 3, 2), ex('Dumbbell Row', 3, 2), ex('Bicep Curl', 3, 2)] });
  assert.equal(R.evaluate(eight, CTX).qualifies, true, '8 of 12 is exactly two-thirds');
  const seven = workout('c', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 2), ex('Dumbbell Press', 3, 2), ex('Dumbbell Row', 3, 2), ex('Bicep Curl', 3, 1)] });
  assert.equal(R.evaluate(seven, CTX).reason, 'too_few_sets', '7 of 12 is below');
});

test('extra sets on one exercise never make up for a skipped one', () => {
  const w = workout('x', '2026-12-01', { exercises: [
    { exercise_id: byName('Goblet Squat').id, target_sets: 3, sets: done(9, 9) },
    ex('Dumbbell Press', 3, 0), ex('Dumbbell Row', 3, 0)] });
  assert.equal(R.evaluate(w, CTX).reason, 'too_few_sets');
});

test('a skipped primary movement fails even with two-thirds of the sets done', () => {
  // Squat 0/3 skipped; 9 of 12 done by padding curls, presses and rows.
  const w = workout('s', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 0), ex('Dumbbell Press', 3, 3),
    ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 3, 3)] });
  const r = R.evaluate(w, CTX);
  assert.equal(r.reason, 'primary_skipped');
  assert.deepEqual(r.missed, ['squat']);
});

test('a primary movement needs at least half of its sets (minimum one)', () => {
  const one = workout('h', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 1), ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 3, 3)] });
  assert.equal(R.evaluate(one, CTX).reason, 'primary_skipped', '1 of 3 is under half');
  const two = workout('h2', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 2), ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 3, 3)] });
  assert.equal(R.evaluate(two, CTX).qualifies, true);
});

test('repeatedly skipping a primary movement never advances the ramp', () => {
  const skipped = (i) => workout('k' + i, '2026-12-' + String(i + 1).padStart(2, '0'),
    { exercises: [ex('Goblet Squat', 3, 0), ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 3, 3)] });
  assert.equal(R.countQualifying(Array.from({ length: 20 }, (_, i) => skipped(i)), CTX), 0);
});

test('only ticked working sets with reps count — not a completion-button press', () => {
  const pressOnly = workout('p', '2026-12-01', { exercises: [
    { exercise_id: byName('Goblet Squat').id, target_sets: 3, sets: [{ reps: null, completed: true }, { reps: 0, completed: true }, { reps: 10, completed: false }] },
    { exercise_id: byName('Dumbbell Press').id, target_sets: 3, sets: [] }] });
  assert.equal(R.evaluate(pressOnly, CTX).reason, 'too_few_sets');
  const warmups = workout('wu', '2026-12-01', { exercises: [
    { exercise_id: byName('Goblet Squat').id, target_sets: 3, sets: [1, 2, 3].map(() => ({ reps: 10, completed: true, is_warmup: true })) },
    ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3)] });
  assert.equal(R.evaluate(warmups, CTX).reason, 'primary_skipped', 'warm-ups are not working sets');
});

test('unrelated, unfinished and legacy workouts never count', () => {
  assert.equal(R.evaluate(workout('u1', '2026-12-01', { program_slug: 'fat_loss_blueprint' }), CTX).reason, 'unrelated');
  assert.equal(R.evaluate(workout('u2', '2026-12-01', { session_key: null }), CTX).reason, 'unrelated', 'a free workout');
  assert.equal(R.evaluate(workout('u3', '2026-12-01', { session_key: 'custom_day' }), CTX).reason, 'unrelated');
  assert.equal(R.evaluate(workout('u4', '2026-12-01', { completed: false }), CTX).reason, 'not_completed', 'abandoned');
  const legacy = workout('u5', '2026-12-01');
  legacy.exercises = legacy.exercises.map((e) => Object.assign({}, e, { target_sets: null }));
  assert.equal(R.evaluate(legacy, CTX).reason, 'no_prescription', 'no saved prescription: no evidence');
  assert.equal(R.evaluate(workout('u6', '2026-12-01'), { programSlug: 'muscle_gain' }).reason, 'unrelated', 'no session list: fail closed');
});

test('hand-added rows without a target neither help nor hurt', () => {
  const w = workout('e', '2026-12-01');
  w.exercises.push({ exercise_id: byName('Lateral Raise').id, target_sets: null, sets: done(0, 4) });
  assert.equal(R.evaluate(w, CTX).qualifies, true);
  assert.equal(R.evaluate(w, CTX).prescribed, 11);
});

test('missing catalog metadata is never read as coverage', () => {
  const unknown = workout('m', '2026-12-01', { exercises: [
    { exercise_id: 'not-in-catalog', target_sets: 3, sets: done(3, 3) },
    { exercise_id: null, target_sets: 3, sets: done(3, 3) }] });
  assert.equal(R.evaluate(unknown, CTX).reason, 'no_primary');
  const isoOnly = workout('i', '2026-12-01', { exercises: [ex('Bicep Curl', 3, 3), ex('Lateral Raise', 3, 3)] });
  assert.equal(R.evaluate(isoOnly, CTX).reason, 'no_primary');
  assert.equal(R.evaluate(workout('m2', '2026-12-01'), Object.assign({}, CTX, { patternOf: undefined })).reason, 'no_primary');
});

test('at most one qualifying session per local day; duplicates count once', () => {
  const list = [
    workout('d1', '2026-12-01'), workout('d1', '2026-12-01'),          // same row twice (cross-device read)
    workout('d2', '2026-12-01', { session_key: 'full_b' }),               // a second session the same day
    workout('d3', '2026-12-02', { session_key: 'pull' })                  // legacy session, next day
  ];
  assert.equal(R.countQualifying(list, CTX), 2);
});

test('the day is the saved local date: time zones and DST cannot split or merge days', () => {
  // Saved just before and after local midnight on a DST change day: two
  // different local dates → two days; the same local date → one.
  const a = workout('t1', '2026-03-08', { created_at: '2026-03-08T07:59:00Z' });
  const b = workout('t2', '2026-03-08', { created_at: '2026-03-09T04:30:00Z' });
  const c = workout('t3', '2026-03-09', { created_at: '2026-03-09T05:30:00Z' });
  assert.equal(R.countQualifying([a, b], CTX), 1);
  assert.equal(R.countQualifying([a, b, c], CTX), 2);
  for (const bad of [undefined, null, '', '2026-3-8', '2026-03-08T10:00:00Z', 20261208]) {
    assert.equal(R.evaluate(workout('t', bad), CTX).reason, 'no_day', String(bad));
  }
});

test('missing a week never resets the count', () => {
  const list = ['2026-11-02', '2026-11-04', '2026-11-30', '2026-12-02'].map((d, i) => workout('g' + i, d));
  assert.equal(R.countQualifying(list, CTX), 4);
});

test('scheduled, optional and gym sessions qualify on the same terms', () => {
  const list = [
    workout('o1', '2026-12-01', { mode: 'progression' }),
    workout('o2', '2026-12-02', { mode: 'optional' }),
    workout('o3', '2026-12-03', { template_id: null, session_key: 'legs',
      exercises: [ex('Barbell Back Squat', 3, 3), ex('Romanian Deadlift', 3, 3), ex('Leg Curl', 3, 1)] })
  ];
  assert.equal(R.countQualifying(list, CTX), 3);
  assert.equal(R.evaluate(workout('o4', '2026-12-04', { mode: 'optional', exercises: [ex('Goblet Squat', 3, 0)] }), CTX).qualifies, false);
});

test('fromRows maps the PostgREST shape', () => {
  const rows = [{ id: 'r1', program_slug: 'muscle_gain', session_key: 'full_a', date: '2026-12-01', completed: true,
    workout_exercises: [{ exercise_id: byName('Goblet Squat').id, target_sets: 2, workout_sets: done(2, 2) }] }];
  assert.equal(R.countQualifying(R.fromRows(rows), CTX), 1);
  assert.deepEqual(R.fromRows(null), []);
});

test('feeds the unchanged ramp threshold: rampWeeks × trainingDays', () => {
  const rows = [{ name: 'Goblet Squat', exercise_id: byName('Goblet Squat').id, sets: 4, reps_low: 8, reps_high: 12, rest_sec: 90 },
    { name: 'Bicep Curl', exercise_id: byName('Bicep Curl').id, sets: 3, reps_low: 10, reps_high: 15, rest_sec: 60 }];
  const days = 3, threshold = 2 * days;
  const list = Array.from({ length: threshold }, (_, i) => workout('q' + i, '2026-11-' + String(i + 10)));
  const atMinus1 = R.countQualifying(list.slice(1), CTX), at = R.countQualifying(list, CTX);
  assert.equal(at, threshold);
  const ramp = (n) => PV.applyExperience(rows, { experience: 'beginner', trainingDays: days, completedInProgram: n })
    .changes.filter((c) => c.type === 'ramp').length;
  assert.ok(ramp(atMinus1) > 0, 'still ramping one session short');
  assert.equal(ramp(at), 0, 'ramp ends at the threshold');
});
