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

/* ── Correction proposal (owner corrections 2026-12-17): synthetic, reviewable, applied in memory only ── */

// Owner correction 2026-12-18: the "nothing applied changes" guarantee must never pass silently. It rests on an
// immutable baseline that runs everywhere (shallow CI included) and fails closed; the git comparison with main is
// an extra check that is SKIPPED, visibly, when main is not in the checkout — never passed vacuously.
const crypto = require('node:crypto');
const APPLIED_READ = {   // the two applied migrations this review reads, pinned to their recorded production bytes
  '20261118005437_phase_439l_advanced_drafts.sql': '638e14feec60efc17fd1fbeb586c97e3ece8863e288de5e9779c32f61b1cc6a6',
  '20261125200034_phase_439l_advanced_day_splits.sql': 'ac1081e08869d58945d4be002d17466e8675cf1c96e2915b6bec34a6caa7d757',
};

test('immutable baseline (always runs, fails closed): the applied migrations the review reads and the live schedules are unchanged', () => {
  const dir = path.join(__dirname, 'supabase', 'migrations');
  for (const [f, sha] of Object.entries(APPLIED_READ)) {
    assert.ok(fs.existsSync(path.join(dir, f)), f + ' is missing');
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex'), sha, f + ' changed: applied history is never edited');
  }
  assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).length, 94, 'this review adds no migration');
  // Live schedules: both Advanced Programs keep the approved four-session rotation at every frequency (the
  // schedules.js behaviour this review must not change), and no split key reaches a live map.
  const S = schedules();
  for (const slug of Object.keys(R.PROGRAMS)) {
    for (const d of R.DAYS) assert.deepEqual(plain(S.getScheduleForDays(slug, d)), ['upper_a', 'lower_a', 'upper_b', 'lower_b'], slug + ' ' + d);
    assert.deepEqual(Object.values(S.PROGRAM_SCHEDULES[slug]).flat().filter((k) => SPLIT_KEYS.includes(k)), [], slug);
  }
  // The review is read-only by construction: no file, process or network write anywhere in it.
  const src = fs.readFileSync(path.join(__dirname, 'benchmarks', 'advanced-day-splits-review.js'), 'utf8');
  assert.doesNotMatch(src, /\b(writeFile|appendFile|createWriteStream|unlink|rmSync|mkdir|rename)\w*\(|child_process|\bfetch\(/);
});

test('no diff from main in applied migrations or schedules.js (skipped, never passed, without main)', (t) => {
  const { execFileSync } = require('node:child_process');
  let base = null;
  try { base = execFileSync('git', ['rev-parse', '--verify', '--quiet', 'origin/main^{commit}'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { base = null; }
  if (!base) { t.skip('origin/main is not in this checkout (e.g. shallow CI): the immutable baseline test enforces it'); return; }
  // main is present: any git failure from here is a failure, never an empty diff.
  const changed = execFileSync('git', ['diff', '--name-only', base, '--', 'supabase/migrations', 'schedules.js'], { encoding: 'utf8' });
  assert.equal(changed.trim(), '', 'no applied migration or schedules.js change on this branch');
});

test('corrections: data only — no applied migration, schedule or approved session is changed', () => {
  for (const slug of Object.keys(R.CORRECTIONS)) {
    for (const k of Object.keys(R.CORRECTIONS[slug])) assert.ok(!R.APPROVED.includes(k) && SPLIT_KEYS.includes(k), slug + ':' + k + ' is a private split session');
    // The approved four sessions are exactly as applied, so 4 days is unchanged.
    assert.equal(JSON.stringify(review.programs[slug].corrected[4]), JSON.stringify(review.programs[slug].proposed[4]), slug);
  }
  R.CORRECTIONS.__probe = { upper_a: [] };
  try { assert.throws(() => R.applyCorrections('__probe', 'upper_a', [], {}), /never corrected/); } finally { delete R.CORRECTIONS.__probe; }
});

test('corrections: every changed exercise is a catalog row with its id, and home stays dumbbells, bands and bodyweight', () => {
  const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
  const byId = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id, e]));
  for (const [slug, p] of Object.entries(review.programs)) {
    for (const [k, list] of Object.entries(p.correctedSessions)) {
      for (const x of list) {
        const e = byId[x.exercise_id];
        assert.ok(e && e.name === x.name, slug + ':' + k + ':' + x.name);
        assert.ok(Number.isInteger(x.sets) && x.sets >= 2 && x.sets <= 4, x.name + ' sets');
        assert.ok(x.reps_low >= 1 && x.reps_high >= x.reps_low, x.name + ' reps');
      }
      assert.equal(new Set(list.map((x) => x.exercise_id)).size, list.length, slug + ':' + k + ' has no duplicate exercise');
    }
  }
  for (const d of R.DAYS) assert.deepEqual(review.programs.advanced_home_strength.corrected[d].equipment.filter((e) => !['Band', 'Bodyweight', 'Dumbbell'].includes(e)), [], String(d));
});

test('corrections: shoulder volume — direct work is trimmed where it stacked, rear delts stay trained, indirect is reported', () => {
  const m = review.programs.advanced_muscle, h = review.programs.advanced_home_strength;
  for (const d of [5, 6]) {
    assert.ok(m.corrected[d].delts.direct < m.proposed[d].delts.direct, 'Advanced Muscle ' + d + ': less direct delt work');
    assert.ok(h.corrected[d].delts.direct < h.proposed[d].delts.direct, 'Home ' + d + ': less direct delt work');
    for (const p of [m, h]) {
      assert.ok(p.corrected[d].delts.rear >= 3, 'rear delts still trained at ' + d);
      assert.ok(p.corrected[d].delts.indirect > 0);
    }
  }
  // Home shoulders: 24 / 35 weighted sets at 5 / 6 days before; now at most 18 and 25.
  assert.ok(h.corrected[5].sets.Shoulders <= 18 && h.corrected[6].sets.Shoulders <= 25, JSON.stringify([h.corrected[5].sets.Shoulders, h.corrected[6].sets.Shoulders]));
});

test('corrections: arm/chest balance — at 5–6 days chest volume is at least each arm\'s', () => {
  for (const [slug, p] of Object.entries(review.programs)) {
    for (const d of [5, 6]) {
      const w = p.corrected[d].sets;
      assert.ok(w.Chest >= w.Biceps && w.Chest >= w.Triceps, slug + ' ' + d + ': ' + JSON.stringify([w.Chest, w.Biceps, w.Triceps]));
    }
  }
  // It was the other way round in #143's proposal for Advanced Muscle at 6 days.
  const before = review.programs.advanced_muscle.proposed[6].sets;
  assert.ok(before.Biceps > before.Chest && before.Triceps > before.Chest);
});

test('corrections: recovery — no hamstring hinge on consecutive days at 5–6 days; hamstrings keep two hinge days', () => {
  for (const [slug, p] of Object.entries(review.programs)) {
    for (const d of [5, 6]) assert.equal(p.corrected[d].backToBack, 0, slug + ' ' + d);
    assert.ok((p.corrected[6].freq.Hamstrings || 0) >= 2, slug);
    assert.ok(p.corrected[6].sets.Hamstrings >= p.proposed[6].sets.Hamstrings - 0.5, slug + ': hamstring volume kept');
  }
  assert.equal(review.programs.advanced_muscle.proposed[6].backToBack, 1, 'the deadlift sat the day before Romanian deadlifts');
});

test('corrections: home calf work and 2–3 day coverage', () => {
  const h = review.programs.advanced_home_strength, m = review.programs.advanced_muscle;
  for (const d of [2, 3, 6]) assert.ok((h.corrected[d].sets.Calves || 0) >= 3, 'home calves at ' + d + ' days');
  for (const d of [3, 6]) assert.ok((h.corrected[d].freq.Calves || 0) >= 2, 'home calves twice a week at ' + d);
  assert.ok((m.corrected[2].sets.Calves || 0) >= 3, 'Advanced Muscle calves at 2 days');
  assert.ok((m.corrected[3].freq.Calves || 0) >= 2, 'Advanced Muscle calves twice a week at 3 days');
  // The coverage floor still holds after every correction, and sessions stay under an hour.
  for (const p of [h, m]) {
    for (const d of [2, 3, 5, 6]) {
      ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings'].forEach((g) => assert.ok((p.corrected[d].freq[g] || 0) >= 2, d + ' ' + g));
      p.corrected[d].minutes.forEach((min) => assert.ok(min <= 60, d + ': ' + min + ' min'));
    }
  }
  // Owner review 2026-12-18: 5-day home calves were once a week (Legs B only, Lower A is approved). Pull B now
  // ends with a calf raise, so 5 days trains calves twice without touching an approved session.
  assert.equal(h.proposed[5].freq.Calves || 0, 0, '#143 as applied has no home calves');
  assert.equal(h.correctedSessions.legs_b.concat(h.correctedSessions.pull_b).filter((x) => /Calf/.test(x.name)).length, 2, 'Legs B and Pull B');
  assert.equal(h.corrected[5].freq.Calves, 2);
  assert.ok(h.corrected[5].sets.Calves >= 6);
});

test('corrections: 2–3 days — no heavy hamstring hinge on consecutive sessions, hamstrings still trained twice', () => {
  for (const [slug, p] of Object.entries(review.programs)) {
    for (const d of [2, 3]) {
      assert.equal(p.proposed[d].backToBack, 1, slug + ' ' + d + ': the gap the review recorded (Full A and Full B both hinged)');
      assert.equal(p.corrected[d].backToBack, 0, slug + ' ' + d);
      assert.ok((p.corrected[d].freq.Hamstrings || 0) >= 2, slug + ' ' + d + ': hamstrings twice a week');
      assert.ok(p.corrected[d].sets.Hamstrings >= p.proposed[d].sets.Hamstrings, slug + ' ' + d + ': hamstring volume kept');
      // A week that wraps (Full C one day, Full A the next) does not stack two hinges either.
      const keys = R.PROPOSED[d];
      const hinged = (k) => p.correctedSessions[k] ? p.correctedSessions[k] : p.originalSessions[k];
      const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
      const byId = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id, e]));
      const h = (k) => hinged(k).some((x) => byId[x.exercise_id].movement_pattern === 'hinge' && byId[x.exercise_id].primary_muscle === 'Hamstrings');
      assert.ok(!(h(keys[keys.length - 1]) && h(keys[0])), slug + ' ' + d + ': no hinge pair across the week boundary');
    }
  }
});

test('approved-session amendments: a separate proposal, reported apart, never in `corrected` or the live schedule', () => {
  const h = review.programs.advanced_home_strength;
  // The approved 4-day week is unchanged by every proposal this review applies on its own.
  for (const slug of Object.keys(R.PROGRAMS)) {
    assert.equal(JSON.stringify(review.programs[slug].corrected[4]), JSON.stringify(review.programs[slug].proposed[4]), slug);
  }
  assert.equal(h.corrected[4].sets.Calves || 0, 0, 'live 4-day home week: still no calves (recorded gap)');
  // Only approved keys, only through applyAmendments; CORRECTIONS still refuses them.
  for (const [slug, keys] of Object.entries(R.APPROVED_AMENDMENTS)) {
    for (const k of Object.keys(keys)) assert.ok(R.APPROVED.includes(k), slug + ':' + k);
  }
  R.APPROVED_AMENDMENTS.__probe = { push_a: [] };
  try { assert.throws(() => R.applyAmendments('__probe', 'push_a', [], {}), /not an approved session/); } finally { delete R.APPROVED_AMENDMENTS.__probe; }
  // If separately authorized: calves twice a week at 4 days, catalog rows, home equipment, under an hour.
  assert.equal(h.amended[4].freq.Calves, 2);
  assert.ok(h.amended[4].sets.Calves >= 6);
  for (const d of R.DAYS) {
    assert.deepEqual(h.amended[d].equipment.filter((e) => !['Band', 'Bodyweight', 'Dumbbell'].includes(e)), [], String(d));
    h.amended[d].minutes.forEach((min) => assert.ok(min <= 60, d + ': ' + min));
  }
  const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
  const byId = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id, e]));
  for (const list of Object.values(h.amendedSessions)) for (const x of list) assert.ok(byId[x.exercise_id] && byId[x.exercise_id].name === x.name, x.name);
});

test('migration plans: the 17 named rows and their fingerprints are exactly what the §6 and §7 plan documents list', () => {
  const crypto = require('node:crypto');
  // PostgreSQL's jsonb text form (keys by length, then bytes; ", " and ": "), so md5 equals md5(exercises::text).
  const jb = (v) => Array.isArray(v) ? '[' + v.map(jb).join(', ') + ']'
    : v && typeof v === 'object' ? '{' + Object.keys(v).sort((a, b) => Buffer.byteLength(a) - Buffer.byteLength(b) || Buffer.compare(Buffer.from(a), Buffer.from(b)))
      .map((k) => JSON.stringify(k) + ': ' + jb(v[k])).join(', ') + '}' : JSON.stringify(v);
  const md5 = (v) => crypto.createHash('md5').update(jb(v)).digest('hex');
  const rows = R.migrationRows();
  assert.equal(rows.filter((r) => r.plan === 's6').length, 15);
  assert.deepEqual(rows.filter((r) => r.plan === 's7').map((r) => r.session_key), ['lower_a', 'lower_b']);
  assert.equal(new Set(rows.map((r) => r.id)).size, 17, 'no row in both plans');
  for (const plan of ['s6', 's7']) {
    const doc = fs.readFileSync(path.join(__dirname, 'docs', 'advanced-routines-' + plan + '-migration-plan.md'), 'utf8');
    for (const r of rows.filter((x) => x.plan === plan)) {
      const line = doc.split('\n').find((l) => l.includes('`' + r.id + '`') && /`[0-9a-f]{32}`/.test(l));
      assert.ok(line, plan + ': ' + r.id + ' listed');
      assert.ok(line.includes('`' + md5(r.before) + '`') && line.includes('`' + md5(r.after) + '`'), plan + ' ' + r.session_key + ' fingerprints');
      assert.notEqual(md5(r.before), md5(r.after));
    }
  }
  // The synthetic harness's blocks change only these rows (static check; benchmarks/test-s6s7-synthetic.sh runs them).
  const S = require('./benchmarks/s6s7-synthetic.js');
  for (const plan of ['s6', 's7']) for (const m of ['apply', 'rollback']) {
    const sql = S.block(m, plan);
    assert.match(sql, /^-- SYNTHETIC DEMONSTRATION ONLY/);
    assert.ok(!/LOCK TABLE|public\.(purchases|workout_sets|workout_exercises|workouts)\b/i.test(sql), plan + ' ' + m + ': row locks only, no member table');
    assert.match(sql, /SET LOCAL lock_timeout = '2s'/);
  }
  assert.ok(!fs.readdirSync(path.join(__dirname, 'supabase', 'migrations')).some((f) => /s6|s7|calf|split_correct/i.test(f)), 'no migration file exists for either plan');
});
