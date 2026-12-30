'use strict';
/* The pre-workout sheet opens on the page the person is on, and Back, Forward and reload bring them back to
 * where they were. These pin the decisions; real gestures on an iPhone are checked by hand
 * (docs/pre-workout-sheet/release.md). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const SO = require('./session-open.js'), SH = require('./start-handoff.js'), PS = require('./page-state.js');

const STARTS = ['app.html', 'program.html', 'program-bodyweight.html', 'program-fat-loss.html', 'program-glute-builder.html', 'program-muscle-gain.html'];

test('every page with a Program Start link opens the shared sheet in place', () => {
  const linking = fs.readdirSync(__dirname).filter((f) => f.endsWith('.html') && f !== 'workout.html'
    && /workout\.html\?program=|program-state\.js/.test(read(f)) && /href/.test(read(f)) && /id="(todayCta|startBtn|startTodayBtn)"/.test(read(f)));
  assert.deepStrictEqual(linking.sort(), STARTS.slice().sort());
  for (const f of STARTS) assert.match(read(f), /<script src="session-open\.js" defer><\/script>/, f);
  assert.doesNotMatch(read('workout.html'), /<script src="session-open\.js/, 'Train opens the sheet itself');
});

test('only a Start link is taken over; every other link keeps working as a link', () => {
  const base = 'https://x.test/program.html?slug=home_strength';
  assert.deepStrictEqual(SO.wanted('workout.html?program=home_strength&session=full_a&mode=optional', base), { program: 'home_strength', session: 'full_a', mode: 'optional' });
  assert.strictEqual(SO.wanted('/workout?program=a&session=b&mode=progression', base).mode, 'progression');
  assert.strictEqual(SO.wanted('workout.html?program=a&session=b&mode=anything', base).mode, 'optional', 'never progression by accident');
  for (const href of ['workout.html', 'workout.html?pane=programs', 'workout.html?program=a', 'workout.html?template=1', 'my-workout.html?program=a&session=b',
    'https://evil.test/workout.html?program=a&session=b', 'app.html?program=a&session=b', 'javascript:void 0', '']) assert.strictEqual(SO.wanted(href, base), null, href);
  assert.strictEqual(SO.linkFor({ program: 'a&b', session: 'c d', mode: 'optional' }, { length: 45, start: null }), 'workout.html?program=a%26b&session=c%20d&mode=optional&length=45');
});

test('one builder and one Start: the in-place sheet has neither of its own', () => {
  const src = read('session-open.js'), page = read('workout.html');
  assert.match(src, /programSessionSettings\(w\.program, w\.session, w\.mode, access\.session, \{\}\)/);
  assert.match(page, /await programSessionSettings\(programSlug, sessionKey, mode, session, \{/);
  assert.doesNotMatch(src, /\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(/, 'reads only');
  assert.doesNotMatch(read('session-source.js'), /\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(/, 'reads only');
  assert.doesNotMatch(src, /WorkoutDuration\.build|applySteps/);
  for (const [file, name] of SO.FILES) { assert.ok(fs.existsSync(path.join(__dirname, file)), file); if (name) assert.match(read(file), new RegExp('\\b' + name + '\\b'), file); }
  // An open workout, no access, or an unreadable answer: the link opens workout.html, which has the guards.
  assert.match(src, /if \(got\[0\] \|\| !access\.allowed \|\| !profile \|\| !catalog\.length\) return null;/);
  assert.match(src, /return !!res\.error \|\| !Array\.isArray\(res\.data\) \|\| res\.data\.length > 0;/, 'unknown counts as open');
});

test('Home/Gym: the in-place sheet shows the gym version only, so its switch must bring this along', () => {
  // While the switch is off no session has another version. Turning it on without giving session-open.js the same
  // `pilot` as workout.html would preview the gym version at home. (Start would refuse it, but must not get there.)
  assert.match(read('workout.html'), /var ADAPTIVE_EQUIPMENT_GATE = false;/, 'before activation: pass opts.pilot in session-open.js, then update this test');
});

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
const START = { user: 'u1', program: 'p', session: 's', mode: 'optional', min: 45, setup: null, equipment: null, signature: '[]' };
const want = (code, o) => ({ code, user: 'u1', program: 'p', session: 's', mode: 'optional', ...o });

test('a confirmed Start works once', () => {
  const m = memory(), code = SH.give(m, START, 1000);
  const got = SH.take(m, want(code), 2000);
  assert.strictEqual(got.min, 45);
  assert.strictEqual(SH.take(m, want(code), 2001), null, 'a reload never starts it again');
});

test('a link alone, another person, another workout or an old code never starts anything, and uses the code up', () => {
  for (const [w, now, why] of [[want('guess'), 2000, 'guessed'], [want(null), 2000, 'none'], [want('*', { user: 'u2' }), 2000, 'person'], [want('*', { session: 't' }), 2000, 'session'],
    [want('*', { program: 'q' }), 2000, 'program'], [want('*', { mode: 'progression' }), 2000, 'mode'], [want('*'), 1000 + SH.FOR_MS + 1, 'old'], [want('*'), 1, 'clock moved back']]) {
    const m = memory(), code = SH.give(m, START, 1000);
    if (w.code === '*') w.code = code;
    assert.strictEqual(SH.take(m, w, now), null, why);
    assert.strictEqual(m.getItem(SH.KEY), null, why + ': used up');
  }
  const stuck = memory(); const code = SH.give(stuck, START, 1000); stuck.removeItem = () => {};
  assert.strictEqual(SH.take(stuck, want(code), 1500), null, 'storage that cannot forget is never trusted');
  assert.strictEqual(SH.give({ setItem() { throw new Error('full'); } }, START, 1), null, 'no storage: the link opens the sheet instead');
  assert.strictEqual(SH.take({ getItem() { throw new Error('blocked'); } }, want('x'), 1), null);
});

test('workout.html takes the code before it starts, and starts through the same guarded path as its own sheet', () => {
  const page = read('workout.html');
  assert.match(page, /StartHandoff\.take\([\s\S]{0,400}openProgramLink\(progSlug, sessKey, mode, confirmed\)/);
  const open = page.slice(page.indexOf('async function openProgramLink('), page.indexOf('// The in-memory and per-workout local state'));
  assert.match(open, /if \(!confirmed\) return prepareSessionSetup\(programSlug, sessionKey, mode, true\);/, 'a plain link only opens the sheet');
  assert.strictEqual((page.match(/startConfirmed\(programSlug, sessionKey, mode, (c|confirmed)\)/g) || []).length, 3, 'defined once, used by the sheet and the link');
});

/* ── The page a visit comes back to ─────────────────────────────────────── */

test('the same screen is recognized with or without .html; another tab or Program is not the same', () => {
  const at = (p) => 'https://x.test/' + p;
  assert.ok(PS.samePage(at('workout.html?pane=programs'), at('workout?pane=programs')));
  for (const other of ['workout.html', 'workout.html?pane=workouts', 'app.html?pane=programs']) assert.ok(!PS.samePage(at('workout.html?pane=programs'), at(other)), other);
  assert.ok(!PS.samePage(at('workout.html?pane=programs'), ''), 'no referrer');
});

function visit(o) {
  const on = {}, log = [];
  const body = { style: { top: '' }, locked: false, classList: { contains: () => body.locked } };
  const win = { pageYOffset: 0, location: {}, sessionStorage: o.storage, URL, history: { state: o.state || null, length: 3, replaceState(s, t, url) { this.state = s; if (url) log.push(url); }, back() { log.push('back'); } },
    addEventListener: (n, f) => { on[n] = f; }, scrollTo: (p) => { win.pageYOffset = p.top; log.push('scroll ' + p.top); },
    document: { body, referrer: o.referrer || '', visibilityState: 'visible', addEventListener: (n, f) => { on['doc ' + n] = f; } } };
  win.window = win;
  vm.runInNewContext(read('page-state.js'), win);
  return { win, on, log, body, P: win.PageState };
}

test('Back to a rebuilt page: same place and selection. A new visit starts fresh', () => {
  const storage = memory(), a = visit({ storage });
  assert.strictEqual(a.P.returning, false);
  a.win.pageYOffset = 640; a.P.remember('session', 'full_b'); a.on.pagehide();
  const b = visit({ storage, state: a.win.history.state });
  assert.strictEqual(b.P.returning, true); assert.strictEqual(b.P.recall('session'), 'full_b');
  b.P.restoreScroll(); assert.deepStrictEqual(b.log, ['scroll 640']);
  const c = visit({ storage }); c.P.restoreScroll();
  assert.strictEqual(c.P.recall('session'), null); assert.deepStrictEqual(c.log, []);
});

test('the restored position never fights the person, and an open sheet does not count as the top', () => {
  const storage = memory(), a = visit({ storage });
  a.body.locked = true; a.body.style.top = '-300px'; a.on.pagehide();
  const b = visit({ storage, state: a.win.history.state }); b.on.touchstart(); b.P.restoreScroll();
  assert.deepStrictEqual(b.log, [], 'already scrolling');
  const c = visit({ storage, state: a.win.history.state }); c.P.restoreScroll(); assert.deepStrictEqual(c.log, ['scroll 300']);
});

test('changing the address keeps the visit', () => {
  const a = visit({ storage: memory() }), key = a.win.history.state.mmKey;
  a.P.setAddress('workout.html?pane=programs');
  assert.ok(key); assert.strictEqual(a.win.history.state.mmKey, key); assert.deepStrictEqual(a.log, ['workout.html?pane=programs']);
});

test('the ← Programs link goes back when Programs is where the person came from, and is a normal link otherwise', () => {
  const tap = (referrer) => { const v = visit({ storage: memory(), referrer }); let stopped = false;
    v.on['doc click']({ target: { closest: () => ({ href: 'https://x.test/workout.html?pane=programs' }) }, button: 0, preventDefault() { stopped = true; } });
    return [stopped, v.log]; };
  assert.deepStrictEqual(tap('https://x.test/workout.html?pane=programs'), [true, ['back']]);
  assert.deepStrictEqual(tap('https://x.test/app.html'), [false, []]);
  for (const f of STARTS.slice(1)) assert.match(read(f), /class="back-link" data-back href="workout\.html\?pane=programs">← Programs</, f);
});

test('Train keeps its tab in the address and never adds a history entry for it', () => {
  const page = read('workout.html');
  assert.match(page, /function chooseTrainPane\(pane\) \{[\s\S]{0,140}?PageState\.setAddress\([^\n]*AppNav\.trainPaneHref\(pane\)\);/);
  for (const t of ['today', 'workouts', 'programs']) assert.ok(page.includes(`onclick="chooseTrainPane('${t}')"`), t);
  assert.doesNotMatch(page, /pushState/);
  assert.match(page, /Promise\.resolve\(paneReady\)\.then\(PageState\.restoreScroll\)/, 'after the tab is drawn, not after a delay');
});

/* ── The sheet in history ───────────────────────────────────────────────── */

function sheet() {
  const on = {}, stack = [{ mmKey: 'k' }]; let at = 0, open = null; const queue = [], log = [];
  const el = { id: '', addEventListener() {}, querySelector: () => null, appendChild() {}, style: {} };
  const stub = () => ({ addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], style: { setProperty() {} }, classList: { toggle() {} }, setAttribute() {}, firstChild: {}, parentNode: { hidden: false }, insertBefore() {}, remove() {}, getAttribute: () => null });
  el.querySelector = stub;
  const win = { Promise, Object, JSON, Math, URL, console, addEventListener: (n, f) => { on[n] = f; }, location: { origin: 'https://x.test', replace: (u) => log.push('replace ' + u), assign: (u) => log.push('assign ' + u) },
    history: { get state() { return stack[at]; }, get length() { return stack.length; }, pushState(s) { stack.splice(at + 1); stack.push(s); at++; }, replaceState(s) { stack[at] = s; }, back() { queue.push(-1); } },
    document: { referrer: '', body: { appendChild() {} }, createElement: () => el, getElementById: () => el },
    MMSheet: { open: (e, o) => { open = o; }, close: (e, why) => { const o = open; open = null; if (o) o.onClose(why || 'api'); } } };
  win.window = win;
  vm.runInNewContext(read('workout-duration.js') + '\n' + read('session-setup.js'), win);
  const go = (d) => { at += d; on.popstate({}); };
  return { SS: win.SessionSetup, win, on, log, go, flush: () => { while (queue.length) go(queue.shift()); }, isOpen: () => !!open, close: (w) => win.MMSheet.close(el, w), state: () => stack[at], size: () => stack.length, at: () => at };
}
const CFG = (o) => ({ title: 'A', program: 'P', lengths: null, preferred: 60, notes: [], setups: [], resolve: () => ({ status: 'blocked', message: 'x' }), address: { program: 'p', session: 's', min: 60 }, ...o });

test('Back closes the sheet and shows the page under it; Forward brings the same workout back', () => {
  const s = sheet(), shown = []; s.SS.onReturn((a) => shown.push(a)); let closed = 0;
  s.SS.open(CFG({ onClose: () => { closed++; } }));
  assert.strictEqual(s.state().mmPreview.session, 's'); assert.strictEqual(s.state().mmKey, 'k', 'the page keeps its own record');
  s.go(-1); assert.ok(!s.isOpen()); assert.strictEqual(closed, 1); assert.deepStrictEqual(shown, []);
  s.go(1); assert.strictEqual(shown[0].session, 's');
});

test('closing by X, swipe, Escape or backdrop takes the entry away, however often it is opened', async () => {
  const s = sheet();
  for (const why of ['api', 'swipe', 'escape', 'backdrop', 'swipe', 'swipe']) {
    s.SS.open(CFG()); s.close(why);
    let ready = false; const wait = s.SS.settled().then(() => { ready = true; });
    await Promise.resolve(); assert.strictEqual(ready, false, 'a new sheet waits for the old entry');
    s.flush(); await wait;
    assert.strictEqual(s.at(), 0, why); assert.ok(!s.state().mmPreview, why);
  }
  assert.ok(s.size() <= 2, 'never more than the page and one sheet');
});

test('a reload with the sheet open does not add a second entry', () => {
  const s = sheet(); s.win.history.pushState({ mmKey: 'k', mmPreview: { program: 'p', session: 's', min: 45 } });
  s.SS.open(CFG()); assert.strictEqual(s.size(), 2);
});

test('Start leaves in place of the sheet, so Back from the workout is the page under it', () => {
  const s = sheet(); s.SS.open(CFG()); s.SS.leaveFor('workout.html?x'); assert.deepStrictEqual(s.log, ['replace workout.html?x']);
  s.go(-1); s.on.pageshow({ persisted: true }); assert.ok(!s.isOpen(), 'a page restored whole is not left on "Starting…"');
  const t = sheet(); t.SS.open(CFG({ address: null })); t.SS.leaveFor('y'); assert.deepStrictEqual(t.log, ['assign y'], 'without its own entry the page is never replaced');
});
