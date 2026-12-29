'use strict';

// Turns one member's rows into the only things the Coach may state: numbered
// facts, each with an id. Pure: no I/O, no clock. Calculations come from the
// modules the app's own screens use, so Coach and app cannot disagree.
//
//   facts   what the member's records say. The model may cite these.
//   guides  fixed coaching rules. The model may cite these too.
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

// Wording drafted from docs/agent-reference.md section 16. The owner reviews it
// before launch. These are the only general statements the Coach can make.
const GUIDES = [
  ['guide.trend', 'progress', 'Judge weight by the weekly average over 2 to 3 weeks, not by one weigh-in.'],
  ['guide.plateau', 'progress', 'If the average has not moved for 2 to 3 weeks, first check calorie consistency, weekend eating, steps, sleep, training and tracking accuracy.'],
  ['guide.scale', 'progress', 'Day-to-day jumps on the scale are mostly water, salt and food, not fat.'],
  ['guide.results', 'progress', 'How fast results show is different for everyone. Follow your weekly average and your lifts, not a date.'],
  ['guide.fat_loss', 'nutrition', 'Fat loss comes from a moderate calorie deficit, high protein, strength training and daily steps.'],
  ['guide.muscle', 'nutrition', 'Muscle gain comes from a small calorie surplus, enough protein and carbs, and progressive overload.'],
  ['guide.logging', 'nutrition', 'Averages describe logged days only. More complete logging makes them more reliable.'],
  ['guide.protein', 'nutrition', 'Good protein choices include chicken, fish, lean beef, eggs, Greek yogurt, tofu and beans.'],
  ['guide.any_food', 'nutrition', 'No single food stops fat loss. What you eat across the whole week matters most.'],
  ['guide.lapse', 'nutrition', 'One high day does not undo your progress. Go back to your normal target at the next meal.'],
  ['guide.supplements', 'nutrition', 'Food, training and sleep do most of the work. Ask a pharmacist or doctor before you start any supplement.'],
  ['guide.overload', 'training', 'Progress a lift with the target the app shows for the next session. Repeat a target that was missed.'],
  ['guide.overload_meaning', 'training', 'Progressive overload means asking for a little more over time: more weight, more reps or more good sets.'],
  ['guide.form', 'training', 'Use a weight you can control through the full movement, and end the set when your form breaks down.'],
  ['guide.soreness', 'training', 'Mild muscle soreness for a day or two is common, above all after new exercises. Pain that is sharp or in a joint is different, so stop and get it checked.'],
  ['guide.missed', 'training', 'Missed sessions happen. Do the next one as planned and do not double up.'],
  ['guide.rest', 'training', 'Rest days are part of the plan. Walk, eat enough protein and sleep.'],
  ['guide.fasted', 'training', 'You can train fasted or fed. Choose what lets you train well and hit your targets.'],
  ['guide.consistency', 'general', 'Consistency beats perfection. A simple plan followed most days wins.'],
  ['guide.motivation', 'general', 'Motivation comes and goes. Make the job smaller: start one set or log one meal, and build from there.']
];
const STALE_WEIGH_IN_DAYS = 14;
const LOW_CALORIES = 1200;   // below this the Coach refers out instead of coaching to the target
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
  // `say` is the whole sentence the member reads. The model only picks an id.
  const fact = (id, topic, label, value, say, extra) => facts.push({ id, topic, label, value, say, ...extra });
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
  if (goal) fact('profile.goal', 'general', 'Goal', goal, `Your goal is ${goal.toLowerCase()}.`);
  else note('missing.goal', 'general', 'No goal is set in your profile.');
  if (person.training.experience) fact('profile.experience', 'training', 'Training experience', String(person.training.experience),
    `Your profile lists your training experience as ${person.training.experience}.`);
  const target = profile.target_calories, protein = profile.protein_target;
  if (target) fact('target.calories', 'nutrition', 'Daily calorie target', `${target} kcal`, `Your daily target is ${target} kcal.`);
  if (protein) fact('target.protein', 'nutrition', 'Daily protein target', `${protein} g`, `Your daily protein target is ${protein} g.`);
  if (profile.carb_target) fact('target.carbs', 'nutrition', 'Daily carb target', `${profile.carb_target} g`, `Your daily carb target is ${profile.carb_target} g.`);
  if (profile.fat_target) fact('target.fat', 'nutrition', 'Daily fat target', `${profile.fat_target} g`, `Your daily fat target is ${profile.fat_target} g.`);
  if (!target || !protein) note('missing.targets', 'nutrition', 'Your calorie or protein target is not set.');

  // ── Nutrition. Today is still in progress, so it never enters the average. ──
  if (!data.food) note('unread.food', 'nutrition', 'Your food log could not be loaded, so nothing here reflects it.');
  else {
    const todays = data.food.filter(r => r.date === today);
    if (todays.length) {
      const t = snap.nutrition.today;
      fact('today.calories', 'nutrition', 'Logged so far today', `${Math.round(t.calories)} kcal`, `You have logged ${Math.round(t.calories)} kcal so far today.`);
      fact('today.protein', 'nutrition', 'Protein logged so far today', `${Math.round(t.protein)} g`, `You have logged ${Math.round(t.protein)} g of protein so far today.`);
      const left = (goalValue, eaten, unit, id, what) => {
        const n = Math.round(goalValue - eaten);
        const amount = `${Math.abs(n)} ${unit}${what === 'Protein' ? ' of protein' : ''}`;
        fact(id, 'nutrition', n >= 0 ? `${what} left today` : `${what} over target today`, `${Math.abs(n)} ${unit}`,
          n >= 0 ? `You have ${amount} left today.` : `You are ${amount} over your target today.`, { over: n < 0 });
      };
      if (target) left(target, t.calories, 'kcal', 'today.calories_left', 'Calories');
      if (protein) left(protein, t.protein, 'g', 'today.protein_left', 'Protein');
    } else note('none.food_today', 'nutrition', 'No food is logged for today yet.');
    const past = snWeekNutrition(data.food.filter(r => r.date !== today), today);
    if (past.daysLogged) {
      fact('week.food_days', 'nutrition', 'Days with food logged, of the 6 days before today', plural(past.daysLogged, 'day'),
        `You logged food on ${past.daysLogged} of the 6 days before today.`);
      fact('week.calories', 'nutrition', 'Average on those logged days', `${past.avgCalories} kcal`, `You averaged ${past.avgCalories} kcal on those logged days.`);
      fact('week.protein', 'nutrition', 'Average protein on those logged days', `${past.avgProtein} g`, `You averaged ${past.avgProtein} g of protein on those logged days.`);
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
    fact('weight.latest', 'progress', `Latest weigh-in (${day(latest)})`, `${round1(w.current)} lb`, `Your last weigh-in was ${round1(w.current)} lb on ${day(latest)}.`);
    const age = between(latest, today);
    if (age > STALE_WEIGH_IN_DAYS) note('stale.weight', 'progress', `Your last weigh-in was ${age} days ago, so it may be out of date.`);
    if (w.avg7 != null && w.recent.filter(p => between(p.logged_on, today) < 7).length > 1) {
      fact('weight.week_average', 'progress', 'Average of weigh-ins in the last 7 days', `${round1(w.avg7)} lb`, `Your weigh-ins over the last 7 days average ${round1(w.avg7)} lb.`);
    }
    const first = w.recent[0], span = first ? between(first.logged_on, latest) : 0;
    if (w.change30 != null && span >= 7) {
      const change = round1(w.change30), direction = change < 0 ? 'down' : change > 0 ? 'up' : 'flat';
      fact('weight.change', 'progress', `Change from ${day(first.logged_on)} to ${day(latest)} (${w.recent.length} weigh-ins over ${span} days)`,
        direction === 'flat' ? 'no change' : `${direction} ${Math.abs(change)} lb`,
        direction === 'flat' ? `Your weight is unchanged from ${day(first.logged_on)} to ${day(latest)}.`
          : `Your weight is ${direction} ${Math.abs(change)} lb from ${day(first.logged_on)} to ${day(latest)}.`, { direction });
      const weekly = -w.change30 / (span / 7);
      if (span >= 14 && weekly > +first.weight_lbs * 0.01) {
        note('flag.fast_loss', 'progress', 'Your logged weight is falling faster than about 1% a week. Do not cut further without talking to a doctor or dietitian.');
      }
    } else note('thin.weight', 'progress', 'There are not enough recent weigh-ins to show a trend.');
    if (w.goal != null) {
      const gap = round1(w.toGoal);
      fact('weight.goal', 'progress', 'Goal weight', `${round1(w.goal)} lb`, `Your goal weight is ${round1(w.goal)} lb.`);
      fact('weight.to_goal', 'progress', 'Distance from goal weight', gap === 0 ? 'at goal' : `${Math.abs(gap)} lb ${gap > 0 ? 'above' : 'below'} goal`,
        gap === 0 ? 'You are at your goal weight.' : `You are ${Math.abs(gap)} lb ${gap > 0 ? 'above' : 'below'} your goal weight.`);
      if ((person.goal?.key === 'fatloss' && gap < 0) || (person.goal?.key === 'muscle' && gap > 0)) {
        note('conflict.goal_weight', 'progress', 'Your goal weight and your goal point in different directions. Check them in your profile.');
      }
    }
    if (profile.weight_lbs != null && Math.abs(profile.weight_lbs - w.current) > w.current * 0.02) {
      note('conflict.weight', 'progress', 'Your profile weight and latest weigh-in differ. The weigh-in is used here.');
    }
  }
  if (data.bodyFat?.length && snap.bodyFat.count) {
    fact('bodyfat.latest', 'progress', 'Latest body fat entry', `${round1(snap.bodyFat.current)}%`, `Your last body fat entry was ${round1(snap.bodyFat.current)}%.`);
  }
  if (data.measurements && within(snap.waist?.current, 10, 100) !== null && snap.waist.count) {
    fact('waist.latest', 'progress', 'Latest waist entry', `${round1(snap.waist.current)} in`, `Your last waist entry was ${round1(snap.waist.current)} in.`);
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
    fact('week.workouts', 'training', 'Training days completed this week (Sunday to Saturday)', plural(week.completed, 'day'),
      week.completed ? `You have trained on ${plural(week.completed, 'day')} this week.` : 'You have not logged a completed workout this week yet.');
    if (week.planned) {
      fact('week.planned', 'training', 'Weekly training target', plural(week.planned, 'day'), `Your weekly target is ${plural(week.planned, 'training day')}.`);
      fact('week.remaining', 'training', 'Training days left to reach the weekly target', plural(Math.max(0, week.planned - week.completed), 'day'),
        week.completed >= week.planned ? 'You have reached your weekly training target.'
          : `You need ${plural(week.planned - week.completed, 'more training day')} to reach your weekly target.`);
    } else note('missing.training_days', 'training', 'No weekly training target is set.');
    const last = data.workouts[0];
    if (!last) note('none.workouts', 'training', 'No completed workouts are logged yet.');
    else {
      const ago = between(last.date, today), label = last.program_slug && SESSION_LABELS[last.session_key];
      fact('workout.last', 'training', 'Last completed workout', `${label ? label + ', ' : ''}${ago === 0 ? 'today' : plural(ago, 'day') + ' ago'}`,
        `Your last completed workout was ${label ? label + ', ' : ''}${ago === 0 ? 'today' : plural(ago, 'day') + ' ago'}.`);
    }
  }
  const slug = profile.active_program;
  if (slug) {
    const program = data.programs && pcBySlug(pcNormalizeCatalog(data.programs), slug);
    if (program) fact('program.name', 'training', 'Active Program', program.name, `Your active Program is ${program.name}.`);
    const row = data.enrollments?.find(e => e.program_slug === slug);
    const keys = Array.isArray(row?.schedule_keys) ? row.schedule_keys : [];
    const next = SESSION_LABELS[keys[pgSessionIndex(keys, row?.current_index)]];
    if (next) fact('program.next', 'training', 'Next Program session', next, `Your next Program session is ${next}.`);
    if (!program || !data.enrollments) note('unread.program', 'training', 'Your Program details could not be loaded.');
    if (row && profile.training_days && row.training_days !== profile.training_days) {
      note('conflict.schedule', 'training', 'Your Program schedule and your profile use different training days per week.');
    }
  }
  if (data.workouts?.length) {
    if (!data.sessions || !data.exercises) note('unread.lifts', 'training', 'Your set history could not be loaded.');
    else liftFacts(data, fact);
  }

  findings({ facts, notes, target, protein, goal: person.goal?.key, today }, fact);
  return {
    facts, notes, snapshot: snap,
    guides: GUIDES.map(([id, topic, value]) => ({ id, topic, label: 'Coaching rule', value, say: value }))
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
    fact(`lift.${n}.last`, 'training', `${row.name}, last time (${day(last.trainedOn)}), ${row.is_assisted ? 'assist' : 'weight'} in lb × ${unit} per set`, rec.lastPerformance.display,
      `Last time on ${row.name} (${day(last.trainedOn)}) you logged ${rec.lastPerformance.display}.`);
    fact(`lift.${n}.next`, 'training', `${row.name}, the app's next target`, rec.recommendedDisplay,
      `The app's next target for ${row.name} is ${rec.recommendedDisplay}.`, { lift: row.name });
  }
}

// Conclusions the server draws itself, so the model never has to. Each needs
// enough data, and none is drawn when a warning applies to the same subject.
function findings({ facts, notes, target, protein, goal, today }, fact) {
  const value = id => facts.find(f => f.id === id);
  const num = id => parseFloat(value(id)?.value);
  const has = id => notes.some(n => n.id === id);
  const move = value('weight.change')?.direction;
  if (move && (goal === 'fatloss' || goal === 'muscle') && !has('flag.fast_loss') && !has('conflict.goal_weight') && !has('stale.weight')) {
    const wanted = goal === 'fatloss' ? 'down' : 'up';
    const words = move === 'flat' ? ['holding steady', 'Your weight is holding steady over that period.']
      : move === wanted ? ['toward your goal', 'That is moving toward your goal.'] : ['away from your goal', 'That is moving away from your goal.'];
    fact('finding.weight', 'progress', 'Weight direction', ...words, { needs: 'weight.change', toward: move === wanted });
  }
  if (value('week.food_days') && !has('thin.food') && !has('conflict.food_blank')) {
    if (protein) {
      const gap = Math.round(protein - num('week.protein'));
      fact('finding.protein', 'nutrition', 'Average protein against target', gap > 0 ? `${gap} g under` : gap < 0 ? `${-gap} g over` : 'on target',
        gap > 0 ? `That is ${gap} g a day under your protein target.` : 'That meets your protein target.', { needs: 'week.protein' });
    }
    if (target) {
      const gap = Math.round(target - num('week.calories'));
      fact('finding.calories', 'nutrition', 'Average calories against target', gap > 0 ? `${gap} kcal under` : gap < 0 ? `${-gap} kcal over` : 'on target',
        gap === 0 ? 'That matches your calorie target.' : `That is ${Math.abs(gap)} kcal a day ${gap > 0 ? 'under' : 'over'} your target.`, { needs: 'week.calories' });
    }
  }
  const remaining = num('week.remaining');
  if (remaining > 0) {
    const days = 7 - new Date(today + 'T00:00:00Z').getUTCDay();     // today through Saturday
    const free = value('workout.last')?.value.endsWith('today') ? days - 1 : days;
    fact('finding.week', 'training', 'Days left this week to train', plural(free, 'day'),
      remaining <= free ? `There ${free === 1 ? 'is' : 'are'} still ${plural(free, 'day')} left this week to do that.`
        : 'There are not enough days left this week to reach it, so just do the next session.', { needs: 'week.remaining' });
  }
}

module.exports = { buildContext, GUIDES, LOW_CALORIES };
