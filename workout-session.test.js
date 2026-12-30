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

test('settle: ok, absent (this RPC is not deployed) and failed are three different answers', async () => {
  const a = { id: 'w', rev: 0, offer: true };
  assert.deepEqual(await WS.settle(client({ data: { status: 'ok', active: a, parked: [] } })), { state: 'ok', active: a, parked: [] });
  assert.deepEqual(client.last, ['workout_session', { p_action: 'settle' }]);
  assert.equal((await WS.settle(client({ data: { status: 'ok', active: null, parked: [] } }))).state, 'ok');
  for (const code of ['PGRST202', '42883']) assert.equal((await WS.settle(client({ error: { code, message: 'no public.workout_session' } }))).state, 'absent');
  for (const r of [{ error: { code: 'PGRST202', message: 'no public.other' } }, { error: { code: 'PGRST301', message: 'JWT expired' } }, { error: { code: '', message: 'x' } },
    { data: null }, { data: { status: 'ok' } }, { data: { status: 'ok', parked: [] } }, { data: { status: 'ok', active: { id: 'w' }, parked: [] } }, new Error('Failed to fetch')]) {
    assert.equal((await WS.settle(client(r))).state, 'failed', JSON.stringify(r));
  }
});

test('isRetryable: no answer, connection, sign-in and deadlock are tried again; a refusal is not', () => {
  for (const code of [undefined, '', 'PGRST000', 'PGRST301', '08006', '57P01', '40P01', '53300']) assert.equal(WS.isRetryable({ code }), true, String(code));
  for (const code of ['42501', '23514', '22003', 'PGRST204', '55000']) assert.equal(WS.isRetryable({ code }), false, code);
  assert.equal(WS.isRetryable(null), false);
});

test('act: only a known status is believed', async () => {
  assert.equal(await WS.act(client({ data: { status: 'saved' } }), 'save', 'w', 3), 'saved');
  assert.deepEqual(client.last[1], { p_action: 'save', p_workout: 'w', p_rev: 3 });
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
  assert.match(sql, /resume it before finishing' USING ERRCODE = '55000'/);
  assert.match(sql, /IF w\.session_rev IS DISTINCT FROM p_rev THEN/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /SET completed|completed = true/, 'nothing here finishes a workout');
  assert.ok(!fs.readdirSync(path.join(__dirname, 'supabase/migrations')).some((f) => /workout_session/.test(f)));
});

test('the pages: open workouts are found through findOpen, and only the older-database path deletes directly', () => {
  for (const p of ['workout.html', 'app.html']) {
    const src = read(p);
    assert.match(src, /WorkoutSession\.findOpen\(supabaseClient,/);
    const direct = [...src.matchAll(/from\('workouts'\)\.delete\(\)/g)];
    assert.equal(direct.length, 1, p);
    assert.match(src.slice(direct[0].index - 1200, direct[0].index), /=== 'legacy'|!== 'legacy'/, p);
    assert.ok(src.includes('<script src="workout-session.js"></script>'));
  }
  const hist = read('workout-history.js');
  assert.match(hist, /WorkoutSession\.act\(supabaseClient, 'discard', id, rev\)/);
  assert.equal((hist.match(/\.delete\(\)/g) || []).length, 1, 'only deleting a finished workout from History');
  for (const p of ['workout.html', 'workout-history.html']) { assert.match(read(p), /id="incompleteList"/); assert.ok(read(p).includes('<script src="workout-session.js"></script>')); }
});

test('incomplete list: sets shown, names escaped, Resume and Discard offered, no finished-workout actions', () => {
  const html = incompleteMarkup([{ id: 'w1', name: '<b>Push</b>', date: '2026-12-28', duration_minutes: 32, session_rev: 4, workout_exercises: [
    { exercise_name: 'Bench', workout_sets: [{ set_number: 1, weight_lbs: 50, reps: 9, completed: true }, { set_number: 2, weight_lbs: 50, reps: null, completed: false }] }] }]);
  assert.match(html, /1\/2<\/strong> sets done/); assert.match(html, /50 lbs × 9/); assert.match(html, /&lt;b&gt;Push/);
  assert.match(html, /workout\.html\?resume=w1/); assert.match(html, /discardIncomplete\('w1',4\)/); assert.match(html, /Dec 28/);
  assert.doesNotMatch(html, /Save as Routine/);
});
