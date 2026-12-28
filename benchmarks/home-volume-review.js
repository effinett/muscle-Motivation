'use strict';
// Offline comparison only. Change copies of the flagged weeks. Never write a
// prescription, edit a fixture or feed these results back into selection.
const assert = require('node:assert/strict');
const PV = require('../program-variants');
const matrix = require('./muscle-gain-home-matrix');
const { rows } = require('./muscle-gain-home-applied-p5_4.json');
const { EXERCISE_CATALOG } = require('./exercise-fixtures');
const meta = Object.fromEntries(EXERCISE_CATALOG.map(e => [e.id, {
  primary: e.primary_muscle, secondary: e.secondary_muscles || [],
  pattern: e.movement_pattern, difficulty: e.difficulty
}]));

function compare() {
  const full = matrix.run({});
  assert.equal(full.failures.length, 0);
  const cases = full.triggers.filter(w => w.triggers.some(t => t.kind === 'excess'));
  const report = { weeks: cases.length, coreOnly: 0, coreAndChest: 0 };
  for (const w of cases) {
    const chest = w.triggers.some(t => t.kind === 'excess' && t.group === 'Chest');
    const inventory = PV.normalizeInventory(w.items.split('+'));
    const keys = matrix.EXPECTED_SPLITS[w.days];
    function build(trial) {
      const sessions = keys.map(key => {
        const row = structuredClone(rows.find(r => r.key === key));
        const plan = row.lengthPlan.experiencePlans?.[w.exp]?.plan || row.lengthPlan;
        if (trial) {
          plan.add = plan.add.filter(a =>
            !(key === 'legs_a' && a.exercise?.name === 'Hanging Knee Raise') &&
            !(chest && key === 'push_b' && a.exercise?.name === 'Close-Grip Push-Up'));
        }
        const result = PV.adaptSession(row.exercises, row.lengthPlan, {
          setup: 'home', inventory, slots: row.slotSpec, experience: w.exp,
          completedInProgram: 99, trainingDays: w.days, lengthMin: w.len, abilities: []
        });
        assert.ok(result.fits && result.estimateMin <= w.len);
        assert.equal(result.unresolved.length, 0);
        return { key, exercises: result.exercises, fits: result.fits };
      });
      assert.deepEqual(PV.hardChecks({ setup: 'home', inventory, sessions,
        scheduleKeys: sessions.map(s => s.key), expectedKeys: keys }), []);
      const week = PV.evaluateWeek(sessions, meta);
      assert.equal(week.unknown.length, 0);
      return week;
    }
    const before = build(false), after = build(true);
    for (const g of PV.GROUPS) {
      const direct = g === 'Core' || (chest && g === 'Chest') ? 3 : 0;
      const indirect = chest && g === 'Triceps' ? 3 : 0;
      assert.equal(before.muscles[g].direct - after.muscles[g].direct, direct, g);
      assert.equal(before.muscles[g].indirect - after.muscles[g].indirect, indirect, g);
    }
    if (chest) report.coreAndChest++;
    else report.coreOnly++;
  }
  assert.deepEqual(report, { weeks: 480, coreOnly: 416, coreAndChest: 64 });
  return report;
}
if (require.main === module) console.log(JSON.stringify(compare()));
module.exports = { compare };
