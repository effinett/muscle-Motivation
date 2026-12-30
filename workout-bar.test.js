'use strict';
/* Looking around during a workout: one bar, one workout, nothing written. Browser behavior is checked separately. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const B = require('./workout-bar.js');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const PAGE = read('workout.html');
const fn = (name) => { const i = PAGE.search(new RegExp('(async )?function ' + name + '\\(')); assert.ok(i > 0, name); return PAGE.slice(i, PAGE.indexOf('\n  }\n', i)); };

test('the time is the workout page\'s own, and never negative', () => {
  const w = { created_at: '2026-12-30T10:00:00Z' }, t = Date.parse(w.created_at);
  assert.strictEqual(B.startOf(w, null), t);
  assert.strictEqual(B.startOf(w, String(t + 5000)), t + 5000, 'the saved start wins');
  assert.strictEqual(B.startOf(w, 'x'), t);
  assert.strictEqual(B.elapsed(t, t + 65000), '1:05');
  assert.strictEqual(B.elapsed(t, t + 75 * 60000), '75:00', 'written like the page');
  assert.strictEqual(B.elapsed(t, t - 9000), '0:00');
});

test('the bar only reads', () => {
  const src = read('workout-bar.js');
  assert.doesNotMatch(src, /\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(|setItem|removeItem/);
  assert.match(src, /textContent = workout\.name/, 'a workout name is text, never markup');
});

test('every Start on Train first keeps the open workout, before it reads or writes', () => {
  for (const name of ['startWorkout', 'startTemplateSession', 'startRecommended']) {
    const body = fn(name).split('\n').slice(1).join('\n');
    assert.match(body, /^    if \(programStarting\(\) \|\| keepOpenWorkout\(\)/, name);
  }
  assert.match(fn('keepOpenWorkout'), /if \(!currentWorkout \|\| currentWorkout\.completed\) return false;/);
});

test('browsing and Resume read, write and rebuild nothing', () => {
  for (const name of ['browseTrain', 'resumeOpenWorkout', 'leaveBrowsing']) assert.doesNotMatch(fn(name), /supabaseClient|localStorage|exercises\s*=|currentWorkout\s*=[^=]|renderExercises|startTimer|stopRest/, name);
});

test('Browse Train: a set the server has not confirmed keeps the workout on screen', async () => {
  const run = async (flush, workout) => {
    const did = [];
    const src = fn('openTrainBrowsing') + '\n  }\nreturn openTrainBrowsing();';
    await new Function('flushUnsentSets', 'showUnsaved', 'currentWorkout', 'browsing', 'browseTrain', src)(
      flush, () => did.push('listed'), workout, false, () => did.push('browse'));
    return did.join();
  };
  assert.strictEqual(await run(async () => true, { id: 'w' }), 'browse');
  assert.strictEqual(await run(async () => false, { id: 'w' }), 'listed', 'offline or refused');
  assert.strictEqual(await run(async () => true, { id: 'w', completed: true }), '', 'finished while the sets were being sent');
  assert.strictEqual(await run(undefined, { id: 'w' }), 'browse', 'before #243');
  assert.match(PAGE, /id="browseTrain" onclick="openTrainBrowsing\(\)"/);
});

test('Train opens the workout; only an address that names a tab browses', () => {
  assert.match(PAGE, /paneReady = currentWorkout && params\.has\('pane'\) \? browseTrain\(pane\) : showTrainPane\(pane\);/);
});

test('Program pages and Workout History show the bar, with its styles', () => {
  for (const f of ['program.html', 'program-bodyweight.html', 'program-fat-loss.html', 'program-glute-builder.html', 'program-muscle-gain.html', 'workout-history.html']) {
    assert.match(read(f), /WorkoutBar\.watch\(supabaseClient\)/, f);
    assert.match(read(f), /href="workout-bar\.css"/, f);
  }
  assert.doesNotMatch(read('workout-bar.css'), /#[0-9a-f]{3,8}\b/i, 'the app palette only');
});
