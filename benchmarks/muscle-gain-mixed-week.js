/* Exhaustive mixed-length validation for the 2- and 3-day home short plans.
 * Compares each scenario to the same revision 4 plan without short overrides.
 * No network or production data. Run: node benchmarks/muscle-gain-mixed-week.js
 */
'use strict';
const H = require('./muscle-gain-home');
const M = require('./muscle-gain-home-matrix');
const PV = require('../program-variants');
const { EXERCISE_CATALOG } = require('./exercise-fixtures');
const META = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id, {
  primary: e.primary_muscle, secondary: e.secondary_muscles || [],
  pattern: e.movement_pattern, difficulty: e.difficulty
}]));

function run() {
  const home = H.generate(), lengths = [30, 45, 60, 90];
  const result = { weeks: 0, noHamstrings: 0, overLength: 0, unknown: 0, newZero: {}, existingZero: {} };
  for (const days of [2, 3]) {
    const keys = days === 2 ? ['full_a', 'full_b'] : ['full_a', 'full_b', 'full_c'];
    const schedules = [];
    for (const a of lengths) for (const b of lengths) for (const c of days === 3 ? lengths : [null]) schedules.push([a, b, c]);
    for (const ramp of [false, true]) for (const experience of ['beginner', 'intermediate']) {
      for (const inventory of M.combos()) for (const chosen of schedules) {
        const build = (before) => keys.map((key, i) => {
          const h = home[key], plan = Object.assign({}, h.plan);
          if (before) {
            delete plan.sessionPlans;
            // The beginner whole-session variant has its own authored plans;
            // remove those too for the same baseline comparison.
            if (plan.experiencePlans && plan.experiencePlans.beginner) {
              const beginner = plan.experiencePlans.beginner;
              const beginnerPlan = Object.assign({}, beginner.plan);
              delete beginnerPlan.sessionPlans;
              plan.experiencePlans = Object.assign({}, plan.experiencePlans,
                { beginner: Object.assign({}, beginner, { plan: beginnerPlan }) });
            }
          }
          return Object.assign({ key }, PV.adaptSession(h.routine, plan, {
            setup: 'home', inventory, slots: h.slots, experience, trainingDays: days,
            lengthMin: chosen[i], completedInProgram: ramp ? 0 : 99
          }));
        });
        const previous = build(true), current = build(false);
        const before = PV.evaluateWeek(previous, META), after = PV.evaluateWeek(current, META);
        result.weeks++;
        if (after.muscles.Hamstrings.effective <= 0) result.noHamstrings++;
        result.overLength += current.filter((s) => !s.fits).length;
        result.unknown += after.unknown.length;
        PV.GROUPS.forEach((g) => {
          if (after.muscles[g].effective !== 0) return;
          const bucket = before.muscles[g].effective === 0 ? result.existingZero : result.newZero;
          bucket[g] = (bucket[g] || 0) + 1;
        });
      }
    }
  }
  return result;
}

if (require.main === module) {
  const result = run();
  console.log(JSON.stringify(result, null, 2));
  if (result.noHamstrings || result.overLength || result.unknown || Object.keys(result.newZero).length) process.exitCode = 1;
}
module.exports = { run };
