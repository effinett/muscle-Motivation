'use strict';

// Turns one member's rows into the only things the Coach may state: numbered
// facts, each with an id. Pure: no I/O, no clock. Calculations come from the
// modules the app's own screens use, so Coach and app cannot disagree.
//
//   facts   what the member's records say. The model may cite these.
//   guides  reviewed coaching rules. The model may cite these too.
//   notes   what is missing, unreadable, old or contradictory. The server shows
//           these itself, so honesty never depends on the model remembering.
//
// No free text the member typed (names, food names, custom exercises, notes)
// and no database id enters a fact.
const { snComputeSnapshot, snWeekNutrition } = require('../snapshot');
const { buildPersonalContext } = require('../personalization-core');
const { pcNormalizeCatalog, pcBySlug } = require('../program-catalog');
const { pgSessionIndex } = require('../program-state');
const { SESSION_LABELS } = require('../schedules');
const { isEquipmentFreeProgram } = require('../exercise-filters');
const Progression = require('../progression');
const DashboardModel = require('../dashboard-model');

// Reviewed wording from docs/agent-reference.md section 16. The numbers here are
// the only general numbers the Coach may quote.
const GUIDES = [
  ['guide.trend', 'general', 'Judge weight by the weekly average over 2 to 3 weeks, not by one weigh-in.'],
  ['guide.plateau', 'nutrition', 'If the average has not moved for 2 to 3 weeks, first check calorie consistency, weekend eating, steps, sleep, training and tracking accuracy.'],
  ['guide.fat_loss', 'nutrition', 'Fat loss: a moderate calorie deficit, high protein, strength training and daily steps.'],
  ['guide.muscle', 'nutrition', 'Muscle gain: a small calorie surplus, enough protein and carbs, and progressive overload.'],
  ['guide.consistency', 'general', 'Consistency beats perfection. A simple plan followed most days wins.'],
  ['guide.overload', 'training', 'Progress a lift with the target the app shows for the next session. Repeat a target that was missed.'],
  ['guide.logging', 'nutrition', 'Averages describe logged days only. More complete logging makes them more reliable.']
];
const STALE_WEIGH_IN_DAYS = 14;
const LOW_CALORIES = 1200;   // below this the Coach refers out instead of coaching to the target
const ADULT = 18;
const MAX_LIFTS = 5;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = iso => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const between = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const round1 = n => Math.round(n * 10) / 10;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// A stored value outside a believable range is treated as missing, never quoted.
const within = (v, low, high) => {
  const n = v === null || v === undefined || v === '' ? NaN : +v;
  return n >= low && n <= high ? n : null;
};
const clean = (rows, key, low, high) => rows && rows.filter(r => within(r[key], low, high) !== null);

function buildContext(data, today) {
  if (!data?.profile) throw new Error('profile unavailable');
  const facts = [], notes = [];
  const fact = (id, topic, label, value, extra) => facts.push({ id, topic, label, value, ...extra });
  const note = (id, topic, text) => notes.push({ id, topic, text });
  const raw = data.profile;
  const profile = { ...raw,
    weight_lbs: within(raw.weight_lbs, 50, 1000), goal_weight_lbs: within(raw.goal_weight_lbs, 50, 1000),
    body_fat_pct: within(raw.body_fat_pct, 2, 75), training_days: within(raw.training_days, 0, 7),
    target_calories: within(raw.target_calories, 500, 12000), maintenance_calories: within(raw.maintenance_calories, 500, 12000),
    protein_target: within(raw.protein_target, 1, 600), carb_target: within(raw.carb_target, 1, 2000), fat_target: within(raw.fat_target, 1, 600) };
  const weightLogs = clean(data.weight, 'weight_lbs', 50, 1000);
  const snap = snComputeSnapshot({ today, profile, weightLogs, bfLogs: clean(data.bodyFat, 'body_fat_pct', 2, 75),
    msLogs: data.measurements, foodRows: data.food, workouts: data.workouts });
  const person = buildPersonalContext(profile, { catalog: [], accessibleSlugs: [] });

  // ── Profile and targets ──
  const goal = person.goal?.label;
  if (goal) fact('profile.goal', 'general', 'Goal', goal);
  else note('missing.goal', 'general', 'No goal is set in your profile.');
  if (person.training.experience) fact('profile.experience', 'training', 'Training experience', String(person.training.experience));
  const target = profile.target_calories, protein = profile.protein_target;
  if (target) fact('target.calories', 'nutrition', 'Daily calorie target', `${target} kcal`);
  if (protein) fact('target.protein', 'nutrition', 'Daily protein target', `${protein} g`);
  if (profile.carb_target) fact('target.carbs', 'nutrition', 'Daily carb target', `${profile.carb_target} g`);
  if (profile.fat_target) fact('target.fat', 'nutrition', 'Daily fat target', `${profile.fat_target} g`);
  if (!target || !protein) note('missing.targets', 'nutrition', 'Your calorie or protein target is not set.');

  // ── Nutrition. Today is still in progress, so it never enters the average. ──
  if (!data.food) note('unread.food', 'nutrition', 'Your food log could not be loaded, so nothing here reflects it.');
  else {
    const todays = data.food.filter(r => r.date === today);
    if (todays.length) {
      const t = snap.nutrition.today;
      fact('today.calories', 'nutrition', 'Logged so far today', `${Math.round(t.calories)} kcal`);
      fact('today.protein', 'nutrition', 'Protein logged so far today', `${Math.round(t.protein)} g`);
      const left = (goalValue, eaten, unit, id, what) => {
        const n = Math.round(goalValue - eaten);
        fact(id, 'nutrition', n >= 0 ? `${what} left today` : `${what} over target today`, `${Math.abs(n)} ${unit}`);
      };
      if (target) left(target, t.calories, 'kcal', 'today.calories_left', 'Calories');
      if (protein) left(protein, t.protein, 'g', 'today.protein_left', 'Protein');
    } else note('none.food_today', 'nutrition', 'No food is logged for today yet.');
    const past = snWeekNutrition(data.food.filter(r => r.date !== today), today);
    if (past.daysLogged) {
      fact('week.food_days', 'nutrition', 'Days with food logged, of the 6 days before today', plural(past.daysLogged, 'day'));
      fact('week.calories', 'nutrition', 'Average on those logged days', `${past.avgCalories} kcal`);
      fact('week.protein', 'nutrition', 'Average protein on those logged days', `${past.avgProtein} g`);
      if (past.daysLogged < 4) note('thin.food', 'nutrition', `Food was logged on only ${past.daysLogged} of the last 6 full days, so averages may not be typical.`);
    } else note('none.food_week', 'nutrition', 'No food was logged in the 6 days before today.');
    const blank = data.food.filter(r => r.calories === null || r.calories === undefined).length;
    if (blank) note('conflict.food_blank', 'nutrition', `${plural(blank, 'logged food')} this week ${blank === 1 ? 'has' : 'have'} no calories, so totals read low.`);
    if (data.food.length) note('source.food', 'nutrition', 'Nutrition figures come from your own log entries.');
  }

  // ── Weight and measurements ──
  if (!data.weight) note('unread.weight', 'progress', 'Your weight history could not be loaded.');
  else if (!weightLogs.length) note('none.weight', 'progress', 'No weigh-ins are logged yet, so there is no weight trend.');
  else {
    const w = snap.weight, latest = weightLogs.reduce((a, b) => (b.logged_on > a.logged_on ? b : a)).logged_on;
    fact('weight.latest', 'progress', `Latest weigh-in (${day(latest)})`, `${round1(w.current)} lb`);
    const age = between(latest, today);
    if (age > STALE_WEIGH_IN_DAYS) note('stale.weight', 'progress', `Your last weigh-in was ${age} days ago, so it may be out of date.`);
    if (w.avg7 != null && w.recent.filter(p => between(p.logged_on, today) < 7).length > 1) {
      fact('weight.week_average', 'progress', 'Average of weigh-ins in the last 7 days', `${round1(w.avg7)} lb`);
    }
    const first = w.recent[0], span = first ? between(first.logged_on, latest) : 0;
    if (w.change30 != null && span >= 7) {
      const change = round1(w.change30), direction = change < 0 ? 'down' : change > 0 ? 'up' : 'flat';
      fact('weight.change', 'progress', `Change from ${day(first.logged_on)} to ${day(latest)} (${w.recent.length} weigh-ins over ${span} days)`,
        direction === 'flat' ? 'no change' : `${direction} ${Math.abs(change)} lb`, { direction });
      const weekly = -w.change30 / (span / 7);
      if (span >= 14 && weekly > +first.weight_lbs * 0.01) {
        note('flag.fast_loss', 'progress', 'Your logged weight is falling faster than about 1% a week. Do not cut further without talking to a doctor or dietitian.');
      }
    } else note('thin.weight', 'progress', 'There are not enough recent weigh-ins to show a trend.');
    if (w.goal != null) {
      const gap = round1(w.toGoal);
      fact('weight.goal', 'progress', 'Goal weight', `${round1(w.goal)} lb`);
      fact('weight.to_goal', 'progress', 'Distance from goal weight', gap === 0 ? 'at goal' : `${Math.abs(gap)} lb ${gap > 0 ? 'above' : 'below'} goal`);
      if ((person.goal?.key === 'fatloss' && gap < 0) || (person.goal?.key === 'muscle' && gap > 0)) {
        note('conflict.goal_weight', 'progress', 'Your goal weight and your goal point in different directions. Check them in your profile.');
      }
    }
    if (profile.weight_lbs != null && Math.abs(profile.weight_lbs - w.current) > w.current * 0.02) {
      note('conflict.weight', 'progress', 'Your profile weight and latest weigh-in differ. The weigh-in is used here.');
    }
  }
  if (data.bodyFat?.length && snap.bodyFat.count) {
    fact('bodyfat.latest', 'progress', 'Latest body fat entry', `${round1(snap.bodyFat.current)}%`);
  }
  if (data.measurements && within(snap.waist?.current, 10, 100) !== null && snap.waist.count) {
    fact('waist.latest', 'progress', 'Latest waist entry', `${round1(snap.waist.current)} in`);
  }

  // ── Contradictory targets ──
  const upkeep = profile.maintenance_calories;
  if (target && upkeep && ((person.goal?.key === 'fatloss' && target >= upkeep) || (person.goal?.key === 'muscle' && target < upkeep))) {
    note('conflict.target', 'nutrition', 'Your calorie target does not match your goal. Check your plan in your profile.');
  }
  const macros = [profile.protein_target, profile.carb_target, profile.fat_target];
  if (target && macros.every(Boolean) && Math.abs(macros[0] * 4 + macros[1] * 4 + macros[2] * 9 - target) > target * 0.15) {
    note('conflict.macros', 'nutrition', 'Your macro targets do not add up to your calorie target.');
  }
  if (target && target < LOW_CALORIES) {
    note('flag.low_target', 'nutrition', 'Your calorie target is very low. Talk to a doctor or dietitian before following it.');
  }

  // ── Training ──
  if (!data.workouts) note('unread.workouts', 'training', 'Your workouts could not be loaded, so nothing here reflects them.');
  else {
    const week = snap.training.week;
    fact('week.workouts', 'training', 'Training days completed this week (Sunday to Saturday)', plural(week.completed, 'day'));
    if (week.planned) {
      fact('week.planned', 'training', 'Weekly training target', plural(week.planned, 'day'));
      fact('week.remaining', 'training', 'Training days left to reach the weekly target', plural(Math.max(0, week.planned - week.completed), 'day'));
    } else note('missing.training_days', 'training', 'No weekly training target is set.');
    const last = data.workouts[0];
    if (!last) note('none.workouts', 'training', 'No completed workouts are logged yet.');
    else {
      const ago = between(last.date, today), label = last.program_slug && SESSION_LABELS[last.session_key];
      fact('workout.last', 'training', 'Last completed workout', `${label ? label + ', ' : ''}${ago === 0 ? 'today' : plural(ago, 'day') + ' ago'}`);
    }
  }
  const slug = profile.active_program;
  if (slug) {
    const program = data.programs && pcBySlug(pcNormalizeCatalog(data.programs), slug);
    if (program) fact('program.name', 'training', 'Active Program', program.name);
    const row = data.enrollments?.find(e => e.program_slug === slug);
    const keys = Array.isArray(row?.schedule_keys) ? row.schedule_keys : [];
    const next = SESSION_LABELS[keys[pgSessionIndex(keys, row?.current_index)]];
    if (next) fact('program.next', 'training', 'Next Program session', next);
    if (!program || !data.enrollments) note('unread.program', 'training', 'Your Program details could not be loaded.');
    if (row && profile.training_days && row.training_days !== profile.training_days) {
      note('conflict.schedule', 'training', 'Your Program schedule and your profile use different training days per week.');
    }
  }
  if (data.workouts?.length) {
    if (!data.sessions || !data.exercises) note('unread.lifts', 'training', 'Your set history could not be loaded.');
    else liftFacts(data, fact);
  }

  return {
    facts, notes, snapshot: snap,
    guides: GUIDES.map(([id, topic, value]) => ({ id, topic, label: 'Coaching rule', value })),
    minor: Number.isFinite(raw.age) && raw.age < ADULT, ageKnown: Number.isFinite(raw.age)
  };
}

// The app's own next target for each recent lift. Coach explains it and never
// computes another. Matches the notes on workout-complete.html.
function liftFacts(data, fact) {
  const catalog = new Map(data.exercises.map(e => [e.id, e]));
  const histories = new Map();
  for (const s of data.sessions) {
    for (const e of s.workout_exercises || []) {
      if (!catalog.has(e.exercise_id)) continue;      // a custom exercise's name is the member's own text
      const sets = (e.workout_sets || []).map(x => ({ weight: x.weight_lbs, reps: x.reps, completed: x.completed, is_warmup: x.is_warmup }));
      if (!sets.some(x => x.completed && !x.is_warmup)) continue;
      if (!histories.has(e.exercise_id)) histories.set(e.exercise_id, []);
      histories.get(e.exercise_id).push({ date: s.created_at, trainedOn: s.date, savedAt: s.created_at,
        repsLow: e.reps_low, repsHigh: e.reps_high, targetSets: e.target_sets,
        equipmentFree: isEquipmentFreeProgram(s.program_slug), sets });
    }
  }
  let n = 0;
  for (const [id, history] of histories) {
    if (n === MAX_LIFTS) break;
    const row = catalog.get(id), last = history[0];
    // Bodyweight Programs progress by exercise steps, which the app explains itself.
    if (last.equipmentFree || !row.tracking_type || last.repsLow == null || last.repsHigh == null) continue;
    const loaded = last.sets.some(x => +x.weight > 0);
    const rec = Progression.analyze({
      exerciseName: row.name, repsLow: last.repsLow, repsHigh: last.repsHigh, targetSets: last.targetSets,
      history, plateauHistory: history, trackingType: row.tracking_type, assisted: row.is_assisted === true,
      noLoadNote: row.is_bodyweight === true && !loaded,
      load: Progression.loadPolicy({ isBodyweight: row.is_bodyweight, trackingType: row.tracking_type })
    });
    if (!rec.hasHistory || !rec.lastPerformance?.display || !rec.recommendedDisplay) continue;
    const unit = Progression.trackingUnit(row.tracking_type);
    if (unit !== 'reps' && unit !== 'sec') continue;
    n++;
    fact(`lift.${n}.last`, 'training', `${row.name}, last time (${day(last.trainedOn)}), ${row.is_assisted ? 'assist' : 'weight'} in lb × ${unit} per set`, rec.lastPerformance.display);
    fact(`lift.${n}.next`, 'training', `${row.name}, the app's next target`, rec.recommendedDisplay);
    fact(`lift.${n}.note`, 'training', `${row.name}, the app's guidance`, rec.coachNote);
  }
}

// Shown when the model cannot answer. The same rule-based insight as Home.
function fallbackFrom(context) {
  const insight = DashboardModel.buildFocus({ snapshot: context.snapshot });
  return { answer: insight ? insight.text : 'Coach could not answer right now.', source: 'rules' };
}

module.exports = { buildContext, fallbackFrom, GUIDES, LOW_CALORIES };
