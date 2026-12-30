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
const FNS = ['readTodaySetupParam', 'restoreTodaySetup', 'restoreTodayKit', 'keepTodayKit', 'profileForToday', 'todaySetupOptions'];
const VARIANTS = [{ id: 'v1', program_routine_id: 'pr-1', setup: 'home', routine_id: 'r1' }];
const PILOT = { programRoutineId: 'pr-1', variants: VARIANTS };
const plain = (v) => JSON.parse(JSON.stringify(v));

function harness(o) {
  o = o || {};
  const store = Object.assign({}, o.storage || {});
  const sandbox = {
    SessionLoader: o.noLoader ? undefined : SL,
    window: { location: { search: o.search || '' } },
    URLSearchParams,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  };
  vm.createContext(sandbox);
  vm.runInContext('var ADAPTIVE_EQUIPMENT_GATE = ' + (o.on ? 'true' : 'false') + ';\n' +
    FNS.map((n) => extractFn(PAGE, n)).join('\n'), sandbox);
  return { s: sandbox, store };
}

test('flag OFF (as shipped): no place to choose, the address is ignored, nothing remembered or restored', () => {
  assert.match(PAGE, /var ADAPTIVE_EQUIPMENT_GATE = false;/);
  const h = harness({ search: '?program=muscle_gain&session=k1&setup=home', storage: { wkt_setup_w1: 'home', wkt_equip_w1: '["dumbbells"]' } });
  assert.deepStrictEqual(plain(h.s.todaySetupOptions(PILOT)), []);
  assert.strictEqual(h.s.readTodaySetupParam(), null);
  const w = { id: 'w1' };
  h.s.restoreTodaySetup(w);
  h.s.restoreTodayKit(w);
  assert.deepStrictEqual(w, { id: 'w1' });
});

test('flag ON: a place is offered only when this workout really has a version for it', () => {
  assert.deepStrictEqual(plain(harness({ on: true }).s.todaySetupOptions(PILOT)), ['gym', 'home']);
  [null, {}, { variants: [] }, { variants: null }, { variants: VARIANTS, programRoutineId: 'other' }].forEach((pilot) =>
    assert.deepStrictEqual(plain(harness({ on: true }).s.todaySetupOptions(pilot)), []));
  assert.deepStrictEqual(plain(harness({ on: true, noLoader: true }).s.todaySetupOptions(PILOT)), []);
  // The sheet draws the control from two places up, so a lone version is never shown as a choice.
  assert.match(fs.readFileSync(path.join(__dirname, 'session-setup.js'), 'utf8'), /cfg\.setups && cfg\.setups\.length > 1/);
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

test('today\'s equipment belongs to one workout: the profile object is never changed, and only a change is kept', () => {
  const h = harness({ on: true });
  const profile = { id: 'u', equipment: ['dumbbells'] };
  assert.strictEqual(h.s.profileForToday(profile, null), profile, 'untouched: the profile decides');
  assert.deepStrictEqual(plain(h.s.profileForToday(profile, ['kettlebell'])), { id: 'u', equipment: ['kettlebell'] });
  assert.deepStrictEqual(plain(h.s.profileForToday(profile, [])).equipment, [], 'nothing today is an answer');
  assert.deepStrictEqual(profile, { id: 'u', equipment: ['dumbbells'] });
  const w = { id: 'w1' };
  h.s.keepTodayKit(w, null);
  assert.ok(!('wkt_equip_w1' in h.store));
  h.s.keepTodayKit(w, ['kettlebell']);
  const later = { id: 'w1' };
  h.s.restoreTodayKit(later);
  assert.deepStrictEqual(plain(later.today_equipment), ['kettlebell']);
});

test('the page never writes the setup to the profile and wires the start paths once', () => {
  assert.ok(!/update\(\{[^}]*today_(setup|equipment)/.test(PAGE) && !/profiles'\)\.update\([^)]*(setup|equipment)/.test(PAGE));
  assert.strictEqual((PAGE.match(/readTodaySetupParam\(\)/g) || []).length, 3, 'defined once; read by the sheet and by Start');
  assert.match(PAGE, /restoreTodaySetup\(currentWorkout\);\n\s+restoreTodayKit\(currentWorkout\);/);
  assert.match(PAGE, /<script src="session-equipment.js"><\/script>\s*<script src="session-loader.js"><\/script>/);
  assert.match(PAGE, /localStorage\.setItem\('wkt_setup_' \+ workout\.id, todaySetup\)/);
});
