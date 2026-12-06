/* swap-confirmation.test.js — truthful Swap confirmation (roadmap §10.16c, QA-02 wording).
 *
 * After a live-workout swap the message used to say "weights reset" even when
 * the replacement then picked up its own last weights. It now says what
 * happened: the replacement's own history was used, or it has none yet and
 * starts fresh. Weights never transfer between exercises: the old exercise's
 * history and any programmed weight or reps are cleared before the
 * replacement's own history is loaded by its identity.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HTML = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');

function extract(name) {
  let start = HTML.indexOf('  function ' + name + '(');
  if (start < 0) start = HTML.indexOf('  async function ' + name + '(');
  assert.ok(start >= 0, name + ' not found in workout.html');
  let i = HTML.indexOf('{', start), depth = 0;
  for (; i < HTML.length; i++) {
    if (HTML[i] === '{') depth++;
    else if (HTML[i] === '}' && --depth === 0) break;
  }
  return HTML.slice(start, i + 1);
}

const ctx = {};
vm.createContext(ctx);
vm.runInContext(extract('hasOwnHistory') + '\n' + extract('swapConfirmationText'), ctx);
const text = (n, h, w) => vm.runInContext('swapConfirmationText(' + JSON.stringify(n) + ',' + h + ',' + JSON.stringify(w) + ')', ctx);
const own = (ex) => vm.runInContext('hasOwnHistory(' + JSON.stringify(ex) + ')', ctx);

test('own history with a weight: says its own last weights are used', () => {
  const t = text('Dumbbell Press', true, 60);
  assert.strictEqual(t, 'Swapped to Dumbbell Press — sets kept, using your last Dumbbell Press weights.');
  assert.doesNotMatch(t, /reset/i);
});

test('own history without a weight (bodyweight): says its own history is used', () => {
  const t = text('Push-Up', true, null);
  assert.strictEqual(t, 'Swapped to Push-Up — sets kept, using your Push-Up history.');
  assert.doesNotMatch(t, /weights/i);
});

test('no history: says it starts fresh, never claims old weights', () => {
  const t = text('Floor Dumbbell Pullover', false, null);
  assert.strictEqual(t, 'Swapped to Floor Dumbbell Pullover — sets kept. No history for it yet, so it starts fresh.');
  assert.doesNotMatch(t, /your last|using your/i);
});

test('own history is judged only by the replacement\'s loaded history', () => {
  assert.strictEqual(own({ history: [], last_perf: null }), false);
  assert.strictEqual(own({ history: [{ sets: [] }], last_perf: null }), true);
  assert.strictEqual(own({ history: [], last_perf: { weight: 50 } }), true);
  assert.strictEqual(own(null), false);
});

test('the swap clears the old identity (history and programmed values) before loading the new one', () => {
  const apply = extract('applySwap');
  const clearAt = apply.indexOf('ex.last_perf = null; ex.last_weight = null; ex.last_reps = null; ex.history = [];');
  const progAt = apply.indexOf('ex.programmed_weight = null; ex.programmed_reps = null;');
  const loadAt = apply.indexOf('await Promise.all([loadLastPerf(ex), loadExerciseHistory(ex)]);');
  const seedAt = apply.indexOf('var rec = recForExercise(ex);');
  assert.ok(clearAt > 0 && progAt > clearAt && loadAt > progAt && seedAt > loadAt,
    'clear old history → clear programmed values → load the new identity → seed');
  // The message comes from the helper, after the seed is known; the old text is gone.
  assert.match(apply, /showToast\(swapConfirmationText\(name, hasOwnHistory\(ex\), seed\)\);/);
  assert.doesNotMatch(HTML, /weights reset/);
});

test('a programmed weight from the exercise as written can no longer seed the replacement', () => {
  // Progression would turn a programmed weight into a starting weight for an
  // exercise with no history; the swap now clears it first.
  const P = require('./progression.js');
  const base = { exerciseName: 'Dumbbell Press', repsLow: 8, repsHigh: 12, targetSets: 3, history: [] };
  assert.strictEqual(P.analyze(Object.assign({}, base, { programmedWeight: 185 })).recommendedWeight, 185,
    'this is why the swap must clear it');
  assert.strictEqual(P.analyze(Object.assign({}, base, { programmedWeight: null })).recommendedWeight, null);
});
