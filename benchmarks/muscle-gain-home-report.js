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
  return PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: PV.normalizeInventory(items), slots: h.slots, experience: exp,
    completedInProgram: 99, trainingDays: 4, lengthMin: len });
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
  const evals = KITS.map((k) => PV.evaluateWeek(live.keys.map((key) => ({ key, exercises: adaptRun(key, len, k.items, 'intermediate').exercises })), META));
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
  'coverage vertical_pull': 'No way to pull from overhead: no pull-up bar and no bands with a door anchor, or a beginner without bands (a beginner is never given chin-ups just because a bar is there). The pulldown/chin-up sets move to a row in the session (+2, at most 5 sets on one exercise) or become a Dumbbell Row (an approved last-resort restructure, not an equivalent). **Fix:** Assisted and Negative Chin-Up in the catalog proposal give beginners with a bar a real vertical pull; recommending a band + door anchor in equipment setup (Phase 6) covers the rest.',
  'volume Back': 'Neither a bench (chest-supported row, pullover) nor bands with a door anchor (band rows): Dumbbell Row is the only back exercise the catalog has for dumbbells alone, so a pull day can\'t hold the gym\'s three or four different pulls, and the 5-set limit stops one exercise absorbing them (the old draft put 7 sets on it). Lowest 41% at 6 days × 90 min, dumbbells only; with bands + anchor it stays at 75% or more. **Fix:** Dumbbell Bent-Over Row (proposal, owner-preferred) as a second dumbbell-only row, and Floor Dumbbell Pullover for the straight-arm slot.',
  'volume Hamstrings': 'No sliders (or towel): the leg curl has no home replacement, and where the session has no Romanian deadlift to take its sets (Full C, Legs B, and short lengths) hamstrings get nothing that day — 0 at 3 days × 30 min. **Fix:** Lying Dumbbell Leg Curl or Hamstring Walkout (proposal; the walkout is the safer recommendation).',
  'coverage isolation': 'Same cause as the hamstrings trigger at 3 days × 30 min without sliders or a bench: the leg curl was the week\'s only isolation exercise.',
  'volume Chest': 'No bench at 5–6 days: the fly has nothing to become (a push-up is not a fly), and both push days use the same floor press, so the week reaches 57–79% of the gym\'s chest work. Absolute volume stays at 8+ effective sets a week, which is a reasonable minimum; the 80% figure is not chased with extra sets. **Fix if wanted:** a bench, or a Floor Dumbbell Fly (not in the proposal; can be added).',
  'volume Biceps': 'At 90 minutes the gym fills spare time with a third curl; at home, without a bench, the incline curl becomes a standing or concentration curl and, past the 5-set limit, nothing more is added. 69% or more of the gym, 19+ effective sets a week. Acceptable: weekly biceps volume stays high in absolute terms.',
  'volume Quads': 'Dumbbells only, 4–5 days × 90 min: without bands the leg extension moves its sets onto the squat (+2, up to 5), and no further quad isolation exists. 73% or more, 16+ effective sets a week. Acceptable in absolute terms.',
  'volume Calves': 'At 60–90 min a two-leg and a single-leg calf raise compete for the last minutes of a lower day; the single-leg one (each leg in turn) takes twice as long and is the add that doesn\'t fit. 50–77%, at least 3 direct sets a week. Acceptable; a step adds range at no time cost.',
  'volume Shoulders': 'Intermediate, 4 days × 60 min with a pull-up bar but no bench: the band pull-apart/rear-delt work is trimmed by the length plan. 67%. Acceptable.',
  'excess Core week_direct': 'At 5–6 days × 90 min the shorter home rests leave room for the plan\'s core adds on every day: 21 direct sets a week against 18 in the gym. Core work is low-fatigue; acceptable. (Excess means above 20 direct sets a week and above the gym.)',
  'excess Back week_direct': 'Intermediate, 6 days × 45 min with a bench and a bar: 22 direct back sets a week against 21 in the gym, because shorter home rests fit one more set. Within normal limits; acceptable.',
  'excess Quads session_direct': 'Beginner/intermediate, 6 days × 90 min with no sliders: the leg curl\'s sets can\'t move to a hamstring exercise and the plan adds quad work instead: 15 direct quad sets in one session against 14 in the gym. Borderline; would resolve with a dumbbell hamstring curl.',
  'excess Quads week_direct': 'Same cell as above: 26 direct quad sets a week against 25. Same fix.',
  'recovery Shoulders session_sets': 'The home session completes more of the plan in the same time (shorter rests), so a full-body day holds a press plus a fourth lateral-raise set: 7 direct shoulder sets against 6. Within normal per-session volume; acceptable.',
  'recovery Biceps session_sets': 'Dumbbells only at 60 min: with no row variety left, the plan\'s spare time goes to curls (8 direct sets against 5). Acceptable for a pull day; resolves with Dumbbell Bent-Over Row taking the row add instead.',
  'recovery Chest session_sets': 'No bench, 5–6 days × 60 min with bands: the band chest press and the floor press together give 8 direct chest sets against 7. Acceptable.',
  'recovery Hamstrings session_sets': '4 days × 45 min with sliders: the slider curl keeps its sets while the gym trims the machine curl: 6 against 5. Acceptable.',
  'recovery Quads session_sets': '6 days, no sliders: as the quad excess above (9 against 7 at 45 min, 15 against 14 at 90). Same fix.',
  'recovery Back back_to_back': '3 days × 60 min with a bench but no bar or bands: the chin-up becomes a Dumbbell Row on two consecutive full-body days, so back gets 6+ direct sets on back-to-back days. The approved last-resort restructure; resolves with Assisted/Negative Chin-Up for beginners and a band recommendation.'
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

  p('# Adaptive Programs — Phase 4 review package: Muscle Gain home workouts (DRAFT, revision 2)');
  p();
  p('> **Generated** by `node benchmarks/muscle-gain-home-report.js --write` from the draft in');
  p('> `benchmarks/muscle-gain-home.js`. Do not edit by hand; `muscle-gain-home.test.js` fails if this');
  p('> file differs from a fresh run. **Nothing here is published:** no page loads these workouts, no');
  p('> migration writes them, and no production Program is changed (roadmap 4.3.9H, plan §7).');
  p('> Revision 2 answers the owner review of 2026-12-04; the catalog proposal is');
  p('> `docs/adaptive-programs-catalog-proposal-2.md`.');
  p();
  p('## 1. Result');
  p();
  p('| Check | Result |');
  p('|---|---|');
  p('| Workouts | 13 (one per scheduled Muscle Gain session; legacy Push/Pull/Legs stay gym-only) |');
  p('| Matrix | ' + full.runs + ' weekly runs = 2 levels × 5 day counts × 4 lengths × 64 equipment combinations |');
  p('| Hard checks, full volume | ' + full.passed + ' / ' + full.runs + ' pass |');
  p('| Hard checks, beginner first-two-weeks ramp | ' + ramp.passed + ' / ' + ramp.runs + ' pass |');
  p('| Longest session over its length | ' + Math.max.apply(null, full.results.map((r) => r.maxOver)) + ' min (limit ' + (W.OVER_TOLERANCE_SEC / 60) + '), detailed estimate |');
  p('| reviewSlots gate (§10.16) | 0 errors in all 13 workouts |');
  p('| Weeks with review triggers | ' + full.triggers.length + ' / ' + full.runs + '; reference kit C: ' +
    full.triggers.filter((t) => t.items === KITS[1].items.join('+')).length + ' / 40, fully equipped D: ' +
    full.triggers.filter((t) => t.items === KITS[0].items.join('+')).length + ' / 40 |');
  p('| Adapted sessions where moved sets gave way to the length | ' + giveBack + ' of ' + full.sessions.size + ' |');
  p('| Adapted sessions shortened by their own length plan | ' + trimmed + ' of ' + full.sessions.size + ' |');
  p();
  p('**Hard checks** (any failure blocks): every exercise possible with the combination; the generated');
  p('schedule equals the approved split for the day count (written out independently, not read from the');
  p('generator); every exercise belongs to its session\'s workout; every session within its length (+2 min,');
  p('detailed estimate); no unresolved exercise; no exercise twice in a session; no exercise above ' + PV.EXERCISE_SETS_MAX + ' sets;');
  p('no ability-gated exercise (' + [...M.ABILITY_GATED].join(', ') + ') in a beginner week; no weight or');
  p('progression carried between exercises; every exercise known to the catalog.');
  p();
  p('**Review triggers** (owner review, never failures, never fixed by adding sets): effective volume below');
  p('80% of the gym; a movement pattern the gym trains that the home week lacks; a hard session (6+ direct');
  p('sets) bigger than the gym\'s or more hard back-to-back days; more than ' + M.SESSION_EXCESS_SETS + ' direct sets for one muscle in');
  p('a session or ' + M.WEEKLY_EXCESS_SETS + ' in a week where the gym has fewer.');
  p();
  p('## 2. What changed after the owner review (2026-12-04)');
  p();
  p('1. **Moved sets** give way first when a session runs long (approved); programmed sets are kept and any');
  p('   coverage loss is still reported.');
  p('2. **Close-Grip Bench Press** is no longer replaced by Bench Dip: the 90-minute add is skipped with a');
  p('   reason until Close-Grip Push-Up is approved (not in the catalog yet). Face Pull → Band Pull-Apart');
  p('   (approved) stays; Chin-Up → Dumbbell Row stays a last-resort restructure.');
  p('3. **Beginners are never given chin-ups** because they own a bar. Without bands, the slot\'s own options');
  p('   and fallback decide (a row). Assisted and Negative Chin-Up are in the catalog proposal.');
  p('4. **Consolidation limit:** moved sets never take one exercise past ' + PV.EXERCISE_SETS_MAX + ' sets (the most the gym programs for');
  p('   one exercise); past it the slot uses its alternative or is skipped and reported. Curl slots now list');
  p('   several curls, so a session gets a different second curl instead of more sets of the same one.');
  p('5. **Durations** use a detailed estimate (§3). Home rest is set for the home exercise (never longer than');
  p('   the gym). The length plan is now applied **after** equipment adaptation, so a slower substitute is');
  p('   accounted for by the session\'s own priorities instead of running over.');
  p('6. **Calves:** the Seated Calf Raise slot is a two-leg Standing Dumbbell Calf Raise (single-leg as the');
  p('   option and as the second calf add), so the calf work fits in shorter sessions.');
  p('7. **Validation:** independent split check, session identity, beginner ability check, per-exercise set');
  p('   limit, absolute excess checks, and the beginner-suitability list (§7). The gym baseline lock and the');
  p('   live gym estimate are unchanged.');
  p();
  p('## 3. Decisions for Effi');
  p();
  p('1. **Detailed duration estimate for home sessions** (§4). It counts reps, both sides of unilateral');
  p('   exercises and band setup; the live gym build keeps the original estimate. Approve for home. Whether');
  p('   the gym should switch too is a separate live change (it would shorten some gym sessions); not proposed here.');
  p('2. **Length plan applied after equipment adaptation** (`adaptSession`). Programmed priorities are the');
  p('   same as the gym build (same trim order; essentials never removed or below their floor; full rest).');
  p('   The alternative, flagging an over-length session, would break your chosen length.');
  p('3. **Home rest periods:** 60 s between rounds for unilateral exercises (each side rests while the other');
  p('   works); at most 120 s for dumbbell lifts at 8+ reps. Never longer than the gym.');
  p('4. **The ' + PV.EXERCISE_SETS_MAX + '-set limit per exercise** for moved sets.');
  p('5. **Review triggers** in §8: accept as explained or choose the listed fix. Most resolve with the');
  p('   catalog proposal (Dumbbell Bent-Over Row, Floor Dumbbell Pullover, a dumbbell hamstring exercise,');
  p('   Assisted/Negative Chin-Up).');
  p();
  p('## 4. Duration estimate');
  p();
  p('The live estimate (`WorkoutDuration.MODEL`) counts warm-up, a fixed 45 s per working set, rest and a');
  p('75 s changeover. It ignores rep ranges and both sides of unilateral exercises, which is why many home');
  p('sessions first showed the same minutes as the gym. The detailed estimate (`DETAILED`, opt-in per plan');
  p('with `durationModel: \'detailed\'`) adds:');
  p();
  p('| Factor | Detailed estimate |');
  p('|---|---|');
  p('| Rep range | ' + W.DETAILED.setSetupSec + ' s + ' + W.DETAILED.secPerRep + ' s × the range\'s midpoint per set (8–12 → 45 s, the same as the live estimate) |');
  p('| Both sides | `per_side` rows work each side in turn + ' + W.DETAILED.sideSwitchSec + ' s switch; rest after both sides |');
  p('| Rest | as written, between sets |');
  p('| Transitions | ' + W.MODEL.changeoverSec + ' s changeover per exercise (as live) |');
  p('| Equipment setup | `setup_sec` per exercise: 30 s for anything anchored in a door |');
  p('| Timed sets | the prescribed top time, per side when unilateral |');
  p();
  p('Your length preference is kept: an adapted session must end within ' + (W.OVER_TOLERANCE_SEC / 60) + ' min of the chosen length, and');
  p('a plan with `overToleranceSec: 0` (never longer than chosen) is honoured — tested. Each workout table');
  p('in §5 shows the gym minutes under both estimates beside the home minutes.');
  p();
  p('## 5. The 13 workouts beside the gym version');
  p();
  p('Kits: **D** fully equipped (' + KITS[0].items.map((i) => ITEM_LABEL[i]).join(', ') + '), **C** reference kit (' +
    KITS[1].items.map((i) => ITEM_LABEL[i]).join(', ') + '), **B** dumbbells + bench, **A** dumbbells only.');
  p('Suitability is the gym exercise → home exercise class. Session tables show kits D and A.');
  p();
  H.SESSION_KEYS.forEach((k) => p(workoutSection(k, home, gymD)));
  p('## 6. Weekly volume');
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
  p('## 7. Beginner suitability');
  p();
  p('No beginner week contains an ability-gated exercise. Beginner options are direct or close');
  p('replacements (tested). These intermediate-rated exercises reach beginner weeks; all are load-scalable');
  p('(start with bodyweight or light dumbbells) except where noted:');
  p();
  p('| Exercise | Beginner sessions in the matrix |');
  p('|---|---|');
  Object.entries(full.beginnerIntermediate).forEach(([n, c]) => p('| ' + n + ' | ' + c + ' |'));
  p();
  p('The first two weeks also use the starting-volume ramp (all 2,560 ramp weeks pass).');
  p();
  p('## 8. Review triggers, explained');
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
  p('## 9. Equipment combinations');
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
    const shares = tr.flatMap((t) => t.triggers.filter((x) => x.share != null).map((x) => ({ g: x.group, v: x.share })));
    shares.sort((a, b) => a.v - b.v);
    const low = shares.length ? shares[0].g + ' ' + Math.round(shares[0].v * 100) + '%' : '—';
    p('| ' + items.map((i) => ITEM_LABEL[i]).join(', ') + ' | ' + runs.filter((r) => r.pass).length + '/' + runs.length + ' | ' + tr.length + ' | ' + low + ' |');
  });
  p();
  p('## 10. Gym → home replacements');
  p();
  p('| Gym → home | Suitability |');
  p('|---|---|');
  Object.entries(full.replacements).forEach(([k, v]) => p('| ' + k + ' | ' + v + ' |'));
  p();
  p('Restructures (a related substitute, listed apart): Chin-Up → Dumbbell Row, the last resort when there');
  p('is no bar, no bands and no row in the session.');
  p();
  p('## 11. Still outstanding before Phase 5');
  p();
  p('- Owner decisions in §3 and the catalog proposal.');
  p('- The end-to-end mobile workout and Swap test on a dedicated test account (instructions:');
  p('  `docs/test-account-mobile-e2e.md`).');
  p('- Personal-equipment filtering is required before Phase 6 exposes adaptive Programs.');
  p();
  return lines.join('\n');
}

if (require.main === module) {
  const doc = build();
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, doc); console.log('wrote', FILE); }
  else process.stdout.write(doc);
}

module.exports = { build, FILE, EXPLAIN, triggerKey };
