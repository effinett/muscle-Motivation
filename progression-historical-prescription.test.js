'use strict';
// Progression.analyze judges the LAST session against the set count THAT session
// prescribed (its saved workout_exercises.target_sets), not today's. A
// workout-length choice (4.3.9G) can prescribe 2 sets one day and 4 the next;
// a finished 2-set day is finished. Legacy rows with no saved target keep the
// previous, cautious rule (today's target is the bar).
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./progression.js');

function sess(weight, reps, opts) {
  opts = opts || {};
  return Object.assign({
    sets: reps.map((r, i) => ({ weight, reps: r, completed: opts.done ? opts.done[i] !== false : true }))
  }, opts.targetSets !== undefined ? { targetSets: opts.targetSets } : {});
}
const base = (extra) => Object.assign({ exerciseName: 'Dumbbell Bench Press', repsLow: 8, repsHigh: 12 }, extra);

test('the owner example: 2 prescribed, both at the top → a 4-set day increases', () => {
  const r = P.analyze(base({ targetSets: 4, history: [sess(50, [12, 12], { targetSets: 2 })] }));
  assert.equal(r.action, 'increase');
  assert.equal(r.recommendedWeight, 55);
  assert.equal(r.recommendedSets, 4, 'today keeps its own prescription');
  assert.equal(r.recommendedReps, 8);
});

test('shorter → longer with the same evaluation as an equal-length day', () => {
  const equal = P.analyze(base({ targetSets: 2, history: [sess(50, [12, 12], { targetSets: 2 })] }));
  for (const today of [3, 4]) {
    const r = P.analyze(base({ targetSets: today, history: [sess(50, [12, 12], { targetSets: 2 })] }));
    assert.equal(r.action, equal.action);
    assert.equal(r.recommendedWeight, equal.recommendedWeight);
    assert.equal(r.recommendedReps, equal.recommendedReps);
    assert.equal(r.recommendedSets, today);
  }
});

test('shorter → longer mid-range: hold the load and add a rep (strategy unchanged)', () => {
  const r = P.analyze(base({ targetSets: 4, history: [sess(50, [10, 10], { targetSets: 2 })] }));
  assert.equal(r.action, P.analyze(base({ targetSets: 2, history: [sess(50, [10, 10], { targetSets: 2 })] })).action);
  assert.equal(r.recommendedWeight, 50);
  assert.equal(r.recommendedSets, 4);
});

test('longer → shorter: a finished 4-set day progresses on a 2-set day', () => {
  const r = P.analyze(base({ targetSets: 2, history: [sess(50, [12, 12, 12, 12], { targetSets: 4 })] }));
  assert.equal(r.action, 'increase');
  assert.equal(r.recommendedSets, 2);
});

test('longer → shorter partial: 3 of 4 prescribed is unfinished, even though today asks for 3', () => {
  const r = P.analyze(base({ targetSets: 3, history: [sess(50, [12, 12, 12], { targetSets: 4 })] }));
  assert.equal(r.action, 'incomplete');
  assert.equal(r.recommendedWeight, 50);
  assert.equal(r.recommendedSets, 3, 'the target is today\'s, never the shortfall');
});

test('partial completion at its own prescription holds the weight', () => {
  const r = P.analyze(base({ targetSets: 4, history: [sess(50, [12], { targetSets: 2 })] }));
  assert.equal(r.action, 'incomplete');
  assert.equal(r.recommendedWeight, 50);
  assert.equal(r.recommendedSets, 4);
});

test('a missed (unticked) set counts as missed', () => {
  const r = P.analyze(base({ targetSets: 4, history: [sess(50, [12, 12], { targetSets: 2, done: [true, false] })] }));
  assert.equal(r.action, 'incomplete');
});

test('missed reps at the full prescription: existing reps rule, no increase', () => {
  const r = P.analyze(base({ targetSets: 4, history: [sess(50, [12, 9], { targetSets: 2 })] }));
  assert.notEqual(r.action, 'increase');
  assert.notEqual(r.action, 'incomplete');
  assert.equal(r.recommendedWeight, 50);
});

test('legacy row with no saved target: today\'s target is still the bar (no inferred completeness)', () => {
  for (const legacy of [undefined, null, 0, 'x']) {
    const h = sess(50, [12, 12], { targetSets: legacy });
    const r = P.analyze(base({ targetSets: 4, history: [h] }));
    assert.equal(r.action, 'incomplete', 'legacy ' + legacy);
    assert.equal(r.recommendedWeight, 50);
  }
});

test('exercise-specific: only the newest session of THIS exercise\'s history is judged', () => {
  // Newest is a finished 2-set day; an older unfinished 4-set day is not read.
  const r = P.analyze(base({ targetSets: 4, history: [
    sess(50, [12, 12], { targetSets: 2 }),
    sess(50, [12], { targetSets: 4 })
  ] }));
  assert.equal(r.action, 'increase');
});

test('recovery: a declining run still suggests a deload under mixed lengths', () => {
  // Newest first. The engine's decline rule reads its own saved targets; this
  // fix never turns a decline into an increase.
  const hist = [
    sess(50, [8, 8], { targetSets: 2 }),
    sess(50, [10, 10], { targetSets: 2 }),
    sess(50, [11, 11], { targetSets: 2 })
  ];
  const r = P.analyze(base({ targetSets: 4, history: hist }));
  assert.notEqual(r.action, 'increase');
  assert.equal(r.recommendedWeight, 50);
});
