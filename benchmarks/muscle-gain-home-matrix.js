/* Roadmap 4.3.9H phase 4 — the home validation matrix (plan §7). DRAFT.
 *
 * 40 Foundation cells (beginner + intermediate × 2–6 days × 30/45/60/90 min) ×
 * 128 home equipment combinations (dumbbells + any subset of the 7 optional
 * items; the loop band joined with catalog release 2 — 64 and 2,560 before) =
 * 5,120 weekly runs. Every session goes through the real pipeline:
 * ProgramVariants.adaptSession (experience → equipment → length plan → ramp).
 *
 * Hard checks (any failure blocks):
 *   1 equipment     — every exercise is possible with the combination (hardChecks)
 *   2 split         — the generated schedule equals EXPECTED_SPLITS (written out by hand)
 *   3 duration      — every session fits its length (fail closed)
 *   4 gym baseline  — locked separately by muscle-gain-baseline.test.js
 *   5 progression   — the engine never transfers load (no weights in rows)
 *   6 unresolved    — no exercise without a home slot
 *   + duplicates    — a session never lists the same exercise twice
 *   + identity      — every exercise belongs to its session's workout
 *   + set limit     — no exercise above PV.EXERCISE_SETS_MAX
 *   + ability       — no ABILITY_GATED exercise at any level without the ability on record
 *   + essentials    — every essential with a stand-in keeps at least its floor
 * Review triggers (never failures): ProgramVariants.reviewTriggers vs the gym
 * week built with the same detailed estimate, plus absolute excess checks.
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

// The approved Muscle Gain schedule per training-day count (plan §3.2),
// written out by hand so the split check never compares a list with itself.
const EXPECTED_SPLITS = Object.freeze({
  2: ['full_a', 'full_b'],
  3: ['full_a', 'full_b', 'full_c'],
  4: ['upper_a', 'lower_a', 'upper_b', 'lower_b'],
  5: ['push_a', 'pull_a', 'legs_a', 'upper_b', 'lower_b'],
  6: ['push_a', 'pull_a', 'legs_a', 'push_b', 'pull_b', 'legs_b']
});

// evaluateWeek reads { <exercise_id>: { primary, secondary, pattern, difficulty } }.
const META = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id,
  { primary: e.primary_muscle, secondary: e.secondary_muscles || [], pattern: e.movement_pattern, difficulty: e.difficulty }]));

// loop_band (catalog release 2): the pull-up assistance band — 7 optional items, 128 combinations.
const OPTIONAL = ['adjustable_bench', 'resistance_bands', 'door_anchor', 'pull_up_bar', 'sliders', 'step', 'loop_band'];
const EXPERIENCE = ['beginner', 'intermediate'];

// Exercises that need an ability a beginner may not have yet (no way to load
// them lighter than bodyweight): a beginner session never contains one.
const ABILITY_GATED = new Set(['Chin-Up', 'Pull-Up', 'Dips', 'Pistol Squat', 'Hanging Knee Raise', 'Hanging Leg Raise']);
// Review thresholds (not failures): direct sets for one muscle in one session,
// and in one week, past which the volume is more than a home session needs.
const SESSION_EXCESS_SETS = 10;
const WEEKLY_EXCESS_SETS = 20;

// Every exercise a session may legitimately contain: its Routine and length
// plan, and every option, beginner option and fallback alternative it lists.
function allowedIds(h) {
  const ids = new Set();
  const addRow = (r) => { if (!r) return; ids.add(r.exercise_id); if (r.beginner_option) ids.add(r.beginner_option.exercise_id); };
  h.routine.forEach(addRow);
  Object.values(h.plan.experiencePlans || {}).forEach((v) => {
    (v.routine || []).forEach(addRow);
    ((v.plan && v.plan.add) || []).forEach((a) => addRow(a.exercise));
  });
  h.plan.add.forEach((a) => addRow(a.exercise));
  (h.plan.sessionPlans || []).forEach((p) => (p.plan.routineAdd || []).forEach(addRow));
  Object.values(h.slots).forEach((slot) => {
    (slot.options || []).forEach(addRow);
    const fb = slot.fallback;
    if (fb && fb.exercise) addRow(fb.exercise);
    if (fb && fb.else) addRow(fb.else);
  });
  return ids;
}

function combos() {
  const out = [];
  for (let m = 0; m < 1 << OPTIONAL.length; m++) {
    out.push(['dumbbells'].concat(OPTIONAL.filter((_, i) => m & (1 << i))));
  }
  return out;
}

function run(opts) {
  opts = opts || {};
  const home = H.generate({ revision: opts.revision });
  const base = BASE.compute();
  const gymD = H.gymDetailed();
  const allowed = Object.fromEntries(H.SESSION_KEYS.map((k) => [k, allowedIds(home[k])]));
  const BYNAME = new Map(EXERCISE_CATALOG.map((e) => [e.id, e.name]));
  const beginnerIntermediate = {};       // name → weeks (review list)
  const essentialsMissing = {};          // 'session essential' → sessions where equipment removed it
  const results = [];
  const failures = [];
  const triggers = [];
  const sessionsSeen = new Map();       // key|len|inv|exp → adapted exercise names (for the report)
  for (const exp of EXPERIENCE) {
    for (const days of BASE.DAYS) {
      for (const len of BASE.LENGTHS) {
        const gymCell = base.cells[days + 'x' + len];
        // Review triggers compare like with like: the gym week built with the
        // same detailed duration estimate as the home week. (The live gym
        // build still uses the original estimate; its locked baseline is
        // checked separately and never changes here.)
        const gymWeek = gymCell.keys.map((key) => ({ key, exercises: W.build(gymD[key].routine, gymD[key].plan, len).exercises }));
        const gymEval = PV.evaluateWeek(gymWeek, META);
        for (const items of combos()) {
          const inv = PV.normalizeInventory(items);
          const sessions = gymCell.keys.map((key) => {
            const h = home[key];
            // Beginners in their first two weeks get the starting-volume ramp;
            // check both the ramp and full volume.
            const done = opts.ramp ? 0 : 99;
            const r = PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: inv, slots: h.slots, experience: exp,
              completedInProgram: done, trainingDays: days, lengthMin: len });
            const ids = r.exercises.map((e) => e.exercise_id);
            const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
            const loads = r.exercises.filter((e) => e.weight_lbs != null || e.weight != null);
            if (opts.keep) sessionsSeen.set([key, len, items.join('+'), exp].join('|'), r);
            return { key, exercises: r.exercises, fits: r.fits, estimateMin: r.estimateMin,
              unresolved: r.unresolved, duplicates: dup, loads: loads.length, changes: r.changes, standsFor: r.standsFor };
          });
          // The split check compares what was generated with the approved
          // schedule, written out independently (not read from the generator).
          const week = { setup: 'home', inventory: inv, scheduleKeys: sessions.map((s) => s.key),
            expectedKeys: EXPECTED_SPLITS[days], sessions };
          const hard = PV.hardChecks(week);
          sessions.forEach((s) => {
            if (s.unresolved && s.unresolved.length) hard.push({ kind: 'unresolved', session: s.key, exercises: s.unresolved });
            if (s.duplicates.length) hard.push({ kind: 'duplicate', session: s.key, exercises: s.duplicates });
            if (s.loads) hard.push({ kind: 'load_transferred', session: s.key });
            // Essentials after substitution (owner review 2026-12-04): every
            // essential that has a stand-in today is still in the session at
            // least at its floor; one with no stand-in (equipment made it
            // impossible) is counted for review, never silently passed.
            const basePlan = home[s.key].plan;
            let authored = basePlan.experiencePlans && basePlan.experiencePlans[exp];
            if (authored && authored.trainingDays != null && authored.trainingDays !== days) authored = null;
            const plan = PV.sessionPlan(authored ? authored.plan : basePlan, { trainingDays: days, lengthMin: len });
            plan.essential.forEach((eid) => {
              const now = s.standsFor && s.standsFor[eid];
              const row = now && s.exercises.find((e) => e.exercise_id === now);
              if (!row) { essentialsMissing[s.key + ' ' + BYNAME.get(eid)] = (essentialsMissing[s.key + ' ' + BYNAME.get(eid)] || 0) + 1; return; }
              const floor = (plan.minSets && plan.minSets[eid]) || 3;
              if (row.sets < floor) hard.push({ kind: 'essential_below_floor', session: s.key, exercise: row.name, sets: row.sets, floor });
            });
            // Session identity: nothing from another session's workout.
            const foreign = s.exercises.filter((e) => !allowed[s.key].has(e.exercise_id)).map((e) => e.name);
            if (foreign.length) hard.push({ kind: 'foreign_exercise', session: s.key, exercises: foreign });
            const heavy = s.exercises.filter((e) => e.sets > PV.EXERCISE_SETS_MAX).map((e) => e.name + ' ' + e.sets);
            if (heavy.length) hard.push({ kind: 'exercise_sets', session: s.key, exercises: heavy });
            // Every level (owner decision 2026-12-06): no ability is on record in
            // the matrix, so no ability-gated exercise may appear for anyone.
            const gated = s.exercises.filter((e) => ABILITY_GATED.has(e.name)).map((e) => e.name);
            if (gated.length) hard.push({ kind: 'ability_gated', session: s.key, exercise: gated, experience: exp });
            if (exp === 'beginner') {
              s.exercises.forEach((e) => {
                const meta = META[e.exercise_id];
                if (meta && meta.difficulty !== 'beginner') beginnerIntermediate[e.name] = (beginnerIntermediate[e.name] || 0) + 1;
              });
            }
          });
          const cell = { exp, days, len, items: items.join('+') };
          const ev = PV.evaluateWeek(sessions, META);
          // Every home combination includes dumbbells, so a suitable hamstring
          // exercise exists; a week with no contribution is a hard failure.
          if (ev.muscles.Hamstrings.effective <= 0) hard.push({ kind: 'zero_hamstring_coverage' });
          const t = PV.reviewTriggers(ev, gymEval);
          // Absolute volume checks (owner review 2026-12-04), beside the
          // relative ones: too much for one muscle in a session or a week, and
          // more than the gym version itself programs (the locked gym design
          // is the reference for what this Program intends).
          const perSession = sessions.map((s) => PV.evaluateWeek([s], META));
          PV.GROUPS.forEach((g) => {
            const top = Math.max.apply(null, perSession.map((e) => e.muscles[g].direct));
            const gymTop = gymEval.recovery.maxSessionDirect[g];
            if (top > SESSION_EXCESS_SETS && top > gymTop) t.push({ kind: 'excess', group: g, measure: 'session_direct', variant: top, gym: gymTop });
            if (ev.muscles[g].direct > WEEKLY_EXCESS_SETS && ev.muscles[g].direct > gymEval.muscles[g].direct) {
              t.push({ kind: 'excess', group: g, measure: 'week_direct', variant: ev.muscles[g].direct, gym: gymEval.muscles[g].direct });
            }
          });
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
    home[key].sources.forEach(({ gym: g, home: hrow, skipped }) => {
      if (skipped) { pairs.set(byId.get(g.exercise_id).name + ' → (skipped)', 'skipped: ' + skipped); return; }
      if (g.exercise_id === hrow.exercise_id) return;
      const c = EX.classifySuitability(byId.get(g.exercise_id), byId.get(hrow.exercise_id));
      pairs.set(byId.get(g.exercise_id).name + ' → ' + hrow.name, c.class + (c.basis ? ' (' + c.basis + ')' : ''));
    });
  }
  return { runs: results.length, passed: results.filter((r) => r.pass).length, failures, triggers, results,
    replacements: Object.fromEntries([...pairs].sort()), sessions: sessionsSeen,
    beginnerIntermediate: Object.fromEntries(Object.entries(beginnerIntermediate).sort((a, b) => b[1] - a[1])),
    essentialsMissing: Object.fromEntries(Object.entries(essentialsMissing).sort((a, b) => b[1] - a[1])) };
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

module.exports = { run, combos, OPTIONAL, EXPECTED_SPLITS, ABILITY_GATED, SESSION_EXCESS_SETS, WEEKLY_EXCESS_SETS };
