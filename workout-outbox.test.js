/* workout-outbox.test.js — the synthetic offline persistence prototype (roadmap §10.19 / QA-12,
 * owner round 3 WP7). Memory store with IndexedDB transaction semantics + a fake server. Synthetic ids only. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const WO = require('./workout-outbox.js');

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const W = '00000000-0000-4000-8000-0000000000f1';
const ROWS = [{ rowId: 'r1', exercise_id: 'e-squat', name: 'Goblet Squat', target_sets: 3 },
  { rowId: 'r2', exercise_id: 'e-row', name: 'Dumbbell Row', target_sets: 3 }];
const PRESCRIPTION = { v: 1, items: [{ exercise_id: 'e-squat', name: 'Goblet Squat', sets: 3 }, { exercise_id: 'e-row', name: 'Dumbbell Row', sets: 3 }] };

function rig(opts) {
  opts = opts || {};
  const store = opts.store || WO.memoryStore();
  const remote = opts.remote || WO.fakeRemote();
  let t = opts.t0 || 1_000_000;
  let n = 0;
  const clock = () => t;
  const make = (account, deviceId) => WO.createOutbox({ store, remote, account, deviceId, clock, newId: () => deviceId + '-op-' + (++n) });
  return { store, remote, make, tick: (ms) => { t += ms; }, setTime: (v) => { t = v; } };
}
async function started(r, account, device) {
  const rev = r.remote.workout(W) ? r.remote.workout(W).revision : r.remote.start(W, account || A, ROWS);
  const ob = r.make(account || A, device || 'phone');
  await ob.begin({ workoutId: W, startedAt: 1, prescription: PRESCRIPTION, exercises: ROWS, revision: rev });
  return ob;
}
const put = (setId, rowId, reps, weight, n) => ({ setId, rowId, reps, weight, done: true, set_number: n || 1 });

test('apply: the snapshot and its outbox entry commit together; the caller hears "saved on device" only after commit', async () => {
  const r = rig(); const ob = await started(r);
  const res = await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  assert.equal(res.saved, 'device');
  const st = await ob.state(W);
  assert.equal(st.status, 'saved_on_device');
  assert.equal(st.pending, 1);
  assert.equal(st.snapshot.sets.s1.reps, 10);
});

test('interrupted write: a transaction that fails before commit leaves neither the change nor the entry', async () => {
  const r = rig(); const ob = await started(r);
  const before = JSON.stringify(r.store.dump());
  r.store.failNext('before_commit');
  await assert.rejects(ob.apply(W, 'set.put', put('s1', 'r1', 10, 30)));
  assert.equal(JSON.stringify(r.store.dump()), before);
  r.store.failNext('quota');
  await assert.rejects(ob.apply(W, 'set.put', put('s1', 'r1', 10, 30)), /Quota/);
  assert.equal(JSON.stringify(r.store.dump()), before, 'quota failure is visible and changes nothing');
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  assert.equal((await ob.state(W)).pending, 1);
});

test('ordered replay with acks: entries leave the outbox only when the server acknowledges them', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30, 1));
  await ob.apply(W, 'set.put', put('s2', 'r1', 9, 30, 2));
  await ob.apply(W, 'set.delete', { setId: 's1' });
  r.remote.setMode('offline');
  const off = await ob.sync(W);
  assert.equal(off.status, 'retry'); assert.equal((await ob.state(W)).pending, 3);
  r.remote.setMode(null);
  const on = await ob.sync(W);
  assert.equal(on.status, 'synced'); assert.equal(on.acked, 3);
  assert.deepEqual(Object.keys(r.remote.workout(W).sets), ['s2'], 'delete after put, in order');
  assert.equal((await ob.state(W)).status, 'synced');
});

test('lost response after commit: the retry carries the same opId and is acknowledged, never applied twice', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  r.remote.setMode('lose_response');
  assert.equal((await ob.sync(W)).status, 'retry');
  const revAfterCommit = r.remote.workout(W).revision;
  const again = await ob.sync(W);
  assert.equal(again.duplicates, 1); assert.equal(again.status, 'synced');
  assert.equal(r.remote.workout(W).revision, revAfterCommit, 'no second application');
});

test('server failure before commit: retried later, applied once', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  r.remote.setMode('fail_before_commit');
  assert.equal((await ob.sync(W)).status, 'retry');
  const st = await ob.state(W);
  assert.equal(st.pending, 1);
  assert.equal((await ob.sync(W)).duplicates, 0);
  assert.equal(r.remote.workout(W).sets.s1.reps, 10);
});

test('duplicate prevention: a double-tapped set is one row (client setId), and finish effects run exactly once', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await ob.apply(W, 'workout.finish', { finishedAt: 5 });
  r.remote.setMode('lose_response');
  await ob.sync(W);
  await ob.sync(W);
  await ob.sync(W);
  const ww = r.remote.workout(W);
  assert.equal(Object.keys(ww.sets).length, 1);
  assert.equal(ww.completed, true);
  assert.equal(ww.effects, 1, 'PR detection and Program advance once');
});

test('two tabs: one sync at a time (lease), and even concurrent sends cannot double-apply', async () => {
  const r = rig(); const tab1 = await started(r); const tab2 = r.make(A, 'phone');
  await tab1.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await tab2.apply(W, 'set.put', put('s2', 'r1', 8, 30, 2));
  const [x, y] = await Promise.all([tab1.sync(W, 'tab-1'), tab2.sync(W, 'tab-2')]);
  assert.deepEqual([x.status, y.status].sort(), ['busy', 'synced']);
  assert.equal(Object.keys(r.remote.workout(W).sets).length, 2);
  assert.equal(x.acked + y.acked, 2);
  // Both tabs used distinct seqs through the shared store.
  assert.equal((await tab1.state(W)).snapshot.seq, 2);
});

test('a lease left by a closed tab expires', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await r.store.tx('readwrite', (api) => api.put('l|' + A + '|' + W, { holder: 'dead-tab', until: 1_000_000 + 15000 }));
  assert.equal((await ob.sync(W, 'tab-2')).status, 'busy');
  r.tick(15001);
  assert.equal((await ob.sync(W, 'tab-2')).status, 'synced');
});

test('cross-device conflict: a newer remote change stops sync, keeps local work, and needs the person', async () => {
  const r = rig(); const phone = await started(r);
  await phone.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await phone.sync(W);
  await phone.apply(W, 'set.put', put('s2', 'r1', 9, 30, 2));
  const remoteRev = r.remote.remoteEdit(W, 'laptop', (ww) => { ww.sets.s9 = { rowId: 'r1', reps: 12, weight: 35 }; });
  const res = await phone.sync(W);
  assert.equal(res.status, 'needs_attention');
  const st = await phone.state(W);
  assert.equal(st.status, 'needs_attention'); assert.equal(st.pending, 1);
  assert.equal(st.attention.reason, 'remote_changed');
  assert.ok(!r.remote.workout(W).sets.s2, 'nothing overwrote the newer remote');
  assert.equal((await phone.sync(W)).status, 'needs_attention', 'stays stopped until resolved');
  assert.equal(await phone.resolveConflict(W, 'rebase', remoteRev), 'rebased');
  assert.equal((await phone.sync(W)).status, 'synced');
  assert.ok(r.remote.workout(W).sets.s2 && r.remote.workout(W).sets.s9);
});

test('finished on another device: local edits are a conflict, never applied to a completed workout', async () => {
  const r = rig(); const phone = await started(r);
  await phone.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  const rev = r.remote.remoteEdit(W, 'laptop', (ww) => { ww.completed = true; ww.effects++; });
  const res = await phone.sync(W);
  assert.equal(res.status, 'needs_attention');
  assert.equal((await phone.state(W)).attention.reason, 'finished_elsewhere');
  assert.equal(await phone.resolveConflict(W, 'keep_remote', rev), 'kept_remote');
  const st = await phone.state(W);
  assert.equal(st.pending, 0); assert.equal(st.snapshot.stale, true);
  assert.equal(r.remote.workout(W).effects, 1);
});

test('prescription and target_sets are preserved through swaps, removals and replay', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'exercise.swap', { rowId: 'r2', exercise_id: 'e-band-row', name: 'Band Row' });
  await assert.rejects(ob.apply(W, 'exercise.swap', { rowId: 'r1', exercise_id: 'x', name: 'x', target_sets: 5 }), /never change target_sets/);
  await assert.rejects(ob.apply(W, 'set.put', Object.assign(put('s1', 'r1', 1, 1), { prescription: {} })), /never change prescription/);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await ob.apply(W, 'exercise.remove', { rowId: 'r1' });
  await ob.sync(W);
  const st = await ob.state(W);
  assert.deepEqual(st.snapshot.prescription, PRESCRIPTION);
  assert.deepEqual(st.snapshot.exercises.map((e) => [e.rowId, e.exercise_id, e.target_sets]), [['r2', 'e-band-row', 3]]);
  const ww = r.remote.workout(W);
  assert.deepEqual(ww.rows.map((e) => [e.rowId, e.exercise_id, e.target_sets]), [['r2', 'e-band-row', 3]]);
  assert.deepEqual(ww.sets, {}, 'a removed row\'s sets go with it, on both sides');
});

test('resume after reload: begin() of the same Start never resets local work; operations survive restart', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  const reopened = r.make(A, 'phone');   // a new page instance over the same store
  await reopened.begin({ workoutId: W, startedAt: 1, prescription: { v: 1, items: [] }, exercises: [], revision: 1 });
  const st = await reopened.state(W);
  assert.equal(st.snapshot.sets.s1.reps, 10);
  assert.deepEqual(st.snapshot.prescription, PRESCRIPTION);
  assert.equal(st.pending, 1);
});

test('timer continuity: the rest end survives reload; a clock moved back is capped at 15 minutes', async () => {
  const r = rig(); const ob = await started(r);
  await ob.setRest(W, 90);
  r.tick(30000);
  const reopened = r.make(A, 'phone');
  assert.equal((await reopened.state(W)).restRemaining, 60);
  r.tick(-3_600_000);
  assert.equal((await reopened.state(W)).restRemaining, 900);
  r.tick(3_600_000 + 120000);
  assert.equal((await reopened.state(W)).restRemaining, 0);
});

test('account isolation: another account never sees, syncs or clears this account\'s workout', async () => {
  const r = rig(); const a = await started(r);
  await a.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  const b = r.make(B, 'phone');
  assert.equal((await b.state(W)).status, 'none');
  await assert.rejects(b.apply(W, 'set.put', put('s2', 'r1', 1, 1)), /no local workout/);
  assert.equal((await b.signOut({ discardUnsent: true })).removed, 0);
  assert.equal((await a.state(W)).pending, 1);
  // A tampered key that names A but holds B's record is refused.
  await r.store.tx('readwrite', (api) => api.get('s|' + A + '|' + W).then((s) => api.put('s|' + B + '|' + W, s)));
  await assert.rejects(b.state(W), /another account/);
});

test('server ownership: an operation for a workout the account does not own is a conflict (RLS), not a write', async () => {
  const r = rig(); r.remote.start(W, B, ROWS);
  const a = r.make(A, 'phone');
  await a.begin({ workoutId: W, startedAt: 1, prescription: null, exercises: ROWS, revision: 1 });
  await a.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  assert.equal((await a.sync(W)).status, 'needs_attention');
  assert.equal((await a.state(W)).attention.reason, 'not_owner');
  assert.deepEqual(r.remote.workout(W).sets, {});
});

test('sign-out: refused while work is unsent; explicit discard clears only this account', async () => {
  const r = rig(); const a = await started(r);
  await a.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  assert.deepEqual(await a.signOut(), { signedOut: false, pending: 1 });
  assert.equal((await a.state(W)).pending, 1, 'nothing deleted');
  const out = await a.signOut({ discardUnsent: true });
  assert.equal(out.signedOut, true); assert.equal(out.discarded, 1);
  assert.deepEqual(r.store.dump(), {});
});

test('cleanup: a workout leaves the device only when finished, fully synced and not in conflict', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  assert.equal(await ob.cleanup(W), 'kept');
  await ob.apply(W, 'workout.finish', { finishedAt: 9 });
  assert.equal(await ob.cleanup(W), 'kept', 'finished but unsent');
  await ob.sync(W);
  assert.equal(await ob.cleanup(W), 'removed');
  assert.equal((await ob.state(W)).status, 'none');
  await assert.rejects(ob.apply(W, 'set.put', put('s2', 'r1', 1, 1)), /no local workout/);
});

test('after finishing on this device, further edits are refused locally', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'workout.finish', { finishedAt: 9 });
  await assert.rejects(ob.apply(W, 'set.put', put('s1', 'r1', 1, 1)), /already finished/);
});

test('schema versions: a snapshot from a newer app version is refused and left intact', async () => {
  const r = rig(); const ob = await started(r);
  await r.store.tx('readwrite', (api) => api.get('s|' + A + '|' + W).then((s) => { s.schema = WO.SCHEMA + 1; return api.put('s|' + A + '|' + W, s); }));
  const before = JSON.stringify(r.store.dump());
  await assert.rejects(ob.state(W), /newer app version/);
  await assert.rejects(ob.apply(W, 'set.put', put('s1', 'r1', 1, 1)), /newer app version/);
  assert.equal(JSON.stringify(r.store.dump()), before);
});

test('eviction: if the browser clears site data, unsynced work is gone (a documented limit, not hidden)', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  r.store.evict();
  assert.equal((await ob.state(W)).status, 'none');
  assert.equal((await ob.sync(W)).status, 'none');
  assert.deepEqual(r.remote.workout(W).sets, {});
});

test('not wired: no page loads the prototype', () => {
  for (const f of fs.readdirSync('.').filter((n) => n.endsWith('.html') || n === 'sw.js' || n === 'sw-policy.js')) {
    assert.ok(!fs.readFileSync(f, 'utf8').includes('workout-outbox'), f);
  }
});
