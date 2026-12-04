/* Roadmap 4.3.9H phase 4 — the home validation matrix (plan §7). DRAFT.
 *
 * 40 Foundation cells (beginner + intermediate × 2–6 days × 30/45/60/90 min) ×
 * 64 home equipment combinations (dumbbells + any subset of the 6 optional
 * items) = 2,560 weekly runs. Every session goes through the real pipeline:
 * WorkoutDuration.build (home Routine + home length plan) → ProgramVariants.adapt.
 *
 * Hard checks (any failure blocks):
 *   1 equipment     — every exercise is possible with the combination (hardChecks)
 *   2 split         — each day count uses the gym schedule (hardChecks)
 *   3 duration      — every session fits its length (fail closed)
 *   4 gym baseline  — locked separately by muscle-gain-baseline.test.js
 *   5 progression   — the engine never transfers load (no weights in rows)
 *   6 unresolved    — no exercise without a home slot
 *   + duplicates    — a session never lists the same exercise twice
 * Review triggers (never failures): ProgramVariants.reviewTriggers vs the gym cell.
 *
 *   node benchmarks/muscle-gain-home-matrix.js           # summary
 *   node benchmarks/muscle-gain-home-matrix.js --json    # full result
 */
const W = require('../workout-duration.js');
const PV = require('../program-variants.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');
const BASE = require('./muscle-gain-baseline.js');
const H = require('./muscle-gain-home.js');
const { SESSIONS, PLANS } = require('./muscle-gain-duration-fixtures.js');

// evaluateWeek reads { <exercise_id>: { primary, secondary, pattern, difficulty } }.
const META = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id,
  { primary: e.primary_muscle, secondary: e.secondary_muscles || [], pattern: e.movement_pattern, difficulty: e.difficulty }]));

const OPTIONAL = ['adjustable_bench', 'resistance_bands', 'door_anchor', 'pull_up_bar', 'sliders', 'step'];
const EXPERIENCE = ['beginner', 'intermediate'];

function combos() {
  const out = [];
  for (let m = 0; m < 1 << OPTIONAL.length; m++) {
    out.push(['dumbbells'].concat(OPTIONAL.filter((_, i) => m & (1 << i))));
  }
  return out;
}

function run(opts) {
  opts = opts || {};
  const home = H.generate();
  const base = BASE.compute();
  const results = [];
  const failures = [];
  const triggers = [];
  const sessionsSeen = new Map();       // key|len|inv|exp → adapted exercise names (for the report)
  for (const exp of EXPERIENCE) {
    for (const days of BASE.DAYS) {
      for (const len of BASE.LENGTHS) {
        const gymCell = base.cells[days + 'x' + len];
        const gymWeek = gymCell.sessions.map((s) => ({ key: s.key, exercises: s.exercises }));
        const gymEval = PV.evaluateWeek(gymWeek, META);
        for (const items of combos()) {
          const inv = PV.normalizeInventory(items);
          const sessions = gymCell.keys.map((key) => {
            const h = home[key];
            const built = W.build(h.routine, h.plan, len);
            // Beginners in their first two weeks get the starting-volume ramp;
            // check both the ramp and full volume.
            const done = opts.ramp ? 0 : 99;
            const r = PV.adapt(built, { setup: 'home', inventory: inv, slots: h.slots, experience: exp,
              completedInProgram: done, trainingDays: days, plan: h.plan, lengthMin: len });
            const ids = r.exercises.map((e) => e.exercise_id);
            const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
            const loads = r.exercises.filter((e) => e.weight_lbs != null || e.weight != null);
            if (opts.keep) sessionsSeen.set([key, len, items.join('+'), exp].join('|'), r);
            return { key, exercises: r.exercises, fits: r.fits, estimateMin: r.estimateMin,
              unresolved: r.unresolved, duplicates: dup, loads: loads.length, changes: r.changes };
          });
          const week = { setup: 'home', inventory: inv, scheduleKeys: gymCell.keys, expectedKeys: gymCell.keys, sessions };
          const hard = PV.hardChecks(week);
          sessions.forEach((s) => {
            if (s.unresolved && s.unresolved.length) hard.push({ kind: 'unresolved', session: s.key, exercises: s.unresolved });
            if (s.duplicates.length) hard.push({ kind: 'duplicate', session: s.key, exercises: s.duplicates });
            if (s.loads) hard.push({ kind: 'load_transferred', session: s.key });
          });
          const cell = { exp, days, len, items: items.join('+') };
          const ev = PV.evaluateWeek(sessions, META);
          const t = PV.reviewTriggers(ev, gymEval);
          if (ev.unknown.length) hard.push({ kind: 'unknown_exercise', ids: ev.unknown });
          if (hard.length) failures.push(Object.assign({ failures: hard }, cell));
          if (t.length) triggers.push(Object.assign({ triggers: t }, cell));
          results.push(Object.assign({ pass: !hard.length, triggers: t.length,
            maxOver: Math.max.apply(null, sessions.map((s) => (s.estimateMin || 0) - len)) }, cell));
        }
      }
    }
  }
  // Every gym → home replacement, classified by the shared suitability rule.
  const EX = require('../exercise-core.js');
  const byId = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
  const pairs = new Map();
  for (const key of H.SESSION_KEYS) {
    const gymRows = SESSIONS[key].concat((PLANS[key].add || []).filter((a) => a.exercise).map((a) => a.exercise));
    const homeRows = home[key].routine.concat(home[key].plan.add.filter((a) => a.exercise).map((a) => a.exercise));
    gymRows.forEach((g, i) => {
      const hrow = homeRows[i];
      if (!hrow || g.exercise_id === hrow.exercise_id) return;
      const c = EX.classifySuitability(byId.get(g.exercise_id), byId.get(hrow.exercise_id));
      pairs.set(byId.get(g.exercise_id).name + ' → ' + hrow.name, c.class + (c.basis ? ' (' + c.basis + ')' : ''));
    });
  }
  return { runs: results.length, passed: results.filter((r) => r.pass).length, failures, triggers, results,
    replacements: Object.fromEntries([...pairs].sort()), sessions: sessionsSeen };
}

if (require.main === module) {
  const r = run({});
  const ramp = run({ ramp: true });
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ full: r, ramp }, (k, v) => (v instanceof Map ? undefined : v), 1)); return; }
  console.log('runs', r.runs, 'pass', r.passed, '| with beginner ramp: pass', ramp.passed + '/' + ramp.runs);
  const kinds = {};
  r.failures.concat(ramp.failures).forEach((f) => f.failures.forEach((x) => { kinds[x.kind] = (kinds[x.kind] || 0) + 1; }));
  console.log('failure kinds', kinds);
  console.log('weeks with review triggers', r.triggers.length);
  console.log('replacements', r.replacements);
}

module.exports = { run, combos, OPTIONAL };
