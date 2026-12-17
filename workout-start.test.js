'use strict';
// workout-start.js — the client half of the pending atomic Start (p6_3). Pure: request shape,
// idempotency key, and how each answer is read. Page-level behaviour is in rep-range-flow.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const WS = require('./workout-start.js');

const K = '0a000000-0000-4000-8000-000000000001';
function memory() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const ex = (o) => Object.assign({ name: 'Goblet Squat', exercise_id: '72f1d568-5da2-4351-8bac-9656c99f3557', reps_low: 8, reps_high: 12, target_sets: 3, weights: [40, 40, 40] }, o);

test('startKey: one key per attempted Start of a session, reused until cleared', () => {
  const s = memory(); let n = 0;
  const id = () => ['0A000000-0000-4000-8000-00000000000' + (++n)][0];
  const a = WS.startKey(s, 'muscle_gain', 'full_a', id);
  assert.equal(a, '0a000000-0000-4000-8000-000000000001', 'lower-cased');
  assert.equal(WS.startKey(s, 'muscle_gain', 'full_a', id), a, 'a retry reuses it');
  assert.notEqual(WS.startKey(s, 'muscle_gain', 'full_b', id), a, 'another session has its own');
  WS.clearKey(s, 'muscle_gain', 'full_a');
  assert.notEqual(WS.startKey(s, 'muscle_gain', 'full_a', id), a, 'a settled Start never lends its key to the next');
  s.setItem(WS.keyName('muscle_gain', 'full_c'), 'tampered');
  assert.equal(WS.startKey(s, 'muscle_gain', 'full_c', () => K), K, 'a malformed stored key is replaced');
  assert.equal(WS.startKey(null, 'x', 'y', () => K), K, 'no storage: the key still works for this attempt');
  assert.equal(WS.startKey(s, 'x', 'y', () => ''), null, 'no key at all: the caller uses the direct path');
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(WS.startKey(throwing, 'x', 'y', () => K), K);
});

test('buildPayload: exactly the RPC shape, or nothing (never a partial list)', () => {
  const p = WS.buildPayload({ startKey: K, workout: { name: 'Full A — Mon', date: '2026-12-14', program_slug: 'muscle_gain',
    session_key: 'full_a', mode: 'progression', template_id: null, prescription: { v: 1, items: [] }, user_id: 'x', completed: true },
    exercises: [ex(), ex({ name: 'My Curl', exercise_id: null, user_exercise_id: 'aaaaaaaa-cccc-4ccc-8ccc-000000000001', reps_low: null, reps_high: null, target_sets: null, weights: [null, 'heavy', Infinity] })] });
  assert.deepEqual(Object.keys(p).sort(), ['exercises', 'start_key', 'workout']);
  assert.deepEqual(Object.keys(p.workout).sort(), ['date', 'mode', 'name', 'prescription', 'program_slug', 'session_key'],
    'only the allowed fields; the owner and completion are never sent; nulls are omitted');
  assert.deepEqual(p.exercises[0], { exercise_name: 'Goblet Squat', exercise_id: '72f1d568-5da2-4351-8bac-9656c99f3557', reps_low: 8, reps_high: 12, target_sets: 3,
    sets: [{ set_number: 1, weight_lbs: 40 }, { set_number: 2, weight_lbs: 40 }, { set_number: 3, weight_lbs: 40 }] });
  assert.deepEqual(p.exercises[1], { exercise_name: 'My Curl', user_exercise_id: 'aaaaaaaa-cccc-4ccc-8ccc-000000000001',
    sets: [{ set_number: 1, weight_lbs: null }, { set_number: 2, weight_lbs: null }, { set_number: 3, weight_lbs: null }] }, 'unreadable weights are blank, never guessed');
  for (const bad of [
    { startKey: 'nope', exercises: [ex()] }, { startKey: K.toUpperCase(), exercises: [ex()] }, { startKey: K, exercises: [] },
    { startKey: K, exercises: Array.from({ length: 41 }, () => ex()) }, { startKey: K, exercises: [ex({ weights: new Array(21).fill(1) })] },
    { startKey: K, exercises: [ex({ name: '' })] }, { startKey: K, exercises: [ex({ user_exercise_id: 'aaaaaaaa-cccc-4ccc-8ccc-000000000001' })] },
    { startKey: K, exercises: [ex(), null] }, null]) {
    assert.equal(WS.buildPayload(bad), null, JSON.stringify(bad && bad.exercises && bad.exercises.length));
  }
  assert.ok(WS.buildPayload({ startKey: K, exercises: Array.from({ length: 40 }, () => ex({ weights: new Array(20).fill(5) })) }), '40 × 20 is the limit');
  assert.equal(WS.buildPayload({ startKey: K, exercises: [ex({ reps_low: 8, reps_high: undefined })] }).exercises[0].reps_low, undefined, 'a half range is not sent');
});

test('classify: every answer the database or the network can give', () => {
  const W = 'bbbbbbbb-0000-4000-8000-000000000001';
  assert.deepEqual(WS.classify({ data: { status: 'created', workout_id: W, exercises: [{ id: 'e1', set_ids: ['s1', 's2'] }], sets: 2 } }),
    { kind: 'created', workoutId: W, exercises: [{ id: 'e1', setIds: ['s1', 's2'] }] });
  assert.deepEqual(WS.classify({ data: { status: 'existing', workout_id: W, completed: false } }), { kind: 'existing', workoutId: W, completed: false });
  assert.deepEqual(WS.classify({ data: { status: 'existing', workout_id: W, completed: true } }), { kind: 'existing', workoutId: W, completed: true });
  assert.deepEqual(WS.classify({ data: { status: 'active_exists', workout_id: W } }), { kind: 'active_exists', workoutId: W });
  assert.equal(WS.classify({ error: { code: 'PGRST202', message: 'Could not find the function public.start_workout(p) in the schema cache' } }).kind, 'unavailable');
  assert.equal(WS.classify({ error: { code: '42883', message: 'function public.start_workout(jsonb) does not exist' } }).kind, 'unavailable');
  assert.equal(WS.classify({ error: { code: 'PGRST202', message: 'Could not find the function public.other' } }).kind, 'refused', 'only this RPC being absent means "not deployed"');
  for (const e of [{ message: 'TypeError: Failed to fetch', code: '' }, { message: 'timeout' }, { code: 'PGRST000' }, { code: 'PGRST003' },
    { code: '08006' }, { code: '57P01' }, { code: '40001' }, { code: '40P01' }, { code: '53300' }, { status: 502, code: 'BAD' }]) {
    assert.equal(WS.classify({ error: e }).kind, 'transient', JSON.stringify(e));
  }
  for (const e of [{ code: '23514' }, { code: '22023' }, { code: '42501' }, { code: '28000' }, { code: '23503' }, { code: 'PGRST116', status: 406 }]) {
    assert.equal(WS.classify({ error: e }).kind, 'refused', JSON.stringify(e));
  }
  for (const d of [null, {}, { status: 'created', workout_id: W }, { status: 'created', workout_id: W, exercises: [{ id: 'e1' }] },
    { status: 'weird', workout_id: W }, { status: 'existing', workout_id: '' }, 'x']) {
    assert.equal(WS.classify({ data: d }).kind, 'transient', 'an unreadable answer is retried with the same key: ' + JSON.stringify(d));
  }
});

test('attachIds: the saved ids for the planned exercises, only when the answer matches exactly', () => {
  const created = WS.classify({ data: { status: 'created', workout_id: 'w', exercises: [{ id: 'e1', set_ids: ['s1', 's2'] }, { id: 'e2', set_ids: [] }] } });
  const planned = [{ weights: [40, 40] }, { weights: [] }];
  assert.deepEqual(WS.attachIds(created, planned), [
    { index: 0, id: 'e1', sets: [{ id: 's1', set_number: 1, weight_lbs: 40, reps: null, completed: false }, { id: 's2', set_number: 2, weight_lbs: 40, reps: null, completed: false }] },
    { index: 1, id: 'e2', sets: [] }]);
  assert.equal(WS.attachIds(created, [{ weights: [40, 40] }]), null, 'a different exercise count');
  assert.equal(WS.attachIds(created, [{ weights: [40] }, { weights: [] }]), null, 'a different set count');
  assert.equal(WS.attachIds({ kind: 'existing' }, planned), null);
});

test('the module and the RPC agree on limits and field names', () => {
  const sql = fs.readFileSync(path.join(__dirname, 'supabase', 'pending', 'phase_439h_p6_3_atomic_workout_start.sql'), 'utf8');
  assert.match(sql, new RegExp('NOT BETWEEN 1 AND ' + WS.MAX_EXERCISES));
  assert.match(sql, new RegExp("jsonb_array_length\\(ex->'sets'\\) > " + WS.MAX_SETS));
  assert.match(sql, /x NOT IN \('name', 'date', 'program_slug', 'session_key', 'mode', 'template_id', 'prescription'\)/);
  assert.match(sql, /x NOT IN \('exercise_name', 'exercise_id', 'user_exercise_id', 'reps_low', 'reps_high', 'target_sets', 'sets'\)/);
  assert.match(sql, /x NOT IN \('set_number', 'weight_lbs'\)/);
  assert.match(sql, /LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.start_workout\(jsonb\) FROM PUBLIC, anon;/);
  assert.match(sql, /UNIQUE \(user_id, start_key\)/);
  assert.doesNotMatch(sql, /CREATE UNIQUE INDEX[^;]*WHERE/i, 'a partial unique index would break PostgREST conflict targets (AGENTS.md §9)');
  const html = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');
  assert.ok(html.indexOf('<script src="workout-start.js"></script>') > html.indexOf('<script src="supabase.js"></script>'));
  // Flag-gated: the RPC is reached only with a Start snapshot, which only the adaptive gate produces.
  assert.match(html, /if \(snap && typeof WorkoutStart !== 'undefined' && exList && exList\.length\) \{/);
  assert.equal((html.match(/\.rpc\('start_workout'/g) || []).length, 1);
});
