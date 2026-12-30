/* Workout-length plans for the six Programs that had none (Training Experience 2.0). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const W = require('./workout-duration.js');
const BP = require('./bodyweight-progression.js');
const { PROGRAMS } = require('./benchmarks/program-sessions.js');
const { SESSIONS, PLANS, isPerSide } = require('./benchmarks/program-length-plans.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
const catalog = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
// As the app builds it: one timing model, catalog facts attached.
const build = (rows, plan, len) => W.build(rows, plan, len, { strict: true, catalog: (id) => catalog.get(id) });

const sb = {}; vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'schedules.js'), 'utf8') + ';this.S = PROGRAM_SCHEDULES;', sb);
const SCHEDULES = sb.S;
const ADVANCED = ['advanced_muscle', 'advanced_fat_loss', 'advanced_home_strength'];
const each = (fn) => { for (const slug of Object.keys(PLANS)) for (const key of Object.keys(PLANS[slug])) fn(slug, key, SESSIONS[slug][key], PLANS[slug][key]); };
const sig = (r) => JSON.stringify(r.exercises.map((e) => [e.exercise_id, e.sets, e.reps_high]));

test('every scheduled session of the six Programs has a plan', () => {
  assert.deepStrictEqual(Object.keys(PLANS).sort(), ['advanced_fat_loss', 'advanced_home_strength', 'advanced_muscle',
    'bodyweight_fat_loss', 'bodyweight_foundations', 'home_strength']);
  for (const slug of Object.keys(PLANS)) {
    for (const days of [2, 3, 4, 5, 6]) for (const key of SCHEDULES[slug][days]) assert.ok(PLANS[slug][key], `${slug} ${days} days: ${key}`);
  }
});

test('no length ever runs over, and nothing essential, no rest and no rep range changes', () => {
  each((slug, key, base, plan) => {
    for (const len of W.LENGTHS) {
      const at = `${slug}/${key} @${len}`;
      const r = build(base, plan, len);
      assert.ok(r.estimateSec <= len * 60, `${at}: ${(r.estimateSec / 60).toFixed(1)} min`);
      for (const id of plan.essential) {
        const kept = r.exercises.find((e) => e.exercise_id === id);
        assert.ok(kept && kept.sets >= plan.minSets[id] && kept.sets >= 2, `${at} keeps ${catalog.get(id).name}`);
      }
      const pool = Object.values(SESSIONS[slug]).flat();
      for (const e of r.exercises) {
        if (e.optional) continue;
        const same = pool.filter((o) => o.exercise_id === e.exercise_id);
        assert.ok(same.length, `${at}: ${e.name} is not this Program's`);
        assert.ok(same.some((o) => ['reps_low', 'reps_high', 'rest_sec'].every((f) => o[f] === e[f])), `${at}: ${e.name} prescription`);
        assert.ok(e.sets <= (ADVANCED.includes(slug) ? 5 : 4), `${at}: ${e.name} ${e.sets} sets`);
      }
      assert.strictEqual(new Set(r.exercises.map((e) => e.exercise_id)).size, r.exercises.length, at + ' has no exercise twice');
    }
  });
});

test('all four lengths are different workouts, except Mobility & Recovery, which is never padded', () => {
  each((slug, key, base, plan) => {
    const built = W.LENGTHS.map((len) => build(base, plan, len));
    const distinct = new Set(built.map(sig)).size;
    assert.strictEqual(distinct, key === 'mobility_recovery' ? 3 : 4, `${slug}/${key}`);
    const lifting = built.map((r) => r.exercises.filter((e) => !e.optional).reduce((a, e) => a + e.sets, 0));
    for (let i = 1; i < 4; i++) assert.ok(lifting[i] >= lifting[i - 1], `${slug}/${key}: more time never means less training`);
  });
});

test('the optional walk is the only cardio added, and finishes the workout', () => {
  each((slug, key, base, plan) => {
    for (const len of W.LENGTHS) {
      const r = build(base, plan, len);
      const opt = r.exercises.filter((e) => e.optional);
      assert.ok(opt.length <= 1);
      if (!opt.length) continue;
      assert.strictEqual(r.exercises[r.exercises.length - 1], opt[0]);
      const gym = PROGRAMS[slug].equipment === 'Full Gym';
      assert.strictEqual(opt[0].name, gym ? 'Incline Treadmill Walk' : 'Brisk Walk', 'no treadmill is assumed at home');
      assert.ok(opt[0].reps_high >= 480 && opt[0].reps_high <= (key === 'conditioning_core' && gym ? 1800 : 1500));
      assert.ok(len >= 45);
    }
  });
});

test('every "per leg / arm / side" exercise is counted on both sides, and "total" ones once', () => {
  let both = 0;
  each((slug, key, base, plan) => {
    const rows = base.concat(plan.add.filter((a) => a.exercise).map((a) => a.exercise));
    for (const e of rows) {
      const counted = W.bothSides(W.withCatalog(e, catalog.get(e.exercise_id))), at = `${slug}/${key}: ${e.name}`;
      if (isPerSide(e.notes)) { both++; assert.ok(counted, at); }
      else if (/total, not per side/.test(e.notes)) assert.ok(!counted, at);
      else assert.strictEqual(counted, !!(catalog.get(e.exercise_id) || {}).is_unilateral, at);
    }
  });
  assert.ok(both > 50, String(both));
});

test('accepted bodyweight step-ups never push a session over its length', () => {
  const step = (p) => ({ from_exercise_id: p.from, to_exercise_id: p.to, state: 'accepted' });
  const cases = BP.PATHS.map((p) => [step(p)]).concat([BP.PATHS.map(step)]);
  each((slug, key, base, plan) => {
    for (const steps of cases) {
      const exercises = BP.applySteps(base, steps), stepped = BP.applyStepsToPlan(plan, steps);
      for (const len of W.LENGTHS) {
        const r = build(exercises, stepped, len);
        assert.ok(r.fits && r.estimateSec <= len * 60, `${slug}/${key} @${len}: ${(r.estimateSec / 60).toFixed(1)}`);
        for (const id of stepped.essential) assert.ok(r.exercises.some((e) => e.exercise_id === id), `${slug}/${key} @${len} keeps its main work`);
      }
    }
  });
});

test('each week, at every frequency and length, still trains every main movement', () => {
  // What each Program trains today at that frequency must survive the shortest length.
  const main = ['squat', 'hinge', 'lunge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'];
  const patterns = (rows) => new Set(rows.map((e) => (catalog.get(e.exercise_id) || {}).movement_pattern).filter((p) => main.includes(p)));
  const lost = [];
  for (const slug of Object.keys(PLANS)) for (const days of [2, 3, 4, 5, 6]) {
    const keys = [...new Set(SCHEDULES[slug][days])];
    const today = patterns(keys.flatMap((k) => SESSIONS[slug][k]));
    for (const len of W.LENGTHS) {
      const got = patterns(keys.flatMap((k) => build(SESSIONS[slug][k], PLANS[slug][k], len).exercises));
      for (const p of today) if (!got.has(p)) lost.push(`${slug} ${days} days @${len}: ${p}`);
    }
  }
  assert.deepStrictEqual(lost, []);
});

test('the pending migrations are exactly what the plans generate', () => {
  const { FILES, DIR } = require('./benchmarks/build-program-length-plans-migration.js');
  for (const [f, text] of Object.entries(FILES)) assert.strictEqual(fs.readFileSync(path.join(DIR, f), 'utf8'), text, f);
});

test('a plan follows a step-up without changing the stored plan', () => {
  const plan = PLANS.home_strength.full_c, before = JSON.stringify(plan);
  const steps = [{ from_exercise_id: BP.EX.GLUTE_BRIDGE, to_exercise_id: BP.EX.SL_GLUTE_BRIDGE, state: 'accepted' }];
  const out = BP.applyStepsToPlan(plan, steps);
  assert.strictEqual(JSON.stringify(plan), before);
  assert.ok(!JSON.stringify(out).includes(BP.EX.GLUTE_BRIDGE));
  assert.ok(out.essential.includes(BP.EX.SL_GLUTE_BRIDGE) && out.minSets[BP.EX.SL_GLUTE_BRIDGE] === 2);
  assert.strictEqual(BP.applySteps(SESSIONS.home_strength.full_c, steps).find((e) => e.exercise_id === BP.EX.SL_GLUTE_BRIDGE).per_side, true);
  assert.strictEqual(BP.applyStepsToPlan(null, steps), null);
  assert.strictEqual(BP.applyStepsToPlan(plan, []), plan);
});

test('the coverage report in docs is what the current Programs give', () => {
  const { FILE, report } = require('./benchmarks/build-program-length-coverage.js');
  assert.strictEqual(fs.readFileSync(FILE, 'utf8'), report(), 'run: node benchmarks/build-program-length-coverage.js');
});

/* ── Coverage of every Program, present and future ──────────────────────── */

test('a Program cannot be scheduled without all four lengths, or without saying why not', () => {
  const { MISSING, slugsInMigrations } = require('./benchmarks/build-program-length-coverage.js');
  const APP = require('./benchmarks/gym-length-versions.js');
  const planOf = (slug, key) => (APP.VERSIONS[slug] ? APP.planFor(slug, key) : (PLANS[slug] || {})[key]);
  for (const slug of Object.keys(SCHEDULES)) {
    if (MISSING.programs[slug]) { assert.ok(!PROGRAMS[slug], slug + ' has content now: remove it from MISSING'); continue; }
    assert.ok(PROGRAMS[slug], slug + ' is scheduled but benchmarks/program-sessions.js does not know its workouts');
    for (const days of [2, 3, 4, 5, 6]) for (const key of SCHEDULES[slug][days]) {
      const at = `${slug} ${days} days: ${key}`, s = PROGRAMS[slug].sessions[key], plan = s && planOf(slug, key);
      assert.ok(s, at + ' has no workout');
      assert.ok(plan, at + ' has no length plan');
      const seen = new Set();
      for (const len of W.LENGTHS) {
        const r = build(s.exercises, plan, len);
        assert.ok(r.fits && r.estimateSec <= len * 60, at + ' @' + len);
        if (!seen.has(sig(r))) { seen.add(sig(r)); continue; }
        assert.ok((MISSING.lengths[slug + '/' + key] || []).includes(len), at + ' has no real ' + len + ' minute version');
      }
    }
  }
  // A Program added to the database has to be scheduled, or listed as missing content.
  for (const slug of slugsInMigrations()) assert.ok(SCHEDULES[slug], slug + ' is in the database without a schedule');
});
