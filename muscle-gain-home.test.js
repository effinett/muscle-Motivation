/* Roadmap 4.3.9H phase 4 — Muscle Gain home workouts (DRAFT; nothing published).
 * Locks the authored home workouts, the mandatory suitability gate, and the
 * 2,560-run validation matrix (plan §7). */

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

test('sets and rest follow the gym session; rep ranges are valid and progressable', () => {
  H.SESSION_KEYS.forEach((k) => {
    HOME[k].routine.forEach((r, i) => {
      const g = SESSIONS[k][i];
      assert.strictEqual(r.sets, g.sets, k + ' ' + r.name + ' sets');
      assert.strictEqual(r.rest_sec, g.rest_sec, k + ' ' + r.name + ' rest');
      assert.ok(r.reps_low < r.reps_high, k + ' ' + r.name + ': a range, never a fixed target');
    });
    // The length plan keeps its structure (same essentials, floors and steps).
    const p = HOME[k].plan, gp = PLANS[k];
    assert.strictEqual(p.essential.length, gp.essential.length);
    assert.strictEqual(p.trim.length, gp.trim.length);
    assert.strictEqual(p.add.length, gp.add.length);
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
  assert.deepStrictEqual([...restructures].sort(), ['Chin-Up → Dumbbell Row (fallback_else)']);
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

test('engine: a beginner option the person cannot do falls back to the exercise as written', () => {
  const row = (n, sets) => ({ name: n, exercise_id: H.idOf(n), sets, reps_low: 5, reps_high: 10, rest_sec: 120, notes: '' });
  const chin = Object.assign(row('Chin-Up', 3), { beginner_option: row('Band Lat Pulldown', 3) });
  const slots = { [H.idOf('Chin-Up')]: { options: [row('Band Lat Pulldown', 0)] } };
  const r = PV.adapt({ exercises: [chin] }, { setup: 'home', inventory: ['dumbbells', 'pull_up_bar'], slots,
    experience: 'beginner', completedInProgram: 99, trainingDays: 3 });
  assert.deepStrictEqual(r.exercises.map((e) => e.name), ['Chin-Up']);
  assert.ok(!('slot_written' in r.exercises[0]) && !('slot_id' in r.exercises[0]), 'engine bookkeeping never leaks');
});

test('every gym → home replacement is direct, close or related; the related ones are listed for review', () => {
  const related = [];
  H.SESSION_KEYS.forEach((k) => {
    const gymRows = SESSIONS[k].concat(PLANS[k].add.filter((a) => a.exercise).map((a) => a.exercise));
    const homeRows = HOME[k].routine.concat(HOME[k].plan.add.filter((a) => a.exercise).map((a) => a.exercise));
    gymRows.forEach((g, i) => {
      const h = homeRows[i];
      if (g.exercise_id === h.exercise_id) return;
      const c = EX.classifySuitability(byId.get(g.exercise_id), byId.get(h.exercise_id));
      assert.ok(['direct', 'close', 'related'].includes(c.class), k + ': ' + h.name + ' for ' + byId.get(g.exercise_id).name);
      if (c.class === 'related') related.push(byId.get(g.exercise_id).name + ' → ' + h.name);
    });
  });
  assert.deepStrictEqual([...new Set(related)].sort(), ['Close-Grip Bench Press → Bench Dip', 'Face Pull → Band Pull-Apart']);
});

test('the matrix: 2,560 weekly runs pass every hard check, at full volume and with the beginner ramp', () => {
  const full = M.run({}), ramp = M.run({ ramp: true });
  assert.strictEqual(full.runs, 2560);
  assert.deepStrictEqual(full.failures, []);
  assert.deepStrictEqual(ramp.failures, []);
  assert.strictEqual(full.passed, 2560);
  assert.ok(full.results.every((r) => r.maxOver <= W.OVER_TOLERANCE_SEC / 60), 'no session over its length tolerance');
});

test('review triggers: none for the reference kit or a fully equipped home; the rest are the explained ones', () => {
  const r = M.run({});
  const C_KIT = 'dumbbells+adjustable_bench+resistance_bands+door_anchor+sliders';
  const D_KIT = 'dumbbells+adjustable_bench+resistance_bands+door_anchor+pull_up_bar+sliders+step';
  assert.deepStrictEqual(r.triggers.filter((t) => t.items === C_KIT || t.items === D_KIT), []);
  // Only these kinds occur, each explained in docs/adaptive-programs-phase4-review.md.
  const kinds = new Set();
  r.triggers.forEach((t) => t.triggers.forEach((x) => kinds.add(x.kind + ' ' + (x.group || x.pattern))));
  assert.deepStrictEqual([...kinds].sort(), ['coverage isolation', 'coverage vertical_pull', 'volume Back',
    'volume Biceps', 'volume Chest', 'volume Hamstrings']);
  // Vertical pulling is lost exactly when there is neither a pull-up bar nor bands with a door anchor.
  r.triggers.filter((t) => t.triggers.some((x) => x.pattern === 'vertical_pull')).forEach((t) => {
    const items = t.items.split('+');
    assert.ok(!items.includes('pull_up_bar') && !(items.includes('resistance_bands') && items.includes('door_anchor')), t.items);
  });
});

test('engine: a session never lists an exercise twice; a duplicate option moves its sets instead', () => {
  const row = (n, sets) => ({ name: n, exercise_id: H.idOf(n), sets, reps_low: 8, reps_high: 12, rest_sec: 90, notes: '' });
  const ex = [row('Dumbbell Press', 4), row('Incline Dumbbell Press', 3)];
  const slots = {
    [H.idOf('Dumbbell Press')]: { options: [row('Dumbbell Floor Press', 0)] },
    [H.idOf('Incline Dumbbell Press')]: { options: [row('Dumbbell Floor Press', 0)] }
  };
  const r = PV.adaptForEquipment(ex, { inventory: ['dumbbells'], slots });
  assert.deepStrictEqual(r.exercises.map((e) => e.name + ' ' + e.sets), ['Dumbbell Floor Press 6']);
  assert.ok(r.changes.some((c) => c.type === 'move_sets' && c.sets === 2));
});

test('engine: move_sets uses its authored alternative when the target lift is not in today\'s session', () => {
  const row = (n, sets) => ({ name: n, exercise_id: H.idOf(n), sets, reps_low: 8, reps_high: 12, rest_sec: 90, notes: '' });
  const slots = { [H.idOf('Chin-Up')]: { options: [], fallback: { type: 'move_sets', to: H.idOf('Chest-Supported Dumbbell Row'), else: row('Dumbbell Row', 0) } } };
  const r = PV.adaptForEquipment([row('Dumbbell Shoulder Press', 3), row('Chin-Up', 3)], { inventory: ['dumbbells'], slots });
  assert.deepStrictEqual(r.exercises.map((e) => e.name + ' ' + e.sets), ['Dumbbell Shoulder Press 3', 'Dumbbell Row 3']);
});

test('engine: moved sets only use spare time; programmed work is never trimmed after adapting', () => {
  const k = 'lower_a', len = 60;
  const built = W.build(HOME[k].routine, HOME[k].plan, len);
  const r = PV.adapt(built, { setup: 'home', inventory: ['dumbbells'], slots: HOME[k].slots, experience: 'intermediate',
    completedInProgram: 99, trainingDays: 4, plan: HOME[k].plan, lengthMin: len });
  assert.strictEqual(r.fits, true);
  assert.ok(r.changes.some((c) => c.type === 'length_moved_sets'), 'moved sets gave way');
  // Every exercise the build kept is still there with at least its built sets.
  assert.ok(!r.changes.some((c) => /^length_(cut|sets)$/.test(c.type)), 'no programmed work is cut');
  const calf = r.exercises.find((e) => e.name === 'Standing Dumbbell Calf Raise');
  assert.ok(calf && calf.sets === built.exercises.find((e) => e.name === 'Standing Dumbbell Calf Raise').sets);
  // A gym session never reaches this step.
  const g = W.build(SESSIONS[k], PLANS[k], len);
  assert.deepStrictEqual(PV.adapt(g, { setup: 'gym', inventory: 'full_gym', plan: PLANS[k], lengthMin: len }).exercises, g.exercises);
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
