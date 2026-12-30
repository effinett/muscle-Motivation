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
// Revision 2 on the 170-row catalog (live until 2026-12-05), captured before catalog release 2.
const BEFORE_FILE = path.join(__dirname, 'muscle-gain-home-rev2-snapshot.json');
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
const ITEM_LABEL = { dumbbells: 'dumbbells', adjustable_bench: 'bench', resistance_bands: 'bands', loop_band: 'loop band',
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

function adaptRun(key, len, items, exp, days) {
  const h = H.generate()[key];
  return PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: PV.normalizeInventory(items), slots: h.slots, experience: exp,
    completedInProgram: 99, trainingDays: days || (key.startsWith('full_') ? 3 : 4), lengthMin: len });
}

function fallbackText(slot) {
  const fb = slot && slot.fallback;
  if (!fb) return '';
  if (fb.type === 'move_sets') {
    return 'sets move to ' + nm(fb.to) + ' (+2, max ' + PV.EXERCISE_SETS_MAX + ' total)' + (fb.else ? '; else ' + fb.else.name : '') + (fb.reason ? '; else skipped' : '');
  }
  if (fb.type === 'option') return fb.exercise.name;
  if (fb.type === 'drop') return 'skipped: ' + fb.reason;
  return '';
}

function workoutSection(key, home, gymD) {
  const h = home[key];
  const out = ['### ' + key.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()), ''];
  out.push('| # | Gym | Home as written | Reps | Rest | Suitability | Less equipment (in order) | Beginner | If nothing fits |');
  out.push('|---|---|---|---|---|---|---|---|---|');
  let n = 0, a = 0;
  h.sources.forEach(({ gym: g, home: r, where, skipped }) => {
    const label = where === 'routine' ? String(++n) : '+' + (++a);
    if (skipped) {
      out.push('| ' + label + ' | ' + nm(g.exercise_id) + ' ' + g.sets + '×' + reps(g) + ' | *skipped* | | | | | | ' + skipped + ' |');
      return;
    }
    const slot = h.slots[r.exercise_id];
    const cls = g.exercise_id === r.exercise_id ? 'same' : EX.classifySuitability(byId.get(g.exercise_id), byId.get(r.exercise_id)).class;
    const beg = r.beginner_option ? r.beginner_option.name + ' ' + reps(r.beginner_option) + (r.beginner_option.written_needs_ability ? ' (never the written exercise)' : '') : '';
    out.push('| ' + label + ' | ' + nm(g.exercise_id) + ' ' + g.sets + '×' + reps(g) + ', ' + rest(g) +
      ' | ' + r.name + (r.per_side ? ' (each side)' : '') + ' | ' + reps(r) + ' | ' + rest(r) + ' | ' + cls +
      ' | ' + ((slot && slot.options) || []).map((o) => o.name).join(', ') + ' | ' + beg + ' | ' + fallbackText(slot) + ' |');
  });
  const homeRows = h.routine.concat(h.plan.add.filter((x) => x.exercise).map((x) => x.exercise));
  out.push('', 'Rows marked + are added only at longer lengths. Written equipment: ' +
    [...new Set(homeRows.map((r) => needs(r.exercise_id)))].filter((x) => x !== 'nothing').join('; ') + '.', '');
  out.push('Full-body examples use the three-day frequency; see the short-week correction for two-day examples.', '');
  out.push('| Length | Gym min (live estimate / detailed) | Kit | Home session (intermediate, full volume) | Home min |');
  out.push('|---|---|---|---|---|');
  BASE.LENGTHS.forEach((len) => {
    const live = W.build(SESSIONS[key], PLANS[key], len);
    const det = W.build(gymD[key].routine, gymD[key].plan, len);
    KITS.filter((k) => k.id === 'D' || k.id === 'A').forEach((k) => {
      const r = adaptRun(key, len, k.items, 'intermediate');
      out.push('| ' + len + ' | ' + live.estimateMin + ' / ' + det.estimateMin + ' | ' + k.id + ' | ' + list(r.exercises) + ' | ' + r.estimateMin + ' |');
    });
  });
  out.push('');
  return out.join('\n');
}

function volumeTable(days, len, base, gymD) {
  const live = base.cells[days + 'x' + len];
  const liveEval = PV.evaluateWeek(live.sessions.map((s) => ({ key: s.key, exercises: s.exercises })), META);
  const gymEval = PV.evaluateWeek(live.keys.map((key) => ({ key, exercises: W.build(gymD[key].routine, gymD[key].plan, len).exercises })), META);
  const evals = KITS.map((k) => PV.evaluateWeek(live.keys.map((key) => ({ key, exercises: adaptRun(key, len, k.items, 'intermediate', days).exercises })), META));
  const out = ['**' + days + ' days × ' + len + ' min** (' + live.keys.join(', ') + '). Each cell: direct / indirect sets, then effective sets and % of the like-for-like gym week.', '',
    '| Muscle | Gym prescribed (live) | Gym, same estimate | ' + KITS.map((k) => k.id + ' ' + k.label).join(' | ') + ' |', '|---|---|---|' + KITS.map(() => '---').join('|') + '|'];
  const cell = (m) => m.direct + ' / ' + m.indirect + ' → ' + m.effective;
  PV.GROUPS.forEach((g) => {
    const ref = gymEval.muscles[g].effective;
    out.push('| ' + g + ' | ' + cell(liveEval.muscles[g]) + ' | ' + cell(gymEval.muscles[g]) + ' | ' + evals.map((e) => {
      const share = ref ? e.muscles[g].effective / ref : 1;
      return cell(e.muscles[g]) + ' (' + Math.round(share * 100) + '%' + (share < PV.REVIEW_RATIO ? ' ⚑' : '') + ')';
    }).join(' | ') + ' |');
  });
  out.push('');
  return out.join('\n');
}

// Why each review trigger happens (owner-facing). Key: kind group/pattern [measure].
const EXPLAIN = {
  'coverage vertical_pull': 'No way to pull from overhead: no pull-up bar and no band + door anchor; or a bar but no loop band and no chin-up ability on record (since 2026-12-06 no experience level is assumed able to do a chin-up, and negatives need an ability on record). The pulldown sets move to a row (+2, at most 5 on one exercise) or become a Dumbbell Bent-Over Row, the approved last-resort restructure. **Fix:** a loop band (Band-Assisted Chin-Up) or a band + door anchor, recommended in equipment setup (Phase 6); recording the chin-up ability later unlocks negatives.',
  'volume Back': 'Dumbbells only (or with a bench but no bands): with no vertical pull, the pulldown sets move onto the row, and in shorter sessions those moved sets give way to the length first (approved). The Dumbbell Bent-Over Row raises the worst case from 41% to 62% of the gym, but one row slot per session cannot hold the gym\'s two or three pulls. **Fix:** as for vertical pull; adding sets is not the fix.',
  'volume Quads': 'Dumbbells only at 4–6 days × 60–90 min: without bands the leg extension moves its sets onto the squat (+2, at most 5 on one exercise) and no other quad isolation exists. 73% or more, 16+ effective sets a week. Acceptable in absolute terms.',
  'volume Glutes': 'The separately authored beginner sessions retain one hinge instead of repeating it in a curl slot. Together with the beginner volume ramp and strict time limit, this can reduce catalog-estimated glute volume relative to the full gym comparison. Review the actual squat, lunge, hinge and bridge work across the week; the heuristic is not a measured stimulus.',
  'volume Calves': 'A full-body or lower day reaches the end of its length before the plan\'s calf addition: the plan stops adding once a session is within 8 minutes of the chosen length, and the home session gets there sooner (heavy lifts keep up to 150 s of rest; a single-leg calf raise works each leg in turn). Relative flags do not detect a zero-calf week when the gym comparison also has none; absolute coverage needs separate review. Reviewed 2026-12-05 and kept: putting the calf raise ahead of the fourth hip-hinge set only moves the shortfall to hamstrings (232 new weeks flagged), and filling every session to its full length adds excess volume across the week. Neither was adopted; rest is not shortened. A step adds range at no time cost.',
  'excess Core week_direct': 'At 5–6 days × 90 min, when the user\'s kit has no stand-in for one of a leg day\'s machine exercises, or a quicker one, the freed minutes reach the plan\'s next addition, a core exercise: 21 direct core sets a week against 18 in the gym (the full home kit has no flag). Reviewed 2026-12-05 and kept: core work is low-fatigue and quick to recover from, and removing it would only leave minutes of the chosen length unused. (Excess = above 20 direct sets a week and above the gym.)',
  'volume Biceps': 'Dumbbells only at 4 days: at 30 minutes the length plan trims the second curl, and at 90 minutes the gym fills spare time with a third curl the home week has no room for. 73% or more. Acceptable in absolute terms (curls are also trained indirectly by every row).',
  'volume Chest': 'No bench at 6 days: both push days use the floor press, the fly has nothing to become (a push-up is not a fly), so its sets move onto the press. 68% or more, 9+ effective sets a week, a reasonable minimum; not chased with extra sets. **Fix if wanted:** a bench.',
  'volume Shoulders': 'Fixed 2026-12-05 for most cases (156 weeks → 20). The rear-delt exercise is the only direct posterior-shoulder work at home, and Upper A\'s trim used to cut it while curls and triceps extensions still had all their sets. The trim now takes those two arm exercises to 2 sets first; only then is the rear-delt exercise cut. Same exercises, same rest, no added volume, no new flag. Remaining: the full kit with bands at 4 days × 90 min, 12 direct sets a week against 16 (75%). Acceptable.',
  'recovery Shoulders session_sets': 'In the three-day beginner alternative, removing the middle session hinge leaves room for shoulder work: at 45 minutes the full-volume home comparison has six catalog-direct shoulder sets in one session versus five in the gym baseline. The starting ramp reduces nonessential work. This is a review signal, not proof of excess or of adequate recovery; training effort and consecutive-day scheduling still matter.',
  'recovery Chest session_sets': 'Beginner, 6 days × 90 min with a bench: 12 chest sets on Push B against 11 in the gym. The cause is how sets are counted, not extra pressing: the gym\'s Close-Grip Bench Press (counted as triceps) becomes Knee Push-Up for a beginner, which the catalog counts as chest, although it is prescribed with the hands just inside shoulder width and the elbows close, which shifts the work toward the triceps. Verified 2026-12-05: in all 64 flagged weeks, counting that push-up as triceps gives 20 chest and 15 triceps sets a week and an 11-set top session, exactly the gym\'s numbers; no flag remains. Kept; no sets or rest changed. (Limitation recorded: the catalog gives each exercise one primary muscle, so a hand-position cue changes the work but not the count.)',
  'excess Chest session_direct': 'Same session and same cause as above: Knee Push-Up (the beginner\'s close-hand version of the close-grip press) counts as 3 chest sets where the gym\'s close-grip press counts as triceps. The pressing itself matches the gym. Kept.',
  'excess Chest week_direct': 'Same cells and same cause: 23 direct chest sets a week against 20, the 3-set difference being that one beginner close-hand push-up. Kept.',
  'excess Back week_direct': 'Intermediate, 6 days × 45 min with a pull-up bar: 22 direct back sets a week against 21 in the gym, because chin-ups and the two-arm row fit one more set. Within normal limits; acceptable.',
  'volume Core': 'Beginner, 4 days × 60 min with a bench but no sliders: the dead bug is the length plan\'s first trim after the beginner options add time. 67%, 6 sets a week. Acceptable.',
  'recovery Back back_to_back': '3 days × 60 min with a bench but no bands or loop band: the chin-up becomes a Dumbbell Bent-Over Row on two consecutive full-body days, so back gets 6+ direct sets on back-to-back days. The approved last-resort restructure; resolves with a loop band or band + anchor.',
  'recovery Biceps session_sets': '6 days × 60 min with bands but no anchor or bench: with no row variety left, spare time goes to curls (6 direct sets against 5). Acceptable for a pull day.',
  'volume Triceps': 'Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of coverage and volume): at 30 minutes the Triceps Kickback (5–6 days, both push days) and the Dumbbell Shoulder Press (4 days, Upper A) no longer fit, so triceps are trained only through the pressing. 60% of the gym week or more, every kit and level at 4–6 days × 30 min; none at 45 minutes or longer.',
  'coverage lunge': 'Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of coverage and volume): 6 days × 30 min, every kit: the Walking Lunge (and the Bulgarian Split Squat on Legs A) no longer fits either leg day, so the week has no lunge. Quads and glutes keep the squat and the hinge; the lunge returns at 45 minutes.',
  'coverage carry': 'Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of coverage and volume): 3 days × 45 min without sliders: the Farmer Carry is Full C\'s first trim and no longer fits. It returns at 60 minutes.',
  'coverage isolation': 'Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of coverage and volume): 3 days × 30 min without sliders: Full C\'s Hamstring Walkout, the week\'s only isolation exercise, no longer fits. With sliders the Slider Leg Curl fits and the week is not flagged.',
  'volume Hamstrings': 'The beginner-specific authored week uses a load-scalable hinge rather than the curl or walkout, and keeps a hinge only once per session. It may therefore have fewer direct hamstring sets than the full gym comparison. The exhaustive matrix separately rejects a week with zero hamstring coverage; direct knee-flexion work is absent from the beginner version.',
  'coverage vertical_push': 'Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of coverage and volume): 4 days × 30 min, some kits: Upper A\'s Dumbbell Shoulder Press no longer fits, so the week has no overhead press; shoulders keep the lateral raise and the pressing. Back volume was kept instead (proposal §3).',
  'coverage core': 'Revision 4 trade-off (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of coverage and volume): 2–3 days × 30 min, some kits: Full B\'s Dead Bug no longer fits, so the week has no core exercise; the essentials fill the 30 minutes and core returns at 45.'
};

function triggerKey(x) { return x.kind + ' ' + (x.group || x.pattern) + (x.measure ? ' ' + x.measure : ''); }

function build() {
  const home = H.generate();
  const gymD = H.gymDetailed();
  const base = BASE.compute();
  const full = M.run({ keep: true });
  const ramp = M.run({ ramp: true });
  let giveBack = 0, trimmed = 0;
  for (const r of full.sessions.values()) {
    if (r.changes.some((c) => c.type === 'length_moved_sets')) giveBack++;
    if (r.changes.some((c) => /^length_(cut|sets)$/.test(c.type))) trimmed++;
  }
  const lines = [];
  const p = (s) => lines.push(s === undefined ? '' : s);

  const before = JSON.parse(fs.readFileSync(BEFORE_FILE, 'utf8'));
  const after = snapshot();
  p('# Adaptive Programs — Phase 4 review package: Muscle Gain home workouts (DRAFT, revision 5)');
  p();
  p('> **Generated** by `node benchmarks/muscle-gain-home-report.js --write` from the draft in');
  p('> `benchmarks/muscle-gain-home.js`. Do not edit by hand; `muscle-gain-home.test.js` fails if this');
  p('> file differs from a fresh run. **Nothing here is published:** no page loads these workouts, no');
  p('> migration writes them, and no production Program is changed (roadmap 4.3.9H, plan §7).');
  p('> Revision 4 (never over the selected length, approved 2026-12-06 subject to the owner\'s final review of the');
  p('> coverage and volume trade-offs in §9) uses the 177-exercise catalog (release 2, live since 2026-12-05:');
  p('> `docs/adaptive-programs-catalog-release-2.md`). §2 compares it with revision 2 on the 170-row catalog;');
  p('> `docs/adaptive-programs-phase4-rev4-proposal.md` compares it with revision 3.');
  p('> **Revision 5 (2026-12-30, for the owner\'s review, not stored yet):** §3 item 8. Production holds revision 4.');
  p();
  p('## 1. Result');
  p();
  p('| Check | Result |');
  p('|---|---|');
  p('| Workouts | 13 (one per scheduled Muscle Gain session; legacy Push/Pull/Legs stay gym-only) |');
  p('| Matrix | ' + full.runs.toLocaleString('en-US') + ' weekly runs = 2 levels × 5 day counts × 4 lengths × ' + M.combos().length + ' equipment combinations (the loop band doubles the earlier 2,560) |');
  p('| Hard checks, full volume | ' + full.passed + ' / ' + full.runs + ' pass |');
  p('| Hard checks, beginner first-two-weeks ramp | ' + ramp.passed + ' / ' + ramp.runs + ' pass |');
  p('| Longest session over its length | ' + Math.max.apply(null, full.results.map((r) => r.maxOver)) + ' min (limit 0: never over the selected length), detailed estimate |');
  p('| reviewSlots gate (§10.16) | 0 errors in all 13 workouts |');
  p('| Weeks with review triggers | ' + full.triggers.length + ' / ' + full.runs + '; reference kit C: ' +
    full.triggers.filter((t) => t.items === KITS[1].items.join('+')).length + ' / 40, fully equipped D: ' +
    full.triggers.filter((t) => t.items === KITS[0].items.join('+')).length + ' / 40 |');
  p('| Adapted sessions where moved sets gave way to the length | ' + giveBack + ' of ' + full.sessions.size + ' |');
  p('| Adapted sessions shortened by their own length plan | ' + trimmed + ' of ' + full.sessions.size + ' |');
  p('| Essentials after substitution | every essential with a possible stand-in is kept at or above its minimum sets in all ' +
    (full.runs + ramp.runs).toLocaleString('en-US') + ' weeks (hard check); none possible: ' +
    Object.entries(full.essentialsMissing).map(([k, n]) => k + ' in ' + n + ' sessions').join(', ') + ' (no bar, bands or loop band; its sets move to a row) |');
  p();
  p('**Hard checks** (any failure blocks): every exercise possible with the combination; the generated');
  p('schedule equals the approved split for the day count (written out independently, not read from the');
  p('generator); every exercise belongs to its session\'s workout; every session within its length (never over,');
  p('detailed estimate); no unresolved exercise; no exercise twice in a session; no exercise above ' + PV.EXERCISE_SETS_MAX + ' sets;');
  p('every essential that can be done is kept at or above its minimum sets after substitutions;');
  p('no ability-gated exercise (' + [...M.ABILITY_GATED].join(', ') + ') in a beginner week; no weight or');
  p('progression carried between exercises; every exercise known to the catalog.');
  p();
  p('**Review triggers** (owner review, never failures, never fixed by adding sets): effective volume below');
  p('80% of the gym; a movement pattern the gym trains that the home week lacks; a hard session (6+ direct');
  p('sets) bigger than the gym\'s or more hard back-to-back days; more than ' + M.SESSION_EXCESS_SETS + ' direct sets for one muscle in');
  p('a session or ' + M.WEEKLY_EXCESS_SETS + ' in a week where the gym has fewer.');
  p();
  p('## 2. Before and after catalog release 2');
  p();
  p('"Before" is revision 2 on the 170-row catalog, live until 2026-12-05 (`benchmarks/muscle-gain-home-rev2-snapshot.json`,');
  p('captured before any release-2 change). "After" is this revision on the 177-row catalog, live since 2026-12-05,');
  p('with the demand-based rest defaults and tempo timing. The before matrix had no loop band, so');
  p('trigger counts are compared on the 64 combinations without one (half the after matrix).');
  p();
  const noLoop = full.triggers.filter((t) => !t.items.split('+').includes('loop_band'));
  const afterKinds = {};
  noLoop.forEach((t) => t.triggers.forEach((x) => {
    const k = triggerKey(x);
    const c = afterKinds[k] = afterKinds[k] || { weeks: 0, lowest: null };
    c.weeks++;
    if (x.share != null) c.lowest = c.lowest == null ? x.share : Math.min(c.lowest, x.share);
  }));
  p('**Review triggers** (weeks, lowest share of the gym where it applies), same 64 combinations:');
  p();
  p('| Trigger | Before | After |');
  p('|---|---|---|');
  const pct = (v) => (v == null ? '' : ' (' + Math.round(v * 100) + '%)');
  [...new Set(Object.keys(before.triggers).concat(Object.keys(afterKinds)))].sort().forEach((k) => {
    const b = before.triggers[k], a = afterKinds[k];
    p('| ' + k + ' | ' + (b ? b.weeks + pct(b.lowest) : '—') + ' | ' + (a ? a.weeks + pct(a.lowest) : '—') + ' |');
  });
  p('| **Weeks with any trigger** | ' + before.weeksWithTriggers + ' | ' + noLoop.length + ' |');
  p();
  p('**Movement coverage lost** (weeks where the gym trains a pattern the home week lacks): vertical pull ' +
    (before.coverageLost.vertical_pull || 0) + ' → ' + noLoop.filter((t) => t.triggers.some((x) => x.pattern === 'vertical_pull')).length +
    '; isolation ' + (before.coverageLost.isolation || 0) + ' → ' + noLoop.filter((t) => t.triggers.some((x) => x.pattern === 'isolation')).length +
    '. With a loop band as well, beginners with a bar get the Band-Assisted Chin-Up: ' +
    full.triggers.filter((t) => t.items.split('+').includes('loop_band') && t.triggers.some((x) => x.pattern === 'vertical_pull')).length +
    ' of ' + (full.runs / 2) + ' loop-band weeks lose vertical pull (only those with no bar and no band + anchor).');
  p();
  p('**Absolute weekly volume, before → after** (effective sets; % of the like-for-like gym week), 60 minutes,');
  p('intermediate, for the two kits that changed most:');
  p();
  ['A', 'B'].forEach((kit) => {
    p('Kit ' + kit + ' (' + KITS.find((k) => k.id === kit).label + '):');
    p();
    p('| Muscle | ' + BASE.DAYS.map((d) => d + ' days').join(' | ') + ' |');
    p('|---|' + BASE.DAYS.map(() => '---').join('|') + '|');
    PV.GROUPS.forEach((g) => {
      p('| ' + g + ' | ' + BASE.DAYS.map((d) => {
        const one = (snap) => {
          const v = snap.volume[d][kit][g].effective, ref = snap.volume[d].gym[g].effective;
          return v + (ref ? ' (' + Math.round(100 * v / ref) + '%)' : '');
        };
        const b = one(before), a = one(after);
        return b === a ? a : b + ' → ' + a;
      }).join(' | ') + ' |');
    });
    p();
  });
  p('**Session minutes, before → after** (intermediate, kit D / kit A; one number where unchanged):');
  p();
  p('| Session | 30 | 45 | 60 | 90 |');
  p('|---|---|---|---|---|');
  H.SESSION_KEYS.forEach((key) => {
    const cells = BASE.LENGTHS.map((len) => {
      const b = before.minutes[key][len], a = after.minutes[key][len];
      const f = (k) => (b[k] === a[k] ? String(a[k]) : b[k] + '→' + a[k]);
      return f('D') + ' / ' + f('A');
    });
    p('| ' + key + ' | ' + cells.join(' | ') + ' |');
  });
  p();
  p('Minutes move both ways: heavy compound lifts now keep up to 150 s of rest and tempo exercises are');
  p('timed as performed (longer), while the two-arm row and the two-leg hip thrust replace one-sided');
  p('exercises (shorter). The length plan decides what fits; every session still ends within its length.');
  p();
  p('## 3. What changed in revisions 3, 4 and 5');
  p();
  p('1. **Catalog release 2** (live since 2026-12-05): Dumbbell Bent-Over Row is the first option for every row slot');
  p('   without a bench and the last-resort restructure for a vertical pull; Floor Dumbbell Pullover covers');
  p('   the straight-arm slot without a bench; Dumbbell Hip Thrust is written for the hip thrust (bench),');
  p('   single-leg bridge without one; Hamstring Walkout covers the leg curl without sliders; Close-Grip');
  p('   Push-Up is the close-grip press (beginner: Knee Push-Up with narrow hands); Bench Dip is never automatic.');
  p('2. **Vertical pull by ability, not a fixed ladder.** Written: Chin-Up. A beginner is never assumed able');
  p('   to do one, and since 2026-12-06 neither is anyone else without the ability on record: the beginner option is the Band-Assisted Chin-Up, which needs a pull-up bar **and a loop');
  p('   band** (a new equipment item: ordinary bands with handles do not count). Negative Chin-Up is offered');
  p('   only when the person\'s ability (holding the top for about 5 s, with a safe box or stair) is on record');
  p('   (`ABILITY_REQUIREMENTS`); nothing records abilities yet, so today it is never chosen automatically.');
  p('3. **Rest defaults by demand**, not equipment (approved as defaults, the person can always rest longer):');
  p('   heavy bilateral compounds (≤ 8 reps at the bottom of the range) up to 150 s; lighter compounds up to');
  p('   120 s; unilateral compounds rest after both sides, 90 s heavy / 60 s otherwise; isolation and core');
  p('   keep the gym\'s rest; never longer than the gym.');
  p('4. **Tempo timing:** Negative Chin-Up (about 10 s a rep: a 3–5 s lowering and stepping back up) and');
  p('   Hamstring Walkout (about 7 s a rep) are timed per rep; a loop band adds 20 s of setup.');
  p('5. **Matrix:** 128 equipment combinations with the loop band; the vertical-pull check now knows that a');
  p('   beginner with a bar needs a loop band.');
  p('6. **Rear delts before arm sets** (flag review, 2026-12-05): Upper A\'s trim now takes the curl and the');
  p('   triceps extension to 2 sets before it cuts the rear-delt exercise. Shoulder flags 156 weeks → 20; no');
  p('   added volume, no rest change, no new flag. The calf, chest and core flags were reviewed and kept (§9).');
  p('7. **Revision 4: never over the selected length** (owner decision 2026-12-06, option B). Every home plan has');
  p('   `overToleranceSec: 0`, so the length plan trims each session to end within the chosen length instead of up');
  p('   to 2 minutes past it. Same exercises, order and rest; only what the trim gives up at 30–60 minutes differs.');
  p('   The new review triggers are explained in §9 and compared session by session in the revision 4 proposal.');
  p('8. **Revision 5: Dead Bug counted on both sides.** Its reps are written per side, but the timer counted one side, so');
  p('   sessions with it (Full B, Lower A, Legs A) ran up to about 2 minutes over. The timer is corrected and the length');
  p('   plans of those three sessions follow: Full B at 3 days × 30 min takes the shoulder press and chin-up to 2 sets');
  p('   before the week\'s only core work; at 2 days × 60 min it keeps its chest press beside the calf raise; an added');
  p('   exercise that no longer fits in full is added with 2 sets. Same exercises and rest. Known limit: 42 of the 256');
  p('   two-day 30-minute weeks (a band pulldown, which takes longer to set up) have no direct core exercise.');
  p();
  p('## 4. Decisions');
  p();
  p('**Approved 2026-12-05:** the loop band as a separate equipment item (asked for in equipment setup,');
  p('Phase 6); demand-based rest defaults (§3.3; defaults, never limits); exercise-specific tempo estimates;');
  p('at most five sets on one exercise; essential movements and their minimum sets preserved; and the');
  p('remaining back and vertical-pull limitations where the kit allows nothing better (§9).');
  p();
  p('**Implemented 2026-12-06 (owner decision, PR #173):** ability gating applies to every experience level.');
  p('Chin-Up, Pull-Up, Dips, Hanging Knee Raise, Hanging Leg Raise and Pistol Squat are in `ABILITY_REQUIREMENTS`');
  p('with Negative Chin-Up; an unknown ability is never treated as a demonstrated one, so an intermediate with a');
  p('bar but no chin-up on record gets the slot\'s options or fallback, like a beginner. Gym Routines are not');
  p('adapted by ability (their review is separate). Recording abilities is Phase 6 (equipment setup).');
  p();
  p('**Approved 2026-12-05 (flag review):** the rear-delt priority in Upper A\'s trim, and the calf, chest');
  p('and core trade-offs as explained in §9, for the pilot. No exercise or set is added just to fill time.');
  p();
  p('**Approved 2026-12-06:** revision 4, never over the selected length, subject to the owner\'s final review');
  p('of the coverage and volume trade-offs (§9, and the revision 4 proposal). Strict duration is the standard for');
  p('future Programs; the live gym Muscle Gain plans keep their 2-minute tolerance pending a separate review.');
  p();
  p('**Released 2026-12-05:** catalog release 2 (`docs/adaptive-programs-catalog-release-2.md` §10).');
  p();
  p('## 5. Duration estimate');
  p();
  p('The live estimate (`WorkoutDuration.MODEL`) counts warm-up, a fixed 45 s per working set, rest and a');
  p('75 s changeover. It ignores rep ranges and both sides of unilateral exercises. The detailed estimate');
  p('(`DETAILED`, opt-in per plan with `durationModel: \'detailed\'`, approved for home 2026-12-04) adds:');
  p();
  p('| Factor | Detailed estimate |');
  p('|---|---|');
  p('| Rep range | ' + W.DETAILED.setSetupSec + ' s + ' + W.DETAILED.secPerRep + ' s × the range\'s midpoint per set (8–12 → 45 s, the same as the live estimate) |');
  p('| Tempo | `sec_per_rep` replaces the ' + W.DETAILED.secPerRep + ' s for slow exercises (Negative Chin-Up 10 s, Hamstring Walkout 7 s) |');
  p('| Both sides | `per_side` rows work each side in turn + ' + W.DETAILED.sideSwitchSec + ' s switch; rest after both sides |');
  p('| Rest | as written, between sets |');
  p('| Transitions | ' + W.MODEL.changeoverSec + ' s changeover per exercise (as live) |');
  p('| Equipment setup | `setup_sec` per exercise: 30 s for a door anchor, 20 s for a loop band |');
  p('| Timed sets | the prescribed top time, per side when unilateral |');
  p();
  p('Your length preference is kept: every home plan sets `overToleranceSec: 0`, so an adapted session never');
  p('ends past the chosen length (the engine default, still used by the live gym plans, is ' + (W.OVER_TOLERANCE_SEC / 60) + ' min) — tested. Each workout table');
  p('in §6 shows the gym minutes under both estimates beside the home minutes. The gym\'s own switch to the');
  p('detailed estimate is tracked separately (roadmap 4.3.9H) and not proposed here.');
  p();
  p('## 6. The 13 workouts beside the gym version');
  p();
  p('Kits: **D** fully equipped (' + KITS[0].items.map((i) => ITEM_LABEL[i]).join(', ') + '), **C** reference kit (' +
    KITS[1].items.map((i) => ITEM_LABEL[i]).join(', ') + '), **B** dumbbells + bench, **A** dumbbells only.');
  p('Suitability is the gym exercise → home exercise class. Session tables show kits D and A.');
  p();
  H.SESSION_KEYS.forEach((k) => p(workoutSection(k, home, gymD)));
  p('## 7. Weekly volume');
  p();
  p('**Set counts are estimated volume, not measured stimulus.** Direct sets count the exercise\'s primary');
  p('muscle; indirect sets its secondary muscles; effective = direct + 0.5 × indirect. They assume every set');
  p('is taken close to failure within its rep range. Actual stimulus also depends on effort and on load');
  p('relative to the person\'s strength — at home, limited dumbbell weight can make a set easier than its count');
  p('suggests (see the catalog proposal\'s personalization requirements). ⚑ = below 80% of the like-for-like');
  p('gym week (the gym built with the same detailed estimate). "Gym prescribed (live)" is what the gym');
  p('version prescribes today under the live estimate. Intermediate, full volume, 60 minutes:');
  p();
  BASE.DAYS.forEach((d) => p(volumeTable(d, 60, base, gymD)));
  p('## 8. Beginner suitability');
  p();
  p('No beginner week contains an ability-gated exercise. Beginner options are direct or close');
  p('replacements (tested). These intermediate-rated exercises reach beginner weeks; all are load-scalable');
  p('(start with bodyweight or light dumbbells) except where noted:');
  p();
  p('| Exercise | Beginner sessions in the matrix |');
  p('|---|---|');
  Object.entries(full.beginnerIntermediate).forEach(([n, c]) => p('| ' + n + ' | ' + c + ' |'));
  p();
  p('The first two weeks also use the starting-volume ramp (all ' + ramp.runs.toLocaleString('en-US') + ' ramp weeks pass).');
  p();
  p('## 9. Review triggers, explained');
  p();
  const kinds = {};
  full.triggers.forEach((t) => t.triggers.forEach((x) => {
    const k = triggerKey(x);
    const c = kinds[k] = kinds[k] || { n: 0, min: null, cells: new Set(), combos: new Set() };
    c.n++; c.cells.add(t.days + '×' + t.len); c.combos.add(t.items);
    if (x.share != null) c.min = c.min == null ? x.share : Math.min(c.min, x.share);
  }));
  p('| Trigger | Weeks | Lowest share | Day × length cells | Combinations |');
  p('|---|---|---|---|---|');
  const order = Object.keys(kinds).sort((a, b) => kinds[b].n - kinds[a].n || (a < b ? -1 : 1));
  order.forEach((k) => {
    const c = kinds[k];
    p('| ' + k + ' | ' + c.n + ' | ' + (c.min == null ? '—' : Math.round(c.min * 100) + '%') + ' | ' + [...c.cells].join(', ') + ' | ' + c.combos.size + ' |');
  });
  p();
  order.forEach((k) => p('- **' + k + '.** ' + (EXPLAIN[k] || 'UNEXPLAINED — needs review.')));
  p();
  p('## 10. Equipment combinations');
  p();
  p('All ' + M.combos().length + ' combinations (dumbbells plus any of the seven optional items), intermediate and beginner, every');
  p('day count and length. "Triggers" counts weeks (of 40) with any review trigger.');
  p();
  p('| Combination | Hard checks | Triggers | Lowest volume share |');
  p('|---|---|---|---|');
  M.combos().forEach((items) => {
    const s = items.join('+');
    const runs = full.results.filter((r) => r.items === s);
    const tr = full.triggers.filter((t) => t.items === s);
    const shares = tr.flatMap((t) => t.triggers.filter((x) => x.share != null).map((x) => ({ g: x.group, v: x.share })));
    shares.sort((a, b) => a.v - b.v);
    const low = shares.length ? shares[0].g + ' ' + Math.round(shares[0].v * 100) + '%' : '—';
    p('| ' + items.map((i) => ITEM_LABEL[i]).join(', ') + ' | ' + runs.filter((r) => r.pass).length + '/' + runs.length + ' | ' + tr.length + ' | ' + low + ' |');
  });
  p();
  p('## 11. Gym → home replacements');
  p();
  p('| Gym → home | Suitability |');
  p('|---|---|');
  Object.entries(full.replacements).forEach(([k, v]) => p('| ' + k + ' | ' + v + ' |'));
  p();
  p('Restructures (a related substitute, listed apart): Chin-Up → Dumbbell Row, the last resort when there');
  p('is no bar, no bands and no row in the session.');
  p();
  p('## 12. Still outstanding before Phase 5');
  p();
  p('- The owner\'s final review of the 2- and 3-day short-week coverage and volume trade-offs,');
  p('  the phase 6 integration gate, then p5_4\'s separate approval with its regenerated fingerprint.');
  p('- Ability-based vertical pull for every experience level (with equipment setup, Phase 6).');
  p('- The end-to-end mobile workout and Swap test on a dedicated test account (instructions:');
  p('  `docs/test-account-mobile-e2e.md`).');
  p('- Personal-equipment filtering is required before Phase 6 exposes adaptive Programs.');
  p();
  return lines.join('\n');
}

// A compact, reproducible summary of the whole matrix, so a later revision can
// show before/after (catalog release 2). Weekly volume per muscle and kit at 60
// minutes, every trigger kind, movement coverage, and session minutes.
function snapshot() {
  const base = BASE.compute();
  const gymD = H.gymDetailed();
  const full = M.run({});
  const out = { volume: {}, triggers: {}, coverageLost: {}, minutes: {}, weeksWithTriggers: full.triggers.length,
    kitWeeks: Object.fromEntries(KITS.map((k) => [k.id, full.triggers.filter((t) => t.items === k.items.join('+')).length])) };
  BASE.DAYS.forEach((d) => {
    const keys = base.cells[d + 'x60'].keys;
    const gymEval = PV.evaluateWeek(keys.map((key) => ({ key, exercises: W.build(gymD[key].routine, gymD[key].plan, 60).exercises })), META);
    out.volume[d] = { gym: Object.fromEntries(PV.GROUPS.map((g) => [g, gymEval.muscles[g]])) };
    KITS.forEach((k) => {
      const ev = PV.evaluateWeek(keys.map((key) => ({ key, exercises: adaptRun(key, 60, k.items, 'intermediate').exercises })), META);
      out.volume[d][k.id] = Object.fromEntries(PV.GROUPS.map((g) => [g, ev.muscles[g]]));
    });
  });
  full.triggers.forEach((t) => t.triggers.forEach((x) => {
    const k = triggerKey(x);
    const c = out.triggers[k] = out.triggers[k] || { weeks: 0, lowest: null };
    c.weeks++;
    if (x.share != null) c.lowest = c.lowest == null ? x.share : Math.min(c.lowest, x.share);
    if (x.kind === 'coverage') out.coverageLost[x.pattern] = (out.coverageLost[x.pattern] || 0) + 1;
  }));
  Object.values(out.triggers).forEach((c) => { if (c.lowest != null) c.lowest = Math.round(c.lowest * 100) / 100; });
  H.SESSION_KEYS.forEach((key) => {
    out.minutes[key] = {};
    BASE.LENGTHS.forEach((len) => {
      out.minutes[key][len] = Object.fromEntries(KITS.map((k) => [k.id, adaptRun(key, len, k.items, 'intermediate').estimateMin]));
    });
  });
  return out;
}

if (require.main === module) {
  if (process.argv.includes('--snapshot')) {
    const f = process.argv[process.argv.indexOf('--snapshot') + 1];
    fs.writeFileSync(f, JSON.stringify(snapshot(), null, 1) + '\n');
    console.log('wrote', f);
    return;
  }
  const doc = build();
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, doc); console.log('wrote', FILE); }
  else process.stdout.write(doc);
}

module.exports = { build, snapshot, FILE, EXPLAIN, triggerKey };
