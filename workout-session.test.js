'use strict';
/* workout-session.js — the client contract of public.workout_session, its migration text and the incomplete list.
 * SQL behavior: benchmarks/test-workout-session.sh (real PostgreSQL). Page behavior: rep-range-flow.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const WS = require('./workout-session.js');
const { incompleteMarkup } = require('./workout-history.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const client = (res) => ({ rpc: async (n, a) => { client.last = [n, a]; if (res instanceof Error) throw res; return res; } });

test('settle: a readable answer or null, so the page keeps its earlier behavior on any failure', async () => {
  const a = { id: 'w', offer: true };
  assert.deepEqual(await WS.settle(client({ data: { status: 'ok', active: a, parked: [] } })), { active: a, parked: [] });
  assert.deepEqual(client.last, ['workout_session', { p_action: 'settle' }]);
  for (const r of [{ data: null, error: { code: 'PGRST202' } }, { data: null }, { data: { status: 'ok' } }, new Error('Failed to fetch')]) {
    assert.equal(await WS.settle(client(r)), null);
  }
  assert.equal(await WS.settle({}), null);
});

test('the switch: off means the RPC is never called', async () => {
  WS.ENABLED = false; client.last = null;
  try { assert.equal(await WS.settle(client({ data: { status: 'ok', active: null, parked: [] } })), null); assert.equal(client.last, null); }
  finally { WS.ENABLED = true; }
});

test('act: only a known status is believed', async () => {
  assert.equal(await WS.act(client({ data: { status: 'saved' } }), 'save', 'w', 't'), 'saved');
  assert.deepEqual(client.last[1], { p_action: 'save', p_workout: 'w', p_seen: 't' });
  for (const r of [{ error: { code: 'x' } }, { data: { status: 'weird' } }, { data: null }, new Error('x')]) assert.equal(await WS.act(client(r), 'save', 'w'), 'failed');
  assert.equal(await WS.act(client({ data: { status: 'saved' } }), 'save', null), 'failed');
});

test('timer: idle gaps are not training time; unknown time starts from now', () => {
  assert.equal(WS.timerStart({ active_seconds: 600, idle_seconds: 60, offer: false }, 1e6), 1e6 - 660e3);
  assert.equal(WS.timerStart({ active_seconds: 600, idle_seconds: 20000, offer: true }, 1e6), 1e6 - 600e3);
  assert.equal(WS.timerStart({ active_seconds: null, offer: true }, 1e6), 1e6);
  assert.equal(WS.timerStart({ active_seconds: null, offer: false }, 1e6), null, 'a recent legacy workout keeps its own timer');
});

test('sameSession compares the Program session or the template, never the name', () => {
  const a = { program_slug: 'p', session_key: 's', template_id: 't' };
  assert.equal(WS.sameSession(a, { program: 'p', session: 's' }), true);
  assert.equal(WS.sameSession(a, { program: 'p', session: 'x' }), false);
  assert.equal(WS.sameSession(a, { template: 't' }), true);
  assert.equal(WS.sameSession({ template_id: null }, { template: undefined }), false);
});

test('migration: pending, never deletes by itself, and incomplete can never equal completed', () => {
  const sql = read('supabase/pending/workout_session_inactivity.sql');
  assert.match(sql, /PENDING — not applied/);
  assert.match(sql, /CHECK \(parked_at IS NULL OR NOT completed\)/);
  assert.match(sql, /c_offer CONSTANT interval := interval '3 hours'/);
  assert.match(sql, /c_park  CONSTANT interval := interval '12 hours'/);
  assert.match(sql, /SECURITY INVOKER SET search_path = ''/);
  assert.equal((sql.match(/DELETE FROM/g) || []).length, 1, 'only the chosen Discard deletes');
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /SET completed|completed = true/, 'nothing here finishes a workout');
  assert.ok(!fs.readdirSync(path.join(__dirname, 'supabase/migrations')).some((f) => /workout_session/.test(f)));
});

test('the pages: a parked workout is excluded wherever an open one is looked up', () => {
  assert.match(read('workout.html'), /if \(sessionState\) open = open\.is\('parked_at', null\)/);
  assert.match(read('app.html'), /WorkoutSession\.settle\(supabaseClient\)/);
  for (const p of ['workout.html', 'workout-history.html']) assert.match(read(p), /id="incompleteList"/);
});

test('incomplete list: sets shown, names escaped, Resume and Discard offered, no finished-workout actions', () => {
  const html = incompleteMarkup([{ id: 'w1', name: '<b>Push</b>', date: '2026-12-28', duration_minutes: 32, workout_exercises: [
    { exercise_name: 'Bench', workout_sets: [{ set_number: 1, weight_lbs: 50, reps: 9, completed: true }, { set_number: 2, weight_lbs: 50, reps: null, completed: false }] }] }]);
  assert.match(html, /1\/2<\/strong> sets done/); assert.match(html, /50 lbs × 9/); assert.match(html, /&lt;b&gt;Push/);
  assert.match(html, /workout\.html\?resume=w1/); assert.match(html, /discardIncomplete\('w1'\)/); assert.match(html, /Dec 28/);
  assert.doesNotMatch(html, /Save as Routine/);
});
