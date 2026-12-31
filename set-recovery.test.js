/* set-recovery.js + device-store.js — unsent set changes kept on this phone (roadmap §10.19, Stage 1).
 * One emulated database, several "phones" and tabs over the memory store, which follows IndexedDB's rules.
 * Page behavior: rep-range-flow.test.js ("kept sets:"). Real IndexedDB, killed browser: benchmarks/set-recovery-browser.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const SR = require('./set-recovery.js');
const { memoryStore } = require('./device-store.js');

const A = 'account-a', B = 'account-b', W = 'w1', X = 'we1';
const OFF = { data: null, error: { message: 'Failed to fetch', code: '' } };

// The parts of the REST API the module uses, with row security: a sign-in sees only its own rows.
function server() {
  const db = { rows: { s1: row('s1', 1), s2: row('s2', 2) }, exercise: { id: X, exercise_id: 'bench', user_exercise_id: null, exercise_name: 'Bench' },
    workout: { id: W, user_id: A, completed: false }, log: [], before: null, after: null };
  function row(id, n) { return { id, set_number: n, weight_lbs: 50, reps: null, completed: false }; }
  db.client = (net) => {
    const send = async (kind, fn) => {
      if (net.offline) return OFF;
      if (db.before) await db.before(kind);
      const seen = net.user === A;
      const res = fn(seen);
      db.log.push(kind);
      if (db.after) { const swap = await db.after(kind, res); if (swap) return swap; }
      return net.offline ? OFF : res;
    };
    return {
      auth: { getSession: async () => ({ data: { session: net.user ? { user: { id: net.user } } : null } }) },
      from: (table) => {
        let body = null, insert = null; const f = [];
        const q = {
          update(b) { body = b; return q; }, insert(b) { insert = b; return q; },
          eq(c, v) { f.push((r) => r[c] === v); return q; }, is(c) { f.push((r) => r[c] == null); return q; },
          select() { return q; },
          maybeSingle: () => send('read', (seen) => ({ error: null, data: !seen || !db.workout || !db.exercise ? null
            : Object.assign({}, db.exercise, { workouts: { id: W, user_id: A }, workout_sets: Object.values(db.rows).map((r) => ({ ...r })) }) })),
          then: (ok, no) => send(insert ? 'insert' : 'update', (seen) => {
            assert.equal(table, 'workout_sets');
            if (insert) {
              if (!seen || !db.exercise) return { data: null, error: { code: '42501', message: 'refused' } };
              if (db.rows[insert.id]) return { data: null, error: { code: '23505', message: 'duplicate' } };
              db.rows[insert.id] = { ...insert }; return { data: [{ id: insert.id }], error: null };
            }
            const hit = seen ? Object.values(db.rows).filter((r) => f.every((g) => g(r))) : [];
            hit.forEach((r) => Object.assign(r, body));
            return { data: hit.map((r) => ({ id: r.id })), error: null };
          }).then(ok, no),
        };
        return q;
      },
    };
  };
  return db;
}
// A phone: its storage outlives the app. app() is one open page; opening another one is a tab or a relaunch.
function phone(db, user) {
  const net = { user: user || A, offline: false }, store = memoryStore();
  return { net, store, app: (account, extra) => SR.create(Object.assign({ store, account: account || net.user, client: () => db.client(net) }, extra)) };
}
const set = (id) => ({ workoutId: W, workoutName: 'Push', setId: id || 's1', weId: X, exercise: 'bench', name: 'Bench', number: 1 });
const base = { weight_lbs: 50, reps: null, completed: false };
const kept = async (p) => (await p.store.tx('readonly', (t) => t.list('set|'))).map((x) => x[1]);

test('an edit is on the phone before anything is sent, and leaves it once the server holds it', async () => {
  const db = server(), p = phone(db), q = p.app();
  assert.equal(await q.edit(set(), base, { reps: 10 }), true);
  assert.equal(db.log.length, 0); assert.equal((await kept(p)).length, 1);
  assert.equal(await q.sync(), true);
  assert.equal(db.rows.s1.reps, 10); assert.equal((await kept(p)).length, 0); assert.equal(q.state().state, 'saved');
});

test('the page may change its own objects right after calling edit', async () => {
  const db = server(), p = phone(db), q = p.app(), mine = { ...base }, change = { reps: 10 };
  const done = q.edit(set(), mine, change); mine.reps = 10; change.reps = 99; await done;
  assert.deepEqual([(await kept(p))[0].base.reps, (await kept(p))[0].want.reps], [null, 10]);
});

test('forced closure offline: the next launch sends the latest values, once', async () => {
  const db = server(), p = phone(db); p.net.offline = true;
  const q = p.app();
  await q.edit(set(), base, { reps: 8 }); await q.sync();
  await q.edit(set(), { ...base, reps: 8 }, { reps: 10 }); await q.edit(set(), { ...base, reps: 10 }, { completed: true });
  assert.equal(q.state(W).state, 'pending'); assert.equal(q.state(W).count, 1);
  const again = p.app(); await again.load(); p.net.offline = false;
  const page = [{ id: X, exercise_id: 'bench', name: 'Bench', sets: [{ id: 's1', ...base }, { id: 's2', ...base }] }];
  again.overlay(W, page); assert.deepEqual(page[0].sets[0], { id: 's1', weight_lbs: 50, reps: 10, completed: true });
  assert.equal(await again.sync(), true);
  assert.deepEqual([db.rows.s1.reps, db.rows.s1.completed], [10, true]);
  const n = db.log.length; await again.sync(); assert.equal(db.log.length, n, 'nothing left to send');
});

test('closed while a send was on its way: it arrived, the answer did not, and nothing is sent twice', async () => {
  const db = server(), p = phone(db), q = p.app();
  db.after = (kind) => (kind === 'update' ? OFF : null);
  await q.edit(set(), base, { reps: 10 }); assert.equal(await q.sync(), false);
  assert.equal(db.rows.s1.reps, 10); assert.equal(q.state().state, 'pending', 'unconfirmed is not saved');
  db.after = null;
  const again = p.app(); assert.equal(await again.sync(), true);
  assert.equal(db.log.filter((k) => k === 'update').length, 1); assert.equal((await kept(p)).length, 0);
});

test('an earlier value of our own that arrived unanswered is not another device', async () => {
  const db = server(), p = phone(db), q = p.app();
  db.after = (kind) => (kind === 'update' ? OFF : null);
  await q.edit(set(), base, { reps: 10 }); await q.sync(); db.after = null;
  p.net.offline = true; await q.edit(set(), { ...base, reps: 10 }, { reps: 12 }); p.net.offline = false;
  const again = p.app(); assert.equal(await again.sync(), true); assert.equal(db.rows.s1.reps, 12);
});

test('an edit made while the previous one is being sent is kept and sent after it', async () => {
  const db = server(), p = phone(db), q = p.app();
  let second;
  db.before = async (kind) => { if (kind === 'update' && !second) { second = true; await q.edit(set(), { ...base, reps: 10 }, { reps: 11 }); } };
  await q.edit(set(), base, { reps: 10 }); assert.equal(await q.sync(), true);
  assert.equal(db.rows.s1.reps, 11); assert.equal((await kept(p)).length, 0);
});

test('no signal: many edits never queue up behind each other, and a read is not repeated by the library', async () => {
  const db = server(), p = phone(db); let reads = 0, sends = 0, turnedOff = 0;
  const slow = (r) => new Promise((ok) => setTimeout(() => ok(r), 20));
  const client = { auth: db.client(p.net).auth, from: () => { const q = { update: () => q, eq: () => q, is: () => q, select: () => q, maybeSingle: () => q.read = q,
    retry(on) { if (on === false) turnedOff++; return q; }, then: (a, b) => { if (q.read) reads++; else sends++; return slow(OFF).then(a, b); } }; return q; } };
  const q = p.app(A, { client: () => client }); const passes = [];
  for (let i = 1; i <= 12; i++) { await q.edit(set(), base, { reps: i }); passes.push(q.sync()); }
  assert.deepEqual([...new Set(await Promise.all(passes))], [false]);
  assert.ok(reads + sends <= 4, 'one pass running and one waiting, not twelve: ' + (reads + sends)); assert.equal(turnedOff, reads);
  assert.equal((await kept(p))[0].want.reps, 12);
});

test('no signal and an expired sign-in: the answer comes in about a second, not when the library gives up', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
  try {
    const db = server(), p = phone(db), q = p.app(A, { client: () => ({ auth: { getSession: () => new Promise(() => {}) } }) });
    await q.edit(set(), base, { reps: 10 }); const t = Date.now(); assert.equal(await q.sync(), false);
    assert.ok(Date.now() - t < 3000); assert.equal(q.state().state, 'pending');
  } finally { if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; }
});

test('repeated reconnection: every drop keeps the change, and the end result is one saved value', async () => {
  const db = server(), p = phone(db), q = p.app(); let i = 0;
  db.after = (kind) => (++i % 3 ? OFF : null);
  await q.edit(set('s1'), base, { reps: 9 }); await q.edit(set('s2'), base, { reps: 7 });
  let ok = false; for (let k = 0; k < 20 && !ok; k++) { ok = await q.sync(); if (!ok) assert.notEqual(q.state().state, 'saved'); }
  assert.equal(ok, true); assert.deepEqual([db.rows.s1.reps, db.rows.s2.reps], [9, 7]);
  await Promise.all([q.sync(), q.sync(), q.sync()]); assert.equal(Object.keys(db.rows).length, 2);
});

test('two tabs: the last edit wins whichever tab sends, and both end clean', async () => {
  const db = server(), p = phone(db), one = p.app(), two = p.app(); p.net.offline = true;
  await one.edit(set(), base, { reps: 8 }); await two.edit(set(), base, { reps: 10 }); await two.edit(set('s2'), base, { reps: 5 });
  p.net.offline = false;
  const done = await Promise.all([one.sync(), two.sync()]);
  assert.deepEqual(done, [true, true]); assert.deepEqual([db.rows.s1.reps, db.rows.s2.reps], [10, 5]);
  await one.load(); assert.equal(one.entries().length + two.entries().length + (await kept(p)).length, 0);
});

test('two devices: a set changed elsewhere is never overwritten; the person chooses', async () => {
  for (const mine of [true, false]) {
    const db = server(), p = phone(db); p.net.offline = true;
    await p.app().edit(set(), base, { reps: 10 });
    db.rows.s1.reps = 6; db.rows.s1.completed = true; p.net.offline = false;
    const q = p.app(); await q.sync();
    const e = q.entries()[0]; assert.equal(e.status, 'conflict'); assert.deepEqual(e.theirs, { weight_lbs: 50, reps: 6, completed: true });
    assert.equal(db.rows.s1.reps, 6); assert.equal(q.state().state, 'failed');
    await q.sync(); assert.equal(db.rows.s1.reps, 6, 'never by itself'); assert.equal((await kept(p)).length, 1);
    if (mine) { q.keepMine('s1'); await q.sync(); assert.equal(db.rows.s1.reps, 10); } else await q.forget(['s1']);
    assert.equal(db.rows.s1.reps, mine ? 10 : 6); assert.equal((await kept(p)).length, 0);
  }
});

test('two devices: "keep mine" is about the values shown; if the set moved on, it asks again', async () => {
  const db = server(), p = phone(db), q = p.app(); p.net.offline = true;
  await q.edit(set(), base, { reps: 10 }); db.rows.s1.reps = 6; p.net.offline = false; await q.sync();
  q.keepMine('s1'); db.rows.s1.reps = 7; await q.sync();
  assert.equal(db.rows.s1.reps, 7); assert.equal(q.entries()[0].status, 'conflict'); assert.equal(q.entries()[0].theirs.reps, 7);
});

test('two devices that made the same change agree without a question', async () => {
  const db = server(), p = phone(db), q = p.app(); p.net.offline = true;
  await q.edit(set(), base, { reps: 10 }); db.rows.s1.reps = 10; p.net.offline = false;
  assert.equal(await q.sync(), true); assert.equal((await kept(p)).length, 0);
});

test('a live edit on a page that is out of date is compared by the database, not only by the page', async () => {
  const db = server(), p = phone(db), q = p.app();
  db.rows.s1.reps = 6; await q.edit(set(), base, { reps: 10 }); await q.sync();
  assert.equal(db.rows.s1.reps, 6); assert.equal(q.entries()[0].status, 'conflict');
});

test('discarded, removed or swapped elsewhere: nothing is recreated, and the change waits for the person', async () => {
  const cases = { gone: (db) => { db.workout = null; }, gone2: (db) => { db.exercise = null; }, missing: (db) => { delete db.rows.s1; },
    swapped: (db) => { db.exercise.exercise_id = 'dip'; } };
  for (const [name, change] of Object.entries(cases)) {
    const db = server(), p = phone(db); p.net.offline = true; await p.app().edit(set(), base, { reps: 10 });
    change(db); p.net.offline = false;
    const q = p.app(); await q.sync(); await q.sync();
    assert.equal(q.entries()[0].status, name.replace('2', '')); assert.ok(!db.log.includes('insert') && !db.log.includes('update'), name);
    assert.equal((await kept(p)).length, 1, name + ': kept until they decide');
    if (name !== 'missing') { await q.retry('s1'); assert.ok(!db.log.includes('insert')); }
  }
});

test('several sets waited offline on an open page: each is checked against the workout as it is now', async () => {
  const db = server(), p = phone(db), q = p.app(); p.net.offline = true;
  await q.edit(set('s1'), base, { reps: 10 }); await q.edit(set('s2'), base, { reps: 9 }); await q.sync();
  db.exercise.exercise_id = 'dip'; p.net.offline = false; await q.sync();
  assert.deepEqual(q.entries().map((e) => e.status), ['swapped', 'swapped']); assert.equal(db.rows.s2.reps, null);
});

test('after a swap, an edit for the new exercise never brings the old exercise\'s values with it', async () => {
  const db = server(), p = phone(db), q = p.app(); p.net.offline = true;
  await q.edit(set(), base, { reps: 10, completed: true }); await q.sync(); db.exercise.exercise_id = 'dip'; p.net.offline = false; await q.sync();
  await q.edit(Object.assign(set(), { exercise: 'dip', name: 'Dip' }), base, { weight_lbs: 20 }); assert.equal(await q.sync(), true);
  assert.deepEqual([db.rows.s1.weight_lbs, db.rows.s1.reps, db.rows.s1.completed], [20, null, false]);
});

test('Try Again adds a removed set back under its own id, once, even when the answer is lost', async () => {
  const db = server(), p = phone(db), q = p.app(); delete db.rows.s1;
  await q.edit(set(), base, { reps: 10 }); await q.sync(); assert.equal(q.entries()[0].status, 'missing');
  db.after = (kind) => (kind === 'insert' ? OFF : null); await q.retry('s1'); db.after = null;
  await q.sync(); assert.equal(db.rows.s1.reps, 10); assert.equal(q.entries().length, 0);
});

test('a late set may land in a finished workout, which stays finished', async () => {
  const db = server(), p = phone(db); p.net.offline = true; await p.app().edit(set(), base, { reps: 10 });
  db.workout.completed = true; p.net.offline = false;
  assert.equal(await p.app().sync(), true); assert.equal(db.workout.completed, true); assert.equal(db.rows.s1.reps, 10);
});

test('account switch: the other account never sees, sends or removes these changes; they wait for their owner', async () => {
  const db = server(), p = phone(db); p.net.offline = true; await p.app(A).edit(set(), base, { reps: 10 });
  p.net.offline = false; p.net.user = B;
  const b = p.app(B); await b.load(); assert.equal(b.entries().length, 0); await b.sync(); await b.forgetWorkout(W);
  assert.equal(db.log.length, 0); assert.equal((await kept(p)).length, 1);
  // The first account's page, still open in another tab, sends nothing under the new sign-in.
  const a = p.app(A); assert.equal(await a.sync(), false); assert.equal(db.log.length, 0); assert.equal(a.entries()[0].status, null);
  p.net.user = A; assert.equal(await a.sync(), true); assert.equal(db.rows.s1.reps, 10);
});

test('account switch or sign-out in the middle of a send is not read as "removed"', async () => {
  for (const next of [B, null]) {
    const db = server(), p = phone(db), q = p.app(A);
    db.before = async () => { p.net.user = next; };
    await q.edit(set(), base, { reps: 10 }); assert.equal(await q.sync(), false);
    assert.equal(q.entries()[0].status, null); assert.equal((await kept(p)).length, 1);
    db.before = null; p.net.user = A; assert.equal(await q.sync(), true); assert.equal(db.rows.s1.reps, 10);
  }
});

test('expired sign-in: kept, not sent, and sent after signing in again', async () => {
  const db = server(), p = phone(db), q = p.app(A); p.net.user = null;
  await q.edit(set(), base, { reps: 10 }); assert.equal(await q.sync(), false); assert.equal(q.state().state, 'pending'); assert.equal(db.log.length, 0);
  p.net.user = A; assert.equal(await p.app().sync(), true); assert.equal(db.rows.s1.reps, 10);
});

test('a refusal is a problem, kept and not repeated; a corrected value is tried again', async () => {
  const db = server(), p = phone(db), q = p.app();
  db.after = (kind) => (kind === 'update' ? { data: null, error: { code: '23514', message: 'refused' } } : null);
  await q.edit(set(), base, { reps: 10 }); await q.sync(); assert.equal(q.entries()[0].status, 'refused');
  const n = db.log.length; await q.sync(); assert.equal(db.log.length, n); assert.equal((await kept(p)).length, 1);
  db.after = null; await q.edit(set(), base, { reps: 9 }); assert.equal(await q.sync(), true); assert.equal(db.rows.s1.reps, 9);
});

test('storage full, unavailable or hanging: never "kept", still sent, and Save Failed when it cannot be', async () => {
  const broken = { full: (p) => { p.store.failNext('quota'); return p.store; }, missing: () => require('./device-store.js').idbStore(null, 'x'),
    hanging: () => ({ tx: () => new Promise(() => {}) }) };
  for (const [name, make] of Object.entries(broken)) {
    const db = server(), p = phone(db); p.net.offline = true;
    const q = p.app(A, { store: make(p), storeMs: 20 });
    assert.equal(await q.edit(set(), base, { reps: 10 }), false, name);
    await q.sync();
    const s = q.state(W); assert.equal(s.state, 'failed', name); assert.equal(s.unkept, 1); assert.equal(s.problems, 0);
    p.net.offline = false; assert.equal(await q.sync(), true, name); assert.equal(db.rows.s1.reps, 10); assert.equal(q.state().state, 'saved');
  }
});

test('storage cleared by the phone while the page is open: the change stays on the page, is said not to be kept, and is still sent', async () => {
  const db = server(), p = phone(db), q = p.app(); p.net.offline = true;
  await q.edit(set(), base, { reps: 10 }); await q.sync(); p.store.evict();
  await q.sync(); assert.equal(q.state().count, 1); assert.equal(q.state().state, 'failed', 'no longer kept: say so');
  p.net.offline = false; assert.equal(await q.sync(), true); assert.equal(db.rows.s1.reps, 10);
});

test('a change removed on purpose in one tab is not sent by the other', async () => {
  const db = server(), p = phone(db), one = p.app(), two = p.app(); p.net.offline = true;
  await one.edit(set(), base, { reps: 10 }); await two.load(); await one.forget(['s1']); p.net.offline = false;
  await two.sync(); assert.equal(db.rows.s1.reps, null); assert.equal(two.entries().length, 0);
});

test('entries from a newer app version are left alone', async () => {
  const db = server(), p = phone(db), key = 'set|' + A + '|' + W + '|s1';
  await p.store.tx('readwrite', (t) => t.put(key, { v: 99, secret: 1 }));
  const q = p.app(); await q.load(); assert.equal(q.entries().length, 0);
  assert.equal(await q.edit(set(), base, { reps: 10 }), false); assert.equal(await q.sync(), true);
  assert.deepEqual(await kept(p), [{ v: 99, secret: 1 }]);
});

test('hold: a workout waiting for the Resume choice is left alone, others are sent', async () => {
  const db = server(), p = phone(db), q = p.app(); await q.edit(set(), base, { reps: 10 });
  await q.sync({ hold: W }); assert.equal(db.log.length, 0); await q.sync(); assert.equal(db.rows.s1.reps, 10);
});

test('sign-out: sent first; what cannot be sent is removed only with a yes', async () => {
  const db = server(), p = phone(db); let asked = [];
  const go = (yes) => SR.beforeSignOut(db.client(p.net), (t) => { asked.push(t); return yes; }, p.app());
  assert.equal(await go(false), true, 'nothing kept, nothing asked'); assert.equal(asked.length, 0);
  await p.app().edit(set(), base, { reps: 10 }); assert.equal(await go(false), true); assert.equal(db.rows.s1.reps, 10); assert.equal(asked.length, 0);
  p.net.offline = true; await p.app().edit(set(), { ...base, reps: 10 }, { reps: 12 });
  assert.equal(await go(false), false); assert.match(asked[0], /^1 set change hasn’t been saved/); assert.equal((await kept(p)).length, 1);
  assert.equal(await go(true), true); assert.equal((await kept(p)).length, 0);
});

test('discarding here removes only that workout’s changes', async () => {
  const db = server(), p = phone(db), q = p.app(); p.net.offline = true;
  await q.edit(set(), base, { reps: 10 }); await q.edit(Object.assign(set('s2'), { workoutId: 'w2' }), base, { reps: 5 });
  await p.app().forgetWorkout(W); assert.deepEqual((await kept(p)).map((e) => e.workoutId), ['w2']);
});

test('wiring: every page that uses it loads its parts first; sign-out asks; another account reopens the page', () => {
  for (const f of ['workout.html', 'app.html', 'profile.html']) {
    const src = fs.readFileSync(f, 'utf8'), at = ['workout-session.js', 'device-store.js', 'set-recovery.js'].map((x) => src.indexOf('<script src="' + x + '"></script>'));
    assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], f);
  }
  const sb = fs.readFileSync('supabase.js', 'utf8');
  assert.ok(sb.indexOf('SetRecovery.beforeSignOut') < sb.indexOf('auth.signOut()')); assert.match(sb, /session\.user\.id !== userId\) window\.location\.replace\('app\.html'\)/);
  assert.ok(!/from\('workout_sets'\)\s*\.update\(\{ (weight_lbs|reps|completed)/.test(fs.readFileSync('workout.html', 'utf8')), 'one set writer on the workout page');
});
