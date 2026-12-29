// body-map.test.js — the figure on the Progress page, and the waist window the
// Coach snapshot reads. Regions, numbers, saving and wiring: body-progress.test.js.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const B = require('./body-map.js');
const M = require('./metrics.js');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const regions = (view) => new Set([...B.figureSVG(view).matchAll(/data-region="(\w+)"/g)].map((m) => m[1]));

test('map: each muscle belongs to the measurement that covers it', () => {
  const want = {
    front: { 'front-traps': 'traps', 'front-shoulder': 'shoulders', 'side-shoulder': 'shoulders',
      'upper-chest': 'chest', chest: 'chest', biceps: 'arm', triceps: 'arm', neck: 'neck' },
    back: { 'upper-traps': 'traps', 'lower-traps': 'traps', 'rotator-cuff': 'back',
      'rear-shoulder': 'shoulders', 'side-shoulder': 'shoulders', lats: 'back',
      'triceps-long': 'arm', 'triceps-outer': 'arm', glutes: 'hips', 'lower-back': 'waist' },
  };
  for (const view of ['front', 'back']) {
    const got = Object.fromEntries([...B.figureSVG(view).matchAll(/data-region="([\w-]+)" data-muscle="([\w-]+)"/g)].map((m) => [m[2], m[1]]));
    for (const [muscle, region] of Object.entries(want[view])) assert.strictEqual(got[muscle], region, `${view} ${muscle}`);
  }
});

test('map: shoulders lights the deltoids and nothing else', () => {
  for (const view of ['front', 'back']) {
    const lit = [...B.figureSVG(view).matchAll(/data-region="shoulders" data-muscle="([\w-]+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual([...new Set(lit)].sort(), [view === 'back' ? 'rear-shoulder' : 'front-shoulder', 'side-shoulder']);
  }
});

test('map: gradient ids are unique and every reference resolves', () => {
  // The tape's own gradient is added by body-avatar.js.
  const html = B.DEFS + B.figureSVG('front') + B.figureSVG('back') + read('body-avatar.js').match(/<linearGradient id="bpTape">/)[0];
  const ids = [...html.matchAll(/ id="(\w+)"/g)].map((m) => m[1]);
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const m of (html + read('body-map.css')).matchAll(/url\(#(\w+)\)/g)) assert.ok(ids.includes(m[1]), m[1]);
});

test('map: labels are the control, large enough, and the drawing is hidden from assistive technology', () => {
  const js = read('body-avatar.js'), css = read('body-map.css');
  assert.match(js, /<svg class="bm-svg"[^>]*aria-hidden="true"/);
  assert.match(js, /<button type="button" class="bp-label/);
  const label = css.match(/\n\.bp-label \{([^}]*)\}/)[1];
  assert.ok(+label.match(/min-height: (\d+)px/)[1] >= 44 && +label.match(/min-width: (\d+)px/)[1] >= 44);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.bm-view \{ animation: none; \}/);
});

/* ── The number and the chart describe the same entries ─────────────────── */

const ago = (n) => {
  const d = new Date(); d.setDate(d.getDate() - n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const log = (n, waist) => ({ logged_on: ago(n), waist_in: waist });

test('window: keeps real entries inside the range, oldest first', () => {
  const logs = [log(0, 33.5), log(20, 34), log(3, null), log(60, 36)];
  const w = M.msWindow(logs, 'waist_in', 30);
  assert.deepStrictEqual(w.rows.map((r) => r.waist_in), [34, 33.5]);
  assert.strictEqual(w.change, -0.5);
  assert.strictEqual(w.spanDays, 20, 'the real days between entries, not the range');
  assert.strictEqual(M.msWindow(logs, 'waist_in', 0).rows.length, 3, 'All keeps every entry');
});

test('window: fewer than two entries claims no change', () => {
  for (const logs of [null, [], [log(0, 33)], [log(0, 33), log(40, 35)]]) {
    const w = M.msWindow(logs, 'waist_in', 30);
    assert.strictEqual(w.change, null);
    assert.strictEqual(w.spanDays, null);
  }
});

test('window: the Coach snapshot figure reads the same definition', () => {
  const logs = [log(0, 33.5), log(12, 34), log(29, 34.5), log(45, 36)];
  assert.strictEqual(M.msStats(logs, 'waist_in').change30, M.msWindow(logs, 'waist_in', 30).change);
  assert.strictEqual(M.msStats(logs, 'waist_in').change30, -1);
  assert.strictEqual(M.msStats([log(40, 34)], 'waist_in').current, 34, 'latest is kept outside the window');
});

/* ── Page wiring ────────────────────────────────────────────────────────── */
