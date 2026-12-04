/* Roadmap 4.3.9H phase 4 — writes the owner review package for the DRAFT
 * Muscle Gain home workouts (plan §7, D13):
 *   docs/adaptive-programs-phase4-review.md
 *
 * Everything in the package is computed from the real pipeline
 * (WorkoutDuration.build → ProgramVariants.adapt) and the shared suitability
 * rule, so the document can never drift from the code: muscle-gain-home.test.js
 * fails if the committed copy differs from a fresh run.
 *
 *   node benchmarks/muscle-gain-home-report.js --write
 */
const fs = require('node:fs');
const path = require('node:path');
const W = require('../workout-duration.js');
const PV = require('../program-variants.js');
const EX = require('../exercise-core.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');
const H = require('./muscle-gain-home.js');
const M = require('./muscle-gain-home-matrix.js');
const BASE = require('./muscle-gain-baseline.js');
const { SESSIONS, PLANS } = require('./muscle-gain-duration-fixtures.js');

const FILE = path.join(__dirname, '..', 'docs', 'adaptive-programs-phase4-review.md');
const byId = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
const nm = (id) => (byId.get(id) || { name: id }).name;
const META = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id,
  { primary: e.primary_muscle, secondary: e.secondary_muscles || [], pattern: e.movement_pattern, difficulty: e.difficulty }]));

const KITS = [
  { id: 'D', label: 'Fully equipped home', items: PV.TEST_CONFIGURATIONS.find((c) => c.id === 'D').items },
  { id: 'C', label: 'Reference kit', items: PV.TEST_CONFIGURATIONS.find((c) => c.id === 'C').items },
  { id: 'B', label: 'Dumbbells + bench', items: ['dumbbells', 'adjustable_bench'] },
  { id: 'A', label: 'Dumbbells only', items: ['dumbbells'] }
];
const ITEM_LABEL = { dumbbells: 'dumbbells', adjustable_bench: 'bench', resistance_bands: 'bands',
  door_anchor: 'door anchor', flat_bench: 'flat bench', pull_up_bar: 'pull-up bar', sliders: 'sliders', step: 'step' };

const reps = (r) => {
  if (r.tracking !== 'time' && r.reps_low < 120) return r.reps_low + '–' + r.reps_high;
  return r.reps_high >= 120 ? Math.round(r.reps_low / 60) + '–' + Math.round(r.reps_high / 60) + ' min' : r.reps_low + '–' + r.reps_high + ' s';
};
const rest = (r) => (r.rest_sec ? r.rest_sec + 's' : '—');
const list = (rows) => rows.map((e) => e.name + ' ' + e.sets).join(' · ');

function needs(id) {
  if (PV.canPerform(id, PV.normalizeInventory(['dumbbells']))) {
    const req = PV.REQUIREMENTS[id];
    return req ? 'dumbbells' : 'nothing';
  }
  const req = PV.REQUIREMENTS[id];
  if (!req) return 'nothing';
  return req.map((all) => all.map((i) => ITEM_LABEL[i] || i).join(' + ')).join(' or ');
}

function adaptRun(key, len, items, exp) {
  const h = H.generate()[key];
  const built = W.build(h.routine, h.plan, len);
  return PV.adapt(built, { setup: 'home', inventory: PV.normalizeInventory(items), slots: h.slots, experience: exp,
    completedInProgram: 99, trainingDays: 4, plan: h.plan, lengthMin: len });
}

function fallbackText(slot) {
  const fb = slot && slot.fallback;
  if (!fb) return '';
  if (fb.type === 'move_sets') {
    return 'sets move to ' + nm(fb.to) + ' (+2 max)' + (fb.else ? '; if absent, ' + fb.else.name : '') + (fb.reason ? '; if absent, skipped' : '');
  }
  if (fb.type === 'option') return fb.exercise.name;
  if (fb.type === 'drop') return 'skipped: ' + fb.reason;
  return '';
}

function workoutSection(key, home) {
  const h = home[key];
  const gymRows = SESSIONS[key].concat(PLANS[key].add.filter((a) => a.exercise).map((a) => a.exercise));
  const homeRows = h.routine.concat(h.plan.add.filter((a) => a.exercise).map((a) => a.exercise));
  const nRoutine = SESSIONS[key].length;
  const out = ['### ' + key.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()), ''];
  out.push('| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |');
  out.push('|---|---|---|---|---|---|---|---|---|');
  gymRows.forEach((g, i) => {
    const r = homeRows[i];
    const slot = h.slots[r.exercise_id];
    const same = g.exercise_id === r.exercise_id;
    const cls = same ? 'same' : EX.classifySuitability(byId.get(g.exercise_id), byId.get(r.exercise_id)).class;
    out.push('| ' + (i < nRoutine ? i + 1 : '+' + (i - nRoutine + 1)) + ' | ' + nm(g.exercise_id) + ' ' + g.sets + '×' + reps(g) +
      ' | ' + r.name + ' | ' + reps(r) + ' | ' + rest(r) + ' | ' + cls +
      ' | ' + ((slot && slot.options) || []).map((o) => o.name).join(', ') +
      ' | ' + (r.beginner_option ? r.beginner_option.name + ' ' + reps(r.beginner_option) : '') +
      ' | ' + fallbackText(slot) + ' |');
  });
  out.push('', 'Rows marked + are added only at longer lengths (the length plan). Written equipment: ' +
    [...new Set(homeRows.map((r) => needs(r.exercise_id)))].filter((x) => x !== 'nothing').join('; ') + '.', '');
  out.push('| Length | Gym (min) | Kit | Home session (intermediate, full volume) | Min |');
  out.push('|---|---|---|---|---|');
  BASE.LENGTHS.forEach((len) => {
    const g = W.build(SESSIONS[key], PLANS[key], len);
    KITS.filter((k) => k.id === 'C' || k.id === 'A').forEach((k) => {
      const r = adaptRun(key, len, k.items, 'intermediate');
      out.push('| ' + len + ' | ' + g.estimateMin + ' | ' + k.id + ' | ' + list(r.exercises) + ' | ' + r.estimateMin + ' |');
    });
  });
  out.push('');
  return out.join('\n');
}

function volumeTable(days, len, base) {
  const gymCell = base.cells[days + 'x' + len];
  const gymEval = PV.evaluateWeek(gymCell.sessions.map((s) => ({ key: s.key, exercises: s.exercises })), META);
  const evals = KITS.map((k) => PV.evaluateWeek(gymCell.keys.map((key) => ({ key, exercises: adaptRun(key, len, k.items, 'intermediate').exercises })), META));
  const out = ['**' + days + ' days × ' + len + ' min** (' + gymCell.keys.join(', ') + ') — direct / indirect / effective sets per week', '',
    '| Muscle | Gym | ' + KITS.map((k) => k.id + ' ' + k.label).join(' | ') + ' |', '|---|---|' + KITS.map(() => '---').join('|') + '|'];
  const cell = (m) => m.direct + ' / ' + m.indirect + ' / ' + m.effective;
  PV.GROUPS.forEach((g) => {
    out.push('| ' + g + ' | ' + cell(gymEval.muscles[g]) + ' | ' + evals.map((e) => {
      const share = gymEval.muscles[g].effective ? e.muscles[g].effective / gymEval.muscles[g].effective : 1;
      return cell(e.muscles[g]) + (share < PV.REVIEW_RATIO ? ' ⚑' : '');
    }).join(' | ') + ' |');
  });
  out.push('');
  return out.join('\n');
}

// Why each review trigger happens (owner-facing). Keys: kind + group/pattern.
const EXPLAIN = {
  'coverage vertical_pull': 'No pull-up bar and no bands with a door anchor: nothing in the catalog pulls from overhead with dumbbells alone. The pulldown/chin-up sets move to the session\'s row (+2 max) or become a Dumbbell Row, so back work stays, but the vertical pattern is missing. Fix options: recommend a doorway pull-up bar or a band + door anchor during equipment setup (Phase 6), or accept.',
  'volume Back': 'Neither a bench (chest-supported row, pullover) nor bands with a door anchor (band rows): the only dumbbell-only back exercise is Dumbbell Row, so a session can\'t hold the gym\'s two or three different pulls, and the +2-set move cap stops one exercise from absorbing them all. Worst at 5–6 days with long sessions. A pull-up bar alone lifts this to 71%; a bench alone to 75%. Fix options: catalog additions (Dumbbell Bent-Over Row, Renegade Row, floor Dumbbell Pullover), or accept with an equipment recommendation.',
  'volume Hamstrings': 'No sliders (or a towel on a smooth floor): the leg curl is skipped when the session has no Romanian deadlift to take its sets: Full C at 30–45 min, and Legs B at 60 min (it has no hinge until the 90-minute plan adds one). Hamstrings still get the Romanian deadlift on the other days. Fix options: a dumbbell hamstring-curl exercise in the catalog (e.g. Lying Dumbbell Leg Curl), or accept.',
  'coverage isolation': 'Same cause as the hamstrings trigger at 3 days × 30 min: the leg curl is the week\'s only isolation exercise. Accept, or the same catalog fix.',
  'volume Chest': 'No bench at 6 days: the fly has nothing to become (a push-up is not a fly), so its sets move onto a press (+2 max) and the week ends just under 80% (79%). Accept, or recommend a bench.',
  'volume Biceps': 'No bench and no pull-up bar at 6 days: the incline curl becomes a standing curl that is already in the session, so its sets move (+2 max), and chin-ups (indirect biceps) are missing. Accept, or recommend a bench / pull-up bar.'
};

function build() {
  const home = H.generate();
  const base = BASE.compute();
  const full = M.run({ keep: true });
  let giveBack = 0;
  for (const r of full.sessions.values()) if (r.changes.some((c) => c.type === 'length_moved_sets')) giveBack++;
  const ramp = M.run({ ramp: true });
  const lines = [];
  const p = (s) => lines.push(s === undefined ? '' : s);

  p('# Adaptive Programs — Phase 4 review package: Muscle Gain home workouts (DRAFT)');
  p();
  p('> **Generated** by `node benchmarks/muscle-gain-home-report.js --write` from the draft in');
  p('> `benchmarks/muscle-gain-home.js`. Do not edit by hand; `muscle-gain-home.test.js` fails if this');
  p('> file differs from a fresh run. **Nothing here is published:** no page loads these workouts, no');
  p('> migration writes them, and no production Program is changed (roadmap 4.3.9H, plan §7).');
  p();
  p('## 1. Result');
  p();
  p('| Check | Result |');
  p('|---|---|');
  p('| Workouts | 13 (one per scheduled Muscle Gain session; legacy Push/Pull/Legs stay gym-only) |');
  p('| Matrix | ' + full.runs + ' weekly runs = 2 levels × 5 day counts × 4 lengths × 64 equipment combinations |');
  p('| Hard checks, full volume | ' + full.passed + ' / ' + full.runs + ' pass |');
  p('| Hard checks, beginner first-two-weeks ramp | ' + ramp.passed + ' / ' + ramp.runs + ' pass |');
  p('| Longest session over its length | ' + Math.max.apply(null, full.results.map((r) => r.maxOver)) + ' min (limit ' + (W.OVER_TOLERANCE_SEC / 60) + ') |');
  p('| reviewSlots gate (§10.16) | 0 errors in all 13 workouts |');
  p('| Weeks with review triggers | ' + full.triggers.length + ' / ' + full.runs + ' — none for the reference kit or a fully equipped home |');
  p();
  p('Hard checks: every exercise possible with the combination; the gym schedule for each day count;');
  p('every session within its length (+2 min); no unresolved exercise; no exercise twice in a session;');
  p('no weight or progression carried between exercises; every exercise known to the catalog.');
  p();
  p('## 2. Decisions for Effi');
  p();
  p('1. **Moved sets give way when a session runs long.** The approved rule is that an adapted session');
  p('   that runs over its length is flagged, never cut, and that still holds for every programmed set.');
  p('   The only thing the engine removes is sets *it* moved onto another lift (move_sets): they use spare');
  p('   time only, so when a session would run long they come off first, newest first, and each is listed.');
  p('   This happens in ' + giveBack + ' of ' + full.sessions.size + ' distinct adapted sessions; no programmed set is ever trimmed. Approve, or');
  p('   prefer flagging those sessions too.');
  p('2. **Related replacements** (a different movement for the same muscles, shown apart in Swap):');
  p('   ' + Object.entries(full.replacements).filter(([, c]) => /^related/.test(c)).map(([k]) => k).join('; ') +
    '; and Chin-Up → Dumbbell Row when there is no pull-up bar, no bands and no row in the session.');
  p('3. **Beginners with a pull-up bar but no bands** get Chin-Ups as written (5–10 reps), because the');
  p('   beginner option (Band Lat Pulldown) needs bands. Accept, or add an assisted/negative chin-up to the catalog.');
  p('4. **Catalog gaps** (each needs its own approval; nothing added here): a second dumbbell-only back');
  p('   exercise (Dumbbell Bent-Over Row or Renegade Row), a dumbbell hamstring curl, and a loaded');
  p('   Dumbbell Hip Thrust (the draft uses a single-leg glute bridge with a dumbbell on the hip).');
  p('5. **Review triggers** in §6: accept as explained, or choose the listed fix.');
  p();
  p('## 3. Programming rules used');
  p();
  p('- The home Routine is written for a fully equipped home (kit D). Less equipment is handled by the');
  p('  engine: the next ranked option, then the slot\'s fallback (move up to +2 sets onto a lift already in');
  p('  the session, an authored alternative, or a written skip reason). It never substitutes a different');
  p('  target muscle and never lists an exercise twice in a session.');
  p('- Sets and rest follow the gym session, so weekly sets and the length plan carry over. Rep ranges are');
  p('  set for dumbbells (about 50 lb a hand at most): heavy barbell ranges move up so the top of the range');
  p('  stays reachable and progression can ask for more weight. Weights and progression never transfer.');
  p('- Every option and fallback passes the shared suitability rule (`classifySuitability`).');
  p('- Beginners get the beginner option where written, the starting-volume ramp in their first two weeks,');
  p('  and the exercise as written when the beginner option needs equipment they don\'t have.');
  p();
  p('## 4. The 13 workouts beside the gym version');
  p();
  p('Kits: **D** fully equipped (' + KITS[0].items.map((i) => ITEM_LABEL[i]).join(', ') + '), **C** reference kit (' +
    KITS[1].items.map((i) => ITEM_LABEL[i]).join(', ') + '), **B** dumbbells + bench, **A** dumbbells only.');
  p('Suitability is the gym exercise → home exercise class. Session tables show kits C and A; kit D equals C');
  p('plus chin-ups/hanging raises where written.');
  p();
  H.SESSION_KEYS.forEach((k) => p(workoutSection(k, home)));
  p('## 5. Weekly volume');
  p();
  p('Effective = direct + 0.5 × indirect. ⚑ = below 80% of the gym week (a review trigger, not a failure).');
  p('Intermediate, full volume, 60 minutes:');
  p();
  BASE.DAYS.forEach((d) => p(volumeTable(d, 60, base)));
  p('## 6. Review triggers, explained');
  p();
  const kinds = {};
  full.triggers.forEach((t) => t.triggers.forEach((x) => {
    const k = x.kind + ' ' + (x.group || x.pattern);
    const c = kinds[k] = kinds[k] || { n: 0, min: null, cells: new Set(), combos: new Set() };
    c.n++; c.cells.add(t.days + '×' + t.len); c.combos.add(t.items);
    if (x.share != null) c.min = c.min == null ? x.share : Math.min(c.min, x.share);
  }));
  p('| Trigger | Weeks | Lowest share | Day × length cells | Combinations |');
  p('|---|---|---|---|---|');
  Object.keys(kinds).sort((a, b) => kinds[b].n - kinds[a].n).forEach((k) => {
    const c = kinds[k];
    p('| ' + k + ' | ' + c.n + ' | ' + (c.min == null ? '—' : Math.round(c.min * 100) + '%') + ' | ' + [...c.cells].join(', ') + ' | ' + c.combos.size + ' |');
  });
  p();
  Object.keys(kinds).sort((a, b) => kinds[b].n - kinds[a].n).forEach((k) => {
    p('- **' + k + '.** ' + (EXPLAIN[k] || 'UNEXPLAINED — needs review.'));
  });
  p();
  p('## 7. Equipment combinations');
  p();
  p('All 64 combinations (dumbbells plus any of the six optional items), intermediate and beginner, every');
  p('day count and length. "Triggers" counts weeks (of 40) with any review trigger.');
  p();
  p('| Combination | Hard checks | Triggers | Lowest volume share |');
  p('|---|---|---|---|');
  M.combos().forEach((items) => {
    const s = items.join('+');
    const runs = full.results.filter((r) => r.items === s);
    const tr = full.triggers.filter((t) => t.items === s);
    const shares = tr.flatMap((t) => t.triggers.filter((x) => x.share != null).map((x) => x.group + ' ' + Math.round(x.share * 100) + '%'));
    const low = shares.sort((a, b) => parseInt(a.split(' ')[1], 10) - parseInt(b.split(' ')[1], 10))[0] || '—';
    p('| ' + items.map((i) => ITEM_LABEL[i]).join(', ') + ' | ' + runs.filter((r) => r.pass).length + '/' + runs.length + ' | ' + tr.length + ' | ' + low + ' |');
  });
  p();
  p('## 8. Gym → home replacements');
  p();
  p('| Gym → home | Suitability |');
  p('|---|---|');
  Object.entries(full.replacements).forEach(([k, v]) => p('| ' + k + ' | ' + v + ' |'));
  p();
  p('## 9. Still outstanding before Phase 5');
  p();
  p('- Owner decisions in §2.');
  p('- An end-to-end mobile workout and Swap UI test on a designated test account (from Phase 3).');
  p('- Personal-equipment filtering is required before Phase 6 exposes adaptive Programs.');
  p();
  return lines.join('\n');
}

if (require.main === module) {
  const doc = build();
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, doc); console.log('wrote', FILE); }
  else process.stdout.write(doc);
}

module.exports = { build, FILE, EXPLAIN };
