// body-map.test.js — the Progress body map and the numbers beside it.
//
// The map must offer every measurement the app saves, light the right muscles,
// and never present a missing or out-of-range value as a real one.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const B = require('./body-map.js');
const M = require('./metrics.js');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const PAGE = read('weight-history.html');
const regions = (view) => new Set([...B.figureSVG(view).matchAll(/data-region="(\w+)"/g)].map((m) => m[1]));

test('map: offers exactly the measurements the app saves', () => {
  const byKey = (list) => list.map((s) => `${s.key}:${s.label}`).sort();
  assert.deepStrictEqual(byKey(B.SITES), byKey(M.MS_SITES));
});

test('map: every site has muscles to light in both views', () => {
  for (const view of ['front', 'back']) {
    const have = regions(view);
    for (const s of B.sitesIn(view)) assert.ok(have.has(s.region), `${view} has ${s.region}`);
  }
});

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

test('map: chest is offered on the front only, and comes back with it', () => {
  const keys = (v) => B.sitesIn(v).map((s) => s.key);
  assert.deepStrictEqual(keys('front'), B.SITES.map((s) => s.key));
  assert.deepStrictEqual(keys('back'), B.SITES.map((s) => s.key).filter((k) => k !== 'chest_in'));
  assert.ok(!regions('back').has('chest'), 'nothing on the back is chest');
  assert.strictEqual(B.siteIn('back', 'chest_in'), 'shoulders_in');
  assert.strictEqual(B.siteIn('front', 'chest_in'), 'chest_in');
  assert.strictEqual(B.siteIn('back', 'waist_in'), 'waist_in');
  assert.strictEqual((B.calloutsSVG('back', 'shoulders_in').match(/<g class="bm-callout/g) || []).length, 6);
  assert.match(read('body-map.css'), /\.bm-site\[hidden\] \{ display: none; \}/);
  assert.ok(!/selected: msState\.site|var site = msState\.site/.test(PAGE), 'map, number and chart use the shown site');
});

test('map: every measured region is marked tappable', () => {
  const rule = read('body-map.css').match(/([^}]*)\{ cursor: pointer; \}/)[1];
  for (const s of B.SITES) assert.ok(rule.includes(`[data-region="${s.region}"]`), s.region);
});

test('measurements: every saved column is also read back', () => {
  const cols = read('metrics.js').match(/from\('measurement_logs'\)\s*\.select\('([^']+)'\)/)[1].split(', ');
  for (const s of M.MS_SITES) assert.ok(cols.includes(s.key), s.key);
});

test('map: a tapped muscle resolves to its site, and unmeasured parts to nothing', () => {
  for (const s of B.SITES) assert.strictEqual(B.siteForRegion(s.region), s.key);
  for (const r of ['traps', 'back', 'forearm', 'knee', 'calf', 'foot', '', undefined]) assert.strictEqual(B.siteForRegion(r), null);
});

test('map: markers land on the stage, on the side their label is on', () => {
  for (const s of B.SITES) {
    for (const view of ['front', 'back'].filter((v) => B.sitesIn(v).includes(s))) {
      const a = B.anchor(s, view);
      assert.ok(a.x > 0 && a.x < B.STAGE.width && a.y > 0 && a.y < B.STAGE.height, s.key);
      assert.strictEqual(Math.sign(a.x - B.STAGE.cx), s.side, `${s.key} ${view}`);
    }
  }
});

test('map: exactly one callout is highlighted, drawn over the others', () => {
  const svg = B.calloutsSVG('front', 'arm_in');
  assert.strictEqual((svg.match(/bm-callout is-on/g) || []).length, 1);
  assert.ok(svg.lastIndexOf('<g class="bm-callout') === svg.indexOf('<g class="bm-callout is-on'), 'last');
  assert.ok(!/is-on/.test(B.calloutsSVG('front', null)), 'nothing chosen, nothing lit');
});

test('map: a missing value is stated, never guessed', () => {
  const waist = B.SITES.find((s) => s.key === 'waist_in');
  assert.strictEqual(B.siteLabel(waist, 33.5), 'Waist, 33.5 inches');
  for (const v of [null, undefined, 'x']) assert.strictEqual(B.siteLabel(waist, v), 'Waist, not measured yet');
});

test('map: buttons are the control and the drawing is hidden from assistive technology', () => {
  const html = B.stageMarkup();
  assert.strictEqual((html.match(/<button type="button" class="bm-site/g) || []).length, B.SITES.length);
  assert.match(html, /<svg class="bm-svg"[^>]*aria-hidden="true"/);
  const css = read('body-map.css');
  const site = css.match(/\n\.bm-site \{([^}]*)\}/)[1];
  assert.ok(+site.match(/min-height: (\d+)px/)[1] >= 44 && +site.match(/min-width: (\d+)px/)[1] >= 44);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.bm-view, \.bm-m\.is-on \{ animation: none; \}/);
});

test('map: gradient ids are unique and every reference resolves', () => {
  const html = B.stageMarkup();
  const ids = [...html.matchAll(/ id="(\w+)"/g)].map((m) => m[1]);
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const m of (html + read('body-map.css')).matchAll(/url\(#(\w+)\)/g)) assert.ok(ids.includes(m[1]), m[1]);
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

test('progress: loads the map and keeps every way to log, edit and delete', () => {
  assert.match(PAGE, /<script src="metrics\.js"><\/script>\s*<script src="body-map\.js"><\/script>/);
  assert.match(PAGE, /<link rel="stylesheet" href="app-shell\.css">\s*<link rel="stylesheet" href="body-map\.css">/);
  for (const fn of ['msOpenModal', 'wlOpenModal', 'bfOpenModal']) {
    assert.ok(PAGE.includes(`onclick="logPick(${fn})"`), `Log entry offers ${fn}`);
    assert.ok(PAGE.includes(`class="mm-pill" onclick="${fn}()"`), `${fn} has its own button`);
  }
  for (const fn of ['editEntry', 'deleteEntry', 'editBfEntry', 'deleteBfEntry', 'editMsEntry', 'deleteMsEntry']) {
    assert.match(PAGE, new RegExp(`function ${fn}\\(btn\\)`));
    assert.ok(PAGE.includes(`'${fn}'`), `${fn} is wired to a row`);
  }
});

test('progress: change is stated with a sign and words, in one colour either way', () => {
  assert.match(PAGE, /\.prog-change \{[^}]*color: var\(--mm-trend\)/);
  assert.ok(!/\.prog-change\.(up|down|good|bad)|--mm-(success|danger)/.test(PAGE));
  assert.match(PAGE, /'No change ' \+ span/);
});

test('progress: a long log can always be opened in full', () => {
  assert.match(PAGE, /open \? rows : rows\.slice\(0, LOG_PREVIEW\)/);
  assert.match(PAGE, /'Show all ' \+ rows\.length/);
});
