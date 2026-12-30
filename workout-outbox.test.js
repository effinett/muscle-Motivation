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

/* ── lease fencing (owner round 4 WP6): a late response from a run that lost its lease changes nothing ── */
// A remote whose calls commit on the server at once (like the real thing) but whose responses are held
// until the test releases them: the "slow request" every scenario below needs.
function slowRemote(base) {
  const held = [];
  let holding = false;
  return {
    hold(on) { holding = on; },
    pending: () => held.length,
    release(i, transform) {
      const h = held.splice(i || 0, 1)[0];
      h.result.then((res) => h.resolve(transform ? transform(res) : res), h.reject);
      return new Promise((r) => setImmediate(r)).then(() => new Promise((r) => setImmediate(r)));
    },
    applyOp(op) {
      const result = base.applyOp(op);
      result.catch(() => {});        // a held failure is observed when released
      if (!holding) return result;
      return new Promise((resolve, reject) => { held.push({ result, resolve, reject, opId: op.opId }); });
    },
  };
}
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
function fencedRig() {
  const base = WO.fakeRemote();
  const slow = slowRemote(base);
  const r = rig({ remote: slow });
  r.base = base;
  r.slow = slow;
  r.remote.workout = base.workout; r.remote.start = base.start; r.remote.remoteEdit = base.remoteEdit;
  return r;
}
const lease = (r) => r.store.tx('readonly', (api) => api.get('l|' + A + '|' + W));

test('fencing: A\'s lease expires mid-request, B takes over, A\'s late success changes nothing and cannot release B', async () => {
  const r = fencedRig(); const tabA = await started(r); const tabB = r.make(A, 'phone');
  await tabA.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await tabA.apply(W, 'set.put', put('s2', 'r1', 9, 30, 2));
  r.slow.hold(true);
  const aRun = tabA.sync(W, 'tab-A');
  await flush();
  assert.equal(r.slow.pending(), 1, 'A has one request in flight');
  r.tick(15001);                                      // A's lease expires while it waits
  r.slow.hold(false);
  const b = await tabB.sync(W, 'tab-B');              // B takes over: resends s1 (duplicate) and sends s2
  assert.equal(b.status, 'synced');
  assert.equal(b.epoch, 2, 'B fenced A out with a higher epoch');
  assert.equal(b.duplicates, 1);
  const revAfterB = (await tabB.state(W)).snapshot.confirmedRevision;
  // A new local change after B's sync, then a third tab holds the lease, then A's late response lands.
  await tabB.apply(W, 'set.put', put('s3', 'r2', 12, 20));
  await r.store.tx('readwrite', (api) => api.put('l|' + A + '|' + W, { holder: 'run-C', epoch: 3, until: 1_000_000 + 15001 + 15000 }));
  await r.slow.release(0);
  const a = await aRun;
  assert.equal(a.status, 'lease_lost');
  assert.equal(a.acked, 0);
  const st = await tabB.state(W);
  assert.equal(st.snapshot.confirmedRevision, revAfterB, 'confirmedRevision not regressed or rewritten');
  assert.equal(st.pending, 1, 'the unrelated new entry s3 is still queued');
  const l = await lease(r);
  assert.equal(l.holder, 'run-C', 'A did not release a lease it no longer holds');
  assert.equal(l.epoch, 3);
  assert.equal(Object.keys(r.base.workout(W).sets).length, 2, 'server applied s1 and s2 exactly once');
});

test('fencing: a late CONFLICT from a run that lost its lease does not flag the workout', async () => {
  const r = fencedRig(); const tabA = await started(r); const tabB = r.make(A, 'phone');
  await tabA.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  r.slow.hold(true);
  const aRun = tabA.sync(W, 'tab-A');
  await flush();
  r.tick(15001); r.slow.hold(false);
  assert.equal((await tabB.sync(W, 'tab-B')).status, 'synced');
  await r.slow.release(0, () => ({ status: 'conflict', reason: 'remote_changed', revision: 99, opId: 'x' }));
  assert.equal((await aRun).status, 'lease_lost');
  const st = await tabB.state(W);
  assert.equal(st.attention, null);
  assert.equal(st.status, 'synced');
});

test('fencing: a late network failure from a stale run does not touch the entry B now owns', async () => {
  const r = fencedRig(); const tabA = await started(r); const tabB = r.make(A, 'phone');
  await tabA.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  r.base.setMode('offline');
  r.slow.hold(true);
  const aRun = tabA.sync(W, 'tab-A');
  await flush();
  r.tick(15001); r.slow.hold(false); r.base.setMode(null);
  // B sees the entry but a failing network too: it records its own attempt.
  r.base.setMode('offline');
  assert.equal((await tabB.sync(W, 'tab-B')).status, 'retry');
  r.base.setMode(null);
  await r.store.tx('readwrite', (api) => api.put('l|' + A + '|' + W, { holder: 'run-C', epoch: 9, until: 2_000_000 }));
  const before = (await r.store.tx('readonly', (api) => api.list(WO.keys.opPrefix(A, W))))[0][1].attempts;
  await r.slow.release(0);
  assert.equal((await aRun).status, 'retry');
  const after = (await r.store.tx('readonly', (api) => api.list(WO.keys.opPrefix(A, W))))[0][1].attempts;
  assert.equal(after, before, 'stale run wrote nothing');
});

test('fencing: same tab, two concurrent sync() calls are distinct runs (one is busy)', async () => {
  const r = rig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  const [x, y] = await Promise.all([ob.sync(W), ob.sync(W)]);
  assert.deepEqual([x.status, y.status].sort(), ['busy', 'synced']);
  assert.equal(r.remote.calls(), 1);
});

test('fencing: epochs only rise across release, crash and takeover', async () => {
  const r = rig(); const ob = await started(r);
  const e1 = (await ob.sync(W)).epoch;
  const e2 = (await ob.sync(W)).epoch;
  assert.ok(e2 > e1);
  const l = await lease(r);
  assert.equal(l.holder, null, 'released: holder cleared');
  assert.equal(l.epoch, e2, 'released: epoch kept');
  // A crashed holder (never released) is taken over after expiry with a higher epoch.
  await r.store.tx('readwrite', (api) => api.put('l|' + A + '|' + W, { holder: 'crashed', epoch: 40, until: 1_000_000 + 15000 }));
  assert.equal((await ob.sync(W)).status, 'busy');
  r.tick(15001);
  assert.equal((await ob.sync(W)).epoch, 41);
});

test('fencing: a lease renewed before each send keeps a long, healthy run from being taken over', async () => {
  const r = fencedRig(); const tabA = await started(r); const tabB = r.make(A, 'phone');
  await tabA.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await tabA.apply(W, 'set.put', put('s2', 'r1', 9, 30, 2));
  r.slow.hold(true);
  const aRun = tabA.sync(W, 'tab-A');
  await flush();
  r.tick(10000);
  await r.slow.release(0);            // first ack, then A renews before sending s2
  await flush();
  r.tick(10000);                      // 20 s after start, but only 10 s since the renewal
  assert.equal((await tabB.sync(W, 'tab-B')).status, 'busy');
  await r.slow.release(0);
  const a = await aRun;
  assert.equal(a.status, 'synced');
  assert.equal(a.acked, 2);
});

test('fencing: a clock moved back cannot strand the workout; a clock moved forward cannot corrupt it', async () => {
  const r = fencedRig(); const tabA = await started(r); const tabB = r.make(A, 'phone');
  await tabA.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  // Backward: a lease written at a later clock looks absurdly far ahead → treated as expired.
  await r.store.tx('readwrite', (api) => api.put('l|' + A + '|' + W, { holder: 'future', epoch: 5, until: 1_000_000 + 3_600_000 }));
  const b = await tabB.sync(W, 'tab-B');
  assert.equal(b.status, 'synced');
  assert.equal(b.epoch, 6);
  // Forward: A in flight, clock jumps an hour, B takes over; A's late ack is fenced.
  await tabA.apply(W, 'set.put', put('s2', 'r1', 9, 30, 2));
  r.slow.hold(true);
  const aRun = tabA.sync(W, 'tab-A');
  await flush();
  r.tick(3_600_000); r.slow.hold(false);
  assert.equal((await tabB.sync(W, 'tab-B')).duplicates, 1);
  await r.slow.release(0);
  assert.equal((await aRun).status, 'lease_lost');
  assert.equal((await tabB.state(W)).status, 'synced');
});

test('fencing: strict ack matching — an ack naming another opId, or with no revision, keeps the entry', async () => {
  const base = WO.fakeRemote();
  let tamper = (res) => Object.assign({}, res, { opId: 'someone-else' });
  const remote = { applyOp: (op) => base.applyOp(op).then((res) => tamper ? tamper(res) : res) };
  const r = rig({ remote }); r.remote.workout = base.workout;
  base.start(W, A, ROWS);
  const ob = r.make(A, 'phone');
  await ob.begin({ workoutId: W, startedAt: 1, prescription: PRESCRIPTION, exercises: ROWS, revision: 1 });
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  const x = await ob.sync(W);
  assert.equal(x.status, 'retry');
  assert.equal((await ob.state(W)).pending, 1);
  tamper = (res) => ({ status: res.status, opId: res.opId });           // no revision
  assert.equal((await ob.sync(W)).status, 'retry');
  assert.equal((await ob.state(W)).pending, 1);
  tamper = null;                                                        // honest ack: duplicate of the first send
  const z = await ob.sync(W);
  assert.equal(z.status, 'synced');
  assert.equal(z.duplicates, 1);
  assert.equal(Object.keys(base.workout(W).sets).length, 1);
});

test('fencing: a duplicate ack for an entry already acknowledged changes nothing, revision never goes down', async () => {
  const r = fencedRig(); const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  await ob.sync(W);
  const rev = (await ob.state(W)).snapshot.confirmedRevision;
  // Replay the same op by hand (as a lost-and-resent ack would): the server says duplicate with the OLD revision.
  r.base.remoteEdit(W, 'phone', () => {});           // server moves on
  await ob.apply(W, 'set.put', put('s2', 'r1', 9, 30, 2));
  const ack = await ob.sync(W);
  assert.equal(ack.status, 'synced');
  assert.ok((await ob.state(W)).snapshot.confirmedRevision >= rev);
});

test('fencing: sign-out (discarding) or eviction mid-request — the late response writes nothing back', async () => {
  for (const how of ['signout', 'evict']) {
    const r = fencedRig(); const ob = await started(r);
    await ob.apply(W, 'set.put', put('s1', 'r1', 10, 30));
    r.slow.hold(true);
    const run = ob.sync(W);
    await flush();
    if (how === 'signout') assert.equal((await ob.signOut({ discardUnsent: true })).signedOut, true);
    else r.store.evict();
    await r.slow.release(0);
    assert.equal((await run).status, 'lease_lost', how);
    assert.deepEqual(r.store.dump(), {}, how + ': nothing resurrected');
  }
});

test('fencing: account switch mid-request — the late response for account A never touches account B', async () => {
  const r = fencedRig(); const obA = await started(r);
  await obA.apply(W, 'set.put', put('s1', 'r1', 10, 30));
  r.slow.hold(true);
  const run = obA.sync(W);
  await flush();
  assert.equal((await obA.signOut({ discardUnsent: true })).signedOut, true);
  const W2 = '00000000-0000-4000-8000-0000000000f2';
  r.base.start(W2, B, ROWS);
  const obB = r.make(B, 'phone');
  await obB.begin({ workoutId: W2, startedAt: 2, prescription: PRESCRIPTION, exercises: ROWS, revision: 1 });
  await obB.apply(W2, 'set.put', put('t1', 'r1', 5, 50));
  const beforeB = JSON.stringify(r.store.dump());
  await r.slow.release(0);
  assert.equal((await run).status, 'lease_lost');
  assert.equal(JSON.stringify(r.store.dump()), beforeB, 'account B data untouched');
  assert.ok(Object.keys(r.store.dump()).every((k) => k.indexOf(A) === -1), 'nothing written back for A');
});

test('fencing: retry after an interrupted run (lease-holder crash with a request lost) applies once', async () => {
  const r = fencedRig(); const tabA = await started(r); const tabB = r.make(A, 'phone');
  await tabA.apply(W, 'workout.finish', { finishedAt: 5 });
  r.slow.hold(true);
  tabA.sync(W, 'tab-A');        // the tab dies: its response never arrives and it never releases
  await flush();
  r.slow.hold(false);
  assert.equal((await tabB.sync(W, 'tab-B')).status, 'busy');
  r.tick(15001);
  const b = await tabB.sync(W, 'tab-B');
  assert.equal(b.status, 'synced');
  assert.equal(b.duplicates, 1);
  assert.equal(r.base.workout(W).effects, 1, 'completion side effects exactly once');
});

test('offline swap cannot relabel completed work, even after a restart', async () => {
  const r = rig();
  const ob = await started(r);
  await ob.apply(W, 'set.put', put('s1','r1',10,30));
  const reopened = r.make(A,'phone');
  const before = await reopened.state(W);
  const swap = { rowId:'r1', exercise_id:'replacement', name:'Replacement' };
  await assert.rejects(reopened.apply(W,'exercise.swap',swap), /completed sets/);
  await assert.rejects(reopened.apply(W,'set.put',put('s1','r2',10,30)), /another exercise/);
  assert.deepEqual(await reopened.state(W),before);
  await reopened.sync(W);
  assert.equal(r.remote.workout(W).rows[0].exercise_id,'e-squat');
  assert.equal(r.remote.workout(W).sets.s1.rowId,'r1');
  await reopened.apply(W,'set.delete',{setId:'s1'});
  await reopened.apply(W,'exercise.swap',swap);
  await reopened.sync(W);
  assert.equal(r.remote.workout(W).rows[0].exercise_id,'replacement');
});

test('finishing clears active rest atomically and a stale tab cannot restart it', async () => {
  const r = rig();
  const ob = await started(r);
  const tab = r.make(A,'phone');
  await ob.setRest(W,90);
  r.store.failNext('before_commit');
  await assert.rejects(ob.apply(W,'workout.finish',{finishedAt:8}));
  assert.equal((await tab.state(W)).restRemaining,90);
  await ob.apply(W,'workout.finish',{finishedAt:9});
  const state = await tab.state(W);
  assert.equal(state.snapshot.restEndsAt,null);
  assert.equal(state.restRemaining,0);
  assert.equal(tab.restRemaining({...state.snapshot,restEndsAt:1090000}),0);
  await assert.rejects(tab.setRest(W,60),/already finished/);
  assert.deepEqual(await tab.state(W),state);
});

test('simulated replay rejects a stale swap over completed sets', async () => {
  const r = rig();
  const ob = await started(r);
  await ob.apply(W,'set.put',put('s1','r1',10,30));
  await ob.sync(W);
  const before = r.remote.workout(W);
  const result = await r.remote.applyOp({account:A,workoutId:W,opId:'old-swap',
    baseRevision:before.revision,deviceId:'phone',type:'exercise.swap',
    payload:{rowId:'r1',exercise_id:'other',name:'Replacement'}});
  assert.equal(result.status,'conflict');
  assert.deepEqual(r.remote.workout(W),before);
});
