'use strict';
/* What the owner read on a physical iPhone on 2026-12-30, on the isolated QA site (commit 98125bf): the ESTIMATES
 * the pre-workout sheet showed. They are displayed estimates, not workouts that were timed.
 * Built here independently, the way the sheet builds them, so a change to any workout or timing rule shows up as a
 * difference from what was seen on the phone. If a change is intended, record new phone readings; never edit these. */
const test = require('node:test');
const assert = require('node:assert');
const W = require('./workout-duration.js');
const { PROGRAMS } = require('./benchmarks/program-sessions.js');
const { PLANS } = require('./benchmarks/program-length-plans.js');
const GYM = require('./benchmarks/gym-length-versions.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
const catalog = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));

// Only what was written down: null = not recorded for that workout.
const SEEN = [
  ['muscle_gain', 'full_a', { min: [29, 44, 59, 88] }],
  ['fat_loss_blueprint', 'full_a', { min: [26, 44, 60, 90], hasWalk: [false, false, true, true] }],
  ['glute_builder', 'glute_a', { min: [28, 45, 59, 87], exercises: [3, 5, 7, 10], sets: [9, 15, 20, 33], hipThrust: [null, null, 4, 5] }],
  ['home_strength', 'full_a', { min: [29, 42, 57, 90], exercises: [5, 6, 8, 8], sets: [11, 17, 24, 26], walk: [0, 0, 0, 25] }],
  ['bodyweight_foundations', 'full_a', { min: [29, 42, 59, 86], exercises: [5, 5, 5, 7], sets: [10, 15, 16, 22], walk: [0, 0, 13, 25] }],
  ['advanced_muscle', 'upper_a', { min: [29, 44, 59, 90], exercises: [4, 6, 6, 9], sets: [10, 16, 22, 31], walk: [0, 0, 0, 11] }],
  ['advanced_fat_loss', 'lower', { min: [26, 44, 60, 87], exercises: [3, 5, 5, 7], sets: [8, 16, 16, 23], walk: [0, 0, 13, 25] }],
];

for (const [slug, key, seen] of SEEN) {
  test('iPhone 2026-12-30: ' + slug + ' ' + key + ' builds exactly what the phone showed', () => {
    const plan = GYM.VERSIONS[slug] ? GYM.planFor(slug, key) : PLANS[slug][key];
    [30, 45, 60, 90].forEach((length, i) => {
      const r = W.build(PROGRAMS[slug].sessions[key].exercises, plan, length, { strict: true, catalog: (id) => catalog.get(id) });
      const main = r.exercises.filter((e) => !e.optional), at = slug + ' at ' + length;
      const is = (what, value) => { if (seen[what] && seen[what][i] !== null) assert.strictEqual(value, seen[what][i], at + ': ' + what); };
      is('min', r.estimateMin); is('exercises', main.length); is('sets', main.reduce((n, e) => n + e.sets, 0));
      is('walk', r.optionalMin); is('hasWalk', r.optionalMin > 0);
      is('hipThrust', (main.find((e) => e.name === 'Hip Thrust') || {}).sets);
      assert.ok(r.estimateMin <= length, at + ' stays inside the chosen length');
    });
  });
}
