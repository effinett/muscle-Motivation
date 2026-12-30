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

const ACC = 'aaaaaaaa-0000-4000-8000-000000000001';
const T0 = Date.UTC(2026, 11, 14, 12);
const item = (e) => ({ exercise_id: e.exercise_id == null ? null : e.exercise_id, name: e.name, sets: e.target_sets });
const W0 = { name: 'Full A — Mon', date: '2026-12-14', program_slug: 'muscle_gain', session_key: 'full_a', mode: 'progression' };
const req = (exercises, wo) => ({ startKey: K, exercises,
  workout: Object.assign({}, W0, { prescription: { v: 1, items: exercises.map((e) => (e ? item(e) : null)) } }, wo) });

test('the retry record: one per account, for one Start, kept until settled, never shared', () => {
  const s = memory();
  const payload = WS.buildPayload(req([ex()]));
  assert.ok(payload);
  assert.equal(WS.pending(s, ACC, 'muscle_gain', 'full_a', '2026-12-14', T0), null, 'nothing stored yet');
  assert.equal(WS.remember(s, ACC, 'muscle_gain', 'full_a', '2026-12-14', payload, T0), true);
  assert.deepEqual([...s.m.keys()], [WS.pendingName(ACC)], 'stored under the account, not the session');
  const got = WS.pending(s, ACC, 'muscle_gain', 'full_a', '2026-12-14', T0 + 1000);
  assert.equal(got.key, K);
  assert.equal(JSON.stringify(got.payload), JSON.stringify(payload), 'the exact request, byte for byte');
  // Another account never reads (or clears) it.
  assert.equal(WS.pending(s, 'bbbbbbbb-0000-4000-8000-000000000002', 'muscle_gain', 'full_a', '2026-12-14', T0), null);
  assert.equal(s.m.size, 1);
  assert.equal(WS.pending(s, 'not-a-uuid', 'muscle_gain', 'full_a', '2026-12-14', T0), null);
  // A different Start, day, an expired or a tampered record: dropped.
  const keep = s.m.get(WS.pendingName(ACC));
  for (const [args, why] of [[['muscle_gain', 'full_b', '2026-12-14', T0], 'another session'],
    [['fat_loss', 'full_a', '2026-12-14', T0], 'another Program'], [['muscle_gain', 'full_a', '2026-12-15', T0], 'another day'],
    [['muscle_gain', 'full_a', '2026-12-14', T0 + WS.PENDING_TTL_MS], 'older than 24 hours'],
    [['muscle_gain', 'full_a', '2026-12-14', T0 - 1], 'from the future']]) {
    s.m.set(WS.pendingName(ACC), keep);
    assert.equal(WS.pending(s, ACC, ...args), null, why);
    assert.equal(s.m.size, 0, why + ': removed');
  }
  for (const tamper of ['not json', JSON.stringify(Object.assign(JSON.parse(keep), { key: 'nope' })),
    JSON.stringify(Object.assign(JSON.parse(keep), { key: '0a000000-0000-4000-8000-000000000009' })), JSON.stringify(Object.assign(JSON.parse(keep), { v: 2 }))]) {
    s.m.set(WS.pendingName(ACC), tamper);
    assert.equal(WS.pending(s, ACC, 'muscle_gain', 'full_a', '2026-12-14', T0), null, tamper.slice(0, 40));
  }
  s.m.set(WS.pendingName(ACC), keep);
  WS.forget(s, ACC);
  assert.equal(s.m.size, 0);
  // Storage that refuses: the attempt still works, only a later retry loses its key.
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(WS.remember(throwing, ACC, 'muscle_gain', 'full_a', '2026-12-14', payload, T0), false);
  assert.equal(WS.pending(throwing, ACC, 'muscle_gain', 'full_a', '2026-12-14', T0), null);
  WS.forget(throwing, ACC);
  assert.equal(WS.remember(null, ACC, 'muscle_gain', 'full_a', '2026-12-14', payload, T0), false);
  // Fresh keys: lower-cased uuids, or null (and then the Start fails closed).
  assert.equal(WS.freshKey(() => K.toUpperCase()), K);
  assert.equal(WS.freshKey(() => ''), null);
  assert.equal(WS.freshKey(() => 'x'), null);
});

test('buildPayload: exactly the RPC shape, or nothing (never a partial list)', () => {
  const custom = ex({ name: 'My Curl', exercise_id: null, user_exercise_id: 'AAAAAAAA-CCCC-4CCC-8CCC-000000000001', reps_low: null, reps_high: null, target_sets: 3, weights: [null, null, 25] });
  const p = WS.buildPayload(req([ex(), custom], { template_id: null, user_id: 'x', completed: true }));
  assert.deepEqual(Object.keys(p).sort(), ['exercises', 'start_key', 'workout']);
  assert.deepEqual(Object.keys(p.workout).sort(), ['date', 'mode', 'name', 'prescription', 'program_slug', 'session_key'],
    'only the allowed fields; the owner and completion are never sent; nulls are omitted');
  assert.deepEqual(p.exercises[0], { exercise_name: 'Goblet Squat', exercise_id: '72f1d568-5da2-4351-8bac-9656c99f3557', reps_low: 8, reps_high: 12, target_sets: 3,
    sets: [{ set_number: 1, weight_lbs: 40 }, { set_number: 2, weight_lbs: 40 }, { set_number: 3, weight_lbs: 40 }] });
  assert.deepEqual(p.exercises[1], { exercise_name: 'My Curl', user_exercise_id: 'aaaaaaaa-cccc-4ccc-8ccc-000000000001', target_sets: 3,
    sets: [{ set_number: 1, weight_lbs: null }, { set_number: 2, weight_lbs: null }, { set_number: 3, weight_lbs: 25 }] }, 'ids are lower-cased');
  assert.equal(WS.buildPayload(req([ex()], { template_id: 'B2449156-E279-5D9A-813E-D57AB9CA9664' })).workout.template_id, 'b2449156-e279-5d9a-813e-d57ab9ca9664');
  const withPres = (exs, pres) => ({ startKey: K, exercises: exs, workout: Object.assign({}, W0, { prescription: pres }) });
  for (const [bad, why] of [
    [Object.assign(req([ex()]), { startKey: 'nope' }), 'key not a uuid'], [Object.assign(req([ex()]), { startKey: K.toUpperCase() }), 'key not lower-case'],
    [req([]), 'no exercises'], [req(Array.from({ length: 41 }, () => ex())), '41 exercises'],
    [req([ex({ weights: new Array(21).fill(1) })]), '21 sets'], [req([ex({ weights: [] })]), 'no sets'],
    [req([ex({ name: '' })]), 'no name'], [req([ex({ name: 'x'.repeat(201) })]), 'name too long'],
    [req([ex({ user_exercise_id: 'aaaaaaaa-cccc-4ccc-8ccc-000000000001' })]), 'two identities'],
    [req([ex({ exercise_id: 'bench' })]), 'catalog id not a uuid'], [req([ex({ exercise_id: null, user_exercise_id: 7 })]), 'custom id not a uuid'],
    [req([ex({ reps_low: 8, reps_high: undefined })]), 'half a range'], [req([ex({ reps_low: 12, reps_high: 8 })]), 'low above high'],
    [req([ex({ reps_low: 0, reps_high: 8 })]), 'reps below 1'], [req([ex({ reps_low: 8, reps_high: 3601 })]), 'target above an hour'],
    [req([ex({ reps_low: 8.5, reps_high: 12 })]), 'fractional reps'],
    [req([ex({ target_sets: null })]), 'no target sets'], [req([ex({ target_sets: 21, weights: [1] })]), 'target sets above 20'],
    [req([ex({ weights: [40, 'heavy', 40] })]), 'unreadable weight'], [req([ex({ weights: [40, Infinity, 40] })]), 'infinite weight'],
    [req([ex({ weights: [-5, 40, 40] })]), 'negative weight'], [req([ex({ weights: [2001, 40, 40] })]), 'weight above 2000'],
    [req([ex()], { name: '' }), 'no workout name'], [req([ex()], { session_key: 'x'.repeat(65) }), 'session key too long'],
    [req([ex()], { date: '14/12/2026' }), 'date not ISO'], [req([ex()], { template_id: 'routine-1' }), 'template not a uuid'],
    [req([ex()], { mode: undefined }), 'no mode'],
    [withPres([ex()], null), 'no prescription'], [withPres([ex()], { v: 1, items: [] }), 'prescription shorter than the list'],
    [withPres([ex()], { v: 1, items: [item(ex()), item(ex())] }), 'prescription longer than the list'],
    [withPres([ex()], { v: 1, items: [item(ex({ exercise_id: '78e38f1f-b560-40e7-ac1d-770e56b2f96e' }))] }), 'snapshot names another exercise'],
    [withPres([ex()], { v: 1, items: [item(ex({ name: 'Front Squat' }))] }), 'snapshot has another name'],
    [withPres([ex()], { v: 1, items: [item(ex({ target_sets: 4 }))] }), 'snapshot has another set count'],
    [req([ex(), null]), 'a hole in the list'], [null, 'nothing']]) {
    assert.equal(WS.buildPayload(bad), null, why);
  }
  assert.ok(WS.buildPayload(req(Array.from({ length: 40 }, () => ex({ target_sets: 20, weights: new Array(20).fill(2000) })))), '40 × 20 at 2000 lb is the limit');
  assert.ok(WS.buildPayload(req([ex({ weights: [0, null, 0] })])), 'zero and blank are allowed');
});

test('classify: every answer the database or the network can give', () => {
  const W = 'bbbbbbbb-0000-4000-8000-000000000001';
  assert.deepEqual(WS.classify({ data: { status: 'created', workout_id: W, exercises: [{ id: 'e1', set_ids: ['s1', 's2'] }], sets: 2 } }),
    { kind: 'created', workoutId: W, exercises: [{ id: 'e1', setIds: ['s1', 's2'] }] });
  assert.deepEqual(WS.classify({ data: { status: 'existing', workout_id: W, completed: false } }), { kind: 'existing', workoutId: W, completed: false, parked: false });
  assert.deepEqual(WS.classify({ data: { status: 'existing', workout_id: W, completed: true } }), { kind: 'existing', workoutId: W, completed: true, parked: false });
  assert.deepEqual(WS.classify({ data: { status: 'existing', workout_id: W, completed: false, parked: true } }), { kind: 'existing', workoutId: W, completed: false, parked: true }, 'saved as incomplete');
  assert.deepEqual(WS.classify({ data: { status: 'active_exists', workout_id: W } }), { kind: 'active_exists', workoutId: W });
  assert.deepEqual(WS.classify({ data: { status: 'key_conflict', workout_id: W } }), { kind: 'key_conflict', workoutId: W });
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
  assert.match(sql, new RegExp("jsonb_array_length\\(ex->'sets'\\) NOT BETWEEN 1 AND " + WS.MAX_SETS));
  assert.match(sql, /x NOT IN \('name', 'date', 'program_slug', 'session_key', 'mode', 'template_id', 'prescription'\)/);
  assert.match(sql, /x NOT IN \('exercise_name', 'exercise_id', 'user_exercise_id', 'reps_low', 'reps_high', 'target_sets', 'sets'\)/);
  assert.match(sql, /x NOT IN \('set_number', 'weight_lbs'\)/);
  assert.match(sql, /NOT BETWEEN 0 AND 2000/, 'the weight bound');
  assert.match(sql, /WHEN f = 'target_sets' THEN 20 ELSE 3600 END/, 'reps, or seconds for timed work');
  const walk = WS.buildPayload(req([ex({ name: 'Brisk Walk', reps_low: 600, reps_high: 900, target_sets: 1, weights: [null] })]));
  assert.deepEqual([walk.exercises[0].reps_low, walk.exercises[0].reps_high], [600, 900], 'the optional walk is stored in seconds');
  assert.match(sql, /'key_conflict'/);
  assert.match(sql, /start_digest/);
  assert.match(sql, /LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.start_workout\(jsonb\) FROM PUBLIC, anon;/);
  assert.match(sql, /UNIQUE \(user_id, start_key\)/);
  assert.doesNotMatch(sql, /CREATE UNIQUE INDEX[^;]*WHERE/i, 'a partial unique index would break PostgREST conflict targets (AGENTS.md §9)');
  const html = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');
  assert.ok(html.indexOf('<script src="workout-start.js"></script>') > html.indexOf('<script src="supabase.js"></script>'));
  // Flag-gated and fail-closed: the prescribed Start (adaptive gate on, muscle_gain) goes only through the
  // RPC; flags off it is never reached and the direct inserts run unchanged.
  assert.match(html, /return ADAPTIVE_EQUIPMENT_GATE === true && programSlug === 'muscle_gain';/);
  assert.match(html, /if \(prescribedStartRequired\(programSlug\)\) \{\n\s+await atomicProgramStart\([\s\S]{0,240}\);\n\s+return;\n\s+\}/);
  assert.doesNotMatch(html.slice(html.indexOf('async function atomicProgramStart('), html.indexOf('// ── Custom Workout templates')), /'fallback'/, 'no fallback to the multi-request inserts');
  assert.equal((html.match(/\.rpc\('start_workout'/g) || []).length, 1);
  // Owner correction 2026-12-18: every record write is checked before anything is sent, and a
  // finished key is replaced only after an explicit confirm().
  const start = html.slice(html.indexOf('async function atomicProgramStart('), html.indexOf('// ── Custom Workout templates'));
  const writes = start.match(/WorkoutStart\.remember\(/g) || [];
  assert.ok(writes.length >= 2);
  assert.equal((start.match(/!WorkoutStart\.remember\(/g) || []).length, writes.length, 'no unchecked remember()');
  assert.match(start, /if \(out\.kind === 'existing' && \(out\.completed \|\| out\.parked\)\) \{[\s\S]{0,600}confirm\(out\.parked \? START_PARKED_ASK : START_DONE_ASK\)/);
});
