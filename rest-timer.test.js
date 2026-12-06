/* rest-timer.test.js — rest-period persistence (roadmap §10.18, QA-11).
 *
 * Two layers:
 *   1. rest-timer.js on its own (save / restore / expiry / sweep).
 *   2. workout.html's real startRest / stopRest / restoreRest, extracted from
 *      the page and run against a fake clock, storage and DOM, through the
 *      scenarios the owner asked to validate: navigation, reload, closing and
 *      reopening, normal expiry, Done Resting, un-ticking a set, finishing,
 *      discarding, and no stale timer in a different workout.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RT = require('./rest-timer.js');

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => Array.from(m.keys())[i] ?? null,
    get length() { return m.size; },
    _map: m
  };
}

const T0 = 1_800_000_000_000;

// ── 1. The module ────────────────────────────────────────────────────────────
test('save then restore returns the same start while the rest is active', () => {
  const st = memoryStorage();
  RT.save(st, 'w1', T0);
  assert.strictEqual(RT.restore(st, 'w1', T0 + 75_000), T0);
  assert.strictEqual(RT.elapsedSec(T0, T0 + 75_000), 75);
});

test('a rest expires after EXPIRE_SEC and is removed, never restarted', () => {
  const st = memoryStorage();
  RT.save(st, 'w1', T0);
  assert.strictEqual(RT.EXPIRE_SEC, 15 * 60);
  assert.strictEqual(RT.restore(st, 'w1', T0 + RT.EXPIRE_SEC * 1000 - 1), T0);
  assert.strictEqual(RT.restore(st, 'w1', T0 + RT.EXPIRE_SEC * 1000), null);
  assert.strictEqual(st.getItem(RT.key('w1')), null, 'expired rest is cleared');
});

test('a long but real rest is never cut short (rest is a default, not a limit)', () => {
  // The longest prescribed rest is 180 s; ten minutes later it is still restored.
  const st = memoryStorage();
  RT.save(st, 'w1', T0);
  assert.strictEqual(RT.restore(st, 'w1', T0 + 10 * 60_000), T0);
});

test('unreadable or future starts are discarded', () => {
  const st = memoryStorage();
  st.setItem(RT.key('w1'), 'garbage');
  assert.strictEqual(RT.restore(st, 'w1', T0), null);
  st.setItem(RT.key('w2'), String(T0 + 5 * 60_000));      // five minutes in the future
  assert.strictEqual(RT.restore(st, 'w2', T0), null);
  st.setItem(RT.key('w3'), String(T0 + 30_000));            // small clock skew is tolerated
  assert.strictEqual(RT.restore(st, 'w3', T0), T0 + 30_000);
  assert.strictEqual(RT.elapsedSec(T0 + 30_000, T0), 0, 'never negative');
});

test('a different workout never reads another workout\'s rest', () => {
  const st = memoryStorage();
  RT.save(st, 'w1', T0);
  assert.strictEqual(RT.restore(st, 'w2', T0 + 1000), null);
  assert.strictEqual(RT.restore(st, 'w1', T0 + 1000), T0, 'w1 untouched');
});

test('sweep removes only other workouts\' expired rests, never an active one', () => {
  const st = memoryStorage();
  RT.save(st, 'old', T0 - RT.EXPIRE_SEC * 1000 - 1);
  RT.save(st, 'other-active', T0 - 30_000);
  RT.save(st, 'current', T0 - RT.EXPIRE_SEC * 1000 - 1);   // current is restore()'s job
  st.setItem('wkt_start_x', '123');                         // other keys untouched
  const removed = RT.sweep(st, 'current', T0);
  assert.strictEqual(removed, 1);
  assert.strictEqual(st.getItem(RT.key('old')), null);
  assert.ok(st.getItem(RT.key('other-active')));
  assert.ok(st.getItem(RT.key('current')));
  assert.strictEqual(st.getItem('wkt_start_x'), '123');
});

test('storage failures never throw', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); },
    removeItem() { throw new Error('x'); }, key() { throw new Error('x'); }, length: 1 };
  assert.strictEqual(RT.save(broken, 'w1', T0), false);
  assert.strictEqual(RT.restore(broken, 'w1', T0), null);
  assert.doesNotThrow(() => RT.clear(broken, 'w1'));
  assert.strictEqual(RT.sweep(broken, 'w1', T0), 0);
  assert.strictEqual(RT.restore(null, 'w1', T0), null);
});

// ── 2. The page's real functions ─────────────────────────────────────────────
const HTML = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');

function extract(name) {
  let start = HTML.indexOf('  function ' + name + '(');
  if (start < 0) start = HTML.indexOf('  async function ' + name + '(');
  assert.ok(start >= 0, name + ' not found in workout.html');
  let i = HTML.indexOf('{', start), depth = 0;
  for (; i < HTML.length; i++) {
    if (HTML[i] === '{') depth++;
    else if (HTML[i] === '}' && --depth === 0) break;
  }
  return HTML.slice(start, i + 1);
}

// A page session: fake clock, timers, DOM and the device's localStorage
// (which outlives the page, like the real one).
function openPage(storage, clock, workoutId) {
  const els = {
    restStrip: { classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); } } },
    restTime: { textContent: '0:00' }
  };
  const intervals = new Map(); let nextId = 1;
  const ctx = {
    RestTimer: RT,
    localStorage: storage,
    Date: { now: () => clock.now },
    Math, Number, String,
    document: { getElementById: (id) => els[id] },
    setInterval: (fn) => { const id = nextId++; intervals.set(id, fn); return id; },
    clearInterval: (id) => { intervals.delete(id); },
    currentWorkout: { id: workoutId },
    restInterval: null, restStart: null
  };
  vm.createContext(ctx);
  vm.runInContext([extract('startRest'), extract('stopRest'), extract('restoreRest')].join('\n'), ctx);
  return {
    ctx, els,
    tick() { Array.from(intervals.values()).forEach((fn) => fn()); },
    showing() { return els.restStrip.classList.set.has('show'); },
    shown() { return els.restTime.textContent; },
    load() { vm.runInContext('restoreRest()', ctx); }             // showActiveView → restoreRest
  };
}

test('page: completing a set starts and saves a rest; leaving and returning restores it', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p1 = openPage(st, clock, 'w1');
  p1.load();
  vm.runInContext('startRest()', p1.ctx);                         // set completed
  assert.ok(p1.showing());
  clock.now += 5_000;                                             // to Home and back ~5 s later
  const p2 = openPage(st, clock, 'w1');                           // new page load (navigation / reload / reopen)
  p2.load();
  assert.ok(p2.showing(), 'rest strip restored');
  assert.strictEqual(p2.shown(), '0:05', 'continues from the original start, not 0:00');
  clock.now += 60_000; p2.tick();
  assert.strictEqual(p2.shown(), '1:05');
});

test('page: closing and reopening the app after a minute resumes the same rest', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p1 = openPage(st, clock, 'w1'); p1.load();
  vm.runInContext('startRest()', p1.ctx);
  clock.now += 95_000;
  const p2 = openPage(st, clock, 'w1'); p2.load();
  assert.strictEqual(p2.shown(), '1:35');
});

test('page: a rest expires normally while open, and is not restored afterwards', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p = openPage(st, clock, 'w1'); p.load();
  vm.runInContext('startRest()', p.ctx);
  clock.now += RT.EXPIRE_SEC * 1000; p.tick();
  assert.ok(!p.showing(), 'expired rest disappears');
  assert.strictEqual(st.getItem(RT.key('w1')), null);
  const p2 = openPage(st, clock, 'w1'); p2.load();
  assert.ok(!p2.showing(), 'not restarted on return');
});

test('page: a rest that expired while away is not shown on return', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p1 = openPage(st, clock, 'w1'); p1.load();
  vm.runInContext('startRest()', p1.ctx);
  clock.now += RT.EXPIRE_SEC * 1000 + 1;
  const p2 = openPage(st, clock, 'w1'); p2.load();
  assert.ok(!p2.showing());
  assert.strictEqual(st.getItem(RT.key('w1')), null);
});

for (const [label, how] of [['Done Resting', 'stopRest()'], ['un-ticking the set', 'stopRest()'],
  ['finishing the workout', 'stopRest()'], ['discarding the workout', 'stopRest()']]) {
  test('page: ' + label + ' ends the rest and it never comes back', () => {
    const st = memoryStorage(); const clock = { now: T0 };
    const p1 = openPage(st, clock, 'w1'); p1.load();
    vm.runInContext('startRest()', p1.ctx);
    clock.now += 20_000;
    vm.runInContext(how, p1.ctx);
    assert.ok(!p1.showing());
    assert.strictEqual(st.getItem(RT.key('w1')), null);
    const p2 = openPage(st, clock, 'w1'); p2.load();
    assert.ok(!p2.showing());
  });
}

test('page: a new rest replaces the previous one (next set completed)', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p = openPage(st, clock, 'w1'); p.load();
  vm.runInContext('startRest()', p.ctx);
  clock.now += 40_000;
  vm.runInContext('startRest()', p.ctx);
  assert.strictEqual(p.shown(), '0:00');
  assert.strictEqual(st.getItem(RT.key('w1')), String(T0 + 40_000));
});

test('page: a stale rest from one workout never appears in another', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const a = openPage(st, clock, 'workout-A'); a.load();
  vm.runInContext('startRest()', a.ctx);
  clock.now += 10_000;
  const b = openPage(st, clock, 'workout-B'); b.load();          // e.g. a Quick Session
  assert.ok(!b.showing(), 'workout B shows no rest');
  assert.ok(st.getItem(RT.key('workout-A')), 'workout A\'s active rest is not cancelled');
});

test('page: restoring twice in one page keeps the same start (no restart)', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p = openPage(st, clock, 'w1'); p.load();
  vm.runInContext('startRest()', p.ctx);
  clock.now += 30_000;
  p.load();                                                        // showActiveView runs again
  assert.strictEqual(p.shown(), '0:30');
});

// ── Wiring ───────────────────────────────────────────────────────────────────
test('workout.html loads rest-timer.js and wires save, clear and restore', () => {
  assert.ok(HTML.includes('<script src="rest-timer.js"></script>'));
  assert.ok(HTML.indexOf('<script src="rest-timer.js"></script>') < HTML.indexOf('function startRest('));
  assert.match(extract('showActiveView'), /startTimer\(\);\s*restoreRest\(\);/);
  assert.match(extract('startRest'), /RT\.save\(localStorage, wid, restStart\)/);
  assert.match(extract('stopRest'), /RestTimer\.clear\(localStorage, currentWorkout\.id\)/);
  // Finishing and discarding still end the rest through stopRest.
  assert.match(extract('discardWorkout'), /stopRest\(\);/);
  const finish = HTML.slice(HTML.indexOf('This workout was already finished.'));
  assert.match(finish.slice(0, 1200), /stopRest\(\);/);
});

// ── PWA and offline behaviour ────────────────────────────────────────────────
test('rest-timer.js is never cached by the service worker (pass-through like every page script)', () => {
  const P = require('./sw-policy.js');
  assert.strictEqual(P.isAllowlistedPath('/rest-timer.js'), false);
  assert.ok(!P.STATIC_ALLOWLIST.some((u) => /\.js$/.test(u)), 'no script is ever in the static cache');
});

test('page: if rest-timer.js failed to load, the rest timer still runs as before (no persistence)', () => {
  const st = memoryStorage(); const clock = { now: T0 };
  const p = openPage(st, clock, 'w1');
  p.ctx.RestTimer = undefined;
  vm.runInContext('var RestTimer = undefined;', p.ctx);
  vm.runInContext('restoreRest(); startRest()', p.ctx);
  assert.ok(p.showing());
  clock.now += 12_000; p.tick();
  assert.strictEqual(p.shown(), '0:12');
  vm.runInContext('stopRest()', p.ctx);
  assert.ok(!p.showing());
  assert.strictEqual(st.length, 0, 'nothing saved without the module');
});

test('a future countdown can build on the saved start and keep counting up past the target', () => {
  // 4.8.3 shows target − elapsed until the target, then counts up; only the start is stored.
  const st = memoryStorage();
  RT.save(st, 'w1', T0);
  const start = RT.restore(st, 'w1', T0 + 150_000);
  const target = 120;
  const elapsed = RT.elapsedSec(start, T0 + 150_000);
  assert.strictEqual(elapsed - target, 30, 'past the target it keeps counting up from the same start');
  assert.deepStrictEqual(Object.keys(st._map.size ? Object.fromEntries(st._map) : {}), [RT.key('w1')]);
  assert.strictEqual(st.getItem(RT.key('w1')), String(T0), 'only the start is stored');
});
