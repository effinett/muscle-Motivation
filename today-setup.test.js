/* Roadmap 4.3.9H phase 6 (draft, activation off) — today-only setup in Train and workout start, on the real
 * workout.html functions. Flag off (as shipped) nothing renders or changes. Flag on: the choice is read at Start,
 * remembered for a resume, never written to the profile, and an in-progress workout never changes it. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SL = require('./session-loader.js');

const PAGE = fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8');
function extractFn(src, name) {
  let start = src.indexOf('function ' + name + '(');
  assert.ok(start > -1, 'workout.html defines ' + name + '()');
  if (src.slice(Math.max(0, start - 6), start) === 'async ') start -= 6;
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1); }
  throw new Error('unbalanced braces in ' + name);
}
const FNS = ['readTodaySetupParam', 'restoreTodaySetup', 'todaySetupOptions', 'todaySetupHtml', 'pickTodaySetup', 'startRecommended'];
const VARIANTS = [{ id: 'v1', program_routine_id: 'pr-1', setup: 'home', routine_id: 'r1' }];

function harness(o) {
  o = o || {};
  const store = Object.assign({}, o.storage || {});
  const wrap = { innerHTML: '' };
  const nav = { href: null };
  const sandbox = {
    console: { error() {} },
    SessionLoader: o.noLoader ? undefined : SL,
    document: { getElementById: (id) => (id === 'todaySetupWrap' ? wrap : null) },
    window: { location: { search: o.search || '', set href(v) { nav.href = v; } } },
    URLSearchParams,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    encodeURIComponent,
    esc: (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  };
  sandbox.window.location = { search: o.search || '', get href() { return nav.href; }, set href(v) { nav.href = v; } };
  vm.createContext(sandbox);
  vm.runInContext('var ADAPTIVE_EQUIPMENT_GATE = ' + (o.on ? 'true' : 'false') + ';\n' +
    'var chosenTodaySetup = null; var TODAY_SETUP_LABELS = { gym: "Gym", home: "Home" };\n' +
    'var chosenWorkoutMinutes = 45; var usualWorkoutMinutes = 60;\n' +
    'var recommendedLaunch = ' + JSON.stringify(o.launch === undefined ? { slug: 'muscle_gain', key: 'k1', programRoutineId: 'pr-1', variants: VARIANTS, sess: { lengthPlan: {} } } : o.launch) + ';\n' +
    FNS.map((n) => extractFn(PAGE, n)).join('\n'), sandbox);
  return { s: sandbox, store, wrap, nav };
}

test('flag OFF (as shipped): no chips, no setup in the URL, nothing remembered or restored', () => {
  assert.match(PAGE, /var ADAPTIVE_EQUIPMENT_GATE = false;/);
  const h = harness({ search: '?program=muscle_gain&session=k1&setup=home' });
  assert.strictEqual(h.s.todaySetupHtml(), '');
  assert.strictEqual(h.s.readTodaySetupParam(), null);
  h.s.pickTodaySetup('home');
  h.s.startRecommended('muscle_gain', 'k1');
  assert.ok(!/setup=/.test(h.nav.href), h.nav.href);
  const w = { id: 'w1' };
  h.store.wkt_setup_w1 = 'home';
  h.s.restoreTodaySetup(w);
  assert.strictEqual(w.today_setup, undefined);
});

test('flag ON: chips need variants for the session; the baseline and each setup are offered; picking again clears', () => {
  const h = harness({ on: true });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(h.s.todaySetupOptions())), ['gym', 'home']);
  const html = h.s.todaySetupHtml();
  assert.match(html, /aria-label="Where are you training today"/);
  assert.match(html, />Gym</);
  assert.match(html, />Home</);
  assert.match(html, /Today only — your profile stays the same\./);
  assert.ok(!/is-on/.test(html), 'nothing is pre-selected: the profile decides until a chip is tapped');
  h.s.pickTodaySetup('home');
  assert.match(h.wrap.innerHTML, /is-on" aria-pressed="true" onclick="pickTodaySetup\('home'\)"/);
  h.s.pickTodaySetup('home');
  assert.strictEqual(h.s.chosenTodaySetup, null);
  [null, { variants: [] }, { variants: null }, { variants: VARIANTS, programRoutineId: 'other' }].forEach((launch) =>
    assert.strictEqual(harness({ on: true, launch }).s.todaySetupHtml(), ''));
  assert.strictEqual(harness({ on: true, noLoader: true }).s.todaySetupHtml(), '');
});

test('flag ON: Start carries the choice in the URL only when one was made; no choice leaves the URL as before', () => {
  const none = harness({ on: true });
  none.s.startRecommended('muscle_gain', 'k1');
  assert.strictEqual(none.nav.href, 'workout.html?program=muscle_gain&session=k1&mode=progression&length=45');
  const home = harness({ on: true });
  home.s.pickTodaySetup('gym');
  home.s.startRecommended('muscle_gain', 'k1');
  assert.strictEqual(home.nav.href, 'workout.html?program=muscle_gain&session=k1&mode=progression&length=45&setup=gym');
});

test('flag ON: the URL choice is read raw (an invalid one reaches the gate and is refused, never ignored); a resume restores the started choice only', () => {
  assert.strictEqual(harness({ on: true, search: '?setup=home' }).s.readTodaySetupParam(), 'home');
  assert.strictEqual(harness({ on: true, search: '?setup=outdoors' }).s.readTodaySetupParam(), 'outdoors');
  assert.strictEqual(harness({ on: true, search: '?program=x' }).s.readTodaySetupParam(), null);
  assert.strictEqual(harness({ on: true, search: '?setup=' }).s.readTodaySetupParam(), null);
  const h = harness({ on: true, storage: { wkt_setup_w1: 'home' } });
  const resumed = { id: 'w1' };
  h.s.restoreTodaySetup(resumed);
  assert.strictEqual(resumed.today_setup, 'home');
  const other = { id: 'w2' };
  h.s.restoreTodaySetup(other);
  assert.strictEqual(other.today_setup, undefined, 'a workout that started without a choice stays without one');
  const started = { id: 'w1', today_setup: 'gym' };
  h.s.restoreTodaySetup(started);
  assert.strictEqual(started.today_setup, 'gym', 'an already-set setup is never overwritten');
});

test('the page never writes the setup to the profile and wires the start paths once', () => {
  assert.ok(!/update\(\{[^}]*today_setup/.test(PAGE) && !/profiles'\)\.update\([^)]*setup/.test(PAGE));
  assert.strictEqual((PAGE.match(/readTodaySetupParam\(\)/g) || []).length, 2, 'defined once, used once at Start');
  assert.match(PAGE, /restoreTodaySetup\(currentWorkout\);/);
  assert.match(PAGE, /<script src="session-equipment.js"><\/script>\s*<script src="session-loader.js"><\/script>/);
  assert.match(PAGE, /localStorage\.setItem\('wkt_setup_' \+ workout\.id, todaySetup\)/);
});
