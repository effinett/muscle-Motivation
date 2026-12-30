/* Roadmap 4.3.9H phase 4 — Muscle Gain home workouts (DRAFT; nothing published).
 * Locks the authored home workouts, the mandatory suitability gate, and the
 * 5,120-run validation matrix (2,560 before the loop band was added) (plan §7). */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const PV = require('./program-variants.js');
const EX = require('./exercise-core.js');
const W = require('./workout-duration.js');
const H = require('./benchmarks/muscle-gain-home.js');
const M = require('./benchmarks/muscle-gain-home-matrix.js');
const { SESSIONS, PLANS } = require('./benchmarks/muscle-gain-duration-fixtures.js');
const { EXERCISE_CATALOG: C } = require('./benchmarks/exercise-fixtures.js');

const HOME = H.generate();
const byId = new Map(C.map((e) => [e.id, e]));
const KIT_D = PV.normalizeInventory(['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'sliders', 'pull_up_bar', 'step']);

test('authored beginner hinge sessions survive serialization and respect duration, identity and abilities', () => {
  const names = new Set(['full_c', 'lower_a', 'lower_b', 'legs_a', 'legs_b']);
  for (const key of names) {
    const h = HOME[key], plan = JSON.parse(JSON.stringify(h.plan));
    assert.ok(plan.experiencePlans.beginner, key);
    for (const days of [2, 3, 4, 5, 6]) for (const lengthMin of [30, 45, 60, 90]) {
      if (!M.EXPECTED_SPLITS[days].includes(key)) continue;
      for (const inventory of M.combos()) for (const completedInProgram of [0, 99]) {
        for (const abilities of [[], ['chin_up'], ['chin_up_top'], ['chin_up', 'chin_up_top']]) {
          const ctx = { setup: 'home', inventory, slots: h.slots, experience: 'beginner',
            trainingDays: days, lengthMin, completedInProgram, abilities };
          const result = PV.adaptSession(h.routine, plan, ctx);
          assert.ok(result.fits, key + ' ' + days + '/' + lengthMin);
          assert.ok(!result.exercises.some((r) => r.name === 'Hamstring Walkout'));
          assert.ok(!result.exercises.some((r) => r.name === 'Slider Leg Curl'));
          assert.strictEqual(new Set(result.exercises.map((r) => r.exercise_id)).size, result.exercises.length);
          result.exercises.forEach((r) => {
            assert.ok(PV.canPerform(r.exercise_id, PV.normalizeInventory(inventory)), r.name);
            assert.ok(r.weight == null && r.weight_lbs == null, r.name);
          });
        }
      }
    }
    const ctx = { setup: 'home', inventory: ['dumbbells'], slots: h.slots,
      experience: 'intermediate', trainingDays: key === 'full_c' ? 3 : key.startsWith('legs_') ? 6 : 4, lengthMin: 30 };
    const legacy = Object.assign({}, plan); delete legacy.experiencePlans;
    assert.deepStrictEqual(PV.adaptSession(h.routine, plan, ctx), PV.adaptSession(h.routine, legacy, ctx));
    const gym = Object.assign({}, ctx, { setup: 'gym', experience: 'beginner', policy: { experienceRulesSetups: ['gym'] } });
    assert.deepStrictEqual(PV.adaptSession(h.routine, plan, gym), PV.adaptSession(h.routine, legacy, gym));
  }
});

test('three-day beginner Full B does not repeat the hinge; two-day and intermediate plans are unchanged', () => {
  const h = HOME.full_b, plan = JSON.parse(JSON.stringify(h.plan));
  for (const inventory of M.combos()) for (const lengthMin of [30, 45, 60, 90]) {
    const ctx = { setup: 'home', inventory, slots: h.slots, experience: 'beginner',
      trainingDays: 3, lengthMin, completedInProgram: 0 };
    const r = PV.adaptSession(h.routine, plan, ctx);
    assert.ok(r.fits);
    assert.ok(!r.exercises.some((e) => e.name === 'Dumbbell Romanian Deadlift'));
    const legacy = Object.assign({}, plan); delete legacy.experiencePlans;
    const two = Object.assign({}, ctx, { trainingDays: 2 });
    assert.deepStrictEqual(PV.adaptSession(h.routine, plan, two), PV.adaptSession(h.routine, legacy, two));
  }
});

test('short-week plans round-trip through JSON and apply only to their exact frequency and length', () => {
  for (const [key, days] of [['full_a', 2], ['full_c', 3]]) {
    const p = JSON.parse(JSON.stringify(HOME[key].plan));
    const chosen = PV.sessionPlan(p, { trainingDays: days, lengthMin: 30 });
    assert.notDeepStrictEqual(chosen.minSets, p.minSets);
    assert.deepStrictEqual(PV.sessionPlan(p, { trainingDays: String(days), lengthMin: 30 }).minSets, chosen.minSets);
    assert.deepStrictEqual(PV.sessionPlan(p, { trainingDays: days, lengthMin: 90 }), p);
    assert.deepStrictEqual(PV.sessionPlan(p, { trainingDays: days + 1, lengthMin: 30 }), p);
    assert.throws(() => PV.sessionPlan(p, { lengthMin: 30 }), /trainingDays is required/);
  }
});

test('affected 45- and 60-minute weeks include calves without losing chest or hamstrings', () => {
  const meta = require('./benchmarks/muscle-gain-programming-review').META;
  for (const days of [2, 3]) for (const lengthMin of [45, 60]) for (const inventory of M.combos()) {
    for (const experience of ['beginner', 'intermediate']) for (const done of [0, 99]) {
      for (const abilities of [[], ['chin_up'], ['chin_up_top'], ['chin_up', 'chin_up_top']]) {
        const build = (previous) => M.EXPECTED_SPLITS[days].map((key) => {
          const h = HOME[key], plan = Object.assign({}, h.plan);
          if (previous) delete plan.sessionPlans;
          return PV.adaptSession(h.routine, plan, { setup: 'home', inventory, slots: h.slots,
            experience, abilities, completedInProgram: done, trainingDays: days, lengthMin });
        });
        const rows = build(false), before = PV.evaluateWeek(build(true), meta).muscles;
        const muscles = PV.evaluateWeek(rows, meta).muscles;
        assert.ok(rows.every((s) => s.fits));
        assert.ok(muscles.Calves.direct >= 2);
        assert.ok(muscles.Chest.direct >= before.Chest.direct && muscles.Hamstrings.direct >= before.Hamstrings.direct);
        rows.forEach((s) => assert.strictEqual(new Set(s.exercises.map((e) => e.exercise_id)).size, s.exercises.length));
      }
    }
  }
});

test('longer frequency-specific plans require a valid frequency', () => {
  for (const [key, days, lengths] of [['full_b', 2, [45, 60]], ['full_c', 3, [45, 60]], ['lower_b', 4, [45]], ['lower_b', 5, [45]]]) {
    const plan = HOME[key].plan;
    for (const lengthMin of lengths) {
      assert.throws(() => PV.sessionPlan(plan, { lengthMin }), /trainingDays is required/);
      assert.throws(() => PV.sessionPlan(plan, { lengthMin, trainingDays: 1 }), /trainingDays is required/);
      assert.notDeepStrictEqual(PV.sessionPlan(plan, { lengthMin, trainingDays: days }), plan);
    }
  }
});

test('short-week plan retains hamstring work after equipment substitution and the beginner ramp', () => {
  for (const [key, days] of [['full_a', 2], ['full_c', 3]]) {
    for (const done of [0, 99]) {
      const h = HOME[key];
      const result = PV.adaptSession(h.routine, JSON.parse(JSON.stringify(h.plan)), {
        setup: 'home', inventory: ['dumbbells'], slots: h.slots,
        experience: 'beginner', completedInProgram: done, trainingDays: days, lengthMin: 30
      });
      assert.ok(result.fits);
      assert.ok(result.exercises.some((e) => byId.get(e.exercise_id).primary_muscle === 'Hamstrings'));
      assert.ok(result.exercises.find((e) => e.name === 'Goblet Squat').sets >= 2);
    }
  }
});

test('two-day short week retains two chest presses after substitution and beginner ramp', () => {
  for (const items of M.combos()) for (const done of [0, 99]) {
    const rows = ['full_a', 'full_b'].map((key) => {
      const h = HOME[key];
      return PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: items,
        slots: h.slots, experience: 'beginner', completedInProgram: done, trainingDays: 2, lengthMin: 30 });
    });
    assert.ok(rows.every((s) => s.fits));
    const meta = require('./benchmarks/muscle-gain-programming-review').META;
    assert.ok(PV.evaluateWeek(rows, meta).muscles.Chest.direct >= 4);
  }
});

test('short weeks retain calf and hamstring coverage across inventory and pull abilities', () => {
  const meta = require('./benchmarks/muscle-gain-programming-review').META;
  for (const days of [2, 3]) for (const items of M.combos()) {
    for (const experience of ['beginner', 'intermediate']) for (const done of [0, 99]) {
      for (const abilities of [[], ['chin_up'], ['chin_up_top'], ['chin_up', 'chin_up_top']]) {
        const rows = M.EXPECTED_SPLITS[days].map((key) => {
          const h = HOME[key];
          return PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: items,
            slots: h.slots, experience, abilities, completedInProgram: done, trainingDays: days, lengthMin: 30 });
        });
        const muscles = PV.evaluateWeek(rows, meta).muscles;
        assert.ok(rows.every((s) => s.fits));
        assert.ok(muscles.Calves.direct >= 2);
        assert.ok(muscles.Hamstrings.effective > 0);
        assert.ok(muscles.Chest.direct > 0 && muscles.Back.direct > 0 && muscles.Quads.direct > 0);
      }
    }
  }
});

test('four- and five-day short weeks retain calf work without losing other direct sets', () => {
  const meta = require('./benchmarks/muscle-gain-programming-review').META;
  for (const days of [4, 5]) for (const inventory of M.combos()) {
    for (const experience of ['beginner', 'intermediate']) for (const done of [0, 99]) {
      const h = HOME.lower_b, ctx = { setup: 'home', inventory, slots: h.slots, experience,
        completedInProgram: done, trainingDays: days, lengthMin: 30 };
      const beforePlan = Object.assign({}, h.plan); delete beforePlan.sessionPlans;
      const before = PV.evaluateWeek([PV.adaptSession(h.routine, beforePlan, ctx)], meta);
      const current = PV.adaptSession(h.routine, h.plan, ctx);
      const after = PV.evaluateWeek([current], meta);
      assert.ok(current.fits);
      assert.ok(after.muscles.Calves.direct >= 2);
      for (const group of PV.GROUPS.filter((g) => g !== 'Calves')) {
        assert.ok(after.muscles[group].direct >= before.muscles[group].direct, group);
      }
    }
  }
});

test('six-day short weeks add calf work while retaining hamstrings', () => {
  const meta = require('./benchmarks/muscle-gain-programming-review').META;
  for (const inventory of M.combos()) for (const experience of ['beginner', 'intermediate']) {
    for (const done of [0, 99]) {
      const h = HOME.legs_b;
      const current = PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory, slots: h.slots,
        experience, completedInProgram: done, trainingDays: 6, lengthMin: 30 });
      const muscles = PV.evaluateWeek([current], meta).muscles;
      assert.ok(current.fits);
      assert.ok(muscles.Calves.direct >= 2 && muscles.Hamstrings.effective > 0 && muscles.Quads.direct >= 3);
      assert.ok(muscles.Glutes.direct >= 2);
    }
  }
});

test('representative programming review reflects the current adaptation pipeline', () => {
  const review = require('./benchmarks/muscle-gain-programming-review');
  assert.equal(fs.readFileSync('docs/muscle-gain-representative-weeks.md', 'utf8'), review.report() + '\n');
});

test('weekly coverage totals equal the sum of individual session totals', () => {
  const review = require('./benchmarks/muscle-gain-programming-review');
  for (const days of [4, 5, 6]) {
    const sessions = M.EXPECTED_SPLITS[days].map((key, i) => {
      const h = HOME[key];
      return PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: ['dumbbells'],
        slots: h.slots, experience: 'beginner', completedInProgram: 0, trainingDays: days,
        lengthMin: [30, 45, 60, 90][i % 4] });
    });
    const whole = PV.evaluateWeek(sessions, review.META).muscles;
    const parts = sessions.map((s) => PV.evaluateWeek([s], review.META).muscles);
    for (const group of PV.GROUPS) for (const field of ['direct', 'indirect', 'effective']) {
      assert.strictEqual(whole[group][field], parts.reduce((sum, p) => sum + p[group][field], 0));
    }
  }
});

test('13 home workouts, one per scheduled session key; legacy push/pull/legs stay gym-only', () => {
  assert.deepStrictEqual(Object.keys(HOME), H.SESSION_KEYS);
  assert.strictEqual(H.SESSION_KEYS.length, 13);
  ['push', 'pull', 'legs'].forEach((k) => assert.ok(!HOME[k]));
  assert.deepStrictEqual(H.generate(), HOME, 'generation is deterministic');
});

test('every written home exercise is in the catalog and possible with a fully equipped home kit', () => {
  H.SESSION_KEYS.forEach((k) => {
    const rows = HOME[k].routine.concat(HOME[k].plan.add.filter((a) => a.exercise).map((a) => a.exercise));
    rows.forEach((r) => {
      assert.ok(byId.has(r.exercise_id), k + ' ' + r.name);
      assert.strictEqual(byId.get(r.exercise_id).name, r.name);
      assert.ok(PV.canPerform(r.exercise_id, KIT_D), k + ': ' + r.name + ' needs more than the home kit');
    });
    const ids = rows.map((r) => r.exercise_id);
    assert.strictEqual(new Set(ids).size, ids.length, k + ' repeats an exercise (routine + length plan)');
  });
});

test('sets follow the gym session, rest never exceeds it, rep ranges are valid and progressable', () => {
  H.SESSION_KEYS.forEach((k) => {
    HOME[k].routine.forEach((r, i) => {
      const g = SESSIONS[k][i];
      assert.strictEqual(r.sets, g.sets, k + ' ' + r.name + ' sets');
      assert.ok(r.rest_sec <= g.rest_sec, k + ' ' + r.name + ' rest');
      assert.ok(r.reps_low < r.reps_high, k + ' ' + r.name + ': a range, never a fixed target');
      // Rest defaults follow the exercise's demands (owner, 2026-12-04): sides
      // alternate, so a unilateral lift rests after both sides; heavy bilateral
      // compounds keep up to 150 s.
      if (r.per_side) assert.ok(r.rest_sec <= (r.reps_low <= 8 ? 90 : 60), k + ' ' + r.name);
    });
    // The length plan keeps its structure (same essentials, floors and steps);
    // an add is skipped only with a written reason.
    const p = HOME[k].plan, gp = PLANS[k];
    assert.strictEqual(p.essential.length, gp.essential.length);
    assert.strictEqual(p.trim.length, gp.trim.length);
    assert.strictEqual(p.add.length + p.skipped.length, gp.add.length);
    p.skipped.forEach((x) => assert.ok(x.reason.length > 20, k + ' ' + x.name));
    assert.strictEqual(p.durationModel, 'detailed');
  });
});

test('duration facts: unilateral rows are timed per side, anchored band rows carry setup time', () => {
  H.SESSION_KEYS.forEach((k) => {
    HOME[k].routine.concat(HOME[k].plan.add.map((a) => a.exercise).filter(Boolean)).forEach((r) => {
      assert.strictEqual(r.per_side === true, !!byId.get(r.exercise_id).is_unilateral, k + ' ' + r.name);
      const req = PV.REQUIREMENTS[r.exercise_id];
      const anchored = !!req && req.every((all) => all.includes('door_anchor'));
      assert.strictEqual(r.setup_sec === 30, anchored, k + ' ' + r.name);
    });
  });
});

test('MANDATORY GATE (§10.16, phase 4): every slot option and fallback passes reviewSlots with zero errors', () => {
  const restructures = new Set();
  H.SESSION_KEYS.forEach((k) => {
    const r = PV.reviewSlots(HOME[k].slots, C);
    assert.deepStrictEqual(r.errors, [], k);
    r.restructures.forEach((x) => restructures.add(x.slot + ' → ' + x.exercise + ' (' + x.via + ')'));
  });
  // Related substitutes are allowed but listed for owner review (plan §7).
  assert.deepStrictEqual([...restructures].sort(), ['Chin-Up → Dumbbell Bent-Over Row (fallback_else)']);
});

test('every beginner option is a direct or close replacement for the exercise as written', () => {
  H.SESSION_KEYS.forEach((k) => {
    HOME[k].routine.concat(HOME[k].plan.add.filter((a) => a.exercise).map((a) => a.exercise)).forEach((r) => {
      if (!r.beginner_option) return;
      const c = EX.classifySuitability(byId.get(r.exercise_id), byId.get(r.beginner_option.exercise_id));
      assert.ok(['direct', 'close'].includes(c.class), k + ': ' + r.name + ' → ' + r.beginner_option.name + ' is ' + c.class);
    });
  });
});

test('engine: a beginner option the person cannot do falls back to the exercise as written — unless it needs ability', () => {
  const row = (n, sets) => ({ name: n, exercise_id: H.idOf(n), sets, reps_low: 8, reps_high: 12, rest_sec: 60, notes: '' });
  // A load-scalable exercise: the written one is fine for a beginner.
  const sq = Object.assign(row('Dumbbell Squat', 3), { beginner_option: row('Goblet Squat', 3) });
  const r1 = PV.adapt({ exercises: [sq] }, { setup: 'home', inventory: ['dumbbells'], slots: {}, experience: 'beginner', completedInProgram: 99, trainingDays: 3 });
  assert.deepStrictEqual(r1.exercises.map((e) => e.name), ['Goblet Squat']);
  // A chin-up needs an ability a beginner may not have: owning a bar is not enough.
  const chin = HOME.full_b.routine.find((r) => r.name === 'Chin-Up');
  assert.strictEqual(chin.beginner_option.written_needs_ability, true);
  const r2 = PV.adapt({ exercises: [chin] }, { setup: 'home', inventory: ['dumbbells', 'pull_up_bar'], slots: HOME.full_b.slots,
    experience: 'beginner', completedInProgram: 99, trainingDays: 3 });
  assert.ok(!r2.exercises.some((e) => e.name === 'Chin-Up'), 'a beginner is never given chin-ups');
  r2.exercises.forEach((e) => assert.ok(!('slot_written' in e) && !('slot_id' in e) && !('written_needs_ability' in e), 'engine bookkeeping never leaks'));
  // Every level (owner decision 2026-12-06): an intermediate with a bar but no
  // chin-up ability on record does NOT get them; unknown is not demonstrated.
  const r3 = PV.adapt({ exercises: [chin] }, { setup: 'home', inventory: ['dumbbells', 'pull_up_bar'], slots: HOME.full_b.slots, experience: 'intermediate' });
  assert.ok(!r3.exercises.some((e) => e.name === 'Chin-Up'), 'no chin-ups without the ability on record');
  assert.ok(r3.exercises.length >= 1, 'the slot still trains the back');
  // With the ability on record, they do.
  const r4 = PV.adapt({ exercises: [chin] }, { setup: 'home', inventory: ['dumbbells', 'pull_up_bar'], slots: HOME.full_b.slots,
    experience: 'intermediate', abilities: [PV.ABILITY_REQUIREMENTS[H.idOf('Chin-Up')].ability] });
  assert.deepStrictEqual(r4.exercises.map((e) => e.name), ['Chin-Up']);
  // The gym is not adapted by ability (its review is separate).
  const r5 = PV.adapt({ exercises: [chin] }, { setup: 'gym', inventory: [], slots: {}, experience: 'intermediate' });
  assert.deepStrictEqual(r5.exercises.map((e) => e.name), ['Chin-Up']);
});

test('every gym → home replacement is direct, close or related; related and skipped ones are listed for review', () => {
  const related = [], skipped = [];
  H.SESSION_KEYS.forEach((k) => {
    HOME[k].sources.forEach(({ gym: g, home: h, skipped: why }) => {
      if (why) { skipped.push(byId.get(g.exercise_id).name); return; }
      if (g.exercise_id === h.exercise_id) return;
      const c = EX.classifySuitability(byId.get(g.exercise_id), byId.get(h.exercise_id));
      assert.ok(['direct', 'close', 'related'].includes(c.class), k + ': ' + h.name + ' for ' + byId.get(g.exercise_id).name);
      if (c.class === 'related') related.push(byId.get(g.exercise_id).name + ' → ' + h.name);
    });
  });
  // Seated (bent-knee) → standing (straight-knee) calf raises are related since the owner's coaching
  // decision of 2026-12-09; the approved home workouts are unchanged and listed here for review.
  assert.deepStrictEqual([...new Set(related)].sort(), ['Face Pull → Band Pull-Apart',
    'Seated Calf Raise → Single-Leg Dumbbell Calf Raise', 'Seated Calf Raise → Standing Dumbbell Calf Raise']);
  // Release 2: nothing is skipped any more — Close-Grip Push-Up is the close-grip
  // press at home, and Bench Dip is never the automatic choice (shoulder comfort).
  assert.deepStrictEqual([...new Set(skipped)], []);
  H.SESSION_KEYS.forEach((k) => HOME[k].sources.forEach(({ home: h }) => assert.ok(!h || h.name !== 'Bench Dip', k)));
});

let FULL, RAMP;
const matrix = () => { if (!FULL) { FULL = M.run({ keep: true }); RAMP = M.run({ ramp: true }); } return { full: FULL, ramp: RAMP }; };

test('the matrix: 5,120 weekly runs pass every hard check, at full volume and with the beginner ramp', () => {
  // 2 levels × 5 day counts × 4 lengths × 128 equipment combinations: the
  // original 2,560 doubled by the loop band (catalog release 2).
  const { full, ramp } = matrix();
  assert.strictEqual(full.runs, 5120);
  assert.deepStrictEqual(full.failures, []);
  assert.deepStrictEqual(ramp.failures, []);
  assert.strictEqual(full.passed, 5120);
  assert.ok(full.results.every((r) => r.maxOver <= W.OVER_TOLERANCE_SEC / 60), 'no session over its length tolerance');
});

test('the split check is independent: a wrong schedule fails it', () => {
  assert.deepStrictEqual(M.EXPECTED_SPLITS[4], ['upper_a', 'lower_a', 'upper_b', 'lower_b']);
  const sessions = [{ key: 'upper_a', exercises: [], fits: true }, { key: 'upper_b', exercises: [], fits: true }];
  const f = PV.hardChecks({ setup: 'home', inventory: ['dumbbells'], scheduleKeys: ['upper_a', 'upper_b'], expectedKeys: M.EXPECTED_SPLITS[2], sessions });
  assert.ok(f.some((x) => x.kind === 'split'));
});

test('beginner suitability: no ability-gated exercise in any beginner week; the intermediate ones are listed', () => {
  const { full } = matrix();
  for (const [k, v] of full.sessions) {
    if (!k.endsWith('|beginner')) continue;
    v.exercises.forEach((e) => assert.ok(!M.ABILITY_GATED.has(e.name), k + ' ' + e.name));
  }
  assert.ok(Object.keys(full.beginnerIntermediate).length > 0);
});

test('essentials after substitution: always at their floor when possible; only the chin-up can be impossible', () => {
  // essential_below_floor is a hard check inside the matrix (failures are empty
  // above). An essential with no stand-in at all only happens when the person
  // has no way to pull overhead, and its sets then move to a row.
  const { full } = matrix();
  Object.keys(full.essentialsMissing).forEach((k) => assert.match(k, / Chin-Up$/, k));
});

test('no exercise carries more than EXERCISE_SETS_MAX sets anywhere in the matrix', () => {
  const { full } = matrix();
  for (const [k, v] of full.sessions) v.exercises.forEach((e) => assert.ok(e.sets <= PV.EXERCISE_SETS_MAX, k + ' ' + e.name + ' ' + e.sets));
});

test('review triggers: every kind has a written explanation; vertical pulling is lost only without a way to pull overhead', () => {
  const { full } = matrix();
  const R = require('./benchmarks/muscle-gain-home-report.js');
  full.triggers.forEach((t) => t.triggers.forEach((x) => {
    const key = x.kind + ' ' + (x.group || x.pattern) + (x.measure ? ' ' + x.measure : '');
    assert.ok(R.EXPLAIN[key], 'unexplained trigger: ' + key);
  }));
  full.triggers.filter((t) => t.triggers.some((x) => x.pattern === 'vertical_pull')).forEach((t) => {
    const items = t.items.split('+');
    const band = items.includes('resistance_bands') && items.includes('door_anchor');
    // No one is assumed able to do a chin-up: with a bar they need a loop band
    // for the assisted version (negatives need an ability on record).
    const bar = items.includes('pull_up_bar');
    const assisted = bar && items.includes('loop_band');
    // Every level (2026-12-06): no ability is on record in the matrix, so a bar
    // alone never allows a chin-up for anyone.
    assert.ok(!band && (!bar || !assisted), t.exp + ' ' + t.items);
  });
});

test('trim: a rear-delt exercise is cut only after curls and triceps extensions are down to their reduced sets', () => {
  const name = (id) => (byId.get(id) ? byId.get(id).name : id);
  const REAR = /Pull-Apart|Rear Delt|Face Pull/, ARM = /Curl|Tricep/;
  let checked = 0;
  for (const key of H.SESSION_KEYS) {
    const trim = HOME[key].plan.trim;
    const rd = trim.findIndex((t) => t.cut && REAR.test(name(t.cut)));
    if (rd < 0) continue;
    checked++;
    trim.forEach((t, i) => {
      if (i > rd && t.sets != null) assert.ok(!ARM.test(name(t.sets)), key + ': ' + name(t.sets) + ' is reduced after the rear-delt cut');
    });
  }
  assert.ok(checked >= 4, 'sessions with a rear-delt cut: ' + checked);
  // The reorder moves steps, never adds or drops one.
  const gymTrim = PLANS.upper_a.trim.length;
  assert.strictEqual(HOME.upper_a.plan.trim.length, gymTrim);
});

test('engine: a session never lists an exercise twice; a duplicate option moves its sets instead', () => {
  const row = (n, sets) => ({ name: n, exercise_id: H.idOf(n), sets, reps_low: 8, reps_high: 12, rest_sec: 90, notes: '' });
  const ex = [row('Dumbbell Press', 4), row('Incline Dumbbell Press', 3)];
  const slots = {
    [H.idOf('Dumbbell Press')]: { options: [row('Dumbbell Floor Press', 0)] },
    [H.idOf('Incline Dumbbell Press')]: { options: [row('Dumbbell Floor Press', 0)] }
  };
  const r = PV.adaptForEquipment(ex, { inventory: ['dumbbells'], slots });
  assert.deepStrictEqual(r.exercises.map((e) => e.name + ' ' + e.sets), ['Dumbbell Floor Press 5']);
  assert.ok(r.changes.some((c) => c.type === 'move_sets' && c.sets === 1), 'capped at EXERCISE_SETS_MAX');
});

test('engine: move_sets uses its authored alternative when the target lift is not in today\'s session', () => {
  const row = (n, sets) => ({ name: n, exercise_id: H.idOf(n), sets, reps_low: 8, reps_high: 12, rest_sec: 90, notes: '' });
  const slots = { [H.idOf('Chin-Up')]: { options: [], fallback: { type: 'move_sets', to: H.idOf('Chest-Supported Dumbbell Row'), else: row('Dumbbell Row', 0) } } };
  const r = PV.adaptForEquipment([row('Dumbbell Shoulder Press', 3), row('Chin-Up', 3)], { inventory: ['dumbbells'], slots });
  assert.deepStrictEqual(r.exercises.map((e) => e.name + ' ' + e.sets), ['Dumbbell Shoulder Press 3', 'Dumbbell Row 3']);
});

test('engine: adaptSession applies the length plan to what the person will do; moved sets give way first', () => {
  const k = 'lower_a';
  for (const len of [30, 45, 60, 90]) {
    const r = PV.adaptSession(HOME[k].routine, HOME[k].plan, { setup: 'home', inventory: ['dumbbells'], slots: HOME[k].slots,
      experience: 'intermediate', completedInProgram: 99, trainingDays: 4, lengthMin: len });
    assert.strictEqual(r.fits, true, String(len));
    // Essentials keep at least their floor.
    HOME[k].plan.essential.forEach((id) => {
      const e = r.exercises.find((x) => x.exercise_id === id);
      if (e) assert.ok(e.sets >= (HOME[k].plan.minSets[id] || 3), len + ' ' + e.name);
    });
    // A moved set is given back before any programmed set is trimmed.
    const firstTrim = r.changes.findIndex((c) => /^length_(cut|sets)$/.test(c.type));
    const lastGiveBack = r.changes.map((c) => c.type).lastIndexOf('length_moved_sets');
    if (firstTrim >= 0 && lastGiveBack >= 0) assert.ok(lastGiveBack < firstTrim, String(len));
  }
  // The strict length preference (a plan with no overrun allowed) is honoured.
  const strict = Object.assign({}, HOME[k].plan, { overToleranceSec: 0 });
  const r0 = PV.adaptSession(HOME[k].routine, strict, { setup: 'home', inventory: ['dumbbells'], slots: HOME[k].slots,
    experience: 'intermediate', completedInProgram: 99, trainingDays: 4, lengthMin: 45 });
  assert.ok(W.estimate(r0.exercises, 45, 'detailed') <= 45 * 60 && r0.fits === true);
  // A gym session is exactly build → adapt (the locked baseline path).
  const g = PV.adaptSession(SESSIONS[k], PLANS[k], { setup: 'gym', inventory: 'full_gym', lengthMin: 60 });
  assert.deepStrictEqual(g.exercises, W.build(SESSIONS[k], PLANS[k], 60).exercises);
});

test('nothing is published: no page, worker, API or migration references the home workouts', () => {
  const root = __dirname;
  const files = fs.readdirSync(root).filter((f) => /\.(html|js)$/.test(f) && !/\.test\.js$/.test(f));
  files.concat(fs.readdirSync(path.join(root, 'api')).map((f) => 'api/' + f)).forEach((f) => {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/muscle-gain-home/.test(s), f + ' must not load the draft home workouts');
  });
  const mig = fs.readdirSync(path.join(root, 'supabase', 'migrations')).filter((f) => /home_workout|phase_439h_home_routine/.test(f));
  assert.deepStrictEqual(mig, []);
});

test('the owner review package is current (regenerate with: node benchmarks/muscle-gain-home-report.js --write)', () => {
  const R = require('./benchmarks/muscle-gain-home-report.js');
  assert.strictEqual(fs.readFileSync(R.FILE, 'utf8'), R.build());
  assert.ok(!/UNEXPLAINED/.test(R.build()), 'every review trigger has a written explanation');
});

test('revision 4: never over the chosen length, and the proposal doc is current', () => {
  const r4 = require('./benchmarks/muscle-gain-home-matrix.js').run({ revision: 4 });
  assert.strictEqual(r4.passed, r4.runs);
  assert.ok(r4.results.every((r) => r.maxOver <= 0), 'no session past the chosen length');
  // Revision 4 is what p5_4 embeds (approved 2026-12-06); revision 5 is the default; revision 3
  // stays reproducible only for the proposal's before/after comparison.
  assert.ok(Object.values(H.generate()).every((s) => s.plan.overToleranceSec === 0));
  assert.ok(Object.values(H.generate({ revision: 4 })).every((s) => s.plan.overToleranceSec === 0));
  assert.ok(Object.values(H.generate({ revision: 3 })).every((s) => s.plan.overToleranceSec == null));
  const P = require('./benchmarks/muscle-gain-home-rev4-proposal.js');
  assert.strictEqual(require('fs').readFileSync(P.FILE, 'utf8'), P.report() + '\n',
    'regenerate with: node benchmarks/muscle-gain-home-rev4-proposal.js --write');
});

/* ── Revision 5: a Dead Bug is counted on both sides (2026-12-30) ─────────────────────────────────────────────── */

const DEAD_BUG = H.idOf('Dead Bug');
const weekAt = (home, days, lengthMin, experience, inventory, done) => M.EXPECTED_SPLITS[days].map((key) => PV.adaptSession(
  home[key].routine, home[key].plan, { setup: 'home', inventory, slots: home[key].slots, experience, completedInProgram: done, trainingDays: days, lengthMin }));

test('every home session that has a Dead Bug fits its length with both sides timed by hand', () => {
  let sessions = 0;
  for (const days of [2, 3, 4, 5, 6]) for (const lengthMin of [30, 45, 60, 90]) for (const experience of ['beginner', 'intermediate']) for (const inventory of M.combos()) {
    for (const s of weekAt(HOME, days, lengthMin, experience, inventory, 99)) {
      const bug = s.exercises.find((e) => e.exercise_id === DEAD_BUG);
      if (!bug) continue;
      // Independent of how the timer finds out: the same session with the facts written on the row takes the same time.
      const told = s.exercises.map((e) => (e === bug ? Object.assign({}, e, { per_side: true, alternating: true }) : e));
      const oneSide = s.exercises.map((e) => (e === bug ? Object.assign({}, e, { per_side: false }) : e));
      const time = (x) => W.estimate(x, lengthMin, 'detailed');
      assert.strictEqual(time(s.exercises), time(told));
      assert.ok(Math.abs(time(told) - time(oneSide) - bug.sets * (bug.reps_low + bug.reps_high) / 2 * 3.5) <= 1, 'the second side is counted');
      assert.ok(time(told) <= lengthMin * 60);
      sessions++;
    }
  }
  assert.ok(sessions > 3000, sessions);
});

test('three-day 30-minute weeks always keep core work, and only one two-day 30-minute case has none', () => {
  const meta = require('./benchmarks/muscle-gain-programming-review').META;
  let none = 0;
  for (const experience of ['beginner', 'intermediate']) for (const inventory of M.combos()) {
    for (const done of [0, 99]) assert.ok(PV.evaluateWeek(weekAt(HOME, 3, 30, experience, inventory, done), meta).muscles.Core.direct >= 2);
    const two = weekAt(HOME, 2, 30, experience, inventory, 99);
    if (PV.evaluateWeek(two, meta).muscles.Core.direct === 0) { none++; assert.ok(two[1].exercises.some((e) => e.name === 'Band Lat Pulldown')); }
  }
  assert.strictEqual(none, 42);
});

test('revision 5 changes only the length plans of the three sessions with a Dead Bug, and its migration is current', () => {
  const N = require('./benchmarks/home-both-sides-plans.js'), r4 = H.generate({ revision: 4 });
  assert.deepStrictEqual(N.CHANGED.map((r) => r.key), ['full_b', 'lower_a', 'legs_a']);
  for (const k of H.SESSION_KEYS) {
    assert.deepStrictEqual([HOME[k].routine, HOME[k].slots], [r4[k].routine, r4[k].slots], k);
    if (!N.CHANGED.some((r) => r.key === k)) assert.deepStrictEqual(HOME[k].plan, r4[k].plan, k);
  }
  for (const [f, text] of Object.entries(N.FILES)) assert.strictEqual(fs.readFileSync(f, 'utf8'), text, 'run node benchmarks/home-both-sides-plans.js');
});
