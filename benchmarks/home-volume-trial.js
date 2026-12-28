'use strict';
// Counterfactual only. Rebuild optional slots on clones of the stored plans.
// Compare against the same detailed gym baseline used in the home matrix.
const assert = require('node:assert/strict');
const PV = require('../program-variants');
const W = require('../workout-duration');
const loader = require('../session-loader');
const { combos, EXPECTED_SPLITS, SESSION_EXCESS_SETS, WEEKLY_EXCESS_SETS } = require('./muscle-gain-home-matrix');
const { rows } = require('./muscle-gain-home-applied-p5_4.json');
const gym = require('./muscle-gain-home').gymDetailed();
const { EXERCISE_CATALOG } = require('./exercise-fixtures');
const meta = Object.fromEntries(EXERCISE_CATALOG.map(e => [e.id, {
  primary: e.primary_muscle, secondary: e.secondary_muscles || [],
  pattern: e.movement_pattern, difficulty: e.difficulty
}]));
const codes = ['chin_up_top','chin_up','hang_knee_raise'];
const home = new Map(rows.map(r => [r.key,r]));
function excess(v, g, group) {
  const peak = v.recovery.maxSessionDirect[group];
  const total = v.muscles[group].direct;
  return (peak > SESSION_EXCESS_SETS && peak > g.recovery.maxSessionDirect[group]) ||
    (total > WEEKLY_EXCESS_SETS && total > g.muscles[group].direct);
}
function trial() {
  const report = { weeks:0, flagged:0, remaining:0, newTriggers:0, deltas:{} };
  for (const days of [5,6]) {
    const keys = EXPECTED_SPLITS[days];
    const baseline = PV.evaluateWeek(keys.map(key => ({ key,
      exercises: W.build(gym[key].routine, gym[key].plan, 90).exercises })),meta);
    assert.equal(baseline.unknown.length,0);
    for (let mask=0;mask<8;mask++) {
      const items = codes.map((code,i) => ({code,can:Boolean(mask & (1<<i))}));
      const abilities = loader.abilitiesOf({movement_abilities:{v:1,items}});
      for (const kit of combos()) {
        const inventory = PV.normalizeInventory(kit);
        for (const [experience,completedInProgram] of [['beginner',0],['beginner',99],['intermediate',99]]) {
          function build(trimCore,trimChest) {
            const sessions = keys.map(key => {
              let row = home.get(key);
              const core = trimCore && key === 'legs_a';
              const chest = trimChest && key === 'push_b';
              if (core || chest) {
                row = structuredClone(row);
                const plan = row.lengthPlan.experiencePlans?.[experience]?.plan || row.lengthPlan;
                const slot = plan.add.find(a => a.exercise?.name === (core ? 'Hanging Knee Raise' : 'Close-Grip Push-Up'));
                assert.ok(slot);
                if (core && days === 5) {
                  slot.exercise.sets = 2;
                  slot.exercise.beginner_option.sets = 2;
                } else plan.add = plan.add.filter(a => a !== slot);
              }
              const r = PV.adaptSession(row.exercises,row.lengthPlan,{setup:'home',inventory,
                slots:row.slotSpec,experience,completedInProgram,trainingDays:days,lengthMin:90,abilities});
              assert.ok(r.fits && r.estimateMin <= 90 && !r.unresolved.length && r.exercises.length);
              assert.equal(new Set(r.exercises.map(e=>e.exercise_id)).size,r.exercises.length);
              for (const e of r.exercises) {
                const gate = PV.ABILITY_REQUIREMENTS[e.exercise_id];
                assert.ok(!gate || abilities.includes(gate.ability));
              }
              return {key,exercises:r.exercises,fits:r.fits};
            });
            assert.deepEqual(PV.hardChecks({setup:'home',inventory,sessions,
              scheduleKeys:sessions.map(s=>s.key),expectedKeys:keys}),[]);
            const result = PV.evaluateWeek(sessions,meta);
            assert.equal(result.unknown.length,0);
            return result;
          }
          report.weeks++;
          const before = build(false,false);
          if (!PV.GROUPS.some(g=>excess(before,baseline,g))) continue;
          report.flagged++;
          const after = build(excess(before,baseline,'Core'),excess(before,baseline,'Chest'));
          if (PV.GROUPS.some(g=>excess(after,baseline,g))) report.remaining++;
          const signature = t=>[t.kind,t.group,t.pattern,t.measure].join('/');
          const old = new Set(PV.reviewTriggers(before,baseline).map(signature));
          if (PV.reviewTriggers(after,baseline).some(t=>!old.has(signature(t)))) report.newTriggers++;
          const delta = [days,experience,completedInProgram];
          for (const g of PV.GROUPS) for (const k of ['direct','indirect']) {
            const a=before.muscles[g][k], b=after.muscles[g][k];
            if (a!==b) delta.push(g+' '+k+' '+a+' to '+b);
          }
          const label=delta.join(', ');
          report.deltas[label]=(report.deltas[label]||0)+1;
        }
      }
    }
  }
  assert.equal(report.weeks,6144);
  assert.equal(report.flagged,3840);
  assert.equal(report.remaining,0);
  assert.equal(report.newTriggers,0);
  assert.deepEqual(report.deltas,{
    '5, beginner, 99, Core direct 21 to 20':1024,
    '5, intermediate, 99, Core direct 21 to 20':896,
    '6, beginner, 99, Core direct 24 to 21':512,
    '6, intermediate, 99, Core direct 24 to 21':896,
    '6, beginner, 99, Chest direct 23 to 20, Triceps indirect 24 to 21, Core direct 24 to 21':512
  });
  return report;
}
if (require.main === module) console.log(JSON.stringify(trial(),null,2));
