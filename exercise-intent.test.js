'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createExerciseIndex } = require('./exercise-core');
const { EXERCISE_CATALOG: catalog } = require('./benchmarks/exercise-fixtures');
const { runDiscovery } = require('./exercise-filters');
const groups = require('./muscle-groups');
const index = createExerciseIndex(catalog);
const cases = [
  ['benchpres', 'Bench Press'], ['bench prses', 'Bench Press'], ['bench presss', 'Bench Press'],
  ['db incline', 'Incline Dumbbell Press'], ['inclne db press', 'Incline Dumbbell Press'],
  ['lat pull downs', 'Lat Pulldown'], ['lat pulldwon', 'Lat Pulldown'],
  ['skull crushers', 'Skull Crusher'], ['rdl', 'Romanian Deadlift'],
  ['bulgarian squats', 'Bulgarian Split Squat'], ['chest machine', 'Machine Chest Press'],
  ['side raises', 'Lateral Raise'], ['shoulder press sitting', 'Machine Shoulder Press'],
  ['incline chest', 'Incline Bench Press'], ['barbel row', 'Barbell Row'],
  ['leg extention', 'Leg Extension'], ['dumbell bench press', 'Dumbbell Press'],
  ['incline db curl', 'Incline Dumbbell Curl'], ['curls db', 'Bicep Curl'],
  ['deadlfit', 'Conventional Deadlift'], ['military press', 'Overhead Press'],
  ['bent over bb row', 'Barbell Row'], ['bb squat', 'Barbell Back Squat'],
  ['ohp', 'Overhead Press'], ['rear delt fly', 'Rear Delt Fly']
];
for (const [query, expected] of cases) test('Picker ranks ' + query, () => {
  const hit = runDiscovery({ index, query }).rows[0];
  assert.equal(hit?.name, expected);
  assert.equal(hit.id, catalog.find(e => e.name === expected).id);
});
test('next most relevant results and stable canonical matches', () => {
  const names = q => index.search(q).results.map(r => r.name);
  assert.deepEqual(names('incline chest').slice(0, 3), ['Incline Bench Press', 'Incline Dumbbell Press', 'Incline Push-Up']);
  assert.deepEqual(names('shoulder press sitting').slice(0, 2), ['Machine Shoulder Press', 'Dumbbell Shoulder Press']);
  for (const ex of catalog) assert.equal(names(ex.name)[0], ex.name);
});
test('typos never auto-resolve or bypass equipment constraints', () => {
  assert.equal(index.search('benchpres').resolution.canonicalExerciseId, null);
  assert.equal(index.search('benchpres').results[0].matchType, 'spelling');
  assert.equal(runDiscovery({ index, query: 'benchpres', candidateFilter: () => false }).rows.length, 0);
  assert.equal(runDiscovery({ index, query: 'benchpres', equipmentFree: true }).rows.some(e => e.name === 'Bench Press'), false);
  assert.equal(index.search('zzzzz').results.length, 0);
});
test('preferences break ties and cannot override specific intent', () => {
  const preference = e => e.name === 'Barbell Curl' ? 7 : 0;
  const found = query => runDiscovery({ index, query, preference }).rows;
  assert.equal(found('curls')[0].name, 'Barbell Curl');
  assert.equal(found('db curls')[0].name, 'Bicep Curl');
  assert.equal(found('cable curl')[0].name, 'Cable Curl');
});
test('suggestions only for unassigned, active, specific customs', () => {
  const suggest = (name, more) => groups.suggestMuscles(Object.freeze({id:'x', name, ...more}), index);
  assert.equal(suggest('RDL').patch.primary_muscle, 'Hamstrings');
  assert.equal(suggest('benchpres').patch.primary_muscle, 'Chest');
  assert.equal(suggest('incline chest'), null);
  assert.equal(suggest('row'), null);
  assert.equal(suggest('RDL', {archived_at:'2026-01-01'}), null);
  assert.equal(suggest('RDL', {muscle_kind:'other'}), null);
  assert.equal(suggest('RDL', {id:null}), null);
});
test('spacing, plurals and two misspelled words', () => {
  for (const [query, expected] of Object.entries({
    'pull ups':'Pull-Up', 'push ups':'Push-Up', 'chin ups':'Chin-Up',
    'romanian dead lift':'Romanian Deadlift', 'cable tricep pushdown':'Tricep Pushdown',
    'shoulder dumbell pres':'Dumbbell Shoulder Press', 'lat raises':'Lateral Raise'
  })) assert.equal(index.search(query).results[0]?.name, expected, query);
});

test('confirming a suggestion re-counts linked history once and leaves workout rows intact', () => {
  const stats = require('./training-stats');
  const custom = {id:'custom', name:'RDL'};
  const workouts = [{id:'w', date:'2026-03-10', completed:true, workout_exercises:[
    {user_exercise_id:'custom', exercise_name:'Old name', workout_sets:[
      {completed:true, reps:8}, {completed:true, reps:8, is_warmup:true}, {completed:false, reps:10}
    ]}
  ]}];
  const snapshot = structuredClone(workouts);
  const history = () => stats.prepare({catalog, workouts, customs:[custom]});
  const date = '2026-03-11';
  assert.equal(stats.unmapped(history(), 0, date)[0].sets, 1);
  Object.assign(custom, groups.suggestMuscles(custom, index).patch);
  assert.equal(stats.unmapped(history(), 0, date).length, 0);
  assert.equal(stats.analyze(history(), 'hamstrings', 90, date).direct, 1);
  assert.equal(stats.analyze(history(), 'glutes', 90, date).assisting, 1);
  assert.deepEqual(workouts, snapshot);
});

test('broad gym wording surfaces plausible alternatives without creating an identity', () => {
  for (const [query, expected] of [
    ['side deltoid raise', 'Lateral Raise'], ['calf extensions', 'Standing Calf Raise'],
    ['MTS rows', 'Machine Row'], ['ab machine 42', 'Crunches'], ['bench', 'Bench Press']
  ]) {
    const result = index.search(query);
    assert.equal(result.results[0].name, expected, query);
    assert.equal(result.resolution.canonicalExerciseId, null, query);
  }
});
