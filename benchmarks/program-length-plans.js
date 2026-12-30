/* Workout-length plans for the six Programs that have none (PROPOSED, 2026-12-30).
 *
 * PLANS[slug][session_key] is what the pending migration
 * supabase/pending/training_2_program_length_plans.sql stores in
 * program_routines.length_plan. Prescriptions come from ./program-sessions.js.
 *
 * Every plan here follows the same rules:
 *   • never longer than the chosen length (overToleranceSec 0), using the detailed estimate,
 *     which counts work done on both sides;
 *   • rest times and rep ranges are never changed; time is won by dropping sets and small
 *     accessory work, and the main movements always stay;
 *   • added work is only what the same Program already prescribes, in that Program's own rep
 *     range and rest, plus the optional easy walk that finishes a longer session;
 *   • at most 4 sets of an exercise in beginner Programs and 5 in advanced ones;
 *   • Mobility & Recovery is never padded with training.
 */
'use strict';
const { PROGRAMS } = require('./program-sessions.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');

const catalog = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
const PER_SIDE = /\bper (arm|leg|side)\b/i;
const isPerSide = (notes) => PER_SIDE.test(notes || '') && !/not per side/i.test(notes || '');

const walk = (name, id, lo, hi, notes) => ({ name, exercise_id: id, sets: 1, reps_low: lo, reps_high: hi, rest_sec: 0, notes, tracking: 'time' });
const OUTDOOR = ['Brisk Walk', '445751b6-cf79-4253-ae21-92fbb71b1d57'];
const TREADMILL = ['Incline Treadmill Walk', '41836fa8-d808-4ca1-893b-39e01c95766b'];
const easy = (max) => 'Optional easy finish: up to ' + max + ' min at a pace you can still talk at.';
const WALKS = {
  home: walk(...OUTDOOR, 480, 1500, easy(25)),
  gym: walk(...TREADMILL, 600, 900, easy(15)),          // the Muscle Gain rule: 10–15 min
  gymFat: walk(...TREADMILL, 480, 1500, easy(25)),      // the Fat Loss Blueprint rule: 8–25 min
  gymCond: walk(...TREADMILL, 480, 1800, easy(30)),     // this session already ends with a 20–30 min walk
};

/* keep: { name: fewest sets }     never removed
 * trim: ['Name', …] removes it; ['Name', n] lowers it to n sets, in this order
 * add:  [from length, 'Name', sets] raises the sets, or adds the exercise from
 *       another session of the same Program; [from length, 'walk'] is the optional walk */
const RULES = {
  home_strength: { walk: 'home', sessions: {
    full_a: {
      keep: { 'Goblet Squat': 3, 'Dumbbell Romanian Deadlift': 2, 'Push-Up': 3, 'Dumbbell Row': 2 },
      trim: ['Plank', 'Dumbbell Shoulder Press', ['Dumbbell Row', 2], ['Dumbbell Romanian Deadlift', 2]],
      add: [[45, 'Plank', 3], [60, 'Dumbbell Shoulder Press', 3], [60, 'Goblet Squat', 4], [60, 'Dumbbell Romanian Deadlift', 4],
        [60, 'Bicep Curl', 2], [60, 'Overhead Tricep Extension', 2], [90, 'Dumbbell Row', 4], [90, 'Push-Up', 4], [90, 'walk']] },
    full_b: {
      keep: { 'Walking Lunge': 2, 'Single-Leg Romanian Deadlift': 2, 'Band Chest Press': 3, 'Band Row': 3 },
      trim: [['Single-Leg Romanian Deadlift', 2], ['Walking Lunge', 2], 'Lateral Raise', 'Dead Bug'],
      add: [[60, 'Lateral Raise', 3], [60, 'Band Chest Press', 4], [60, 'Band Row', 4], [60, 'Overhead Tricep Extension', 2],
        [60, 'Bicep Curl', 2], [90, 'Walking Lunge', 4], [90, 'walk']] },
    full_c: {
      keep: { 'Dumbbell Squat': 2, 'Glute Bridge': 2, 'Push-Up': 3, 'Dumbbell Row': 2 },
      trim: ['Bicep Curl', 'Overhead Tricep Extension', ['Glute Bridge', 2], ['Dumbbell Row', 2], ['Dumbbell Squat', 2], 'Side Plank'],
      add: [[60, 'Dumbbell Squat', 4], [60, 'Push-Up', 4], [60, 'Side Plank', 3], [60, 'Lateral Raise', 2], [60, 'Glute Bridge', 4],
        [90, 'Dumbbell Row', 4], [90, 'walk']] },
    conditioning_core: {
      keep: { 'Step Jack': 3, 'Mountain Climber': 3, 'Dead Bug': 2 },
      trim: ['March in Place', 'Bicycle Crunch'],
      add: [[45, 'Step Jack', 4], [45, 'Mountain Climber', 4], [45, 'Plank', 2], [45, 'March in Place', 3], [45, 'Dead Bug', 3],
        [60, 'walk'], [90, 'Side Plank', 3], [90, 'Bicycle Crunch', 3]] },
  } },

  bodyweight_foundations: { walk: 'home', sessions: {
    full_a: {
      keep: { 'Bodyweight Squat': 2, 'Reverse Lunge': 2, 'Single-Leg Glute Bridge': 2, 'Push-Up': 2 },
      trim: [['Single-Leg Glute Bridge', 2], ['Reverse Lunge', 2], ['Bodyweight Squat', 2], 'Side Plank'],
      add: [[45, 'Push-Up', 3], [45, 'Side Plank', 3], [60, 'Bodyweight Squat', 4], [60, 'walk'],
        [90, 'Superman', 2], [90, 'Dead Bug', 2], [90, 'Reverse Lunge', 4], [90, 'Single-Leg Glute Bridge', 4]] },
    full_b: {
      keep: { 'Push-Up': 4, 'Pike Lean': 3, 'Dead Bug': 2 },
      trim: ['Bird Dog', ['Superman', 2], ['Dead Bug', 2]],
      add: [[45, 'Bird Dog', 3], [45, 'Plank', 2], [45, 'Pike Lean', 4], [60, 'walk'], [90, 'Bodyweight Squat', 3], [90, 'Side Plank', 2], [90, 'Superman', 4]] },
    full_c: {
      keep: { 'Glute Bridge': 2, 'Split Squat': 3, 'Superman': 2 },
      trim: ['Russian Twist', 'Mountain Climber', 'Wall Sit', ['Glute Bridge', 2]],
      add: [[45, 'Split Squat', 4], [45, 'Superman', 3], [45, 'Russian Twist', 3], [45, 'Mountain Climber', 3], [60, 'walk'],
        [90, 'Push-Up', 3], [90, 'Plank', 2], [90, 'Glute Bridge', 4], [90, 'Wall Sit', 3]] },
    push_core_a: {
      keep: { 'Wall Push-Up': 3, 'Pike Lean': 3, 'Dead Bug': 2, 'Plank': 2 },
      trim: ['Wall Slide', ['Dead Bug', 2], ['Plank', 2]],
      add: [[45, 'Wall Push-Up', 4], [45, 'Bird Dog', 2], [45, 'Side Plank', 2], [60, 'walk'],
        [90, 'Pike Lean', 4], [90, 'Reverse Crunch', 3], [90, 'Dead Bug', 4]] },
    lower_a: {
      keep: { 'Bodyweight Squat': 3, 'Reverse Lunge': 2, 'Glute Bridge': 2 },
      trim: ['Standing Ankle Rock', 'Wall Sit', ['Reverse Lunge', 2], ['Glute Bridge', 2]],
      add: [[45, 'Bodyweight Squat', 4], [45, 'Superman', 2], [45, 'Wall Sit', 3], [60, 'walk'],
        [90, 'Reverse Lunge', 4], [90, 'Glute Bridge', 4], [90, 'Lateral Lunge', 2]] },
    conditioning_core: {
      keep: { 'Step Jack': 3, 'High Knees': 3, 'Plank': 2 },
      trim: ['March in Place'],
      add: [[45, 'Mountain Climber', 2], [45, 'Step Jack', 4], [45, 'High Knees', 4], [45, 'Plank', 3], [45, 'Dead Bug', 2], [60, 'walk'],
        [90, 'Bicycle Crunch', 3], [90, 'Mountain Climber', 3], [90, 'March in Place', 3]] },
    push_core_b: {
      keep: { 'Knee Push-Up': 3, 'Pike Lean': 3, 'Side Plank': 2 },
      trim: [['Reverse Crunch', 2], 'Bird Dog'],
      add: [[45, 'Knee Push-Up', 4], [45, 'Side Plank', 3], [45, 'Bird Dog', 3], [45, 'Plank', 2], [60, 'walk'],
        [90, 'Pike Lean', 4], [90, 'Dead Bug', 2], [90, 'Wall Slide', 2]] },
    lower_b: {
      keep: { 'Split Squat': 3, 'Single-Leg Glute Bridge': 2, 'Superman': 2 },
      trim: ['Kneeling Hip Flexor Stretch', ['Superman', 2], ['Single-Leg Glute Bridge', 2], 'Lateral Lunge'],
      add: [[45, 'Split Squat', 4], [45, 'Wall Sit', 2], [60, 'walk'], [90, 'Lateral Lunge', 3], [90, 'Single-Leg Glute Bridge', 4], [90, 'Bodyweight Squat', 3]] },
    mobility_recovery: {
      keep: { 'Cat-Cow': 2, 'Quadruped Thoracic Rotation': 2, '90/90 Hip Rotation': 2, 'Supine Hamstring Stretch': 2 },
      trim: [['Supine Spinal Twist', 1]],
      add: [[45, 'walk']] },
  } },

  advanced_muscle: { walk: 'gym', sessions: {
    upper_a: {
      keep: { 'Bench Press': 3, 'Barbell Row': 3, 'Overhead Press': 2, 'Pull-Up': 2 },
      trim: [['Skull Crusher', 2], ['Lateral Raise', 2], ['Barbell Row', 3], ['Bench Press', 3], 'Skull Crusher', 'Lateral Raise', ['Overhead Press', 2], ['Pull-Up', 2]],
      add: [[60, 'Overhead Press', 4], [60, 'Skull Crusher', 4], [90, 'Cable Fly', 3], [90, 'Seated Cable Row', 3], [90, 'Hammer Curl', 3], [90, 'walk']] },
    lower_a: {
      keep: { 'Barbell Back Squat': 3, 'Romanian Deadlift': 3, 'Leg Curl': 2 },
      trim: [['Standing Calf Raise', 3], ['Leg Curl', 2], ['Hanging Leg Raise', 2], ['Leg Press', 2], 'Hanging Leg Raise', 'Standing Calf Raise', ['Barbell Back Squat', 3], 'Leg Press'],
      add: [[60, 'Leg Press', 4], [60, 'Leg Curl', 4], [60, 'Hanging Leg Raise', 4], [90, 'Hip Thrust', 3], [90, 'Leg Extension', 3], [90, 'Romanian Deadlift', 4], [90, 'walk']] },
    upper_b: {
      keep: { 'Incline Dumbbell Press': 3, 'Lat Pulldown': 3, 'Seated Cable Row': 3, 'Face Pull': 2 },
      trim: [['Cable Fly', 2], ['Face Pull', 2], ['Hammer Curl', 2], ['Tricep Pushdown', 2], ['Incline Dumbbell Press', 3], 'Cable Fly', 'Hammer Curl', 'Tricep Pushdown', ['Lat Pulldown', 3]],
      add: [[60, 'Seated Cable Row', 4], [60, 'Face Pull', 4], [90, 'Lateral Raise', 3], [90, 'Overhead Press', 3], [90, 'Hammer Curl', 4], [90, 'walk']] },
    lower_b: {
      keep: { 'Conventional Deadlift': 3, 'Bulgarian Split Squat': 3, 'Hip Thrust': 3 },
      trim: [['Cable Crunch', 2], ['Seated Calf Raise', 2], 'Cable Crunch', 'Seated Calf Raise', 'Leg Extension'],
      add: [[60, 'Leg Curl', 3], [60, 'Seated Calf Raise', 4], [60, 'Cable Crunch', 4], [90, 'Leg Press', 3], [90, 'Hip Thrust', 4], [90, 'walk']] },
  } },

  advanced_fat_loss: { walk: 'gymFat', sessions: {
    lower: {
      keep: { 'Barbell Back Squat': 3, 'Romanian Deadlift': 3, 'Walking Lunge': 2 },
      trim: [['Standing Calf Raise', 2], ['Leg Curl', 2], ['Walking Lunge', 2], 'Standing Calf Raise', ['Barbell Back Squat', 3], 'Leg Curl'],
      add: [[60, 'walk'], [90, 'Romanian Deadlift', 4], [90, 'Goblet Squat', 3], [90, 'Hanging Knee Raise', 3]] },
    upper: {
      keep: { 'Bench Press': 3, 'Chin-Up': 3, 'Seated Cable Row': 3, 'Dumbbell Shoulder Press': 2 },
      trim: ['Tricep Pushdown', 'Lateral Raise', ['Bench Press', 3], ['Dumbbell Shoulder Press', 2]],
      add: [[60, 'walk'], [90, 'Lat Pulldown', 3], [90, 'Incline Dumbbell Press', 3], [90, 'Tricep Pushdown', 3], [90, 'Chin-Up', 4]] },
    full_body: {
      keep: { 'Trap Bar Deadlift': 3, 'Incline Dumbbell Press': 3, 'Lat Pulldown': 3, 'Goblet Squat': 2 },
      trim: ['Hanging Knee Raise', 'Kettlebell Swing', ['Goblet Squat', 2]],
      add: [[60, 'walk'], [90, 'Dumbbell Shoulder Press', 3], [90, 'Incline Dumbbell Press', 4], [90, 'Lat Pulldown', 4], [90, 'Hanging Knee Raise', 4]] },
    conditioning_core: { walk: 'gymCond',
      keep: { 'Jumping Jack': 3, 'High Knees': 3, 'Mountain Climber': 3, 'Plank': 3 },
      trim: [['Jumping Jack', 3], ['High Knees', 3], ['Mountain Climber', 3], ['Hanging Leg Raise', 2]],
      add: [[45, 'walk'], [90, 'Kettlebell Swing', 3], [90, 'Hanging Knee Raise', 3], [90, 'Plank', 4]] },
  } },

  bodyweight_fat_loss: { walk: 'home', sessions: {
    full_a: {
      keep: { 'Bodyweight Squat': 3, 'Push-Up': 3, 'Reverse Lunge': 2, 'Glute Bridge': 2 },
      trim: ['Superman', ['Glute Bridge', 2], ['Reverse Lunge', 2], 'Plank'],
      add: [[45, 'Bodyweight Squat', 4], [45, 'Superman', 3], [45, 'Plank', 3], [60, 'walk'],
        [90, 'Push-Up', 4], [90, 'Reverse Lunge', 4], [90, 'Dead Bug', 2], [90, 'Side Plank', 2]] },
    conditioning_a: {
      keep: { 'Jumping Jack': 3, 'Lateral Lunge': 2, 'Mountain Climber': 3, 'High Knees': 3 },
      trim: [['Lateral Lunge', 2]],
      add: [[45, 'Jumping Jack', 4], [45, 'Mountain Climber', 4], [45, 'High Knees', 4], [45, 'Dead Bug', 3], [45, 'Plank', 2], [60, 'walk'],
        [90, 'Step Jack', 3], [90, 'Lateral Lunge', 4], [90, 'Bicycle Crunch', 2], [90, 'March in Place', 3]] },
    full_b: {
      keep: { 'Split Squat': 3, 'Knee Push-Up': 3, 'Single-Leg Glute Bridge': 2 },
      trim: ['Bird Dog', ['Single-Leg Glute Bridge', 2], 'Side Plank'],
      add: [[45, 'Knee Push-Up', 4], [45, 'Side Plank', 3], [45, 'Superman', 2], [60, 'walk'],
        [90, 'Split Squat', 4], [90, 'Single-Leg Glute Bridge', 4], [90, 'Bodyweight Squat', 3], [90, 'Bird Dog', 3]] },
    conditioning_b: {
      keep: { 'Step Jack': 3, 'Mountain Climber': 3, 'Wall Sit': 2 },
      trim: ['March in Place'],
      add: [[45, 'Step Jack', 4], [45, 'Mountain Climber', 4], [45, 'Wall Sit', 3], [45, 'High Knees', 3], [45, 'Dead Bug', 2], [60, 'walk'],
        [90, 'Bicycle Crunch', 3], [90, 'Lateral Lunge', 2], [90, 'March in Place', 4], [90, 'Plank', 2]] },
  } },

  advanced_home_strength: { walk: 'home', sessions: {
    upper_a: {
      keep: { 'Push-Up': 4, 'Dumbbell Row': 3, 'Band Chest Press': 3 },
      trim: [['Band Pull-Apart', 2], ['Hammer Curl', 2], ['Overhead Tricep Extension', 2], 'Overhead Tricep Extension', 'Hammer Curl', ['Dumbbell Row', 3], 'Band Pull-Apart'],
      add: [[60, 'Band Chest Press', 4], [60, 'Band Pull-Apart', 4], [60, 'Hammer Curl', 4], [60, 'Overhead Tricep Extension', 4],
        [90, 'Dumbbell Shoulder Press', 3], [90, 'Lateral Raise', 3], [90, 'walk']] },
    lower_a: {
      keep: { 'Walking Lunge': 3, 'Single-Leg Romanian Deadlift': 3, 'Goblet Squat': 3 },
      trim: [['Single-Leg Glute Bridge', 2], ['Lying Leg Raise', 2], 'Lying Leg Raise', ['Walking Lunge', 3], 'Single-Leg Glute Bridge'],
      add: [[60, 'Goblet Squat', 4], [60, 'Single-Leg Romanian Deadlift', 4], [60, 'Lying Leg Raise', 4],
        [90, 'Dumbbell Romanian Deadlift', 3], [90, 'Side Plank', 3], [90, 'walk']] },
    upper_b: {
      keep: { 'Pike Push-Up': 4, 'Band Row': 4, 'Dumbbell Shoulder Press': 2 },
      trim: ['Triceps Kickback', 'Bicep Curl', ['Dumbbell Shoulder Press', 2], ['Lateral Raise', 2], 'Lateral Raise'],
      add: [[60, 'Dumbbell Row', 3], [60, 'Dumbbell Shoulder Press', 4], [60, 'Bicep Curl', 4], [60, 'Triceps Kickback', 4],
        [90, 'Band Chest Press', 3], [90, 'Lateral Raise', 4], [90, 'walk']] },
    lower_b: {
      keep: { 'Dumbbell Squat': 4, 'Dumbbell Romanian Deadlift': 4, 'Lateral Lunge': 2 },
      trim: [['Standing Hip Abduction', 2], ['Side Plank', 2], 'Standing Hip Abduction', 'Side Plank', ['Lateral Lunge', 2]],
      add: [[60, 'Lateral Lunge', 4], [60, 'Side Plank', 4], [60, 'Dumbbell Squat', 5], [90, 'Single-Leg Glute Bridge', 3], [90, 'Lying Leg Raise', 3], [90, 'walk']] },
  } },
};

/* Rows as the app sees them: how an exercise is tracked comes from the catalog. */
const withTracking = (e) => Object.assign({}, e, { tracking: (catalog.get(e.exercise_id) || {}).tracking_type || 'weight_reps' });

/* The two prescription lines a plan would contradict, corrected by the same migration:
 * Conditioning & Core told people to add a 20–30 min walk that no estimate counted. The walk
 * is now part of the plan, so the note goes. */
const NOTE_FIXES = [{
  slug: 'advanced_fat_loss', session_key: 'conditioning_core', name: 'Hanging Leg Raise',
  from: 'Then finish with a 20-30 minute incline walk. Not logged.', to: '',
}];

function planFor(slug, key) {
  const program = RULES[slug], rule = program.sessions[key];
  const own = PROGRAMS[slug].sessions[key].exercises;
  const pool = own.concat(...Object.values(PROGRAMS[slug].sessions).map((s) => s.exercises));
  const row = (name) => {
    const r = pool.find((e) => e.name === name);
    if (!r) throw new Error(slug + '/' + key + ': ' + name + ' is not prescribed by this Program');
    return r;
  };
  const id = (name) => row(name).exercise_id;
  const inSession = (name) => own.some((e) => e.name === name);
  const added = [];
  const add = rule.add.map(([from, name, sets]) => {
    if (name === 'walk') return { exercise: WALKS[rule.walk || program.walk], fromLength: from };
    if (inSession(name) || added.includes(name)) return { sets: id(name), to: sets, fromLength: from };
    added.push(name);
    const r = row(name);
    const t = withTracking(r).tracking;
    const ex = { name: r.name, exercise_id: r.exercise_id, sets, reps_low: r.reps_low, reps_high: r.reps_high, rest_sec: r.rest_sec, notes: r.notes || '' };
    if (t === 'time') ex.tracking = 'time';
    return { exercise: ex, fromLength: from };
  });
  const minSets = {};
  Object.entries(rule.keep).forEach(([name, n]) => { minSets[id(name)] = n; });
  const perSide = [...new Set(own.concat(added.map(row)).filter((e) => isPerSide(e.notes)).map((e) => e.exercise_id))];
  return {
    essential: Object.keys(rule.keep).map(id), minSets,
    trim: rule.trim.map((s) => (Array.isArray(s) ? { sets: id(s[0]), to: s[1] } : { cut: id(s) })),
    add, perSide, durationModel: 'detailed', overToleranceSec: 0, fillToTarget: true,
  };
}

const SESSIONS = {}, PLANS = {};
for (const slug of Object.keys(RULES)) {
  SESSIONS[slug] = {}; PLANS[slug] = {};
  for (const key of Object.keys(RULES[slug].sessions)) {
    SESSIONS[slug][key] = PROGRAMS[slug].sessions[key].exercises.map(withTracking).map((e) => {
      const fix = NOTE_FIXES.find((f) => f.slug === slug && f.session_key === key && f.name === e.name);
      return fix ? Object.assign({}, e, { notes: fix.to }) : e;
    });
    PLANS[slug][key] = planFor(slug, key);
  }
}

module.exports = { SESSIONS, PLANS, NOTE_FIXES, WALKS, isPerSide };
