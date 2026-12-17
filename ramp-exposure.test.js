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
const EI = require('./exercise-core.js');
const BY_ID = {}; EXERCISE_CATALOG.forEach((e) => { BY_ID[e.id] = e; });
// The shared rule, as workout.html wires it: a direct or close replacement only.
const equivalent = (a, b) => !!(BY_ID[a] && BY_ID[b]) && ['direct', 'close'].includes(EI.classifySuitability(BY_ID[a], BY_ID[b]).class);
const CTX = { programSlug: 'muscle_gain', sessionKeys: KEYS, patternOf: (id) => PATTERN[id] || null, equivalent };

const done = (n, of) => Array.from({ length: of }, (_, i) => ({ reps: 10, completed: i < n }));
// A full-body day: squat 3, horizontal push 3, horizontal pull 3, curl 2 → 11 prescribed sets.
function ex(name, target, n) { return { exercise_id: byName(name).id, target_sets: target, sets: done(n, target) }; }
function workout(id, day, over) {
  const w = Object.assign({ id, program_slug: 'muscle_gain', session_key: 'full_a', date: day, completed: true,
    exercises: [ex('Goblet Squat', 3, 3), ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] }, over || {});
  // The Start snapshot: by default the prescription as saved (nothing swapped,
  // removed or added). Tests of edits pass their own `prescription`.
  if (!over || !('prescription' in over)) w.prescription = snap(w.exercises);
  return w;
}
function snap(rows) {
  const items = rows.filter((e) => Number.isInteger(e.target_sets) && e.target_sets > 0).map((e) => {
    if (e.exercise_id == null && !e.exercise_name) e.exercise_name = 'Custom move';
    return { exercise_id: e.exercise_id, name: e.exercise_name || null, sets: e.target_sets };
  });
  return items.length ? { v: 1, items } : null;
}
const item = (name, sets) => ({ exercise_id: byName(name).id, name, sets });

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
  const legacy = workout('u5', '2026-12-01', { prescription: null });
  legacy.exercises = legacy.exercises.map((e) => Object.assign({}, e, { target_sets: null }));
  assert.equal(R.evaluate(legacy, CTX).reason, 'no_prescription', 'no saved prescription: no evidence');
  assert.equal(R.evaluate(workout('u7', '2026-12-01', { prescription: null }), CTX).reason, 'no_prescription',
    'history before the Start snapshot is unverified, however complete its rows look');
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
    // A well-formed id with no catalog row (a placeholder id would already fail the snapshot shape).
    { exercise_id: '00000000-0000-4000-8000-0000000000b2', target_sets: 3, sets: done(3, 3) },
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
    prescription: { v: 1, items: [item('Goblet Squat', 2)] },
    workout_exercises: [{ id: 'x1', exercise_id: byName('Goblet Squat').id, exercise_name: 'Goblet Squat', order_index: 0,
      target_sets: 2, workout_sets: done(2, 2) }] }];
  assert.equal(R.countQualifying(R.fromRows(rows), CTX), 1);
  assert.equal(R.fromRows(rows)[0].exercises[0].order_index, 0);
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

// ── Original-prescription coverage (owner follow-up 2026-12-17) ──────────────
const PRESCRIBED = () => ({ v: 1, items: [item('Goblet Squat', 3), item('Dumbbell Press', 3), item('Dumbbell Row', 3), item('Bicep Curl', 2)] });

test('a legitimate replacement satisfies the original requirement; an unrelated swap does not', () => {
  const direct = workout('sw1', '2026-12-01', { prescription: PRESCRIBED(), exercises: [ex('Dumbbell Squat', 3, 3),
    ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] });
  assert.equal(R.evaluate(direct, CTX).qualifies, true, 'direct');
  const close = workout('sw2', '2026-12-01', { prescription: PRESCRIBED(), exercises: [ex('Bodyweight Squat', 3, 3),
    ex('Push-Up', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] });
  assert.equal(R.evaluate(close, CTX).qualifies, true, 'close');
  // The slot keeps its target_sets after a swap, so the saved rows alone would look complete.
  for (const other of ['Leg Extension', 'Reverse Lunge', 'Bicep Curl']) {
    const w = workout('sw3', '2026-12-01', { prescription: PRESCRIBED(), exercises: [ex(other, 3, 3),
      ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] });
    const r = R.evaluate(w, CTX);
    assert.equal(r.qualifies, false, other);
    assert.deepEqual(r.missed, ['squat'], other + ' (related or unrelated) never covers the squat');
  }
});

test('a removed primary movement is still required; removing an accessory is only missed sets', () => {
  const noSquat = workout('rm1', '2026-12-01', { prescription: PRESCRIBED(),
    exercises: [ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] });
  assert.deepEqual(R.evaluate(noSquat, CTX).missed, ['squat'], '8 of 11 sets, but the squat is gone');
  const noCurl = workout('rm2', '2026-12-01', { prescription: PRESCRIBED(),
    exercises: [ex('Goblet Squat', 3, 3), ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3)] });
  assert.equal(R.evaluate(noCurl, CTX).qualifies, true, '9 of 11 sets, every primary covered');
  const most = workout('rm3', '2026-12-01', { prescription: PRESCRIBED(), exercises: [ex('Goblet Squat', 3, 3), ex('Dumbbell Press', 3, 3)] });
  const r = R.evaluate(most, CTX);
  assert.equal(r.reason, 'too_few_sets', '6 of 11');
  assert.equal(r.prescribed, 11, 'the bar is the original prescription, not what is left');
});

test('added exercises never compensate for a removed or skipped one', () => {
  const added = workout('ad1', '2026-12-01', { prescription: PRESCRIBED(), exercises: [
    { exercise_id: byName('Goblet Squat').id, target_sets: null, sets: done(3, 3) },        // re-added by hand
    { exercise_id: byName('Leg Press').id, target_sets: null, sets: done(5, 5) },
    ex('Dumbbell Press', 3, 3), ex('Dumbbell Row', 3, 3), ex('Bicep Curl', 2, 2)] });
  assert.deepEqual(R.evaluate(added, CTX).missed, ['squat']);
});

test('each prescribed item takes at most one row, identity first, in a stable order', () => {
  // Two squat items; one squat row done. The row covers one item only (6 of 12;
  // counted twice it would be 9 of 12 and pass).
  const twice = workout('id1', '2026-12-01', { prescription: { v: 1, items: [item('Goblet Squat', 3), item('Dumbbell Squat', 3),
    item('Dumbbell Press', 3), item('Dumbbell Row', 3)] },
    exercises: [ex('Goblet Squat', 3, 3), ex('Dumbbell Press', 3, 3)] });
  assert.equal(R.evaluate(twice, CTX).reason, 'too_few_sets');
  // An equivalent never steals the exact match from a later item.
  const rows = [Object.assign(ex('Dumbbell Squat', 3, 3), { order_index: 0 }), Object.assign(ex('Goblet Squat', 3, 1), { order_index: 1 })];
  const w = workout('id2', '2026-12-01', { prescription: { v: 1, items: [item('Dumbbell Squat', 3), item('Goblet Squat', 3)] }, exercises: rows });
  const back = workout('id2', '2026-12-01', { prescription: w.prescription, exercises: rows.slice().reverse() });
  assert.equal(JSON.stringify(R.evaluate(w, CTX)), JSON.stringify(R.evaluate(back, CTX)), 'row order does not matter');
});

test('a malformed snapshot is no evidence', () => {
  const rows = [ex('Goblet Squat', 3, 3), ex('Dumbbell Press', 3, 3)];
  for (const bad of [undefined, null, 'x', {}, { v: 2, items: [item('Goblet Squat', 3)] }, { v: 1, items: [] }, { v: 1, items: 'x' },
    { v: 1, items: [item('Goblet Squat', 0)] }, { v: 1, items: [{ sets: 3 }] }, { v: 1, items: [null] },
    { v: 1, items: Array.from({ length: 41 }, () => item('Goblet Squat', 1)) }]) {
    assert.equal(R.evaluate(workout('mf', '2026-12-01', { prescription: bad, exercises: rows }), CTX).reason, 'no_prescription', JSON.stringify(bad));
  }
});

test('snapshotOf records the final prescription list, and nothing else', () => {
  const list = [{ name: 'Goblet Squat', exercise_id: byName('Goblet Squat').id, sets: 3, reps_low: 8, reps_high: 12, rest_sec: 90 },
    { name: 'My move', exercise_id: null, sets: '2' }];
  assert.deepEqual(R.snapshotOf(list), { v: 1, items: [{ exercise_id: byName('Goblet Squat').id, name: 'Goblet Squat', sets: 3 },
    { exercise_id: null, name: 'My move', sets: 2 }] });
  assert.equal(R.validSnapshot(R.snapshotOf(list)), true);
  assert.equal(R.snapshotOf([]), null);
  assert.equal(R.snapshotOf(null), null);
});

test('one entry that cannot be recorded means no snapshot at all (2026-12-17 hardening)', () => {
  // Until 2026-12-17 such entries were dropped and the rest kept. A dropped primary would make the
  // session easier to qualify than it was prescribed, so the whole snapshot is now absent instead
  // (never counted: the conservative direction).
  const good = { name: 'Goblet Squat', exercise_id: byName('Goblet Squat').id, sets: 3 };
  for (const bad of [{ name: 'No sets', exercise_id: null, sets: 0 }, null, { name: 'x', exercise_id: 'not-a-uuid', sets: 2 },
    { name: 'Too many', exercise_id: null, sets: 21 }, { name: '', exercise_id: null, sets: 2 }, { name: 'n'.repeat(201), sets: 2 },
    { name: 'Half', sets: 2.5 }, []]) {
    assert.equal(R.snapshotOf([good, bad]), null, JSON.stringify(bad));
  }
  assert.equal(R.snapshotOf(Array.from({ length: 41 }, () => good)), null);
  assert.notEqual(R.snapshotOf(Array.from({ length: 40 }, () => good)), null);
});

test('the reader accepts exactly the database shape (mm_private.workout_prescription_valid)', () => {
  const id = byName('Goblet Squat').id;
  const ok = [{ v: 1, items: [{ exercise_id: id, name: 'Goblet Squat', sets: 3 }] }, { v: 1, items: [{ exercise_id: id, sets: 20 }] },
    { v: 1, items: [{ name: 'Custom', sets: 1 }] }, { v: 1, items: [{ exercise_id: null, name: 'n'.repeat(200), sets: 1 }] }];
  const bad = [[], { v: 1, items: [{ exercise_id: id, sets: 3 }], extra: 1 }, { v: 1, items: [{ exercise_id: id, sets: 3, reps: 8 }] },
    { v: 1, items: [{ exercise_id: id.toUpperCase(), sets: 3 }] }, { v: 1, items: [{ exercise_id: 7, sets: 3 }] },
    { v: 1, items: [{ name: 5, sets: 3 }] }, { v: 1, items: [{ exercise_id: null, name: null, sets: 3 }] },
    { v: 1, items: [{ exercise_id: id, sets: '3' }] }, { v: '1', items: [{ exercise_id: id, sets: 3 }] }];
  ok.forEach((p) => assert.equal(R.validSnapshot(p), true, JSON.stringify(p)));
  bad.forEach((p) => assert.equal(R.validSnapshot(p), false, JSON.stringify(p)));
});

test('real calendar dates only', () => {
  const ok = ['2026-01-31', '2026-02-28', '2028-02-29', '2000-02-29', '2026-04-30', '2026-12-31', '2027-01-01'];
  const bad = ['2026-02-29', '2100-02-29', '1900-02-29', '2026-04-31', '2026-06-31', '2026-13-01', '2026-00-10',
    '2026-01-00', '2026-01-32', '0000-01-01', '2026-1-1', ' 2026-01-01', '2026-01-01 ', '2026/01/01', '２０２６-01-01', undefined, null, 20260101, new Date(0)];
  ok.forEach((d) => assert.equal(R.isCalendarDay(d), true, d));
  bad.forEach((d) => assert.equal(R.isCalendarDay(d), false, String(d)));
  bad.forEach((d) => assert.equal(R.evaluate(workout('cd', d), CTX).reason, 'no_day', String(d)));
});

test('month and year boundaries are separate days; the same local date is one', () => {
  const days = ['2026-01-31', '2026-02-01', '2026-02-28', '2026-03-01', '2028-02-28', '2028-02-29', '2028-03-01', '2026-12-31', '2027-01-01'];
  assert.equal(R.countQualifying(days.map((d, i) => workout('b' + i, d)), CTX), days.length);
  assert.equal(R.countQualifying([workout('n1', '2026-12-31'), workout('n2', '2026-12-31', { session_key: 'full_b' })], CTX), 1);
});

test('the device time zone never changes the count (DST weeks included)', () => {
  const { execFileSync } = require('node:child_process');
  const script = `const R=require(${JSON.stringify(require.resolve('./ramp-exposure.js'))});
    const days=['2026-03-07','2026-03-08','2026-03-09','2026-10-31','2026-11-01','2026-11-02','2026-12-31','2027-01-01'];
    const w=days.map((d,i)=>({id:'z'+i,program_slug:'muscle_gain',session_key:'full_a',date:d,completed:true,
      prescription:{v:1,items:[{exercise_id:'00000000-0000-4000-8000-0000000000a1',name:'Sq',sets:2}]},
      exercises:[{exercise_id:'00000000-0000-4000-8000-0000000000a1',target_sets:2,sets:[{reps:5,completed:true},{reps:5,completed:true}]}]}));
    process.stdout.write(String(R.countQualifying(w,{programSlug:'muscle_gain',sessionKeys:['full_a'],patternOf:()=>'squat'})));`;
  const counts = ['UTC', 'America/New_York', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Australia/Lord_Howe'].map((TZ) =>
    execFileSync(process.execPath, ['-e', script], { env: Object.assign({}, process.env, { TZ }) }).toString());
  assert.deepEqual(counts, Array(5).fill('8'));
});

test('duplicates are reconciled per id, independent of order', () => {
  const good = workout('dup', '2026-12-01');
  const stale = workout('dup', '2026-12-01', { completed: false });                         // an older, unfinished copy
  const partial = workout('dup', '2026-12-01', { exercises: [ex('Goblet Squat', 3, 0)] });   // a copy read mid-save
  for (const list of [[good, stale], [stale, good], [partial, good, stale], [stale, partial, good]]) {
    assert.equal(R.countQualifying(list, CTX), 1, 'an incomplete copy never hides the completed one');
  }
  // Two qualifying copies that disagree on the day: a conflict, never two days and never a guess.
  const other = workout('dup', '2026-12-02');
  for (const list of [[good, other], [other, good], [good, stale, other]]) {
    assert.equal(R.countQualifying(list, CTX), 0);
  }
  assert.deepEqual(R.reconcile([good, other], CTX), [{ id: 'dup', qualifies: false, reason: 'conflict' }]);
  assert.equal(R.countQualifying([good, good, good], CTX), 1);
  assert.equal(R.countQualifying([Object.assign({}, good, { id: null }), Object.assign({}, good, { id: undefined })], CTX), 0, 'no id: cannot be de-duplicated');
  // Any permutation of a mixed list gives the same count.
  const mixed = [good, stale, other, workout('a1', '2026-12-03'), workout('a2', '2026-12-03'), workout('a3', '2026-12-04', { completed: false })];
  const perms = (xs) => xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms(xs.slice(0, i).concat(xs.slice(i + 1))).map((p) => [x].concat(p)));
  const counts = new Set(perms(mixed).map((p) => R.countQualifying(p, CTX)));
  assert.deepEqual([...counts], [1]);
});
