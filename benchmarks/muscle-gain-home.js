/* Roadmap 4.3.9H phase 4 — Muscle Gain home workouts (DRAFT for owner review).
 *
 * Nothing here is published or loaded by any page. This is the authoring source
 * (plan §3.2): for every exercise the 13 gym sessions and their length plans can
 * use, the home slot that replaces it. `generate()` turns it into, per session,
 * the home Routine (written for the fully equipped home kit), its length plan
 * and the engine's slot map. Lower kits get there through the engine
 * (ProgramVariants.adapt): the next ranked option, then the fallback.
 *
 * Programming rules (owner decisions; plan §3.5, §3.7, §10.16):
 *   • The written exercise is the best home choice; options are ranked
 *     substitutes for less equipment. Every option must be a direct, close or
 *     related exercise under exercise-core's classifySuitability (reviewSlots
 *     gate); related ones are restructures listed for review.
 *   • Fallbacks never add a different target muscle: move_sets onto a lift in the
 *     same session that trains it (+2 sets max), or a written drop reason.
 *   • Sets follow the gym session (so its volume and length plan carry over).
 *     Rep ranges are chosen for progression with moderate dumbbells: heavier
 *     barbell ranges move up, so the top of the range is still reachable and
 *     progression.js can ask for more weight. (No dumbbell weight is assumed
 *     per person yet: maximum available resistance is a recorded future
 *     personalization requirement, roadmap 4.3.9H.)
 *   • Rest is never longer than the gym's, and is set for the home exercise
 *     (restFor): a unilateral exercise works sides in turn, so each side
 *     already rests while the other works — 60 s between rounds; a bilateral
 *     dumbbell lift at 8+ reps needs at most 120 s, not a heavy barbell's 180.
 *   • Durations use WorkoutDuration's detailed estimate (both sides, rep
 *     range, band setup), not the original per-set constant.
 *   • Progression never transfers between exercises (CP5): a home exercise
 *     starts from its own history.
 */

const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');
const F = require('./muscle-gain-duration-fixtures.js');
const PV = require('../program-variants.js');

const BY_NAME = new Map(EXERCISE_CATALOG.map((e) => [e.name, e]));
const BY_ID = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
const idOf = (name) => { const e = BY_NAME.get(name); if (!e) throw new Error('not in catalog: ' + name); return e.id; };
const nameOf = (id) => { const e = BY_ID.get(id); if (!e) throw new Error('unknown id: ' + id); return e.name; };

// The 13 scheduled sessions (legacy push/pull/legs keys stay gym-only, plan §4).
const SESSION_KEYS = ['full_a', 'full_b', 'full_c', 'upper_a', 'lower_a', 'upper_b', 'lower_b',
  'push_a', 'pull_a', 'legs_a', 'push_b', 'pull_b', 'legs_b'];

// x(name, reps_low, reps_high, notes?) — a home exercise and its rep range. Sets
// and rest come from the gym exercise it replaces.
const x = (name, lo, hi, notes) => ({ name, reps_low: lo, reps_high: hi, notes: notes || '' });

const PUSH_UP_NOTE = 'When 15 is easy, slow the lowering or raise your feet on a step.';
const ROWS = ['Barbell Row', 'Seated Cable Row', 'Chest-Supported Row', 'Single-Arm Cable Row', 'Dumbbell Row'];
const ASSISTED_NOTE = 'Use the band that lets you reach the top of the range with control; a lighter band when 10 is easy.';
const NEGATIVE_NOTE = 'Step up to the top, then lower over 3–5 seconds. Stop the set when a lowering gets shorter than 2 seconds.';
const WALKOUT_NOTE = 'Start with one or two small, controlled steps out and back. Lower your hips and reset between reps if needed; stop when you cannot keep control.';
const PRESSES = ['Bench Press', 'Incline Bench Press', 'Incline Dumbbell Press'];
const SQUATS = ['Barbell Back Squat', 'Leg Press', 'Hack Squat'];
const CURLS = ['Bicep Curl', 'Barbell Curl', 'Hammer Curl', 'Incline Dumbbell Curl'];

// HOME_MAP: gym exercise name → home slot. Absent = the gym exercise is already
// a home exercise and is kept as written (its own slot may still offer options).
//   write     — the home exercise written into the home Routine (best home choice)
//   options   — ranked substitutes, tried when the written one isn't possible
//   beginner  — beginner option (applied by the engine for beginners only)
//   fallback  — { move_to: [gym names, first present wins], else?: option row }
//               | { drop: 'written reason' }
const HOME_MAP = {
  // ── Horizontal push ──
  'Bench Press': { write: x('Dumbbell Press', 8, 12), options: [x('Dumbbell Floor Press', 8, 12)] },
  'Incline Bench Press': { write: x('Incline Dumbbell Press', 8, 12),
    options: [x('Dumbbell Press', 8, 12), x('Dumbbell Floor Press', 8, 12), x('Push-Up', 8, 15, PUSH_UP_NOTE)] },
  'Cable Fly': { write: x('Dumbbell Fly', 10, 15), fallback: { move_to: PRESSES } },
  'Pec Deck': { write: x('Dumbbell Fly', 10, 15), fallback: { move_to: PRESSES } },
  // No home close-grip press in the catalog yet (Close-Grip Push-Up is in the
  // catalog proposal). Bench Dip is not made the automatic choice (owner
  // review 2026-12-04: shoulder comfort), so the 90-minute add is skipped.
  // Catalog release 2: Close-Grip Push-Up (close) replaces the skip. Bench Dip is
  // still never the automatic choice (owner review 2026-12-04: shoulder comfort).
  'Close-Grip Bench Press': { write: x('Close-Grip Push-Up', 8, 15),
    beginner: x('Knee Push-Up', 8, 15, 'Keep your hands just inside shoulder width and your elbows close.') },
  // ── Vertical push / shoulders ──
  'Overhead Press': { write: x('Dumbbell Shoulder Press', 8, 12) },
  'Machine Shoulder Press': { write: x('Dumbbell Shoulder Press', 8, 12) },
  'Cable Lateral Raise': { write: x('Lateral Raise', 12, 20) },
  // ── Pulls ──
  // Vertical pull, chosen by ability rather than a fixed ladder (owner review
  // 2026-12-04). As written: Chin-Up. A beginner is never assumed able to do one:
  // their option is the Band-Assisted Chin-Up (a loop band over the bar). Without
  // that, the slot's options decide: a band pulldown, then a Negative Chin-Up only
  // when the person's ability is on record (PV.ABILITY_REQUIREMENTS), then the
  // fallback (a row; the last resort is a bilateral Dumbbell Bent-Over Row).
  'Lat Pulldown': { write: x('Chin-Up', 5, 10),
    options: [x('Band Lat Pulldown', 10, 15), x('Band-Assisted Chin-Up', 5, 10), x('Negative Chin-Up', 3, 6, NEGATIVE_NOTE)],
    beginner: x('Band-Assisted Chin-Up', 5, 10, ASSISTED_NOTE), beginnerNeedsAbility: true,
    fallback: { move_to: ROWS, else: x('Dumbbell Bent-Over Row', 8, 12) } },
  'Neutral-Grip Lat Pulldown': { write: x('Chin-Up', 6, 10),
    options: [x('Band Lat Pulldown', 10, 15), x('Band-Assisted Chin-Up', 5, 10), x('Negative Chin-Up', 3, 6, NEGATIVE_NOTE)],
    beginner: x('Band-Assisted Chin-Up', 5, 10, ASSISTED_NOTE), beginnerNeedsAbility: true,
    fallback: { move_to: ROWS, else: x('Dumbbell Bent-Over Row', 8, 12) } },
  // Rows: the two-arm Dumbbell Bent-Over Row before the one-arm row — both arms at
  // once, so the same sets take half the time, and a different stimulus.
  'Barbell Row': { write: x('Chest-Supported Dumbbell Row', 8, 12), options: [x('Dumbbell Bent-Over Row', 8, 12), x('Dumbbell Row', 8, 12)] },
  'Seated Cable Row': { write: x('Chest-Supported Dumbbell Row', 8, 12), options: [x('Dumbbell Bent-Over Row', 8, 12), x('Dumbbell Row', 8, 12)] },
  'Chest-Supported Row': { write: x('Chest-Supported Dumbbell Row', 8, 12), options: [x('Dumbbell Bent-Over Row', 8, 12), x('Dumbbell Row', 8, 12)] },
  'Single-Arm Cable Row': { write: x('Dumbbell Row', 10, 12), options: [x('Dumbbell Bent-Over Row', 8, 12)] },
  // Used only by overrides (a 90-minute row the session would otherwise repeat).
  'Band Row': { write: x('Band Row', 10, 15), options: [x('Dumbbell Bent-Over Row', 8, 12), x('Dumbbell Row', 8, 12)] },
  'Straight-Arm Pulldown': { write: x('Dumbbell Pullover', 12, 15), options: [x('Floor Dumbbell Pullover', 12, 15)], fallback: { move_to: ROWS } },
  'Face Pull': { write: x('Band Pull-Apart', 15, 20), options: [x('Rear Delt Fly', 12, 20)] },
  'Reverse Pec Deck': { write: x('Rear Delt Fly', 12, 20), options: [x('Band Pull-Apart', 15, 20)] },
  // ── Arms ──
  'Barbell Curl': { write: x('Bicep Curl', 8, 12) },
  // Several curl options so a session without bands or a bench still gets a
  // second, different curl rather than more sets of the same one.
  'Cable Curl': { write: x('Band Bicep Curl', 12, 15),
    options: [x('Bicep Curl', 12, 15), x('Concentration Curl', 10, 15), x('Hammer Curl', 10, 12)], fallback: { move_to: CURLS } },
  'Incline Dumbbell Curl': { write: x('Incline Dumbbell Curl', 10, 12),
    options: [x('Bicep Curl', 10, 12), x('Concentration Curl', 10, 15), x('Hammer Curl', 10, 12)] },
  'Tricep Pushdown': { write: x('Band Triceps Extension', 10, 15), options: [x('Triceps Kickback', 10, 15)] },
  'Rope Pushdown': { write: x('Band Triceps Extension', 10, 15), options: [x('Triceps Kickback', 10, 15)] },
  'Overhead Cable Triceps Extension': { write: x('Overhead Tricep Extension', 10, 15) },
  // ── Squat / knee ──
  'Barbell Back Squat': { write: x('Dumbbell Squat', 10, 15), beginner: x('Goblet Squat', 10, 15) },
  'Leg Press': { write: x('Goblet Squat', 10, 15, 'Heels on a small plate or book if you have one, for more quads.') },
  'Hack Squat': { write: x('Goblet Squat', 10, 15, 'Heels on a small plate or book if you have one, for more quads.') },
  'Bulgarian Split Squat': { write: x('Bulgarian Split Squat', 8, 12), options: [x('Walking Lunge', 10, 12)] },
  'Leg Extension': { write: x('Band Leg Extension', 12, 20), fallback: { move_to: SQUATS } },
  // ── Hinge / hamstrings / glutes ──
  'Romanian Deadlift': { write: x('Dumbbell Romanian Deadlift', 8, 12) },
  // Release 2: without sliders, the Hamstring Walkout (close, not the same: it
  // also loads hip extension, so it starts at fewer reps).
  'Leg Curl': { write: x('Slider Leg Curl', 8, 12), options: [x('Hamstring Walkout', 6, 10, WALKOUT_NOTE)],
    fallback: { move_to: ['Romanian Deadlift'],
      drop: 'No sliders (or a towel on a smooth floor): the hamstring curl is skipped in this session.' } },
  'Seated Leg Curl': { write: x('Slider Leg Curl', 8, 12), options: [x('Hamstring Walkout', 6, 10, WALKOUT_NOTE)],
    fallback: { move_to: ['Romanian Deadlift'],
      drop: 'No sliders (or a towel on a smooth floor): the hamstring curl is skipped in this session.' } },
  // Release 2: a two-leg loaded thrust with a bench; the single-leg bridge
  // without one.
  'Hip Thrust': { write: x('Dumbbell Hip Thrust', 10, 15),
    options: [x('Single-Leg Glute Bridge', 10, 15, 'Rest a dumbbell on your hip when 15 reps get easy.')],
    beginner: x('Glute Bridge', 12, 20) },
  // ── Calves ──
  'Standing Calf Raise': { write: x('Standing Dumbbell Calf Raise', 12, 20) },
  // Two-leg first: a calf raise each side in turn takes twice as long, and the
  // calves already train on a step-free floor at full stretch with dumbbells.
  'Seated Calf Raise': { write: x('Standing Dumbbell Calf Raise', 12, 20, 'Pause for a second at the bottom of each rep.'),
    options: [x('Single-Leg Dumbbell Calf Raise', 10, 15)] },
  // ── Core ──
  'Hanging Knee Raise': { write: x('Hanging Knee Raise', 10, 15), options: [x('Lying Leg Raise', 10, 15)],
    beginner: x('Lying Leg Raise', 10, 15) },
  'Hanging Leg Raise': { write: x('Hanging Knee Raise', 10, 15), options: [x('Lying Leg Raise', 10, 15)],
    beginner: x('Lying Leg Raise', 10, 15) },
  'Cable Crunch': { write: x('Crunches', 12, 20) },
  // ── Optional easy cardio (length plans only) ──
  'Incline Treadmill Walk': { write: x('Brisk Walk', 600, 900, 'Optional easy cardio: 10–15 min at a pace you can talk at.') },
  // ── Already home exercises that still need a slot without a bench ──
  'Incline Dumbbell Press': { write: x('Incline Dumbbell Press', 8, 12),
    options: [x('Dumbbell Press', 8, 12), x('Dumbbell Floor Press', 8, 12), x('Push-Up', 8, 15, PUSH_UP_NOTE)] }
};

// Per-session overrides where the default would repeat an exercise the session
// (or its length plan) already has.
const SESSION_OVERRIDES = {
  // Push A adds a Dumbbell Shoulder Press at 90 min; the Overhead Press slot is
  // already one, so the add becomes an Arnold Press.
  push_a: { add: { 'Dumbbell Shoulder Press': x('Arnold Press', 8, 12) } },
  // Pull A adds a Bicep Curl at 90 min; Barbell Curl already maps to one.
  // Pull A also adds a Seated Cable Row; Barbell Row already maps to the
  // chest-supported row, so the add becomes a Band Row.
  pull_a: { add: { 'Bicep Curl': x('Incline Dumbbell Curl', 10, 12), 'Seated Cable Row': x('Band Row', 10, 15) } },
  // Pull B adds a Dumbbell Row; Single-Arm Cable Row already maps to one.
  pull_b: { add: { 'Dumbbell Row': x('Band Row', 10, 15) } },
  // Legs B adds a Leg Press at 90 min; Hack Squat already maps to Goblet Squat.
  legs_b: { add: { 'Leg Press': x('Dumbbell Squat', 10, 15), 'Standing Calf Raise': x('Single-Leg Dumbbell Calf Raise', 10, 15) } },
  // Lower A and Legs A add a Seated Calf Raise beside the Standing one, which
  // is already a Standing Dumbbell Calf Raise: the add becomes single-leg.
  lower_a: { add: { 'Seated Calf Raise': x('Single-Leg Dumbbell Calf Raise', 10, 15) } },
  legs_a: { add: { 'Seated Calf Raise': x('Single-Leg Dumbbell Calf Raise', 10, 15) } },
  // Lower B and Legs B have the Seated Calf Raise (now a Standing Dumbbell Calf
  // Raise) and add a Standing one at longer lengths: the add becomes single-leg.
  lower_b: { add: { 'Standing Calf Raise': x('Single-Leg Dumbbell Calf Raise', 10, 15) } },
};

// Duration facts for the detailed estimate (WorkoutDuration DETAILED): a
// unilateral exercise works each side (reps are per side); an exercise that
// needs a band anchored in a door takes extra setup.
const ANCHOR_SETUP_SEC = 30;
const LOOP_BAND_SETUP_SEC = 20;
// Tempo exercises whose reps take longer than the generic estimate (owner review
// 2026-12-04): a 3–5 s lowering plus stepping back up; walking the heels out and back.
const TEMPO_SEC_PER_REP = { 'Negative Chin-Up': 10, 'Hamstring Walkout': 7 };
function timing(r) {
  const e = BY_ID.get(r.exercise_id);
  if (e && e.is_unilateral) r.per_side = true;
  const req = PV.REQUIREMENTS[r.exercise_id];
  if (req && req.every((all) => all.includes('door_anchor'))) r.setup_sec = ANCHOR_SETUP_SEC;
  else if (req && req.every((all) => all.includes('loop_band'))) r.setup_sec = LOOP_BAND_SETUP_SEC;
  if (e && TEMPO_SEC_PER_REP[e.name]) r.sec_per_rep = TEMPO_SEC_PER_REP[e.name];
  return r;
}

// Rest DEFAULTS (owner-approved 2026-12-04 as defaults, not physiological limits:
// the person can always rest longer). Set by what the exercise demands — compound
// or isolation, the rep range (heavier = lower reps = longer rest), and whether
// sides alternate — never by equipment alone, and never longer than the gym.
//   compound, bilateral, ≤ 8 reps at the bottom of the range: up to 150 s
//   compound, bilateral, 10+ reps: up to 120 s
//   compound, unilateral: rest after both sides — 90 s at ≤ 8 reps, else 60 s
//   isolation and core: the gym's rest
const COMPOUND = new Set(['squat', 'lunge', 'hinge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull']);
function restFor(e, spec, gymRest) {
  const rest = Number(gymRest) || 90;
  if (!e || /time|distance/.test(e.tracking_type) || !COMPOUND.has(e.movement_pattern)) return rest;
  const heavy = Number(spec.reps_low) <= 8;
  if (e.is_unilateral) return Math.min(rest, heavy ? 90 : 60);
  return Math.min(rest, heavy ? 150 : 120);
}

function rowFrom(spec, gymRow) {
  const e = BY_NAME.get(spec.name);
  if (!e) throw new Error('not in catalog: ' + spec.name);
  const r = { name: e.name, exercise_id: e.id, sets: gymRow.sets, reps_low: spec.reps_low, reps_high: spec.reps_high,
    rest_sec: restFor(e, spec, gymRow.rest_sec), notes: spec.notes || gymRow.notes || '' };
  if (/time|distance/.test(e.tracking_type)) r.tracking = 'time';
  return timing(r);
}

// The home row written for a gym row (or the gym row itself when it already
// works at home and has no map entry).
function homeOf(gymRow, override) {
  const gymName = nameOf(gymRow.exercise_id);
  const spec = override || (HOME_MAP[gymName] && HOME_MAP[gymName].write);
  if (!spec) {
    const r = Object.assign({}, gymRow, { name: gymName });
    r.rest_sec = restFor(BY_ID.get(gymRow.exercise_id), gymRow, gymRow.rest_sec);
    return timing(r);
  }
  return rowFrom(spec, gymRow);
}

function generate(opts) {
  opts = opts || {};
  const out = {};
  for (const key of SESSION_KEYS) {
    const gym = F.SESSIONS[key], plan = F.PLANS[key], ov = SESSION_OVERRIDES[key] || {};
    const mapId = {};                 // gym exercise_id → home exercise_id (this session)
    const gymNames = new Set();
    const routineNames = new Set();   // gym names in the written Routine (always present)
    const homeRows = [];
    const slots = {};
    const sources = [];               // every gym row → its home row, or the reason it is skipped
    // An override row takes the slot of the home exercise it names (so a 90-minute
    // Incline Dumbbell Curl still has its no-bench option).
    const addSlot = (gymId, homeRow, overrideSpec) => {
      const gymName = nameOf(gymId);
      const m = overrideSpec ? HOME_MAP[overrideSpec.name] : HOME_MAP[gymName];
      mapId[gymId] = homeRow.exercise_id;
      if (!m) return;
      const slot = {};
      if (m.options) slot.options = m.options.map((o) => rowFrom(o, homeRow));
      if (m.fallback) slot.fallback = m.fallback;     // resolved below, once the session is known
      if (m.beginner) homeRow.beginner_option = rowFrom(m.beginner, homeRow);
      // The written exercise needs an ability a beginner may not have yet
      // (a full chin-up): never fall back to it for a beginner; use the slot's
      // options and fallback instead (owner review 2026-12-04).
      if (m.beginner && m.beginnerNeedsAbility) homeRow.beginner_option.written_needs_ability = true;
      if (slot.options || slot.fallback) slots[homeRow.exercise_id] = slot;
    };
    gym.forEach((g) => {
      gymNames.add(nameOf(g.exercise_id));
      routineNames.add(nameOf(g.exercise_id));
      const h = homeOf(g);
      addSlot(g.exercise_id, h);
      homeRows.push(h);
      sources.push({ gym: g, home: h, where: 'routine' });
    });
    // Length plan: same structure, ids mapped; added exercises mapped the same way.
    const map = (id) => mapId[id] || id;
    const hplan = { essential: plan.essential.map(map), minSets: {}, trim: [], add: [], durationModel: 'detailed', skipped: [] };
    Object.keys(plan.minSets || {}).forEach((id) => { hplan.minSets[map(id)] = plan.minSets[id]; });
    (plan.trim || []).forEach((t) => hplan.trim.push(t.cut ? { cut: map(t.cut) } : { sets: map(t.sets), to: t.to }));
    // Rear delts before arm sets (owner review 2026-12-05). At home the
    // rear-delt exercise is the only direct posterior-shoulder work, and with
    // heavy lifts keeping their full rest the trim reached it while curls and
    // triceps extensions still had all their sets. So the trim now takes those
    // arm exercises down to their reduced set counts first; only then is the
    // rear-delt exercise cut. Same exercises, same rest, never more volume.
    const REAR_DELT = /Pull-Apart|Rear Delt|Face Pull/;
    const ARM = /Curl|Tricep/;
    const nm = (id) => (BY_ID.has(id) ? nameOf(id) : id);
    const rd = hplan.trim.findIndex((t) => t.cut && REAR_DELT.test(nm(t.cut)));
    if (rd >= 0) {
      const later = hplan.trim.filter((t, i) => i > rd && t.sets != null && ARM.test(nm(t.sets)));
      if (later.length) {
        const rest = hplan.trim.filter((t) => !later.includes(t));
        rest.splice(rest.findIndex((t) => t.cut && REAR_DELT.test(nm(t.cut))), 0, ...later);
        hplan.trim = rest;
      }
    }
    // Never over the selected length (owner decision 2026-12-06, PR #173
    // option B; revision 4 approved 2026-12-06): the engine trims each session
    // to fit the chosen length. Revision 4 is what p5_4 embeds; revision 5 (the
    // default) keeps the rule and corrects the plans for the true time of a Dead Bug;
    // generate({ revision: 3 }) reproduces the superseded 2-minute tolerance for
    // the proposal's before/after comparison only.
    // The authored trim order is kept: reordering it was evaluated session by
    // session and each candidate traded one muscle's weekly volume for another
    // movement pattern (docs/adaptive-programs-phase4-rev4-proposal.md §3).
    if (opts.revision !== 3) hplan.overToleranceSec = 0;
    (plan.add || []).forEach((a) => {
      if (a.exercise) {
        const gname = nameOf(a.exercise.exercise_id);
        const o = ov.add && ov.add[gname];
        if (!o && HOME_MAP[gname] && HOME_MAP[gname].skip) {
          hplan.skipped.push({ name: gname, reason: HOME_MAP[gname].skip });
          sources.push({ gym: a.exercise, home: null, where: 'length plan', skipped: HOME_MAP[gname].skip });
          return;
        }
        gymNames.add(gname);
        const h = homeOf(a.exercise, o);
        if (a.exercise.tracking) h.tracking = a.exercise.tracking;
        addSlot(a.exercise.exercise_id, h, o);
        hplan.add.push({ exercise: h });
        sources.push({ gym: a.exercise, home: h, where: 'length plan' });
      } else {
        hplan.add.push({ sets: map(a.sets), to: a.to });
      }
    });
    // Resolve fallbacks against this session: move onto the first named gym lift
    // in the written Routine (present at every length), else one the length plan
    // adds; else the written option, else the drop reason. A move keeps the
    // option and the reason for the lengths where its target isn't there.
    Object.keys(slots).forEach((hid) => {
      const fb = slots[hid].fallback;
      if (!fb) return;
      const usable = (n) => mapId[idOf(n)] && mapId[idOf(n)] !== hid;
      const names = fb.move_to || [];
      const target = names.find((n) => routineNames.has(n) && usable(n)) || names.find((n) => gymNames.has(n) && usable(n));
      const elseRow = fb.else ? rowFrom(fb.else, { sets: 0, rest_sec: 90 }) : null;
      if (target) slots[hid].fallback = Object.assign({ type: 'move_sets', to: mapId[idOf(target)] },
        elseRow ? { else: elseRow } : {}, fb.drop ? { reason: fb.drop } : {});
      else if (fb.else) slots[hid].fallback = { type: 'option', exercise: rowFrom(fb.else, { sets: 0, rest_sec: 90 }) };
      else if (fb.drop) slots[hid].fallback = { type: 'drop', reason: fb.drop };
      else delete slots[hid].fallback;
    });
    if (key === 'full_a' && opts.revision !== 3) {
      // Two short sessions have no other chest press, so retain two sets while
      // reserving time for the week's hinge and the second day's core work.
      const ids = ['Dumbbell Squat', 'Dumbbell Press'].map(idOf);
      const trim = hplan.trim.slice();
      trim.splice(trim.findIndex((t) => t.cut === idOf('Dumbbell Romanian Deadlift')), 0,
        ...ids.map((id) => ({ sets: id, to: 2 })));
      const minSets = Object.assign({}, hplan.minSets);
      ids.forEach((id) => { minSets[id] = 2; });
      const row = idOf('Chest-Supported Dumbbell Row'), hinge = idOf('Dumbbell Romanian Deadlift');
      const calf = hplan.add.find((a) => a.exercise && a.exercise.name === 'Standing Dumbbell Calf Raise').exercise;
      trim.splice(trim.findIndex((t) => t.cut === hinge), 0, { sets: row, to: 2 });
      Object.assign(minSets, { [row]: 2, [hinge]: 2, [calf.exercise_id]: 2 });
      hplan.sessionPlans = [{ trainingDays: 2, lengthMin: 30, plan: {
        minSets, trim, essential: hplan.essential.concat([hinge, calf.exercise_id]),
        routineAdd: [Object.assign({}, calf, { sets: 2 })],
        add: hplan.add.filter((a) => !a.exercise || a.exercise.exercise_id !== calf.exercise_id)
      } }];
    }
    if (key === 'full_b' && opts.revision !== 3) {
      // The two-day short week needs chest on both days. Shift one shoulder
      // press and one pull set into a second two-set press without shortening rest.
      const press = idOf('Incline Dumbbell Press');
      const add = hplan.add.find((a) => a.exercise && a.exercise.exercise_id === press);
      if (!add) throw new Error('Full B short plan requires its authored chest press');
      const ids = ['Dumbbell Shoulder Press', 'Chin-Up'].map(idOf);
      const trim = hplan.trim.slice();
      const before = trim.findIndex((t) => t.cut === idOf('Dumbbell Romanian Deadlift'));
      if (before < 0) throw new Error('Full B short trim anchor missing');
      trim.splice(before, 0, ...ids.map((id) => ({ sets: id, to: 2 })));
      const minSets = Object.assign({}, hplan.minSets);
      ids.forEach((id) => { minSets[id] = 2; });
      hplan.sessionPlans = [{ trainingDays: 2, lengthMin: 30, plan: {
        minSets, trim, routineAdd: [Object.assign({}, add.exercise, { sets: 2 })],
        add: hplan.add.filter((a) => !a.exercise || a.exercise.exercise_id !== press)
      } }];
      // In the two-day longer week, reserve a calf slot rather than relying on
      // an addition that the trim-only branch never reaches.
      const calf = hplan.add.find((a) => a.exercise && a.exercise.name === 'Standing Dumbbell Calf Raise').exercise;
      [45, 60].forEach((lengthMin) => hplan.sessionPlans.push({ trainingDays: 2, lengthMin, plan: {
        essential: hplan.essential.concat([calf.exercise_id]),
        minSets: Object.assign({}, hplan.minSets, { [calf.exercise_id]: 2 }),
        routineAdd: [Object.assign({}, calf, { sets: 2 })],
        add: hplan.add.filter((a) => !a.exercise || a.exercise.exercise_id !== calf.exercise_id)
      } }));
    }
    if (key === 'full_c' && opts.revision !== 3) {
      // The three-day short week retains a squat on Full A and a lunge on Full B.
      // Reserve room for knee-flexion work by reducing Full C's squat by one set.
      const squat = idOf('Goblet Squat'), curl = idOf('Slider Leg Curl');
      const row = idOf('Chest-Supported Dumbbell Row');
      const calf = out.full_a.plan.add.find((a) => a.exercise && a.exercise.name === 'Standing Dumbbell Calf Raise').exercise;
      const trim = hplan.trim.slice();
      trim.splice(trim.findIndex((t) => t.cut === curl), 0, { sets: squat, to: 2 });
      trim.splice(trim.findIndex((t) => t.cut === curl), 0, { sets: row, to: 2 });
      hplan.sessionPlans = [{ trainingDays: 3, lengthMin: 30,
        plan: { minSets: Object.assign({}, hplan.minSets, { [squat]: 2, [row]: 2, [curl]: 2, [calf.exercise_id]: 2 }),
          essential: hplan.essential.concat([curl, calf.exercise_id]),
          routineAdd: [Object.assign({}, calf, { sets: 2 })], trim } }];
      [45, 60].forEach((lengthMin) => hplan.sessionPlans.push({ trainingDays: 3, lengthMin, plan: {
        minSets: Object.assign({}, hplan.minSets, { [calf.exercise_id]: 2, [row]: 2, [curl]: 3, [idOf('Farmer Carry')]: 2 }),
        essential: hplan.essential.concat([calf.exercise_id, curl, idOf('Farmer Carry')]),
        routineAdd: [Object.assign({}, calf, { sets: 2 })],
        trim: [{ sets: row, to: 2 }].concat(hplan.trim.filter((t) => t.cut !== idOf('Farmer Carry')))
      } }));
    }
    if (key === 'lower_b' && opts.revision !== 3) {
      // The four- and five-day weeks both include Lower B. Retain its authored
      // two-set calf raise in the short session; longer plans are unchanged.
      const calf = idOf('Standing Dumbbell Calf Raise');
      const plan = { minSets: Object.assign({}, hplan.minSets, { [calf]: 2 }),
        essential: hplan.essential.concat([calf]), trim: hplan.trim.filter((t) => t.cut !== calf) };
      hplan.sessionPlans = [4, 5].map((trainingDays) => ({ trainingDays, lengthMin: 30, plan }));
      [4, 5].forEach((trainingDays) => hplan.sessionPlans.push({ trainingDays, lengthMin: 45, plan }));
    }
    if (key === 'legs_b' && opts.revision !== 3) {
      // Keep calf and knee-flexion work while retaining three squat sets. The
      // shorter session trades one hip-thrust set for the extra squat set.
      const calf = idOf('Standing Dumbbell Calf Raise'), curl = idOf('Slider Leg Curl');
      const squat = idOf('Goblet Squat'), hip = idOf('Dumbbell Hip Thrust');
      hplan.sessionPlans = [{ trainingDays: 6, lengthMin: 30, plan: {
        essential: hplan.essential.concat([calf, curl]),
        minSets: Object.assign({}, hplan.minSets, { [calf]: 2, [curl]: 2, [squat]: 3, [hip]: 2 }),
        trim: [{ sets: hip, to: 2 }].concat(hplan.trim.filter((t) => t.cut !== calf))
      } }];
    }
    if (opts.revision !== 3 && key === 'full_b') {
      // In the three-day beginner week, Full C supplies the hinge.
      // Avoid prescribing the same hinge on every full-body session if the
      // person chooses to train on three consecutive days.
      const hinge = idOf('Dumbbell Romanian Deadlift');
      const beginnerPlan = Object.assign({}, hplan, {
        trim: hplan.trim.filter((t) => t.cut !== hinge && t.sets !== hinge),
        add: hplan.add.filter((a) => a.sets !== hinge && (!a.exercise || a.exercise.exercise_id !== hinge)),
        sessionPlans: []
      });
      hplan.experiencePlans = { beginner: { trainingDays: 3,
        routine: homeRows.filter((r) => r.exercise_id !== hinge), plan: beginnerPlan } };
    }
    if (opts.revision !== 3 && homeRows.some((r) => r.exercise_id === idOf('Slider Leg Curl'))) {
      // Separately authored beginner workout: a load-scalable hinge provides
      // hamstring work without claiming to be the same movement as a curl.
      // Where the workout already contains the hinge, retain it once; do not
      // automatically add catch-up sets. No knee-flexion work is promised.
      const curl = idOf('Slider Leg Curl'), hinge = idOf('Dumbbell Romanian Deadlift');
      const hasHinge = homeRows.some((r) => r.exercise_id === hinge);
      const beginnerRoutine = homeRows.flatMap((r) => {
        if (r.exercise_id !== curl) return [r];
        if (hasHinge) return [];
        return [rowFrom(x('Dumbbell Romanian Deadlift', 8, 12,
          'Start light, push your hips back and lower only as far as you can keep control.'),
        { sets: r.sets, rest_sec: 90 })];
      });
      const beginnerPlanFor = (p, short) => {
        const q = Object.assign({}, p);
        delete q.sessionPlans;
        q.essential = (p.essential || []).filter((id) => id !== curl);
        q.minSets = Object.assign({}, p.minSets);
        const curlFloor = q.minSets[curl];
        delete q.minSets[curl];
        if (!hasHinge && (p.essential || []).includes(curl)) {
          if (!q.essential.includes(hinge)) q.essential.push(hinge);
          if (curlFloor != null) q.minSets[hinge] = curlFloor;
        }
        q.trim = (p.trim || []).filter((t) => t.cut !== curl && t.sets !== curl);
        if (!hasHinge && short) q.trim.unshift({ sets: hinge, to: 2 });
        q.add = (p.add || []).filter((a) => hasHinge || !a.exercise || a.exercise.exercise_id !== hinge);
        return q;
      };
      const beginnerPlan = beginnerPlanFor(hplan, false);
      beginnerPlan.sessionPlans = (hplan.sessionPlans || []).map((s) => ({
        trainingDays: s.trainingDays, lengthMin: s.lengthMin,
        plan: beginnerPlanFor(Object.assign({}, hplan, s.plan), s.lengthMin === 30)
      }));
      hplan.experiencePlans = { beginner: { routine: beginnerRoutine, plan: beginnerPlan } };
    }
    if (opts.revision !== 3 && opts.revision !== 4) correctForBothSides(key, hplan);
    out[key] = { routine: homeRows, plan: hplan, slots, sources };
  }
  return out;
}

// Revision 5 (2026-12-30): the timer now counts Dead Bug on both sides, as it is written ("10–15 each side").
// Revision 4 was planned with one side, so sessions with it ran up to about 2 minutes over the chosen length.
// Counted honestly they still fit, but the length plan gave up more than it had to. Same exercises, same rest,
// no set count the program did not already use:
//   - 3 days × 30 min: Full B holds the week's only core work, and it was the last thing cut. The shoulder press
//     and the chin-up now go to 2 sets first, exactly as they already do in the 2-day 30-minute week.
//   - 2 days × 60 min: the second chest press of the week is written into Full B, not left to chance.
//   - an added exercise that no longer fits at its full sets is added with 2 instead of being left out.
function correctForBothSides(key, plan) {
  const core = idOf('Dead Bug');
  if (!['full_b', 'lower_a', 'legs_a'].includes(key)) return;
  const experience = plan.experiencePlans ? Object.values(plan.experiencePlans).map((e) => e.plan) : [];
  const orTwo = (p) => {
    if (p.add) p.add = p.add.map((a) => (a.exercise && a.exercise.sets > 2 && a.exercise.tracking !== 'time' ? Object.assign({}, a, { orSets: 2 }) : a));
  };
  [plan].concat(experience).forEach((p) => { orTwo(p); (p.sessionPlans || []).forEach((s) => { s.plan = Object.assign({}, s.plan); orTwo(s.plan); }); });
  if (key === 'full_b') {
    const ids = ['Dumbbell Shoulder Press', 'Chin-Up'].map(idOf);
    [plan].concat(experience).forEach((p) => {
      const trim = p.trim.slice();
      trim.splice(trim.findIndex((t) => t.cut === core), 0, ...ids.map((id) => ({ sets: id, to: 2 })));
      const minSets = Object.assign({}, p.minSets, ...ids.map((id) => ({ [id]: 2 })));
      // Two days × 60 min: the chest press is written in beside the calf raise, so a curl never takes its place.
      // Dead Bug gives up its third set first, so the week keeps its hamstring work.
      const press = p.add.find((a) => a.exercise && a.exercise.name === 'Incline Dumbbell Press');
      p.sessionPlans = (p.sessionPlans || []).map((x) => (x.trainingDays !== 2 || x.lengthMin !== 60 ? x
        : Object.assign({}, x, { plan: Object.assign({}, x.plan, { routineAdd: x.plan.routineAdd.concat([press.exercise]),
          trim: [p.trim.find((t) => t.sets === core)].concat(p.trim.filter((t) => t.sets !== core)),
          add: x.plan.add.filter((a) => a !== press && !(a.exercise && a.exercise.name === press.exercise.name)) }) })));
      p.sessionPlans = (p.sessionPlans || []).concat([{ trainingDays: 3, lengthMin: 30, plan: { minSets, trim } }]);
    });
  }
}

// The gym sessions with the same duration facts, for a like-for-like
// comparison under the detailed estimate (the live gym build keeps MODEL).
function gymDetailed() {
  const out = {};
  SESSION_KEYS.forEach((key) => {
    const plan = F.PLANS[key];
    out[key] = {
      routine: F.SESSIONS[key].map((r) => timing(Object.assign({}, r))),
      plan: Object.assign({}, plan, { durationModel: 'detailed',
        add: (plan.add || []).map((a) => (a.exercise ? Object.assign({}, a, { exercise: timing(Object.assign({}, a.exercise)) }) : a)) })
    };
  });
  return out;
}

module.exports = { gymDetailed, SESSION_KEYS, HOME_MAP, SESSION_OVERRIDES, generate, idOf, nameOf };
