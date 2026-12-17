/* Exhaustive 4–6 day independently chosen lengths, without a calendar-week
 * assumption. Each distinct session is adapted once per inventory/experience/
 * ramp/length; sums are equivalent to evaluateWeek's additive set totals.
 * Run: node benchmarks/muscle-gain-mixed-week-high.js
 */
'use strict';
const H = require('./muscle-gain-home');
const M = require('./muscle-gain-home-matrix');
const PV = require('../program-variants');
const { META } = require('./muscle-gain-programming-review');
function run() {
  const home = H.generate(), lengths = [30, 45, 60, 90], output = {};
  for (const days of [4, 5, 6]) {
    const result = output[days] = { weeks: 0, overLength: 0, unknown: 0, existingZero: {}, newZero: {} };
    for (const inventory of M.combos()) for (const experience of ['beginner', 'intermediate']) for (const done of [0, 99]) {
      const sessions = M.EXPECTED_SPLITS[days].map((key) => lengths.map((lengthMin) => {
        const h = home[key], old = Object.assign({}, h.plan); delete old.sessionPlans;
        if (old.experiencePlans && old.experiencePlans.beginner) {
          const beginner = old.experiencePlans.beginner, beginnerPlan = Object.assign({}, beginner.plan);
          delete beginnerPlan.sessionPlans;
          old.experiencePlans = Object.assign({}, old.experiencePlans,
            { beginner: Object.assign({}, beginner, { plan: beginnerPlan }) });
        }
        const context = { setup: 'home', inventory, slots: h.slots, experience, completedInProgram: done, trainingDays: days, lengthMin };
        const before = PV.adaptSession(h.routine, old, context), after = PV.adaptSession(h.routine, h.plan, context);
        const be = PV.evaluateWeek([before], META), ae = PV.evaluateWeek([after], META);
        return { fits: after.fits, unknown: ae.unknown.length,
          before: PV.GROUPS.map((g) => be.muscles[g].effective), after: PV.GROUPS.map((g) => ae.muscles[g].effective) };
      }));
      const zero = () => PV.GROUPS.map(() => 0);
      function visit(i, before, after, over, unknown) {
        if (i === days) {
          result.weeks++; result.overLength += over; result.unknown += unknown;
          PV.GROUPS.forEach((g, j) => {
            if (after[j] !== 0) return;
            const bucket = before[j] === 0 ? result.existingZero : result.newZero;
            bucket[g] = (bucket[g] || 0) + 1;
          });
          return;
        }
        sessions[i].forEach((s) => visit(i + 1, before.map((n, j) => n + s.before[j]),
          after.map((n, j) => n + s.after[j]), over + (s.fits ? 0 : 1), unknown + s.unknown));
      }
      visit(0, zero(), zero(), 0, 0);
    }
  }
  return output;
}
if (require.main === module) {
  const result = run(); console.log(JSON.stringify(result, null, 2));
  if (Object.values(result).some((r) => r.overLength || r.unknown || Object.keys(r.newZero).length)) process.exitCode = 1;
}
module.exports = { run };
