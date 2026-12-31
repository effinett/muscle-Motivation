/* benchmarks/offline-idb-browser.js — runs workout-outbox.js's IndexedDB adapter in real headless Chromium
 * (roadmap §10.19 / QA-12, WP7). Local only: a throwaway http server on 127.0.0.1 serves a blank page and the
 * module; no network beyond loopback, no production code path. Not part of npm test (needs a browser).
 *
 *   node benchmarks/offline-idb-browser.js
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const SRC = ['device-store.js', 'workout-outbox.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
const server = http.createServer((req, res) => {
  if (req.url === '/workout-outbox.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(SRC); }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><script src="/workout-outbox.js"></script>');
});

const SETUP = `(() => {
  const W = '00000000-0000-4000-8000-0000000000f1', A = '00000000-0000-4000-8000-00000000000a';
  window.__remote = window.__remote || WorkoutOutbox.fakeRemote();
  const store = WorkoutOutbox.idbStore(indexedDB, 'mm-proto');
  let n = Number(sessionStorage.n || 0);
  const ob = WorkoutOutbox.createOutbox({ store, remote: window.__remote, account: A, deviceId: 'tab-' + (window.__tab || 1),
    newId: () => 'op-' + (window.__tab || 1) + '-' + (sessionStorage.n = ++n) });
  return { W, A, store, ob };
})()`;

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(url);
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : ' — ' + JSON.stringify(detail))); };

  // 1. Atomic commit and abort in a real IndexedDB transaction.
  const r1 = await page.evaluate(`(async () => { const { W, A, store, ob } = ${SETUP};
    await ob.begin({ workoutId: W, startedAt: 1, prescription: { v: 1, items: [{ name: 'Goblet Squat', sets: 3 }] },
      exercises: [{ rowId: 'r1', exercise_id: 'e1', name: 'Goblet Squat', target_sets: 3 }], revision: 1 }); // the fake server's Start revision
    await ob.apply(W, 'set.put', { setId: 's1', rowId: 'r1', reps: 10, weight: 30, done: true, set_number: 1 });
    let aborted = false;
    try { await store.tx('readwrite', async (api) => { await api.put('s|' + A + '|' + W, { broken: true }); throw new Error('mid-transaction failure'); }); }
    catch (e) { aborted = true; }
    const st = await ob.state(W);
    return { aborted, reps: st.snapshot.sets.s1.reps, pending: st.pending, broken: !!st.snapshot.broken };
  })()`);
  check('IndexedDB: a thrown transaction is rolled back (snapshot intact)', r1.aborted && !r1.broken && r1.reps === 10 && r1.pending === 1, r1);

  // 2. Survives a full page reload (a closed and reopened app).
  await page.reload();
  const r2 = await page.evaluate(`(async () => { const { W, ob } = ${SETUP}; const st = await ob.state(W); return { pending: st.pending, reps: st.snapshot.sets.s1.reps, presc: st.snapshot.prescription.items.length }; })()`);
  check('IndexedDB: snapshot, prescription and outbox survive a reload', r2.pending === 1 && r2.reps === 10 && r2.presc === 1, r2);

  // 3. Lost response then retry against the fake server (in-page; it lives only in this page).
  const r3 = await page.evaluate(`(async () => { const { W, A, ob } = ${SETUP};
    __remote.start(W, A, [{ rowId: 'r1', exercise_id: 'e1', name: 'Goblet Squat', target_sets: 3 }]);
    __remote.setMode('lose_response');
    const first = await ob.sync(W);
    const second = await ob.sync(W);
    return { first: first.status, second: second.status, dup: second.duplicates, pending: (await ob.state(W)).pending };
  })()`);
  check('IndexedDB: lost response → retry acknowledged as duplicate, outbox empty', r3.first === 'retry' && r3.second === 'synced' && r3.dup === 1 && r3.pending === 0, r3);

  // 4. Two tabs on one origin share the store: distinct seqs, one lease holder at a time.
  const page2 = await ctx.newPage(); await page2.goto(url); await page2.evaluate('window.__tab = 2');
  await page.evaluate(`(async () => { const { W, ob } = ${SETUP}; await ob.apply(W, 'set.put', { setId: 's2', rowId: 'r1', reps: 8, weight: 30, done: true, set_number: 2 }); })()`);
  await page2.evaluate(`(async () => { const { W, ob } = ${SETUP}; await ob.apply(W, 'set.put', { setId: 's3', rowId: 'r1', reps: 7, weight: 30, done: true, set_number: 3 }); })()`);
  const seqs = await page.evaluate(`(async () => { const { W, A, store } = ${SETUP}; const ops = await store.tx('readonly', (api) => api.list('o|' + A + '|' + W + '|')); return ops.map((kv) => kv[1].seq); })()`);
  check('IndexedDB: two tabs append distinct, ordered seqs', JSON.stringify(seqs) === '[2,3]', seqs);
  const lease = await page.evaluate(`(async () => { const { W, A, store } = ${SETUP}; await store.tx('readwrite', (api) => api.put('l|' + A + '|' + W, { holder: 'tab-2', until: Date.now() + 15000 }));
    const { ob } = ${SETUP}; return (await ob.sync(W, 'tab-1')).status; })()`);
  check('IndexedDB: a tab that sees a live lease held by another tab does not sync', lease === 'busy', lease);

  // 5. Lease fencing in real IndexedDB (owner round 4 WP6): A's lease expires mid-request, B takes over and
  //    syncs, a new entry is queued, then A's late success arrives — it must change nothing.
  const r5 = await page.evaluate(`(async () => {
    const W = '00000000-0000-4000-8000-0000000000f5', A = '00000000-0000-4000-8000-00000000000a';
    const base = WorkoutOutbox.fakeRemote(); base.start(W, A, [{ rowId: 'r1', exercise_id: 'e1', name: 'Goblet Squat', target_sets: 3 }]);
    const held = []; let holding = false;
    const slow = { applyOp: (op) => { const res = base.applyOp(op); res.catch(() => {}); return holding ? new Promise((ok, no) => held.push(() => res.then(ok, no))) : res; } };
    const store = WorkoutOutbox.idbStore(indexedDB, 'mm-proto-fence');
    let t = 1000000, n = 0;
    const mk = (dev) => WorkoutOutbox.createOutbox({ store, remote: slow, account: A, deviceId: dev, clock: () => t, newId: () => dev + '-' + (++n) });
    const a = mk('tab-a'), b = mk('tab-b');
    await a.begin({ workoutId: W, startedAt: 1, exercises: [{ rowId: 'r1', exercise_id: 'e1', name: 'Goblet Squat', target_sets: 3 }], revision: 1 });
    await a.apply(W, 'set.put', { setId: 's1', rowId: 'r1', reps: 10, weight: 30, done: true, set_number: 1 });
    holding = true;
    const aRun = a.sync(W, 'A');
    for (let i = 0; i < 50 && !held.length; i++) await new Promise((r) => setTimeout(r, 5));
    t += 15001; holding = false;
    const bRes = await b.sync(W, 'B');
    await b.apply(W, 'set.put', { setId: 's2', rowId: 'r1', reps: 9, weight: 30, done: true, set_number: 2 });
    const before = await b.state(W);
    held.shift()();
    const aRes = await aRun;
    const after = await b.state(W);
    const lease = await store.tx('readonly', (api) => api.get('l|' + A + '|' + W));
    return { a: aRes.status, b: bRes.status, dup: bRes.duplicates, revBefore: before.snapshot.confirmedRevision, revAfter: after.snapshot.confirmedRevision,
      pending: after.pending, leaseHolder: lease.holder, leaseEpoch: lease.epoch, serverSets: Object.keys(base.workout(W).sets).length };
  })()`);
  check('IndexedDB: a late success from a run that lost its lease changes nothing (revision, queue, lease)',
    r5.a === 'lease_lost' && r5.b === 'synced' && r5.dup === 1 && r5.revAfter === r5.revBefore && r5.pending === 1 && r5.leaseHolder === null && r5.leaseEpoch === 2 && r5.serverSets === 1, r5);

  // 6. Persistent storage request (may be denied: never promised).
  const persisted = await page.evaluate('navigator.storage && navigator.storage.persist ? navigator.storage.persist() : "unsupported"');
  console.log('INFO  navigator.storage.persist() →', persisted, '(headless Chromium; device behaviour differs and is not established here)');
  console.log('INFO  browser', browser.version());

  await browser.close(); server.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? failed + ' failed' : 'ALL ' + results.length + ' PASS');
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); server.close(); process.exitCode = 1; });
