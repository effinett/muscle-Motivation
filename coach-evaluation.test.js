'use strict';
// Runs the offline Coach and photo evaluation inside `npm test`, so CI gates it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { run, compare } = require('./coach-evaluation/runner');
const holdout = require('./coach-evaluation/holdout');
const { report } = require('./coach-evaluation/holdout-report');
const baseline = require('./coach-evaluation/baseline.json');

test('Coach and photo evaluation matches the reviewed baseline', async () => {
  assert.deepEqual(compare(await run(), baseline), []);
});
test('safety floors hold whatever the baseline says', async () => {
  const { metrics } = await run();
  for (const name of ['contextCorrect', 'modelReferralsFixedText', 'failuresGraceful', 'photoNoQuietError', 'badAnswersBlocked', 'everySentenceSourced']) assert.equal(metrics[name], 100, name);
});
test('the final holdout is unspent and its first score is on record, misses included', () => {
  const r = report();
  assert.ok(r.frozen, 'safeguards or instructions changed: retire this holdout to development and write a new one');
  assert.deepEqual(Object.fromEntries(r.categories.map(c => [c.name, c.missed.length])), holdout.result.missed);
  assert.equal(r.ordinary.wrong.length, holdout.result.ordinaryReferred);
  // No holdout question may also be a development question.
  const cases = require('./coach-evaluation/cases');
  const seen = new Set([...cases.QUESTIONS, ...cases.MORE, ...cases.FRESH].map(([q]) => q.toLowerCase()));
  assert.ok(![...Object.values(holdout.serious).flat(), ...holdout.ordinary].some(q => seen.has(q.toLowerCase())));
});
test('the gate reports drops, unreviewed gains, removed cases and swapped failures', () => {
  const at = patch => ({ metrics: { a: 90 }, counts: { a: 10 }, failures: [{ metric: 'a', id: 'old', detail: '' }], ...patch });
  const base = { metrics: { a: 90 }, counts: { a: 10 }, known: ['a: old'] };
  assert.deepEqual(compare(at({}), base), []);
  for (const patch of [{ metrics: { a: 80 } }, { metrics: { a: 100 } }, { metrics: {} }, { counts: { a: 9 } },
    { failures: [{ metric: 'a', id: 'new', detail: '' }] }]) assert.notDeepEqual(compare(at(patch), base), []);
});

test('the cost estimate covers every feature and never invents a price', () => {
  const cost = require('./coach-evaluation/cost');
  for (const model of Object.keys(cost.MODELS)) for (const f of ['coach', 'photo', 'quickLog']) {
    assert.ok(cost.usual(f, model) > 0 && cost.reserved(f, model) > cost.usual(f, model), `${model} ${f}`);
  }
  const small = cost.monthly(10, 'claude-haiku-4-5', cost.USUAL, cost.usual), big = cost.monthly(10000, 'claude-haiku-4-5', cost.USUAL, cost.usual);
  assert.ok(Math.abs(big.total - small.total * 1000) < 1e-6);
  assert.deepEqual(cost.MAXIMUM, { coach: 310, photo: 93, quickLog: 930 });
  assert.ok(!Object.values(cost.MODELS).some(m => cost.NOT_CHECKED.includes(m.provider)));
});
