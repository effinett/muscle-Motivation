/* Muscle Gain full-gym baseline lock (roadmap 4.3.9H, phase 1).
 * Fails if what the app builds for Muscle Gain at any day count × length
 * changes. The adaptive pilot must leave gym programming exactly as it is
 * (R4, R11). Regenerating the lock needs an owner-approved Muscle Gain change. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const B = require('./benchmarks/muscle-gain-baseline.js');

const locked = JSON.parse(fs.readFileSync(B.FILE, 'utf8'));

test('the locked baseline covers all 20 day-count × length cells', () => {
  assert.strictEqual(Object.keys(locked.cells).length, 20);
  for (const d of B.DAYS) for (const l of B.LENGTHS) assert.ok(locked.cells[d + 'x' + l], d + 'x' + l);
});

test('gym output is byte-identical to the locked baseline', () => {
  assert.deepStrictEqual(B.compute(), locked);
});

test('the lock holds complete prescriptions, not only ids and sets', () => {
  const ex = locked.cells['4x60'].sessions[0].exercises[0];
  for (const f of ['name', 'exercise_id', 'sets', 'reps_low', 'reps_high', 'rest_sec']) assert.ok(f in ex, f);
  const changed = B.compute();
  changed.cells['4x60'].sessions[0].exercises[0].reps_high += 1;
  assert.notDeepStrictEqual(changed, locked, 'a rep-range change must fail the lock');
});

test('every locked cell fits its target length', () => {
  for (const [k, c] of Object.entries(locked.cells)) {
    for (const s of c.sessions) assert.strictEqual(s.fits, true, k + ' ' + s.key);
  }
});

test('each day count has its own split (R3)', () => {
  const byDays = {};
  for (const c of Object.values(locked.cells)) byDays[c.days] = c.keys.join(',');
  const splits = Object.values(byDays);
  assert.strictEqual(new Set(splits).size, splits.length, 'two day counts share one rotation');
});

test('the 13 scheduled workouts are exactly the sessions the baseline uses', () => {
  const keys = new Set();
  for (const c of Object.values(locked.cells)) c.keys.forEach((k) => keys.add(k));
  assert.deepStrictEqual([...keys].sort(), [
    'full_a', 'full_b', 'full_c', 'legs_a', 'legs_b', 'lower_a', 'lower_b',
    'pull_a', 'pull_b', 'push_a', 'push_b', 'upper_a', 'upper_b'
  ]);
});
