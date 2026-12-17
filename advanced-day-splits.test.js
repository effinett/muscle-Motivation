/* advanced-day-splits.test.js — the selective, NOT-activated review of #143's Advanced day splits (owner round 4 WP8).
 * Live behaviour is pinned (schedules.js unchanged until the owner signs off and the Routines are published); the
 * proposal is checked against the APPLIED migrations (20261118005437, 20261125200034) for integrity, equipment,
 * coverage and duration. #143's migration is never replayed and its schedules.js change is not merged here. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const R = require('./benchmarks/advanced-day-splits-review.js');

const SPLIT_KEYS = ['full_a', 'full_b', 'full_c', 'push_a', 'pull_a', 'legs_a', 'push_b', 'pull_b', 'legs_b'];
function schedules() {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'schedules.js'), 'utf8') + '\n;this.S = { PROGRAM_SCHEDULES, getScheduleForDays };', ctx);
  return ctx.S;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const review = R.analyse();

test('live behaviour preserved: both Advanced Programs still run the approved four-session rotation at every frequency', () => {
  const S = schedules();
  for (const slug of Object.keys(R.PROGRAMS)) {
    for (const d of R.DAYS) assert.deepEqual(plain(S.getScheduleForDays(slug, d)), ['upper_a', 'lower_a', 'upper_b', 'lower_b'], slug + ' ' + d);
  }
});

test('activation guard: the 18 split Routines are private and nothing applied publishes them, so no live schedule names a split key', () => {
  const vis = Object.entries(review.splitVisibility);
  assert.equal(vis.length, 18);
  assert.ok(vis.every(([, v]) => v === 'private'));
  const ids = vis.map(([id]) => id);
  const dir = path.join(__dirname, 'supabase', 'migrations');
  const later = fs.readdirSync(dir).filter((f) => f.slice(0, 14) > '20261125200034');
  const publishing = later.filter((f) => { const t = fs.readFileSync(path.join(dir, f), 'utf8'); return ids.some((id) => t.includes(id)) && /published/.test(t); });
  assert.deepEqual(publishing, [], 'a later migration touches the split Routines: re-review activation');
  // workout.html reads the Routine with workout_templates!inner under RLS that admits only PUBLISHED platform
  // Routines, so a split key in the live map would give members a session that cannot load.
  const S = schedules();
  for (const slug of Object.keys(R.PROGRAMS)) {
    const live = new Set(Object.values(S.PROGRAM_SCHEDULES[slug]).flat());
    assert.deepEqual(SPLIT_KEYS.filter((k) => live.has(k)), [], slug);
  }
  assert.match(fs.readFileSync(path.join(__dirname, 'workout.html'), 'utf8'), /workout_templates!inner\(id, name, exercises\)/);
});

test('proposal integrity: every proposed session has exactly one applied link per Program; 4 days is the live list', () => {
  for (const [slug, p] of Object.entries(review.programs)) {
    for (const d of R.DAYS) {
      const keys = R.PROPOSED[d];
      assert.equal(keys.length, d, slug + ' ' + d + ': one session per training day');
      assert.equal(new Set(keys).size, d, slug + ' ' + d + ': nothing repeats inside the week');
      keys.forEach((k) => assert.ok(p.sessions.includes(k), slug + ': no applied link for ' + k));
    }
    assert.deepEqual(R.PROPOSED[4], R.CURRENT[4]);
    assert.equal(p.sessions.length, 13, slug + ': 4 approved + 9 split sessions');
  }
  assert.deepEqual(review.unknownExercises, [], 'every prescribed exercise is in the catalog');
});

test('fitness floor: each major group is trained at least twice a week at every proposed frequency; sessions stay under an hour', () => {
  const MAJOR = ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings'];
  for (const [slug, p] of Object.entries(review.programs)) {
    for (const d of [2, 3, 5, 6]) {   // 4 days is the unchanged, already-approved list (finding below)
      const w = p.proposed[d];
      MAJOR.forEach((m) => assert.ok((w.freq[m] || 0) >= 2, slug + ' ' + d + ' days: ' + m + ' ' + (w.freq[m] || 0) + '×'));
      w.minutes.forEach((min) => assert.ok(min <= 60, slug + ' ' + d + ' days: a ' + min + '-minute session'));
    }
  }
});

test('recorded finding (not changed here): the approved 4-day Advanced Home Strength trains chest as a primary target once a week', () => {
  const w = review.programs.advanced_home_strength.proposed[4];
  assert.equal(w.freq.Chest, 1);
  assert.equal(w.sets.Chest, 9);
});

test('the proposal fixes the real gap: at 2–3 days the live rotation trains major groups less than twice a week', () => {
  for (const p of Object.values(review.programs)) {
    for (const d of [2, 3]) {
      const live = p.current[d], prop = p.proposed[d];
      assert.ok(['Chest', 'Quads'].some((m) => (live.freq[m] || 0) < 2), 'live ' + d);
      assert.ok(['Chest', 'Quads'].every((m) => (prop.freq[m] || 0) >= 2), 'proposed ' + d);
    }
  }
});

test('Advanced Home Strength keeps its Home Setup promise: dumbbells, bands and bodyweight only, at every frequency', () => {
  const p = review.programs.advanced_home_strength;
  for (const d of R.DAYS) assert.deepEqual(p.proposed[d].equipment.filter((e) => !['Band', 'Bodyweight', 'Dumbbell'].includes(e)), [], String(d));
});
