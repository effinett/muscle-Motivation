// mm-press.test.js — the shared press feedback contract.
//
// What matters is that a press can never cost the member a tap, that it covers
// every shell page, and that it stands down for reduced motion.

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { pressScale, pressTarget, init } = require('./mm-press.js');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');

test('press: slight, and similar in pixels on wide and small buttons', () => {
  assert.ok(Math.abs((1 - pressScale({ width: 320, height: 54 })) * 320 - 8) < 1e-9);
  assert.strictEqual(pressScale({ width: 44, height: 44 }), 0.93, 'small buttons stop at the floor');
  for (const w of [30, 44, 100, 320, 680]) {
    const s = pressScale({ width: w, height: 40 });
    assert.ok(s >= 0.93 && s < 1, `${w}px → ${s}`);
  }
});

test('press: the touched point always stays inside the shrunk button', () => {
  for (const [w, h] of [[320, 54], [44, 44], [120, 38], [60, 200]]) {
    for (let fx = -0.5; fx <= 0.5; fx += 0.05) {
      for (let fy = -0.5; fy <= 0.5; fy += 0.05) {
        const x = fx * w, y = fy * h;
        const s = pressScale({ width: w, height: h }, { x, y });
        assert.ok(s <= 1);
        assert.ok(s === 1 || (Math.abs(x) <= s * w / 2 && Math.abs(y) <= s * h / 2),
          `${w}x${h} at ${x},${y} with ${s}`);
      }
    }
  }
});

test('press: an unmeasurable element does not move', () => {
  for (const box of [null, {}, { width: 0, height: 40 }, { width: NaN, height: 10 }]) {
    assert.strictEqual(pressScale(box), 1);
  }
});

function el(opts) {
  const e = { disabled: false, attrs: {}, classes: [], noPress: false, card: null, ...opts };
  e.getAttribute = (k) => (k in e.attrs ? e.attrs[k] : null);
  e.classList = { contains: (c) => e.classes.includes(c) };
  e.closest = (sel) => (sel === '[data-mm-no-press]' ? (e.noPress ? e : null)
    : sel === '.mm-card' ? e.card : e);
  return e;
}

test('press: disabled and opted-out controls stay still', () => {
  assert.strictEqual(pressTarget(el({ disabled: true })), null);
  assert.strictEqual(pressTarget(el({ attrs: { 'aria-disabled': 'true' } })), null);
  assert.strictEqual(pressTarget(el({ noPress: true })), null);
  assert.strictEqual(pressTarget({ closest: () => null }), null, 'plain content is not pressable');
  assert.strictEqual(pressTarget(null), null);
  const plain = el();
  assert.strictEqual(pressTarget(plain), plain);
});

test('press: a card link moves its whole card', () => {
  const card = {};
  assert.strictEqual(pressTarget(el({ classes: ['mm-card-link'], card })), card);
});

test('press: only watches — passive listeners, nothing prevented', () => {
  const seen = [];
  const doc = { addEventListener: (type, fn, o) => seen.push([type, o]) };
  const win = { Element: function () {}, addEventListener() {} };
  assert.strictEqual(init(doc, win), false, 'no animation support, no listeners');
  assert.strictEqual(seen.length, 0);
  win.Element.prototype.animate = () => {};
  assert.strictEqual(init(doc, win), true);
  assert.deepStrictEqual(seen.map((s) => s[0]), ['pointerdown', 'pointerup', 'touchend',
    'pointercancel', 'touchcancel', 'dragstart', 'contextmenu']);
  for (const [type, o] of seen) assert.strictEqual(o.passive, true, `${type} is passive`);
  assert.ok(!/preventDefault\(|stopPropagation\(|stopImmediatePropagation\(/.test(read('mm-press.js')));
});

// A browser stand-in: controllable timers, and animations that finish on demand.
function rig() {
  const on = {}, timers = new Map(); let id = 0;
  const add = (type, fn) => { (on[type] = on[type] || []).push(fn); };
  const win = { Element: function () {}, addEventListener: add,
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clearTimeout: (n) => timers.delete(n) };
  win.Element.prototype.animate = () => {};
  init({ addEventListener: add }, win);
  const button = (classes = []) => {
    const b = el({ classes, holds: 0, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 100 }) });
    b.animate = (frames, o) => {
      if (o.fill !== 'forwards') return {};
      b.holds++;
      let done = false;
      return { finished: Promise.resolve(), cancel: () => { if (!done) { done = true; b.holds--; } } };
    };
    return b;
  };
  return { button, timers,
    fire: async (type, target) => {
      for (const fn of on[type] || []) fn({ target, isPrimary: true, button: 0, clientX: 150, clientY: 50 });
      await new Promise((r) => setImmediate(r));
    } };
}

test('press: every way a touch can end lets the button go', async () => {
  for (const end of ['pointerup', 'touchend', 'pointercancel', 'touchcancel', 'dragstart', 'contextmenu', 'blur', 'pagehide', 'pageshow']) {
    const r = rig(), b = r.button();
    await r.fire('pointerdown', b);
    assert.strictEqual(b.holds, 1, 'pressed');
    await r.fire(end);
    assert.strictEqual(b.holds, 0, `${end} releases it`);
    assert.strictEqual(r.timers.size, 0, `${end} leaves no timer`);
  }
});

test('press: a touch the phone never finishes reporting still lets go', async () => {
  const r = rig(), b = r.button();
  await r.fire('pointerdown', b);
  const [t] = [...r.timers.values()];
  assert.ok(t.ms <= 1500, 'within about a second');
  t.fn();
  await new Promise((done) => setImmediate(done));
  assert.strictEqual(b.holds, 0);
});

test('press: pressing again never leaves the earlier press behind', async () => {
  const r = rig(), b = r.button();
  for (let i = 0; i < 4; i++) await r.fire('pointerdown', b);     // no end reported for any of them
  assert.strictEqual(b.holds, 1, 'only the newest');
  await r.fire('pointerup');
  assert.strictEqual(b.holds, 0);
});

test('press: large links keep their touch instead of starting a preview or drag', () => {
  const rule = read('app-shell.css').match(/([^{}]*)\{[^{}]*-webkit-touch-callout: none;[^{}]*\}/);
  assert.match(rule[0], /-webkit-user-drag: none/);
  for (const sel of ['.mm-nav-item', '.mm-hero-cta', '.mm-card-link', '.mm-pill']) assert.ok(rule[1].includes(sel), sel);
});

test('press: reduced motion never animates and keeps a visible acknowledgement', () => {
  const handlers = {};
  const doc = { addEventListener: (type, fn) => { handlers[type] = fn; } };
  const win = { Element: function () {}, addEventListener() {}, matchMedia: () => ({ matches: true }) };
  win.Element.prototype.animate = () => {};
  init(doc, win);
  let animated = 0;
  const target = el({ animate: () => { animated++; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 40 }) });
  handlers.pointerdown({ target, isPrimary: true, button: 0, clientX: 50, clientY: 20 });
  assert.strictEqual(animated, 0);
  const rm = [...read('app-shell.css').matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
  assert.match(rm, /button:active[\s\S]*?\{ opacity: 0\.75; \}/);
});

test('press: every primary app page loads it once', () => {
  for (const page of ['app.html', 'workout.html', 'nutrition.html', 'weight-history.html',
    'workout-history.html', 'profile.html']) {
    assert.strictEqual((read(page).match(/<script src="mm-press\.js" defer><\/script>/g) || []).length, 1, page);
  }
});

test('no pressable fades a filter: with the press animation that can crash the page in WebKit', () => {
  const fs = require('node:fs'), path = require('node:path');
  for (const f of fs.readdirSync(__dirname).filter((n) => /\.(css|html)$/.test(n))) {
    const text = fs.readFileSync(path.join(__dirname, f), 'utf8');
    if (f !== 'app-shell.css' && !text.includes('mm-press.js')) continue;
    assert.doesNotMatch(text, /transition:[^;}]*(\bfilter\b|\ball\b)/, f);
  }
});
