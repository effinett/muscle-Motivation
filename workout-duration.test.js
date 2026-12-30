/* Workout length (Phase 4.3.9G). Locks the estimate, the trim/add rules and
 * the one-session override, and runs the Muscle Gain pilot across every
 * supported day count at all four lengths. Plans are PROPOSED fixtures. */

const test = require('node:test');
const assert = require('node:assert');
const W = require('./workout-duration.js');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// schedules.js is a browser-global script with no Node exports.
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'schedules.js'), 'utf8'), sandbox);
const SS = require('./session-setup.js');
const getScheduleForDays = (slug, days) => vm.runInContext(
  'getScheduleForDays(' + JSON.stringify(slug) + ',' + days + ')', sandbox);
const { ID, SESSIONS, PLANS, CORE } = require('./benchmarks/muscle-gain-duration-fixtures.js');

const KEYS = Object.keys(SESSIONS);
const DAYS = [2, 3, 4, 5, 6];
const ids = (list) => list.map((e) => e.exercise_id);

/* ── estimate ───────────────────────────────────────────────────────────── */

test('estimate counts warm-up, working sets, rest between sets and changeovers', () => {
  const one = [{ name: 'Bench Press', exercise_id: ID.bench, sets: 3, reps_low: 6, reps_high: 10, rest_sec: 120 }];
  const m = W.MODEL;
  assert.strictEqual(W.estimate(one, 60), m.warmupSec[60] + 3 * m.setWorkSec + 2 * 120 + m.changeoverSec);
});

test('a timed set lasts its top time, not the rep-set default', () => {
  const plank = [{ name: 'Plank', exercise_id: ID.plank, sets: 2, reps_low: 30, reps_high: 60, rest_sec: 60, tracking: 'time' }];
  assert.strictEqual(W.estimate(plank, 60), W.MODEL.warmupSec[60] + 2 * 60 + 60 + W.MODEL.changeoverSec);
});

test('only 30, 45, 60 and 90 are lengths', () => {
  assert.deepStrictEqual(W.LENGTHS, [30, 45, 60, 90]);
  assert.throws(() => W.build(SESSIONS.upper_a, PLANS.upper_a, 50));
});

/* ── today vs usual ─────────────────────────────────────────────────────── */

test('today\'s length applies to that session only; the next starts on the usual length', () => {
  assert.strictEqual(W.lengthForSession(60, 30), 30);   // busy day
  assert.strictEqual(W.lengthForSession(60, 90), 90);   // longer day
  assert.strictEqual(W.lengthForSession(60, null), 60); // next workout: saved default again
  assert.strictEqual(W.lengthForSession(null, null), 60); // never chose one → 60
  assert.strictEqual(W.lengthForSession(45, 50), 45);   // an invalid choice is ignored
});

/* ── rules, across every Muscle Gain session × length ───────────────────── */

for (const key of KEYS) {
  for (const len of W.LENGTHS) {
    test(`muscle_gain ${key} @ ${len} min keeps essentials, prescriptions and identity`, () => {
      const input = JSON.parse(JSON.stringify(SESSIONS[key]));
      const r = W.build(SESSIONS[key], PLANS[key], len);
      assert.deepStrictEqual(SESSIONS[key], input, 'input is never mutated');

      for (const id of PLANS[key].essential) {
        const kept = r.exercises.find((e) => e.exercise_id === id);
        assert.ok(kept, 'essential kept: ' + id);
        assert.ok(kept.sets >= (PLANS[key].minSets[id] || 3), 'essential above its minimum sets');
      }
      const allowed = new Set([...ids(SESSIONS[key]),
        ...PLANS[key].add.filter((s) => s.exercise).map((s) => s.exercise.exercise_id)]);
      for (const e of r.exercises) {
        assert.ok(allowed.has(e.exercise_id), 'only Program or planned exercises appear');
        const orig = SESSIONS[key].find((o) => o.exercise_id === e.exercise_id);
        if (orig) {
          for (const f of ['name', 'reps_low', 'reps_high', 'rest_sec', 'notes']) {
            assert.strictEqual(e[f], orig[f], f + ' unchanged — only sets may change');
          }
        }
      }
      assert.ok(r.fits, `${key} fits ${len} min (estimate ${r.estimateMin})`);
      if (len < 90) assert.ok(r.onTarget, `${key} lands near ${len} min (estimate ${r.estimateMin})`);
    });
  }
}

test('shorter lengths never keep more work than longer ones', () => {
  for (const key of KEYS) {
    const mins = W.LENGTHS.map((l) => W.build(SESSIONS[key], PLANS[key], l).estimateMin);
    for (let i = 1; i < mins.length; i++) assert.ok(mins[i] >= mins[i - 1], key + ' ' + mins.join('/'));
  }
});

/* ── flags ──────────────────────────────────────────────────────────────── */

test('essentials that cannot fit are flagged, never silently cut', () => {
  const heavy = [{ name: 'Barbell Back Squat', exercise_id: ID.squat, sets: 6, reps_low: 3, reps_high: 5, rest_sec: 300 },
    { name: 'Bench Press', exercise_id: ID.bench, sets: 6, reps_low: 3, reps_high: 5, rest_sec: 300 }];
  const r = W.build(heavy, { essential: [ID.squat, ID.bench], minSets: { [ID.squat]: 5, [ID.bench]: 5 }, trim: [] }, 30);
  assert.strictEqual(r.fits, false);
  assert.strictEqual(r.exercises.length, 2);
  const week = W.evaluateWeek([{ key: 'heavy', exercises: heavy, plan: { essential: [ID.squat, ID.bench], minSets: { [ID.squat]: 5, [ID.bench]: 5 } } }], 30);
  assert.deepStrictEqual(week.gaps.map((g) => g.type), ['essentials_do_not_fit']);
});

/* ── the week, at every supported day count ─────────────────────────────── */

for (const days of DAYS) {
  for (const len of W.LENGTHS) {
    test(`muscle_gain ${days} days × ${len} min: every session fits`, () => {
      const keys = getScheduleForDays('muscle_gain', days);
      const week = W.evaluateWeek(keys.map((k) => ({ key: k, exercises: SESSIONS[k], plan: PLANS[k] })), len);
      assert.strictEqual(week.sessions.length, keys.length);
      assert.ok(week.gaps.every((g) => g.type !== 'essentials_do_not_fit'));
    });
  }
}

/* ── owner decisions 2026-11-26 ─────────────────────────────────────────── */

test('decision 1: 90-minute Push and Pull end with the optional easy walk and land near 90', () => {
  for (const key of ['push', 'pull', 'push_b', 'pull_b']) {
    const r = W.build(SESSIONS[key], PLANS[key], 90);
    const walk = r.exercises.find((e) => e.exercise_id === ID.walk);
    assert.ok(walk, key + ' adds the walk');
    assert.ok(walk.reps_high >= walk.reps_low && walk.reps_high <= 900, 'walk stays within 10–15 min');
    assert.ok(r.onTarget, key + ' at 90 estimates ' + r.estimateMin);
    for (const len of [30, 45, 60]) {
      assert.ok(!W.build(SESSIONS[key], PLANS[key], len).exercises.some((e) => e.exercise_id === ID.walk),
        'no walk below 90 min');
    }
  }
});

test('a flexible timed block shortens to fit instead of being dropped', () => {
  const lift = [{ name: 'Bench Press', exercise_id: ID.bench, sets: 4, reps_low: 6, reps_high: 10, rest_sec: 150 }];
  const walk = { name: 'Incline Treadmill Walk', exercise_id: ID.walk, sets: 1, reps_low: 300, reps_high: 900, rest_sec: 0, tracking: 'time' };
  const r = W.build(lift, { essential: [ID.bench], add: [{ exercise: walk }] }, 30);
  const added = r.exercises.find((e) => e.exercise_id === ID.walk);
  assert.ok(added && added.reps_high < 900 && added.reps_high >= 300);
  assert.strictEqual(walk.reps_high, 900, 'the plan is not mutated');
  assert.ok(r.fits);
});

for (const days of DAYS) {
  test(`decision 2: a ${days}-day week at 45 min keeps at least one core exercise`, () => {
    const keys = getScheduleForDays('muscle_gain', days);
    const week = W.evaluateWeek(keys.map((k) => ({ key: k, exercises: SESSIONS[k], plan: PLANS[k] })), 45);
    const core = week.sessions.some((s) => s.exercises.some((e) => CORE.includes(e.exercise_id)));
    assert.ok(core, keys.join(', '));
  });
}

test('decision 3: Push, Pull and Legs B are distinct from A', () => {
  for (const k of ['push', 'pull', 'legs']) {
    assert.notDeepStrictEqual(ids(SESSIONS[k + '_b']), ids(SESSIONS[k + '_a']));
    const overlap = ids(SESSIONS[k + '_b']).filter((id) => ids(SESSIONS[k + '_a']).includes(id));
    assert.ok(overlap.length <= 2, k + ' B shares at most two exercises with A');
  }
});

test('the applied migration matches the lengths the module accepts', () => {
  const sql = fs.readFileSync(path.join(__dirname, 'supabase/migrations/20261126182055_phase_439g_workout_length_columns.sql'), 'utf8');
  assert.match(sql, /workout_minutes IN \(30, 45, 60, 90\)/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS length_plan jsonb/);
});

/* ── the wiring: Train, Profile, Onboarding ─────────────────────────────── */

function extractFn(src, name) {
  let start = src.indexOf('function ' + name + '(');
  assert.ok(start > -1, 'source defines ' + name + '()');
  if (src.slice(Math.max(0, start - 6), start) === 'async ') start -= 6;
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error('unbalanced braces in ' + name);
}
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const WORKOUT = read('workout.html');

function trainSandbox(extra) {
  const store = {};
  const sb = Object.assign({
    WorkoutDuration: W, console,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    trackingTypeForExercise: (e) => (e.exercise_id === ID.plank ? 'time' : 'weight_reps'),
    esc: (v) => String(v), document: { getElementById: () => null },
    window: { location: { href: '' } },
    BodyweightProgression: require('./bodyweight-progression.js'),
  }, extra || {});
  vm.createContext(sb);
  vm.runInContext(['wlWithTracking', 'lengthAdjustedSession', 'todaysSession', 'storedWorkoutLength']
    .map((n) => extractFn(WORKOUT, n)).join('\n'), sb);
  return { sb, store };
}

test('Train builds the stored session toward the chosen length; a session without a plan is unchanged', () => {
  const { sb } = trainSandbox();
  const sess = { exercises: SESSIONS.upper_a, lengthPlan: PLANS.upper_a };
  const r30 = sb.lengthAdjustedSession(sess, 30);
  assert.ok(r30.planned && r30.estimateMin <= 32);
  assert.deepStrictEqual(r30.exercises.map((e) => e.exercise_id), W.build(SESSIONS.upper_a, PLANS.upper_a, 30).exercises.map((e) => e.exercise_id));
  const none = sb.lengthAdjustedSession({ exercises: SESSIONS.upper_a, lengthPlan: null }, 30);
  assert.strictEqual(none.planned, false);
  assert.strictEqual(none.exercises, SESSIONS.upper_a, 'no plan → the stored prescription, untouched');
});

test('Train never runs longer than the chosen length, even where the stored plan allows 2 min over', () => {
  const { sb } = trainSandbox();
  let tightened = 0;
  for (const key of KEYS) for (const len of W.LENGTHS) {
    const stored = W.build(SESSIONS[key], PLANS[key], len);
    const r = sb.lengthAdjustedSession({ exercises: SESSIONS[key], lengthPlan: PLANS[key] }, len);
    assert.ok(r.fits && r.estimateSec <= len * 60, `${key} @${len}: ${(r.estimateSec / 60).toFixed(1)} min`);
    // Same exercises in the same order; a session that already fits is untouched.
    assert.deepStrictEqual(r.exercises.map((e) => e.exercise_id), stored.exercises.map((e) => e.exercise_id), `${key} @${len}`);
    const fewer = stored.exercises.reduce((n, e, i) => n + e.sets - r.exercises[i].sets, 0);
    if (stored.estimateSec <= len * 60) assert.strictEqual(fewer, 0, `${key} @${len} already fits`);
    else { tightened++; assert.ok(fewer >= 1 && fewer <= 2, `${key} @${len}: ${fewer} sets`); }
    for (const e of r.exercises) assert.ok(e.sets >= Math.min(2, stored.exercises.find((o) => o.exercise_id === e.exercise_id).sets));
  }
  assert.ok(tightened > 0, 'the rule is exercised');
});

test('strict: accessories give way before main lifts, changes are listed once, and an impossible length is flagged', () => {
  const row = (id, sets) => ({ name: id, exercise_id: id, sets, reps_low: 8, reps_high: 12, rest_sec: 90 });
  const plan = { essential: ['a'], minSets: { a: 3 } };
  // 300 + a 510 + b 375 + c 240 + d 375 = 1800 s would fit; one more set does not.
  const r = W.build([row('a', 4), row('b', 3), row('c', 2), row('d', 3)], plan, 30, { strict: true });
  assert.ok(r.estimateSec <= 1800 && r.exercises.find((e) => e.name === 'a').sets === 4, 'the main lift keeps its sets');
  assert.strictEqual(new Set(r.changes.map((c) => c.name)).size, r.changes.length);
  const none = W.build(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((n) => row(n, 2)), { essential: [] }, 30, { strict: true });
  assert.strictEqual(none.fits, false, 'never below 2 sets, so it says it does not fit');
  assert.deepStrictEqual(W.build(SESSIONS.upper_a, PLANS.upper_a, 60, { strict: true }), W.build(SESSIONS.upper_a, PLANS.upper_a, 60));
});

test('only the pre-workout sheet chooses today\'s length: the Train card has no length controls of its own', () => {
  assert.doesNotMatch(WORKOUT, /len-chip|pickWorkoutLength|lengthPickerHtml|renderLengthPreview|chosenWorkoutMinutes/);
  assert.match(extractFn(WORKOUT, 'startRecommended'), /prepareSessionSetup\(slug, key, 'progression', false\)/);
});

test('a resumed workout reads back its own length; anything else is ignored', () => {
  const { sb, store } = trainSandbox();
  store.wkt_len_w1 = '45';
  store.wkt_len_w2 = '50';
  assert.strictEqual(sb.storedWorkoutLength('w1'), 45);
  assert.strictEqual(sb.storedWorkoutLength('w2'), null);
  assert.strictEqual(sb.storedWorkoutLength('w3'), null);
});

test('launch keeps its signature, applies step-ups before the length, and remembers it per workout', () => {
  const body = extractFn(WORKOUT, 'startProgramSession');
  assert.match(WORKOUT, /async function startProgramSession\(programSlug, sessionKey, mode\) \{/);
  // Step-ups first (Training Experience 2.0): three harder variations work one side at a time, so stepping
  // up after the length was built could run past the time chosen.
  assert.match(body, /todaysSession\(sessData, lengthMin, await loadProgressionSteps\(programSlug\)\)/);
  const build = extractFn(WORKOUT, 'todaysSession');
  assert.ok(build.indexOf('applySteps(') < build.indexOf('lengthAdjustedSession(stepped, minutes)'));
  assert.match(body, /localStorage\.setItem\('wkt_len_' \+ workout\.id/);
  assert.doesNotMatch(body, /workout_minutes/, 'a session choice never writes the usual length');
  assert.match(extractFn(WORKOUT, 'loadProgramSession'), /length_plan/);
});

test('Profile\'s length sheet writes workout_minutes and nothing else', () => {
  const PROFILE = read('profile.html');
  const body = extractFn(PROFILE, 'saveLength');
  assert.match(body, /\.update\(\{ workout_minutes: value \}\)/);
  assert.equal((body.match(/\.update\(/g) || []).length, 1);
  assert.match(PROFILE, /get\('edit'\) === 'length'\) openLength\(\)/);
});

test('Profile shows "Not set" until a usual length is saved, matching Train\'s "Set your usual length"', () => {
  const PROFILE = read('profile.html');
  const show = (workout_minutes) => {
    const els = {};
    const sb = { document: { getElementById: (id) => (els[id] = els[id] || { textContent: '' }) },
      GOAL_LABELS: {}, currentProfile: { workout_minutes } };
    vm.createContext(sb);
    vm.runInContext(['usualLength', 'hasUsualLength', 'renderTargets'].map((n) => extractFn(PROFILE, n)).join('\n'), sb);
    sb.renderTargets();
    return { label: els.lengthVal.textContent, preselect: sb.usualLength(sb.currentProfile), set: sb.hasUsualLength(sb.currentProfile) };
  };
  assert.deepEqual(show(null), { label: 'Not set', preselect: 60, set: false }, 'unsaved: not shown as 60, sheet still opens on 60');
  assert.deepEqual(show(45), { label: '45 min', preselect: 45, set: true });
  assert.deepEqual(show(60), { label: '60 min', preselect: 60, set: true }, 'a saved 60 is shown as set');
  assert.deepEqual(show(50), { label: 'Not set', preselect: 60, set: false }, 'an invalid value counts as unset');
  // Train decides "set" with the same rule.
  assert.match(WORKOUT, /hasUsualLength = \[30, 45, 60, 90\]\.indexOf\(bootLen\) >= 0;/);
  assert.match(extractFn(PROFILE, 'hasUsualLength'), /\[30, 45, 60, 90\]\.indexOf\(v\) >= 0/);
});

test('onboarding asks for the length and the draft accepts only the four lengths', () => {
  const D = require('./onboarding-draft.js');
  for (const m of W.LENGTHS) assert.ok(D.isValidField('workout_minutes', m), String(m));
  for (const bad of [0, 20, 50, 120, '60']) assert.ok(!D.isValidField('workout_minutes', bad), String(bad));
  const ONB = read('onboarding.html');
  assert.match(ONB, /id="ob-length"/);
  assert.match(ONB, /workout_minutes:\s+workoutMinutes/);
});

test('the applied B-session migration carries exactly the fixture\'s Push/Pull/Legs B', () => {
  const sql = read('supabase/migrations/20261129053249_phase_439g_muscle_gain_distinct_b_sessions.sql');
  for (const k of ['push_b', 'pull_b', 'legs_b']) {
    const row = sql.split('\n').find((l) => l.trim().startsWith("('" + k + "'"));
    assert.ok(row, k + ' row present');
    const exJson = JSON.parse(row.split("', '")[2].split("'::jsonb")[0]);
    assert.deepStrictEqual(exJson.map((e) => e.exercise_id), ids(SESSIONS[k]), k + ' exercises match the fixture');
    assert.deepStrictEqual(exJson.map((e) => [e.sets, e.reps_low, e.reps_high, e.rest_sec]),
      SESSIONS[k].map((e) => [e.sets, e.reps_low, e.reps_high, e.rest_sec]));
  }
});

/* ── 90-Day Fat Loss Blueprint (PROPOSED plans, 2026-11-29) ─────────────── */

const FLB = require('./benchmarks/fat-loss-blueprint-duration-fixtures.js');

for (const key of Object.keys(FLB.SESSIONS)) {
  test(`fat_loss_blueprint ${key}: every length keeps essentials and identity, and fits`, () => {
    for (const len of W.LENGTHS) {
      const r = W.build(FLB.SESSIONS[key], FLB.PLANS[key], len);
      for (const id of FLB.PLANS[key].essential) {
        const kept = r.exercises.find((e) => e.exercise_id === id);
        assert.ok(kept && kept.sets >= (FLB.PLANS[key].minSets[id] || 3), key + ' essential ' + id + ' @' + len);
      }
      for (const e of r.exercises) {
        const orig = FLB.SESSIONS[key].find((o) => o.exercise_id === e.exercise_id);
        if (orig) for (const f of ['reps_low', 'reps_high', 'rest_sec', 'notes']) assert.strictEqual(e[f], orig[f]);
      }
      assert.ok(r.fits, `${key} @${len}: ${r.estimateMin}`);
      assert.ok(r.onTarget, `${key} @${len} lands near target: ${r.estimateMin}`);
    }
  });
}

test('fat_loss_blueprint: conditioning comes first when a session grows, never below 60', () => {
  for (const key of Object.keys(FLB.SESSIONS)) {
    for (const len of [30, 45]) {
      assert.ok(!W.build(FLB.SESSIONS[key], FLB.PLANS[key], len).exercises.some((e) => e.exercise_id === FLB.ID.walk));
    }
    for (const len of [60, 90]) {
      const r = W.build(FLB.SESSIONS[key], FLB.PLANS[key], len);
      const walk = r.exercises.find((e) => e.exercise_id === FLB.ID.walk);
      assert.ok(walk, key + ' adds the walk at ' + len);
      assert.ok(walk.reps_high >= 480 && walk.reps_high <= 1500, 'walk 8–25 min');
      assert.strictEqual(r.changes[0].name, 'Incline Treadmill Walk', 'the walk is the first addition');
    }
  }
});

for (const days of DAYS) {
  test(`fat_loss_blueprint ${days} days: every length fits and keeps one core exercise`, () => {
    const keys = getScheduleForDays('fat_loss_blueprint', days);
    for (const len of W.LENGTHS) {
      const week = W.evaluateWeek(keys.map((k) => ({ key: k, exercises: FLB.SESSIONS[k], plan: FLB.PLANS[k] })), len);
      assert.ok(week.gaps.every((g) => g.type !== 'essentials_do_not_fit'));
      assert.ok(week.sessions.some((s) => s.exercises.some((e) => FLB.CORE.includes(e.exercise_id))), days + 'd @' + len);
    }
  });
}

test('fat_loss_blueprint: proposed Push/Pull/Legs B differ from A', () => {
  for (const k of ['push', 'pull', 'legs']) {
    const shared = ids(FLB.SESSIONS[k + '_b']).filter((id) => ids(FLB.SESSIONS[k + '_a']).includes(id));
    assert.ok(shared.length <= 2, k);
  }
});

/* ── optional walk, shown apart (owner clarification 2026-11-29) ─────────── */

test('the walk is optional and estimated apart from the lifting', () => {
  for (const len of [60, 90]) {
    const r = W.build(FLB.SESSIONS.upper_a, FLB.PLANS.upper_a, len);
    const walk = r.exercises.find((e) => e.exercise_id === FLB.ID.walk);
    assert.strictEqual(walk.optional, true);
    assert.ok(r.optionalMin >= 8 && r.optionalMin <= 25, 'walk ' + r.optionalMin);
    assert.ok(Math.abs(r.liftingMin + r.optionalMin - r.estimateMin) <= 1, 'parts add up');
    assert.ok(r.exercises.filter((e) => e.optional).length === 1, 'only the walk is optional');
  }
  const r30 = W.build(FLB.SESSIONS.upper_a, FLB.PLANS.upper_a, 30);
  assert.strictEqual(r30.optionalMin, 0);
  assert.strictEqual(r30.liftingMin, r30.estimateMin);
});

test('saved default 60 and today-choose-60 build the same session', () => {
  const viaDefault = W.build(FLB.SESSIONS.lower_a, FLB.PLANS.lower_a, W.lengthForSession(60, null));
  const viaToday = W.build(FLB.SESSIONS.lower_a, FLB.PLANS.lower_a, W.lengthForSession(45, 60));
  assert.deepStrictEqual(viaDefault, viaToday);
  const viaNone = W.build(FLB.SESSIONS.lower_a, FLB.PLANS.lower_a, W.lengthForSession(null, null));
  assert.deepStrictEqual(viaNone, viaDefault, 'no saved length behaves as 60');
});

test('Train shows the lifting and optional walk apart, and finishing clears the per-workout length', () => {
  const { html, sum, r } = previewFor({ sess: FLB.SESSIONS.lower_a, plan: FLB.PLANS.lower_a, chosen: 60 });
  assert.ok(r.optionalMin > 0 && sum.optional.minutes === r.optionalMin);
  assert.strictEqual(sum.exercises, r.exercises.length - 1, 'the walk is not counted as an exercise');
  assert.match(html, /Includes an optional \d+ min easy walk at the end\. Skip it any time\./);
  assert.match(extractFn(WORKOUT, 'finishWorkout'), /localStorage\.removeItem\('wkt_len_' \+ currentWorkout\.id\)/);
});

test('fat_loss_blueprint: the 2- and 3-day weeks keep a hinge at every length', () => {
  const HINGE = [FLB.ID.rdl, FLB.ID.hipThrust];
  for (const days of [2, 3]) {
    for (const len of W.LENGTHS) {
      const keys = getScheduleForDays('fat_loss_blueprint', days);
      const week = W.evaluateWeek(keys.map((k) => ({ key: k, exercises: FLB.SESSIONS[k], plan: FLB.PLANS[k] })), len);
      assert.ok(week.sessions.some((s) => s.exercises.some((e) => HINGE.includes(e.exercise_id))), days + 'd @' + len);
    }
  }
});

/* ── Blueprint revision (owner review 2026-11-29) ──────────────────────── */

test('plan options: fromLength, overToleranceSec and fillToTarget', () => {
  const lift = [{ name: 'Bench Press', exercise_id: ID.bench, sets: 3, reps_low: 6, reps_high: 10, rest_sec: 90 }];
  const extra = { name: 'Lat Pulldown', exercise_id: ID.pulldown, sets: 3, reps_low: 8, reps_high: 12, rest_sec: 90 };
  assert.strictEqual(W.build(lift, { add: [{ exercise: extra, fromLength: 60 }] }, 30).exercises.length, 1, 'fromLength skips below');
  assert.strictEqual(W.build(lift, { add: [{ exercise: extra, fromLength: 60 }] }, 60).exercises.length, 2);
  const long = [{ name: 'Squat', exercise_id: ID.squat, sets: 5, reps_low: 5, reps_high: 8, rest_sec: 240 }, extra];
  const loose = W.build(long, { trim: [{ cut: ID.pulldown }] }, 30);
  const tight = W.build(long, { trim: [{ cut: ID.pulldown }], overToleranceSec: 0 }, 30);
  assert.ok(tight.estimateSec <= 30 * 60 || !tight.fits);
  assert.ok(loose.estimateSec >= tight.estimateSec);
  const steps = [1, 2, 3, 4].map((n) => ({ sets: ID.bench, to: 3 + n }));
  const banded = W.build(lift, { add: steps }, 30);
  const filled = W.build(lift, { add: steps, fillToTarget: true }, 30);
  assert.ok(filled.estimateSec >= banded.estimateSec);
});

test('fat_loss_blueprint: no session ever runs longer than the chosen length; 90 lands at 88+', () => {
  for (const key of Object.keys(FLB.SESSIONS)) {
    for (const len of W.LENGTHS) {
      const r = W.build(FLB.SESSIONS[key], FLB.PLANS[key], len);
      assert.ok(r.estimateSec <= len * 60, `${key} @${len}: ${r.estimateSec}s`);
    }
    assert.ok(W.build(FLB.SESSIONS[key], FLB.PLANS[key], 90).estimateMin >= 88, key + ' at 90');
  }
});

test('fat_loss_blueprint Full Body B: shoulder press replaces incline at 30; both from 45', () => {
  const at = (len) => ids(W.build(FLB.SESSIONS.full_b, FLB.PLANS.full_b, len).exercises);
  const s30 = at(30);
  assert.ok(s30.includes(FLB.ID.dbShoulder) && !s30.includes(FLB.ID.inclineDb));
  for (const id of [FLB.ID.split, FLB.ID.pulldown, FLB.ID.deadBug]) assert.ok(s30.includes(id), 'kept at 30: ' + id);
  for (const len of [45, 60, 90]) {
    assert.ok(at(len).includes(FLB.ID.dbShoulder) && at(len).includes(FLB.ID.inclineDb), 'both presses @' + len);
  }
  assert.ok(!ids(FLB.SESSIONS.full_b).includes(FLB.ID.pushdown), 'Tricep Pushdown replaced');
});

const MAJOR = ['squat', 'hinge', 'lunge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'core'];
for (const days of DAYS) {
  test(`fat_loss_blueprint ${days} days: every major pattern at every length`, () => {
    const keys = getScheduleForDays('fat_loss_blueprint', days);
    for (const len of W.LENGTHS) {
      const got = new Set();
      keys.forEach((k) => W.build(FLB.SESSIONS[k], FLB.PLANS[k], len).exercises.forEach((e) => got.add(FLB.PATTERN[e.exercise_id])));
      const missing = MAJOR.filter((p) => !got.has(p));
      assert.deepStrictEqual(missing, [], `${days}d @${len}`);
    }
  });
  test(`fat_loss_blueprint ${days} days: core survives every mix of session lengths`, () => {
    const keys = getScheduleForDays('fat_loss_blueprint', days);
    const combos = Math.pow(4, keys.length);
    for (let c = 0; c < combos; c++) {
      let n = c;
      const core = keys.some((k) => {
        const len = W.LENGTHS[n % 4]; n = Math.floor(n / 4);
        return W.build(FLB.SESSIONS[k], FLB.PLANS[k], len).exercises.some((e) => FLB.CORE.includes(e.exercise_id));
      });
      assert.ok(core, `${days}d mix #${c}`);
    }
  });
}

/* ── the optional walk finishes the workout (owner review 2026-11-29) ───── */

test('regression: Full Body B at 90 lists Seated Cable Row and Bicep Curl before the walk', () => {
  const r = W.build(FLB.SESSIONS.full_b, FLB.PLANS.full_b, 90);
  const names = r.exercises.map((e) => e.name);
  const walk = names.indexOf('Incline Treadmill Walk');
  assert.strictEqual(walk, names.length - 1, 'walk is last: ' + names.join(', '));
  assert.ok(names.indexOf('Seated Cable Row') > -1 && names.indexOf('Seated Cable Row') < walk);
  assert.ok(names.indexOf('Bicep Curl') > -1 && names.indexOf('Bicep Curl') < walk);
  assert.strictEqual(r.optionalMin, 25, 'time for the full walk was still reserved');
});

test('every session that includes the walk ends with it, in both Programs', () => {
  for (const [F, keys] of [[FLB, Object.keys(FLB.SESSIONS)], [{ SESSIONS, PLANS }, KEYS]]) {
    for (const key of keys) {
      for (const len of W.LENGTHS) {
        const ex = W.build(F.SESSIONS[key], F.PLANS[key], len).exercises;
        const i = ex.findIndex((e) => e.optional === true);
        if (i > -1) assert.strictEqual(i, ex.length - 1, `${key} @${len}`);
      }
    }
  }
});

test('the started workout keeps the built order, so the walk is inserted last', () => {
  assert.match(extractFn(WORKOUT, 'startProgramSession'), /exList = built\.exercises;[\s\S]*for \(var i = 0; i < exList\.length; i\+\+\)[\s\S]*saveStartExercise\(workout\.id, exList\[i\], i,/);
  assert.match(extractFn(WORKOUT, 'saveStartExercise'), /order_index: i,/, 'exercises are inserted in list order');
});

test('finishing with the final walk unlogged completes the workout and advances the Program', async () => {
  const calls = { advanced: null, update: null, href: null };
  const store = { wkt_start_w1: String(Date.now() - 50 * 60000), wkt_len_w1: '60' };
  const chain = {
    update(v) { calls.update = v; return chain; }, eq() { return chain; },
    select() { return Promise.resolve({ data: [{ id: 'w1' }], error: null }); },
  };
  const sb = {
    supabaseClient: { from: () => chain },
    currentWorkout: { id: 'w1', program_slug: 'fat_loss_blueprint', session_key: 'full_b', mode: 'progression' },
    exercises: [
      { name: 'Split Squat', sets: [{ completed: true }, { completed: true }, { completed: true }] },
      { name: 'Incline Treadmill Walk', optional: true, sets: [{ completed: false }] },
    ],
    localStorage: { getItem: (k) => (k in store ? store[k] : null), removeItem: (k) => { delete store[k]; } },
    timerInterval: null, stopRest() {}, async detectAndRecordPRs() {}, closeFinishModal() {}, showToast() {},
    async advanceProgramSession(slug, key) { calls.advanced = slug + '/' + key; },
    MMDirty: { suspend() {} }, clearInterval() {},
    window: { location: { set href(v) { calls.href = v; } } },
    Date, parseInt, Math,
  };
  vm.createContext(sb);
  vm.runInContext(['beginAction', 'endAction', 'finishWorkout'].map((n) => extractFn(WORKOUT, n)).join('\n') +
    '\nvar _inFlight = {};', sb);
  await sb.finishWorkout();
  assert.strictEqual(calls.update.completed, true, 'saved as completed');
  assert.strictEqual(calls.advanced, 'fat_loss_blueprint/full_b', 'the Program moves on');
  assert.match(calls.href, /workout-complete\.html\?workout_id=w1/);
  assert.ok(!('wkt_len_w1' in store), 'the per-workout length is cleared');
});

test('the applied Blueprint migration carries exactly the fixture\'s content and plans', () => {
  const sql = read('supabase/migrations/20261129061351_phase_439g_fat_loss_blueprint_length.sql');
  const rows = sql.split('\n').filter((l) => /^    \('[a-z_]+', '\[/.test(l));
  assert.strictEqual(rows.length, Object.keys(FLB.SESSIONS).length);
  let contentRows = 0;
  for (const row of rows) {
    const key = row.match(/^    \('([a-z_]+)'/)[1];
    // Segments: before-ids, [new content], plan — then the row's closing tail.
    const segs = row.split("'::jsonb").slice(0, -1).map((x) => x.slice(x.lastIndexOf(", '") + 3));
    const plan = JSON.parse(segs[segs.length - 1]);
    assert.deepStrictEqual(plan, JSON.parse(JSON.stringify(FLB.PLANS[key])), key + ' plan');
    if (segs.length === 3) {
      const ex = JSON.parse(segs[1]);
      assert.deepStrictEqual(ex.map((e) => [e.exercise_id, e.sets, e.reps_low, e.reps_high, e.rest_sec]),
        FLB.SESSIONS[key].map((e) => [e.exercise_id, e.sets, e.reps_low, e.reps_high, e.rest_sec]), key + ' content');
      contentRows++;
    }
  }
  assert.strictEqual(contentRows, 4, 'Full Body B, Push B, Pull B and Legs B change content');
});

/* ── Glute Builder (PROPOSED content, plans and 2/3-day schedules, 2026-11-29) ── */

const GB = require('./benchmarks/glute-builder-duration-fixtures.js');
const GB_KEYS = ['glute_a', 'glute_b', 'glute_c', 'upper_a', 'upper_b', 'upper_push_a', 'upper_pull_a', 'glute_pump', 'full_body_glute'];

for (const key of GB_KEYS) {
  test(`glute_builder ${key}: every length keeps essentials, never runs over, lands near target`, () => {
    for (const len of W.LENGTHS) {
      const r = W.build(GB.SESSIONS[key], GB.PLANS[key], len);
      for (const id of GB.PLANS[key].essential) {
        const kept = r.exercises.find((e) => e.exercise_id === id);
        assert.ok(kept && kept.sets >= (GB.PLANS[key].minSets[id] || 3), `${key} essential @${len}`);
      }
      assert.ok(r.estimateSec <= len * 60, `${key} @${len}: ${r.estimateMin}`);
      // 30–60 land near the target; a 90 may land honestly short (e.g. the light
      // Glute Pump) rather than piling on more glute work.
      if (len < 90) assert.ok(r.onTarget, `${key} @${len} near target: ${r.estimateMin}`);
      const walk = r.exercises.findIndex((e) => e.optional === true);
      if (len < 90) assert.strictEqual(walk, -1, 'no walk below 90');
      else if (walk > -1) assert.strictEqual(walk, r.exercises.length - 1, 'walk last');
    }
  });
}

test('glute_builder: the proposed sessions are distinct from the copies they replace', () => {
  for (const k of Object.keys(GB.PROPOSED)) {
    const shared = ids(GB.PROPOSED[k]).filter((id) => ids(GB.LIVE[k]).includes(id));
    // Upper Push / Pull keep the push or pull half of today's full-upper copy.
    if (k === 'glute_b' || k === 'glute_lower_b') {
      // A one-slot edit: Hip Thrust replaces Cable Pull-Through; everything else stays.
      assert.strictEqual(ids(GB.LIVE[k]).filter((id) => !ids(GB.PROPOSED[k]).includes(id)).length, 1);
      continue;
    }
    const limit = (k === 'upper_push_a' || k === 'upper_pull_a') ? 4 : 2;
    assert.ok(shared.length <= limit, `${k} shares ${shared.length} with today's copy`);
    assert.notDeepStrictEqual(ids(GB.PROPOSED[k]), ids(GB.LIVE[k]));
  }
  assert.notDeepStrictEqual(ids(GB.PROPOSED.upper_push_a), ids(GB.PROPOSED.upper_pull_a));
});

const GB_MAJOR = ['squat', 'hinge', 'lunge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'core'];
for (const days of DAYS) {
  test(`glute_builder ${days} days: patterns at every length, core in every mix`, () => {
    const keys = GB.SCHEDULE[days];
    for (const len of W.LENGTHS) {
      const got = new Set();
      keys.forEach((k) => W.build(GB.SESSIONS[k], GB.PLANS[k], len).exercises.forEach((e) => got.add(GB.PATTERN[e.exercise_id])));
      const missing = GB_MAJOR.filter((p) => !got.has(p));
      // Owner decision 2026-11-29: at 30 the 2- and 3-day weeks keep a press and a ROW
      // (incline press + seated cable row); the overhead press and pulldown return from 45.
      const allowed = (days <= 3 && len === 30) ? ['vertical_push', 'vertical_pull'] : [];
      assert.deepStrictEqual(missing, allowed, `${days}d @${len}`);
    }
    const combos = Math.pow(4, keys.length);
    for (let c = 0; c < combos; c++) {
      let n = c;
      const lens = keys.map(() => { const l = W.LENGTHS[n % 4]; n = Math.floor(n / 4); return l; });
      const core = keys.some((k, i) => W.build(GB.SESSIONS[k], GB.PLANS[k], lens[i]).exercises.some((e) => GB.CORE.includes(e.exercise_id)));
      assert.ok(core, `${days}d ${lens.join('/')}`);
    }
  });
}

test('glute_builder: schedules.js matches the approved 2–6 day schedules; Glute C is no longer scheduled', () => {
  for (const d of [2, 3, 4, 5, 6]) assert.deepStrictEqual(GB.SCHEDULE[d], Array.from(getScheduleForDays('glute_builder', d)));
  for (const d of [2, 3, 4, 5, 6]) assert.ok(!Array.from(getScheduleForDays('glute_builder', d)).includes('glute_c'));
});

/* ── Glute Builder revision (owner review 2026-11-29) ─────────────────────── */

test('glute_builder Full Body Glute at 30: goblet squat, single-leg hip thrust, incline press and a row', () => {
  const at = (len) => ids(W.build(GB.SESSIONS.full_body_glute, GB.PLANS.full_body_glute, len).exercises);
  const s30 = at(30);
  for (const id of [GB.ID.goblet, GB.ID.slHipThrust, GB.ID.inclineDb, GB.ID.cableRow]) assert.ok(s30.includes(id), 'kept at 30: ' + id);
  assert.ok(!s30.includes(GB.ID.pulldown));
  assert.ok(at(45).includes(GB.ID.pulldown), 'the pulldown is the first upper lift back');
  for (const len of [45, 60, 90]) assert.ok(at(len).includes(GB.ID.pulldown) && at(len).includes(GB.ID.cableRow), 'both pulls @' + len);
});

test('glute_builder 2- and 3-day weeks keep a press and a row in every mix of lengths', () => {
  for (const days of [2, 3]) {
    const keys = GB.SCHEDULE[days];
    for (let c = 0; c < Math.pow(4, keys.length); c++) {
      let n = c; const got = new Set();
      keys.forEach((k) => { const len = W.LENGTHS[n % 4]; n = Math.floor(n / 4);
        W.build(GB.SESSIONS[k], GB.PLANS[k], len).exercises.forEach((e) => got.add(GB.PATTERN[e.exercise_id])); });
      assert.ok(got.has('horizontal_push') && got.has('horizontal_pull'), `${days}d mix #${c}`);
    }
  }
});

test('glute_builder Glute B: Hip Thrust replaces Cable Pull-Through; at 30 it keeps 2+ sets with RDL lead and leg press', () => {
  assert.ok(!ids(GB.SESSIONS.glute_b).includes(GB.ID.pullThrough));
  assert.strictEqual(GB.SESSIONS.glute_b[3].exercise_id, GB.ID.hipThrust, 'same slot');
  const r = W.build(GB.SESSIONS.glute_b, GB.PLANS.glute_b, 30);
  assert.strictEqual(r.exercises[0].exercise_id, GB.ID.rdl, 'RDL leads');
  const ht = r.exercises.find((e) => e.exercise_id === GB.ID.hipThrust);
  assert.ok(ht && ht.sets >= 2);
  assert.ok(r.exercises.some((e) => e.exercise_id === GB.ID.legPress));
  for (const e of r.exercises) {
    const orig = GB.SESSIONS.glute_b.find((o) => o.exercise_id === e.exercise_id);
    assert.strictEqual(e.rest_sec, orig.rest_sec, 'rest kept: ' + e.name);
  }
});

test('glute_builder 90-minute adds: no stacked pulls on Upper Pull, Glute Pump stays light and high-rep', () => {
  const PULLS = ['horizontal_pull', 'vertical_pull'];
  const addedPulls = GB.PLANS.upper_pull_a.add.filter((s) => s.exercise && PULLS.includes(GB.PATTERN[s.exercise.exercise_id]));
  assert.strictEqual(addedPulls.length, 0, 'Upper Pull adds no extra row or pulldown exercises');
  for (const step of GB.PLANS.glute_pump.add) {
    if (!step.exercise || step.exercise.optional || step.exercise.tracking === 'time') continue;
    assert.ok(step.exercise.reps_low >= 10 && step.exercise.rest_sec <= 60, 'light add: ' + step.exercise.name);
  }
  const bridges = [GB.ID.gluteBridge, 'da2d9535-6e82-4790-84c9-8e1a0d549718'];
  const r = W.build(GB.SESSIONS.glute_pump, GB.PLANS.glute_pump, 90);
  assert.strictEqual(r.exercises.filter((e) => bridges.includes(e.exercise_id)).length, 0, 'no bridge burnout (owner decision 2026-11-30)');
  for (const e of r.exercises) if (!e.optional) assert.ok(e.rest_sec <= 75, 'pump rest stays short: ' + e.name);
});

test('glute_builder: the walk only appears at 90, only for 8–15 minutes, and is last', () => {
  for (const key of GB_KEYS) {
    for (const len of W.LENGTHS) {
      const r = W.build(GB.SESSIONS[key], GB.PLANS[key], len);
      const w = r.exercises.find((e) => e.optional);
      if (len < 90) { assert.ok(!w, key + ' @' + len); continue; }
      if (w) {
        assert.ok(r.optionalMin >= 8 && r.optionalMin <= 15, `${key}: ${r.optionalMin}`);
        assert.strictEqual(r.exercises[r.exercises.length - 1], w);
      }
    }
  }
});

test('glute_builder: plans exist only for scheduled keys; legacy keys keep their stored workouts', () => {
  const scheduled = new Set([].concat(...Object.values(GB.SCHEDULE)));
  for (const k of Object.keys(GB.PLANS)) if (k !== 'glute_c') assert.ok(scheduled.has(k), k);
  for (const k of ['session_a', 'session_b', 'session_c', 'upper']) {
    assert.ok(!(k in GB.PLANS), k + ' has no plan');
    assert.ok(!(k in GB.PROPOSED), k + ' content unchanged');
  }
});

test('glute_builder: the Train preview and the started workout build the same order and time', () => {
  const { sb } = trainSandbox();
  for (const key of GB_KEYS) {
    for (const len of W.LENGTHS) {
      const sess = { exercises: GB.SESSIONS[key], lengthPlan: GB.PLANS[key] };
      const preview = sb.lengthAdjustedSession(sess, len);   // what the preview renders
      const direct = W.build(GB.SESSIONS[key], GB.PLANS[key], len);
      assert.deepStrictEqual(preview.exercises.map((e) => e.exercise_id), direct.exercises.map((e) => e.exercise_id), `${key} @${len}`);
      assert.strictEqual(preview.estimateMin, direct.estimateMin);
    }
  }
  // The sheet and startProgramSession both build with todaysSession, in order (order_index: i).
  assert.match(extractFn(WORKOUT, 'startProgramSession'), /todaysSession\(sessData, lengthMin,/);
  assert.match(extractFn(WORKOUT, 'prepareSessionSetup'), /todaysSession\(sess, min, steps\)/);
});

/* ── Glute Builder volume review (owner review 2026-11-30) ────────────────── */

const directSets = (exs) => exs.filter((e) => GB.GLUTE_PRIMARY.includes(e.exercise_id)).reduce((a, e) => a + e.sets, 0);
const compoundSets = (exs) => exs.filter((e) => GB.GLUTE_COMPOUND.includes(e.exercise_id)).reduce((a, e) => a + e.sets, 0);
const weekly = (days, len, count) => GB.SCHEDULE[days].reduce((a, k) => a + count(W.build(GB.SESSIONS[k], GB.PLANS[k], len).exercises), 0);

test('glute_builder: longer lower sessions add no thrust, bridge, kickback, pull-through, abduction or hinge exercises', () => {
  const HINGE_OR_GLUTE = new Set(GB.GLUTE_PRIMARY.concat([GB.ID.rdl]));
  for (const key of ['glute_a', 'glute_b', 'glute_pump', 'full_body_glute']) {
    for (const step of GB.PLANS[key].add) {
      if (step.exercise) assert.ok(!HINGE_OR_GLUTE.has(step.exercise.exercise_id), `${key} adds ${step.exercise.name}`);
      // The only extra glute set allowed is one more Hip Thrust on Glute A (its main lift), last before the walk.
      if (step.sets != null && HINGE_OR_GLUTE.has(step.sets)) {
        assert.ok(key === 'glute_a' && step.sets === GB.ID.hipThrust && step.to === 5, `${key} adds sets to ${step.sets}`);
      }
    }
  }
  for (const len of [45, 60, 90]) {
    assert.strictEqual(directSets(W.build(GB.SESSIONS.glute_pump, GB.PLANS.glute_pump, len).exercises),
      directSets(GB.SESSIONS.glute_pump), 'Glute Pump never grows its glute work @' + len);
  }
});

test('glute_builder: weekly glute volume on the 5- and 6-day splits stays within the reviewed ceilings', () => {
  // Reviewed 2026-11-30: 6 days was 48 direct + 26 compound at 60 and 62 + 29 at 90.
  // Approved with the Glute Pump bridge removed: 6 days 29/31/32, 5 days 26/28/29.
  const CEIL = { 5: { 45: 26, 60: 28, 90: 29 }, 6: { 45: 29, 60: 31, 90: 32 } };
  for (const days of [5, 6]) {
    for (const len of [45, 60, 90]) {
      assert.ok(weekly(days, len, directSets) <= CEIL[days][len], `${days}d @${len}: ${weekly(days, len, directSets)} direct`);
      assert.ok(weekly(days, len, compoundSets) <= 24, `${days}d @${len}: ${weekly(days, len, compoundSets)} compound`);
    }
  }
});

test('glute_builder walk rule: optional, 90 only, always last, needs 8 minutes, capped at 15', () => {
  for (const key of GB_KEYS) {
    const plan = GB.PLANS[key];
    assert.strictEqual(plan.add[plan.add.length - 1].fromLength, 90, key + ': the walk is the last step, 90 only');
    const r = W.build(GB.SESSIONS[key], plan, 90);
    const walk = r.exercises.find((e) => e.optional);
    if (walk) {
      assert.ok(r.optionalMin >= 8 && r.optionalMin <= 15, `${key}: ${r.optionalMin}`);
    } else {
      assert.ok(90 * 60 - r.estimateSec < 480 + W.MODEL.changeoverSec, `${key}: had room for 8 min but no walk`);
    }
  }
});

test('glute_builder Glute Pump at 90: about 74 minutes, walk last and capped at 15; Train shows the estimate, no "shorter" note', () => {
  const r = W.build(GB.SESSIONS.glute_pump, GB.PLANS.glute_pump, 90);
  assert.strictEqual(r.estimateMin, 74);
  assert.strictEqual(r.optionalMin, 15);
  assert.strictEqual(r.exercises[r.exercises.length - 1].optional, true);
  assert.strictEqual(directSets(GB.SESSIONS.glute_pump), 12, '12 direct glute sets as written');
  const { html } = previewFor({ sess: GB.SESSIONS.glute_pump, plan: GB.PLANS.glute_pump, chosen: 90 });
  assert.match(html, /<strong>74<\/strong>/);
  // Owner decision 2026-12-01: the estimate already says it; no extra sentence.
  assert.doesNotMatch(html, /shorter than|lighter day/);
  assert.match(html, /optional 15 min easy walk/);
});

/* ── Pre-workout preview: the summary first, the list on request ─────────── */

function previewFor({ sess, plan, chosen }) {
  const r = trainSandbox().sb.lengthAdjustedSession({ exercises: sess, lengthPlan: plan }, chosen);
  const sum = SS.summarize(r);
  return { r, sum, html: SS.previewHtml(sum), list: SS.listHtml(r.exercises) };
}

test('preview: time, exercises and working sets are the built workout\'s own; the walk is counted apart', () => {
  for (const [S, P] of [[SESSIONS, PLANS], [GB.SESSIONS, GB.PLANS], [FLB.SESSIONS, FLB.PLANS]]) {
    for (const key of Object.keys(P)) for (const m of W.LENGTHS) {
      if (!Array.isArray(S[key])) continue;
      const { r, sum, html, list } = previewFor({ sess: S[key], plan: P[key], chosen: m });
      const main = r.exercises.filter((e) => !e.optional);
      assert.strictEqual(sum.minutes, r.estimateMin);
      assert.strictEqual(sum.exercises, main.length);
      assert.strictEqual(sum.sets, main.reduce((n, e) => n + e.sets, 0));
      assert.strictEqual(!!sum.optional, r.optionalMin > 0);
      for (const e of r.exercises) assert.ok(list.includes(e.name), e.name);
      // Owner decision 2026-12-01: nothing compared against the session as written, which the user never sees.
      assert.doesNotMatch(html + list, /shorter than|lighter day|Added|Skipped|Shortened|cut to \d/, key + ' @' + m);
    }
  }
});

test('the usual length is marked only when one was saved; without one the sheet offers to set it', () => {
  const options = W.LENGTHS.map((min) => ({ min, ok: true, reason: null }));
  assert.match(SS.lengthHtml(options, 45, 45), /aria-label="45 minutes, your usual length"/);
  assert.doesNotMatch(SS.lengthHtml(options, 60, null), /usual/i);
  assert.match(extractFn(WORKOUT, 'prepareSessionSetup'), /usualHref: hasUsualLength \? null : 'profile\.html\?edit=length'/);
});

/* ── Applied Glute Builder migration stays tied to the reviewed fixture ───── */
test('glute_builder applied migration 20261130153827 is exactly what the fixture generates', () => {
  const fs = require('fs');
  const SQL = require('./benchmarks/glute-builder-sql.js');
  assert.strictEqual(fs.readFileSync(SQL.FILES.applied, 'utf8'), SQL.APPLIED, 'regenerate: node benchmarks/glute-builder-sql.js');
  assert.doesNotMatch(SQL.APPLIED, /ROLLBACK-ONLY|NOT APPLIED/);
  assert.match(SQL.VALIDATE, /RAISE EXCEPTION 'ROLLBACK-ONLY VALIDATION/);
  for (const k of ['glute_c', 'session_a', 'session_b', 'session_c', 'upper']) {
    assert.doesNotMatch(SQL.APPLIED, new RegExp("\\('" + k + "', '\\["), k + ' gets no update row');
  }
  const rows = SQL.APPLIED.split('\n').filter((l) => /^    \('[a-z_]+', '\[/.test(l));
  assert.strictEqual(rows.length, 10);
});

// ── Detailed model (roadmap 4.3.9H phase 4): opt-in per plan ────────────────
test('detailed estimate: same as MODEL for an 8–12 bilateral set; counts reps, both sides and setup', () => {
  const W = require('./workout-duration.js');
  const base = { name: 'A', exercise_id: 'a', sets: 3, reps_low: 8, reps_high: 12, rest_sec: 90 };
  assert.strictEqual(W.estimate([base], 60, 'detailed'), W.estimate([base], 60), '8–12 reps → 45 s a set, like MODEL');
  const high = Object.assign({}, base, { reps_low: 15, reps_high: 20 });
  assert.ok(W.estimate([high], 60, 'detailed') > W.estimate([high], 60), 'higher reps take longer');
  assert.strictEqual(W.estimate([high], 60), W.estimate([base], 60), 'MODEL ignores reps (unchanged)');
  const uni = Object.assign({}, base, { per_side: true });
  const sec = (r) => W.estimate([r], 60, 'detailed') - W.MODEL.warmupSec[60];
  // 3 rounds × (45 s × 2 sides + 10 s switch) + 2 × 90 s rest + 75 s changeover
  assert.strictEqual(sec(uni), 3 * (45 * 2 + 10) + 2 * 90 + 75);
  assert.strictEqual(sec(Object.assign({}, base, { setup_sec: 30 })), sec(base) + 30);
  assert.strictEqual(W.estimate([uni], 60), W.estimate([base], 60), 'MODEL ignores per_side (unchanged)');
  const plank = { name: 'Side Plank', exercise_id: 'p', sets: 2, reps_low: 30, reps_high: 45, rest_sec: 60, tracking: 'time', per_side: true };
  assert.strictEqual(sec(plank), 2 * (45 * 2 + 10) + 60 + 75);
});

test('detailed estimate is opt-in: build without durationModel is byte-identical to before', () => {
  const W = require('./workout-duration.js');
  const rows = [{ name: 'Split Squat', exercise_id: 's', sets: 4, reps_low: 8, reps_high: 12, rest_sec: 90, per_side: true }];
  const plain = W.build(rows, { essential: ['s'] }, 30);
  const detailed = W.build(rows, { essential: ['s'], durationModel: 'detailed' }, 30);
  assert.strictEqual(plain.estimateSec, W.estimate(rows, 30));
  assert.ok(detailed.estimateSec > plain.estimateSec);
});

test('detailed estimate: a tempo exercise (sec_per_rep) is timed by its own rep length', () => {
  const W = require('./workout-duration.js');
  const neg = { name: 'Negative Chin-Up', exercise_id: 'n', sets: 3, reps_low: 3, reps_high: 6, rest_sec: 120 };
  const sec = (r) => W.estimate([r], 60, 'detailed') - W.MODEL.warmupSec[60];
  assert.strictEqual(sec(neg), Math.round(3 * (10 + 3.5 * 4.5) + 2 * 120 + 75));
  assert.strictEqual(sec(Object.assign({}, neg, { sec_per_rep: 10 })), 3 * (10 + 10 * 4.5) + 2 * 120 + 75);
  assert.strictEqual(W.estimate([Object.assign({}, neg, { sec_per_rep: 10 })], 60), W.estimate([neg], 60), 'MODEL ignores tempo');
});

/* ── Muscle Gain at 30 minutes (proposal, pending) ──────────────────────── */

test('Muscle Gain at 30: the proposal keeps three sets of every main lift, inside 30 minutes, and changes no other length', () => {
  const M = require('./benchmarks/muscle-gain-30.js');
  for (const key of M.KEYS) {
    const live = M.VERSIONS.live(key, 30), now = M.VERSIONS.proposed(key, 30);
    assert.ok(now.fits && now.estimateSec <= 1800, key);
    assert.ok(M.bothSides(now.exercises, 30) <= 1800, key + ' also fits with both sides counted');
    for (const id of PLANS[key].essential) {
      const before = live.exercises.find((e) => e.exercise_id === id), after = now.exercises.find((e) => e.exercise_id === id);
      assert.strictEqual(after.sets, before.sets, key + ' keeps ' + before.name);
    }
    for (const e of now.exercises) {
      const orig = SESSIONS[key].find((o) => o.exercise_id === e.exercise_id);
      for (const f of ['reps_low', 'reps_high', 'rest_sec']) assert.strictEqual(e[f], orig[f], key + ' ' + e.name);
      assert.ok(e.sets >= 2, key + ' ' + e.name);
    }
    for (const len of [45, 60, 90]) assert.deepStrictEqual(M.VERSIONS.proposed(key, len), M.VERSIONS.fallback(key, len), key + ' @' + len);
  }
  for (const days of DAYS) {
    const main = (v) => Object.keys(M.week(days, v).patterns).filter((p) => /squat|hinge|lunge|push|pull/.test(p)).sort();
    assert.deepStrictEqual(main('proposed'), main('live'), days + ' days keep every main movement');
  }
  for (const [f, text] of Object.entries(M.FILES)) assert.strictEqual(fs.readFileSync(f, 'utf8'), text, 'run: node benchmarks/muscle-gain-30.js');
});

test('a length-only entry never touches the plan or another length', () => {
  const plan = { essential: [], trim: [], atLength: { 30: { overToleranceSec: 0 } } }, copy = JSON.stringify(plan);
  const rows = [{ name: 'a', sets: 4, reps_low: 8, reps_high: 12, rest_sec: 90 }];
  assert.deepStrictEqual(W.build(rows, plan, 45), W.build(rows, { essential: [], trim: [] }, 45));
  W.build(rows, plan, 30);
  assert.strictEqual(JSON.stringify(plan), copy);
});

test('strict: the Fat Loss Blueprint is lifting only at 30 and 45, and Glute Builder walks only at 90', () => {
  const FLB = require('./benchmarks/fat-loss-blueprint-duration-fixtures.js'), GB = require('./benchmarks/glute-builder-duration-fixtures.js');
  const walks = (f, len) => Object.keys(f.PLANS).filter((k) => f.PLANS[k] && W.build(f.SESSIONS[k], f.PLANS[k], len, { strict: true }).optionalMin > 0);
  for (const len of [30, 45]) assert.deepStrictEqual(walks(FLB, len), []);
  assert.ok(walks(FLB, 60).length && walks(FLB, 90).length);
  for (const len of [30, 45, 60]) assert.deepStrictEqual(walks(GB, len), []);
  assert.ok(walks(GB, 90).length);
});
