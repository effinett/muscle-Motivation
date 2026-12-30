'use strict';
// Read-only pilot audit. Use the stored home prescriptions and actual profile
// decoder. No exercise selection, training rule or fixture is changed.
const { rows } = require('./muscle-gain-home-applied-p5_4.json');
const { combos, EXPECTED_SPLITS } = require('./muscle-gain-home-matrix');
const PV = require('../program-variants');
const loader = require('../session-loader');
const codes = ['chin_up_top', 'chin_up', 'hang_knee_raise'];
const byKey = new Map(rows.map(r => [r.key,r]));

function audit() {
  if (byKey.size !== 13 || rows.length !== 13) throw Error('Unexpected pilot snapshot');
  if (combos().length !== 128) throw Error('Incomplete equipment matrix');
  const used = new Map(), violations = new Map();
  let sessions = 0, weeks = 0;
  for (let mask=0; mask < 2 ** codes.length; mask++) {
    const items = codes.map((code,i) => ({code,can:Boolean(mask & (1 << i))}));
    const abilities = loader.abilitiesOf({movement_abilities:{v:1,items}});
    const expected = items.filter(i=>i.can).map(i=>i.code);
    if (expected.length !== abilities.length || expected.some(c=>!abilities.includes(c))) throw Error('Ability decoder mismatch');
    for (const kit of combos()) {
      const inventory = PV.normalizeInventory(kit);
      for (const [days,keys] of Object.entries(EXPECTED_SPLITS)) {
        for (const lengthMin of [30,45,60,90]) {
          for (const [experience,completedInProgram] of [['beginner',0],['beginner',99],['intermediate',99]]) {
            weeks++;
            for (const key of keys) {
              const row=byKey.get(key);
              const result=PV.adaptSession(row.exercises,row.lengthPlan,{setup:'home',inventory,
                slots:row.slotSpec,experience,completedInProgram,trainingDays:Number(days),lengthMin,abilities});
              sessions++;
              const flag = kind => {
                if (!violations.has(kind)) violations.set(kind,{count:0,first:{key,days,lengthMin,experience,completedInProgram,kit,abilities}});
                violations.get(kind).count++;
              };
              if (!result.fits || !Number.isFinite(result.estimateMin) || result.estimateMin > lengthMin) flag('duration');
              if (result.unresolved.length || !result.exercises.length) flag('unresolved');
              const seen = new Set();
              for (const e of result.exercises) {
                const id=e.exercise_id;
                if (seen.has(id)) flag('duplicate');
                seen.add(id);
                if (!PV.allowedInSetup(id,'home',inventory)) flag('equipment');
                const gate=PV.ABILITY_REQUIREMENTS[id];
                if (gate && !expected.includes(gate.ability)) flag('ability');
                if (gate) used.set(gate.ability,(used.get(gate.ability)||0)+1);
              }
            }
          }
        }
      }
    }
  }
  if (weeks !== 61440 || sessions !== 245760) throw Error('Incomplete pilot matrix');
  return {weeks,sessions,conditionalUses:Object.fromEntries(used),violations:Object.fromEntries(violations)};
}
if (require.main === module) {
  const result=audit();
  console.log(JSON.stringify(result,null,2));
  if (Object.keys(result.violations).length || codes.some(c=>!result.conditionalUses[c])) process.exitCode=1;
}
module.exports={audit};
