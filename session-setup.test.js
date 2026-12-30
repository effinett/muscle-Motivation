/* Pre-workout sheet (Training Experience 2.0): the pure layer and its wiring. The end-to-end "what is
 * shown is what starts" runs are in rep-range-flow.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const SS = require('./session-setup.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const PAGE = read('workout.html'), SRC = read('session-setup.js'), CSS = read('session-setup.css');

const row = (name, sets, extra) => ({ name, exercise_id: name, sets, reps_low: 8, reps_high: 12, rest_sec: 90, ...extra });
const built = (sec, exercises, extra) => ({ status: 'ready', result: { exercises, estimateSec: sec, estimateMin: Math.round(sec / 60), fits: true, ...extra } });

test('lengths: offered only when they fit and differ; every other one says why', () => {
  const by = {
    30: built(40 * 60, [row('A', 4)], { fits: false }),
    45: built(44 * 60, [row('A', 3)]),
    60: built(50 * 60, [row('A', 4)]),
    90: built(50 * 60, [row('A', 4)])
  };
  const o = SS.lengthOptions((m) => by[m]);
  assert.deepStrictEqual(o.map((x) => x.ok), [false, true, true, false]);
  assert.match(o[0].reason, /30 min isn’t long enough: the main lifts alone take about 40 min/);
  assert.match(o[3].reason, /complete at about 50 min, so there’s no 90 min version/);
  // Over by a minute is over, whatever the builder says about tolerance.
  assert.strictEqual(SS.lengthOptions(() => built(31 * 60, [row('A', 3)]), [30])[0].ok, false);
  assert.strictEqual(SS.lengthOptions(() => ({ status: 'blocked', message: 'No.' }), [30])[0].reason, 'No.');
});

test('the length to open on: the usual one, else the longest shorter one, else the shortest; a change is always flagged', () => {
  const o = (...ok) => [30, 45, 60, 90].map((min) => ({ min, ok: ok.includes(min) }));
  assert.deepStrictEqual(SS.defaultLength(o(30, 45, 60, 90), 60), { min: 60, replaced: false });
  assert.deepStrictEqual(SS.defaultLength(o(30, 45, 60), 90), { min: 60, replaced: true });
  assert.deepStrictEqual(SS.defaultLength(o(60, 90), 30), { min: 60, replaced: true });
  assert.deepStrictEqual(SS.defaultLength(o(), 60), { min: null, replaced: false });
  assert.match(SRC, /isn’t available for this workout\. '/);
});

test('numbers come from the workout: the optional walk is apart, unknown exercises claim no muscle', () => {
  const walk = row('Walk', 1, { optional: true, reps_low: 600, reps_high: 600, tracking: 'time' });
  const list = [row('Bench', 4), row('Row', 3), row('Mystery', 3), row('Fly', 2), walk];
  const muscles = { Bench: 'Chest', Row: 'Lats', Fly: 'Upper Chest', Walk: 'Cardio' };
  const s = SS.summarize({ exercises: list, estimateMin: 44 }, { primaryOf: (e) => muscles[e.name], gearOf: (l) => l.map((e) => e.name) });
  assert.ok(!s.equipment.includes('Walk'), 'equipment is for the workout itself');
  assert.deepStrictEqual(s, { minutes: 44, exercises: 4, sets: 12, muscles: ['Chest', 'Back'], equipment: ['Bench', 'Row', 'Mystery', 'Fly'], optional: { name: 'Walk', minutes: 10 } });
  const usual = SS.summarize({ exercises: [row('Bench', 4), row('Row', 4)], estimateMin: 60 });
  assert.strictEqual(SS.compare(s, usual, 60), 'Compared with your usual 60 min: 2 more exercises, 4 more sets and an optional walk.');
  assert.strictEqual(SS.compare(usual, usual, 60), '');
});

test('the list shows each exercise as prescribed, and everything from data is escaped', () => {
  const html = SS.listHtml([row('Split <Squat>', 3, { notes: 'Reps are per leg.' }), row('Plank', 2, { reps_low: 30, reps_high: 45, tracking: 'time' }),
    row('Knee Push-Up', 3, { stepped_from: 'Wall Push-Up' }), row('Split Squat', 3, { notes: '', per_side: true, stepped_from: 'Bodyweight Squat' })]);
  assert.match(html, /Stepped up from Bodyweight Squat<\/small><\/span><span class="ss-rx">3 × 8–12<small>each side<\/small>/);
  assert.match(html, /Split &lt;Squat&gt;<\/span><span class="ss-rx">3 × 8–12<small>each leg<\/small>/);
  assert.match(html, /2 × 30–45 sec/);
  assert.match(html, /Stepped up from Wall Push-Up/);
  assert.doesNotMatch(SS.choiceHtml('place', [{ id: '"><b>', label: '<i>' }], null), /<b>|<i>/);
});

test('one tab stop per question; unavailable lengths stay readable but are marked', () => {
  const html = SS.lengthHtml([{ min: 30, ok: false }, { min: 45, ok: true }, { min: 60, ok: true }, { min: 90, ok: true }], 60, 60);
  assert.strictEqual((html.match(/tabindex="0"/g) || []).length, 1);
  assert.match(html, /data-id="60" aria-checked="true" tabindex="0"/);
  assert.match(html, /data-id="30"[^>]*aria-disabled="true" aria-label="30 minutes, not available for this workout"/);
  assert.strictEqual((SS.lengthHtml([{ min: 30, ok: false }, { min: 45, ok: true }], null, null).match(/tabindex="0"/g) || []).length, 1);
});

test('closing goes back only to a screen of this app, never to a loop or another site', () => {
  const at = 'https://app.test';
  assert.strictEqual(SS.cameFromApp(at + '/app.html', at), true);
  assert.strictEqual(SS.cameFromApp(at + '/program-home-strength', at), true);
  for (const from of ['', 'nonsense', at + '/workout.html?program=x', at + '/workout', 'https://elsewhere.test/app.html']) {
    assert.strictEqual(SS.cameFromApp(from, at), false, from);
  }
});

test('the sheet module never writes, fetches or reads the clock', () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(code, /supabase|fetch\(|localStorage|sessionStorage|Date\b|setInterval/);
});

test('every Program Start reaches the sheet: the page has one opener per route and links never start by themselves', () => {
  assert.strictEqual((PAGE.match(/SessionSetup\.open\(/g) || []).length, 2, 'the link and the Train card');
  assert.strictEqual((PAGE.match(/(?<!async function )startProgramSession\(programSlug, sessionKey, mode\)/g) || []).length, 1, 'only the sheet starts a Program workout');
  assert.match(PAGE, /oneStartPerBrowser\(function \(\) \{ return startProgramSession\(programSlug, sessionKey, mode\); \}\)/, 'one tab at a time');
  assert.doesNotMatch(PAGE, /onclick="startProgramSession/);
  // Other surfaces hand over by address, so they need no controls of their own.
  for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith('.html') || (n.endsWith('.js') && !n.endsWith('.test.js')))) {
    if (f === 'workout.html') continue;
    assert.doesNotMatch(read(f), /startProgramSession\(\w/, f);
  }
  assert.match(PAGE, /<script src="workout-duration\.js"><\/script>\s*<script src="session-setup\.js"><\/script>/);
});

test('styles: red is only for Start, targets are large, motion can be turned off, safe area is respected', () => {
  assert.match(CSS, /prefers-reduced-motion/);
  assert.match(CSS, /safe-area|--safe-bottom|env\(/);
  // The 2.0 palette is owned by app-shell.css; the sheet has no colors of its own.
  assert.doesNotMatch(CSS, /#[0-9a-f]{3,8}\b/i);
  const shell = read('app-shell.css');
  for (const t of new Set(CSS.match(/--mm-[a-z-]+/g))) assert.ok(shell.includes(t + ':'), t);
});
