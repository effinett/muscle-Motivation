/* ──────────────────────────────────────────────────────────────────────────
 * Plateau & lighter-session rules (owner decision 2026-11-30)
 *
 *   Plateau  = 4 comparable completed workouts spanning 14+ days, where the
 *              three after the baseline fail to beat its total reps.
 *   Lighter  = plateau met AND the two latest comparable workouts each fell
 *   session    below the minimum on ≥ half their sets, after an earlier
 *              workout at this load met the minimum on every set.
 *   Never on an increase. Flat history stays a plateau, never a deload.
 *
 * Run with: node --test plateau.test.js
 * ────────────────────────────────────────────────────────────────────────── */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./progression.js');

// One SAVED workout as both screens now build it: `w` lb (null = bodyweight),
// reps per working set, training day (workouts.date), and the prescription
// saved with it (8–12 unless overridden; `repsLow: null` = legacy, unsaved).
const W = (w, reps, day, extra) => Object.assign({
  date: day ? day + 'T12:00:00Z' : null,
  trainedOn: day, savedAt: day ? day + 'T12:00:00Z' : null,
  repsLow: 8, repsHigh: 12,
  sets: reps.map((r) => ({ weight: w, reps: r, completed: true }))
}, extra || {});

// Training days, newest first: wk(0) is the newest workout (Sun 2026-11-29).
const wk = (i) => new Date(Date.UTC(2026, 10, 29) - Math.round(i * 7) * 86400000).toISOString().slice(0, 10);

// The workout screen's call shape (unit already resolved).
const workoutScreen = (history, extra) => P.analyze(Object.assign({
  exerciseName: 'Dumbbell Bench Press', repsLow: 8, repsHigh: 12, targetSets: 3,
  unit: 'reps', load: 'required', history: history
}, extra || {}));

/* ── Later sets gaining reps is progress ───────────────────────────────── */

test('later sets gain reps (10/8/8 → 10/9/9 → 10/10/10) → no plateau, no deload', () => {
  const r = workoutScreen([
    W(50, [10, 10, 10], wk(0)), W(50, [10, 9, 9], wk(1)),
    W(50, [10, 8, 8], wk(2)), W(50, [10, 8, 8], wk(3))
  ]);
  assert.equal(r.action, 'hold');
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
  assert.doesNotMatch(r.coachNote, /No rep gains|lighter/);
});

test('slow grind, +1 rep on one set per workout → no plateau, no deload', () => {
  const r = workoutScreen([
    W(50, [10, 10, 9], wk(0)), W(50, [10, 9, 9], wk(1)),
    W(50, [10, 9, 8], wk(2)), W(50, [10, 8, 8], wk(3))
  ]);
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

/* ── Reps moving between sets is a hold ────────────────────────────────── */

test('reps shift between sets with a flat total over 21 days → plateau', () => {
  const r = workoutScreen([
    W(50, [9, 10, 8], wk(0)), W(50, [8, 9, 10], wk(1)),
    W(50, [9, 9, 9], wk(2)), W(50, [10, 9, 8], wk(3))
  ]);
  assert.equal(r.action, 'hold');
  assert.equal(r.plateau, true);
  assert.equal(r.deloadSuggested, false);
});

/* ── A weight increase starts a fresh window ───────────────────────────── */

const beforeJump = [W(135, [12, 12, 12], wk(1)), W(135, [11, 11, 11], wk(2)),
                    W(135, [11, 11, 11], wk(3)), W(135, [11, 11, 11], wk(4))];

test('first workout after a weight increase → no plateau', () => {
  const r = workoutScreen([W(140, [8, 8, 8], wk(0))].concat(beforeJump),
                          { exerciseName: 'Barbell Back Squat' });
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

test('second workout after a weight increase → no plateau', () => {
  const r = workoutScreen([W(140, [9, 8, 8], wk(0)), W(140, [8, 8, 8], wk(0.5))].concat(beforeJump),
                          { exerciseName: 'Barbell Back Squat' });
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

/* ── An increase suppresses both badges ────────────────────────────────── */

test('move-up recommendation after flat top-of-range workouts → no Plateau, no Deload', () => {
  const r = workoutScreen([
    W(50, [12, 12, 12], wk(0)), W(50, [12, 12, 12], wk(1)),
    W(50, [12, 12, 12], wk(2)), W(50, [12, 12, 12], wk(3))
  ]);
  assert.equal(r.action, 'increase');
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
  assert.match(r.coachNote, /Move up to 55 lb/);
});

/* ── The 4-workout / 14-day threshold ──────────────────────────────────── */

test('four flat workouts over 14+ days → plateau, hold advice kept', () => {
  const r = workoutScreen([
    W(50, [9, 9, 9], '2026-11-15'), W(50, [9, 9, 9], '2026-11-10'),
    W(50, [9, 9, 9], '2026-11-06'), W(50, [9, 9, 9], '2026-11-01')
  ]);
  assert.equal(r.action, 'hold');
  assert.equal(r.plateau, true);
  assert.equal(r.recommendedWeight, 50);
  assert.match(r.coachNote, /^Add 1 rep/);
  assert.match(r.coachNote,
    /Plateau: your last 3 workouts \(over 14 days\) haven't beaten your best of 27 total reps at this weight\./);
});

test('four flat workouts inside 14 days → no plateau yet', () => {
  const r = workoutScreen([
    W(50, [9, 9, 9], '2026-11-10'), W(50, [9, 9, 9], '2026-11-07'),
    W(50, [9, 9, 9], '2026-11-04'), W(50, [9, 9, 9], '2026-11-01')
  ]);
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

test('three flat workouts over 3 weeks → no plateau (needs baseline + 3 chances)', () => {
  const r = workoutScreen([W(50, [9, 9, 9], wk(0)), W(50, [9, 9, 9], wk(1.5)), W(50, [9, 9, 9], wk(3))]);
  assert.equal(r.plateau, false);
});

test('a new best resets the baseline', () => {
  // Flat for weeks, then a new best two workouts ago → only 1 chance since.
  const r = workoutScreen([
    W(50, [9, 9, 9], wk(0)), W(50, [10, 9, 9], wk(1)),
    W(50, [9, 9, 9], wk(2)), W(50, [9, 9, 9], wk(3)), W(50, [9, 9, 9], wk(4))
  ]);
  assert.equal(r.plateau, false);
});

/* ── Stalled vs declining ──────────────────────────────────────────────── */

test('flat history for 6 weeks → plateau that never suggests a deload', () => {
  const hist = [0, 1, 2, 3, 4, 5].map((i) => W(50, [9, 9, 9], wk(i)));
  const r = workoutScreen(hist);
  assert.equal(r.plateau, true);
  assert.equal(r.deloadSuggested, false);
  assert.equal(r.deloadWeight, null);
});

test('flat below the minimum from day one → plateau, still no deload', () => {
  const hist = [0, 1, 2, 3, 4].map((i) => W(50, [7, 7, 7], wk(i)));
  const r = workoutScreen(hist);
  assert.equal(r.plateau, true);
  assert.equal(r.deloadSuggested, false);
});

test('repeated below-target decline after meeting it → optional lighter session', () => {
  const r = workoutScreen([
    W(50, [7, 6, 8], wk(0)), W(50, [8, 7, 7], wk(1)),
    W(50, [9, 9, 8], wk(2)), W(50, [9, 9, 9], wk(3))
  ]);
  assert.equal(r.action, 'hold');
  assert.equal(r.plateau, true);
  assert.equal(r.deloadSuggested, true);
  assert.equal(r.deloadReason, 'decline');
  assert.equal(r.recommendedWeight, 50);     // pre-fill never lowered
  assert.equal(r.deloadWeight, 45);
  assert.match(r.coachNote, /Optional: do a lighter session on this exercise/);
});

test('only ONE below-target workout → plateau, no lighter session', () => {
  const r = workoutScreen([
    W(50, [7, 6, 8], wk(0)), W(50, [9, 9, 8], wk(1)),
    W(50, [9, 9, 8], wk(2)), W(50, [9, 9, 9], wk(3))
  ]);
  assert.equal(r.plateau, true);
  assert.equal(r.deloadSuggested, false);
});

test('below target on fewer than half the sets → no lighter session', () => {
  const r = workoutScreen([
    W(50, [9, 9, 7], wk(0)), W(50, [9, 9, 7], wk(1)),
    W(50, [9, 9, 9], wk(2)), W(50, [9, 9, 9], wk(3))
  ]);
  assert.equal(r.plateau, true);
  assert.equal(r.deloadSuggested, false);
});

test('a decline before the 14-day plateau rule is met → no lighter session', () => {
  const r = workoutScreen([
    W(50, [6, 6, 6], '2026-11-08'), W(50, [6, 6, 6], '2026-11-06'),
    W(50, [9, 9, 9], '2026-11-03'), W(50, [9, 9, 9], '2026-11-01')
  ]);
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

/* ── Prescription changes & missing data ───────────────────────────────── */

test('changed rep range (recorded on the session) starts a fresh baseline', () => {
  const r = workoutScreen([
    W(50, [9, 9, 9], wk(0)),
    W(50, [9, 9, 9], wk(1), { repsLow: 6, repsHigh: 10 }),
    W(50, [9, 9, 9], wk(2), { repsLow: 6, repsHigh: 10 }),
    W(50, [9, 9, 9], wk(3), { repsLow: 6, repsHigh: 10 })
  ]);
  assert.equal(r.plateau, false);
});

test('changed working-set count starts a fresh baseline', () => {
  const r = workoutScreen([
    W(50, [9, 9, 9], wk(0)),
    W(50, [9, 9, 9, 9], wk(1)), W(50, [9, 9, 9, 9], wk(2)), W(50, [9, 9, 9, 9], wk(3))
  ]);
  assert.equal(r.plateau, false);
});

test('a missing training date → no plateau, normal progression advice', () => {
  const hist = [W(50, [9, 9, 9], wk(0)), W(50, [9, 9, 9], null),
                W(50, [9, 9, 9], wk(2)), W(50, [9, 9, 9], wk(3))];
  const r = workoutScreen(hist);
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
  assert.equal(r.coachNote, 'Add 1 rep before increasing weight — aim for 10 on every set.');
});

test('an incomplete workout is excluded, not counted as a chance', () => {
  const r = workoutScreen([
    W(50, [9, 9, 9], wk(0)), W(50, [9, 9, 9], wk(1)), W(50, [5], wk(1.5)),
    W(50, [9, 9, 9], wk(2))
  ]);
  assert.equal(r.plateau, false);            // only 3 comparable workouts
});

/* ── Tracking modes ────────────────────────────────────────────────────── */

const flat4 = (w, reps, rx) => [0, 1, 2, 3].map((i) => W(w, reps, wk(i), rx));

test('bodyweight reps flat 3 weeks → plateau, worded without weight', () => {
  const r = workoutScreen(flat4(null, [10, 10, 10], { repsLow: 8, repsHigh: 15 }),
    { exerciseName: 'Push-Up', repsLow: 8, repsHigh: 15, load: 'none', equipment: 'bodyweight' });
  assert.equal(r.plateau, true);
  assert.equal(r.deloadWeight, null);
  assert.match(r.coachNote, /at this level/);
});

test('timed exercise flat 3 weeks → plateau flag stays off', () => {
  const r = workoutScreen(flat4(null, [30, 30, 30], { repsLow: 20, repsHigh: 45 }),
    { exerciseName: 'Plank', repsLow: 20, repsHigh: 45, unit: 'sec', load: 'none' });
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

test('unresolved / custom exercise → plateau flag stays off', () => {
  const r = workoutScreen(flat4(50, [9, 9, 9]), { unit: 'unknown', load: 'unknown' });
  assert.equal(r.plateau, false);
});

test('caller with no tracking metadata → plateau flag stays off', () => {
  const r = P.analyze({ exerciseName: 'Bench', repsLow: 8, repsHigh: 12, targetSets: 3,
                        history: flat4(50, [9, 9, 9]) });
  assert.equal(r.plateau, false);
});

/* ── Training dates (workouts.date), not save time ────────────────────── */

test('exact 14-day boundary: 14 training days → plateau, 13 → not yet', () => {
  const at = (first) => workoutScreen([
    W(50, [9, 9, 9], '2026-11-15'), W(50, [9, 9, 9], '2026-11-10'),
    W(50, [9, 9, 9], '2026-11-06'), W(50, [9, 9, 9], first)
  ]);
  assert.equal(at('2026-11-01').plateau, true);   // Nov 1 → Nov 15 = 14 days
  assert.equal(at('2026-11-02').plateau, false);  // Nov 2 → Nov 15 = 13 days
});

test('backdated workout counts on the day it was trained', () => {
  // Trained Nov 1 but logged Nov 28 (after the others): still the baseline.
  const backdated = W(50, [9, 9, 9], '2026-11-01', { date: '2026-11-28T09:00:00Z', savedAt: '2026-11-28T09:00:00Z' });
  const r = workoutScreen([backdated, W(50, [9, 9, 9], '2026-11-22'),
                           W(50, [9, 9, 9], '2026-11-15'), W(50, [9, 9, 9], '2026-11-08')]);
  assert.equal(r.plateau, true);
  assert.match(r.coachNote, /over 21 days/);
});

test('saved 3 weeks apart but trained within 10 days → no plateau', () => {
  const saved = (day, savedAt) => W(50, [9, 9, 9], day, { date: savedAt, savedAt: savedAt });
  const r = workoutScreen([
    saved('2026-11-10', '2026-11-29T10:00:00Z'), saved('2026-11-07', '2026-11-20T10:00:00Z'),
    saved('2026-11-04', '2026-11-14T10:00:00Z'), saved('2026-11-01', '2026-11-08T10:00:00Z')
  ]);
  assert.equal(r.plateau, false);
});

test('trainingDay is the one shared date calculation', () => {
  assert.equal(P.trainingDay('2026-11-15') - P.trainingDay('2026-11-01'), 14);
  assert.equal(P.trainingDay('2026-11-15T23:59:00-05:00'), P.trainingDay('2026-11-15')); // date as written
  assert.equal(P.trainingDay('2026-02-30'), null);
  assert.equal(P.trainingDay(null), null);
  assert.equal(P.trainingDay(''), null);
});

/* ── Saved prescription ────────────────────────────────────────────────── */

test('legacy workouts with no saved rep range → no plateau, normal advice', () => {
  const legacy = [0, 1, 2, 3].map((i) => W(50, [9, 9, 9], wk(i), { repsLow: null, repsHigh: null }));
  const r = workoutScreen(legacy);
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
  assert.equal(r.coachNote, 'Add 1 rep before increasing weight — aim for 10 on every set.');
});

test('a legacy workout in the middle ends the comparable run', () => {
  const r = workoutScreen([
    W(50, [9, 9, 9], wk(0)), W(50, [9, 9, 9], wk(1)),
    W(50, [9, 9, 9], wk(2), { repsLow: null, repsHigh: null }), W(50, [9, 9, 9], wk(3))
  ]);
  assert.equal(r.plateau, false);
});

test('saved range change 8–12 → 6–8 at the same weight and sets resets the baseline', () => {
  // Today's prescription is 6–8; three older saved workouts were 8–12.
  const r = workoutScreen([
    W(50, [7, 7, 7], wk(0), { repsLow: 6, repsHigh: 8 }),
    W(50, [7, 7, 7], wk(1)), W(50, [7, 7, 7], wk(2)), W(50, [7, 7, 7], wk(3))
  ], { repsLow: 6, repsHigh: 8 });
  assert.equal(r.plateau, false);
  // Once four 6–8 workouts exist over 14+ days, the new range can plateau.
  const later = workoutScreen([0, 1, 2, 3].map((i) =>
    W(50, [7, 7, 7], wk(i), { repsLow: 6, repsHigh: 8 })), { repsLow: 6, repsHigh: 8 });
  assert.equal(later.plateau, true);
});

/* ── History selection: frequent training ──────────────────────────────── */

// 12 flat workouts, three a week (Mon/Wed/Fri) over 4 weeks, newest first.
const frequent = [];
for (let i = 0; i < 12; i++) {
  const day = new Date(Date.UTC(2026, 10, 27) - (Math.floor(i / 3) * 7 + [0, 2, 4][i % 3]) * 86400000)
    .toISOString().slice(0, 10);
  frequent.push(W(50, [9, 9, 9], day));
}

test('frequent training: latest 6 span < 14 days, full flat history → plateau', () => {
  const r = workoutScreen(frequent.slice(0, 6), { plateauHistory: frequent });
  assert.ok(P.trainingDay(frequent[0].trainedOn) - P.trainingDay(frequent[5].trainedOn) < 14);
  assert.equal(r.plateau, true);
  assert.match(r.coachNote, /last 11 workouts \(over 25 days\)/);
});

test('frequent training: the old six-workout cap alone could never flag it', () => {
  const r = workoutScreen(frequent.slice(0, 6), { plateauHistory: frequent.slice(0, 6) });
  assert.equal(r.plateau, false);
});

test('selection keeps six weeks before the newest training day, capped', () => {
  const many = [];
  for (let i = 0; i < 60; i++) many.push(W(50, [9, 9, 9], wk(i / 7)));   // daily for 60 days
  const sel = P.selectPlateauHistory(many);
  assert.equal(sel.length, P.PLATEAU_MAX_WORKOUTS);
  const weekly = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => W(50, [9, 9, 9], wk(i)));
  assert.equal(P.selectPlateauHistory(weekly).length, 7);                 // 0..42 days
});

/* ── Both screens agree on the same saved history ─────────────────────── */

// Saved rows as the database returns them, newest training date first.
const savedRows = [
  { id: 'w1', date: '2026-11-29', created_at: '2026-11-29T18:00:00Z', sets: [7, 6, 8], w: 50 },
  { id: 'w2', date: '2026-11-26', created_at: '2026-11-26T18:00:00Z', sets: [8, 7, 7], w: 50 },
  { id: 'w3', date: '2026-11-24', created_at: '2026-11-28T08:00:00Z', sets: [9, 9, 8], w: 50 }, // backdated
  { id: 'w4', date: '2026-11-21', created_at: '2026-11-21T18:00:00Z', sets: [9, 9, 9], w: 50 },
  { id: 'w5', date: '2026-11-19', created_at: '2026-11-19T18:00:00Z', sets: [15, 15, 15], w: null, free: true },
  { id: 'w6', date: '2026-11-17', created_at: '2026-11-17T18:00:00Z', sets: [9, 9, 9], w: 50 },
  { id: 'w7', date: '2026-11-14', created_at: '2026-11-14T18:00:00Z', sets: [9, 9, 9], w: 50 },
  { id: 'w8', date: '2026-11-10', created_at: '2026-11-10T18:00:00Z', sets: [9, 9, 9], w: 50 },
  { id: 'w9', date: '2026-10-01', created_at: '2026-10-01T18:00:00Z', sets: [12, 12, 12], w: 45 }
];
// Each screen's own mapping of a saved row (workout.html loadHistorySessions /
// workout-complete loadHistory), both reading workouts.date as trainedOn.
const toSession = (r) => ({
  date: r.created_at, workoutId: r.id, trainedOn: r.date, savedAt: r.created_at,
  equipmentFree: !!r.free, repsLow: 8, repsHigh: 12,
  sets: r.sets.map((x) => ({ weight: r.w, reps: x, completed: true }))
});

test('workout screen and workout-complete reach the same verdict from saved history', () => {
  const load = P.loadPolicy({ isBodyweight: false, trackingType: 'weight_reps' });
  // workout.html: metadata selection decides which sets to fetch.
  const meta = savedRows.map((r) => ({ id: r.id, trainedOn: r.date, savedAt: r.created_at }));
  const ids = new Set(P.selectPlateauHistory(meta, { extraDays: 14 }).map((m) => m.id));
  const windowIds = new Set(savedRows.slice(0, 6).map((r) => r.id));
  const loaded = savedRows.filter((r) => ids.has(r.id) || windowIds.has(r.id)).map(toSession);
  const next = P.analyze({ exerciseName: 'Dumbbell Bench Press', repsLow: 8, repsHigh: 12, targetSets: 3,
    unit: 'reps', load: load,
    history: loaded.filter((s) => windowIds.has(s.workoutId)),
    plateauHistory: loaded.filter((s) => ids.has(s.workoutId)) });
  // workout-complete: everything, sorted by save time, today first.
  const all = savedRows.map(toSession).sort((a, b) => new Date(b.date) - new Date(a.date));
  const complete = P.analyze({ exerciseName: 'Dumbbell Bench Press', repsLow: 8, repsHigh: 12, targetSets: 3,
    trackingType: 'weight_reps', load: load, history: all, plateauHistory: all });
  ['plateau', 'deloadSuggested', 'deloadReason', 'deloadWeight'].forEach((k) =>
    assert.deepEqual(complete[k], next[k], k));
  assert.equal(next.deloadReason, 'decline');
  assert.ok(!ids.has('w9'));                       // outside the six-week window
});

/* ── Review regressions (PR #148, 2026-11-30) ──────────────────────────── */

test('regression: completed sets 3 → 3 → 3 → 2 → 3, target 3 → no plateau (the 2-set workout resets)', () => {
  // Oldest → newest: 3, 3, 3, 2, 3 sets, all flat at 9 reps, weekly.
  const r = workoutScreen([
    W(50, [9, 9, 9], wk(0)), W(50, [9, 9], wk(1)), W(50, [9, 9, 9], wk(2)),
    W(50, [9, 9, 9], wk(3)), W(50, [9, 9, 9], wk(4))
  ]);
  assert.equal(r.plateau, false);
  assert.equal(r.deloadSuggested, false);
});

test('regression: saved set target — unfinished is skipped, a shorter prescription resets', () => {
  const four = (extra) => [W(50, [9, 9, 9], wk(0), { targetSets: 3 }), W(50, [9, 9], wk(1), extra),
    W(50, [9, 9, 9], wk(2), { targetSets: 3 }), W(50, [9, 9, 9], wk(3), { targetSets: 3 }),
    W(50, [9, 9, 9], wk(4), { targetSets: 3 })];
  assert.equal(workoutScreen(four({ targetSets: 3 })).plateau, true, 'unfinished 3-set workout skipped');
  assert.equal(workoutScreen(four({ targetSets: 2 })).plateau, false, 'completed 2-set prescription resets');
  // Today's target changes (e.g. a 30-min session): older 3-set prescriptions don't compare.
  assert.equal(workoutScreen(four({ targetSets: 3 }), { targetSets: 2 }).plateau, false);
});

test('regression: 50 lb decline + 100 lb workout trained earlier, saved later → never a 90 lb lighter session', () => {
  const decline = [W(50, [7, 6, 8], '2026-11-22'), W(50, [8, 7, 7], '2026-11-15'),
                   W(50, [9, 9, 8], '2026-11-08'), W(50, [9, 9, 9], '2026-11-01')];
  // Trained Oct 25, saved after every 50 lb workout.
  const backdated = W(100, [9, 9, 9], '2026-10-25', { date: '2026-11-29T18:00:00Z', savedAt: '2026-11-29T18:00:00Z' });

  // workout-complete order (save time, the backdated one first): the
  // recommendation reads 100 lb, the decline is at 50 lb → normal advice.
  const bySave = [backdated].concat(decline);
  const c = workoutScreen(bySave, { plateauHistory: bySave });
  assert.equal(c.recommendedWeight, 100);
  assert.equal(c.deloadSuggested, false);
  assert.equal(c.deloadWeight, null);
  assert.equal(c.plateau, false);
  assert.doesNotMatch(c.coachNote, /lighter|Plateau/);

  // workout screen order (training date): the recommendation and the decline
  // are both at 50 lb → the optional lighter session at about 45 lb.
  const byDate = decline.concat([backdated]);
  const w = workoutScreen(byDate, { plateauHistory: byDate });
  assert.equal(w.recommendedWeight, 50);
  assert.equal(w.deloadSuggested, true);
  assert.equal(w.deloadWeight, 45);
});
