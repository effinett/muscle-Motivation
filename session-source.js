/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — One Program session, read and built
 *
 * The one place that decides whether a person may open a Program session, reads its prescription and
 * builds the version for their length and step-ups. Train starts workouts with it (workout.html); Home and
 * the Program pages show the pre-workout sheet with it (session-open.js). Reads only: nothing here writes.
 *
 * Moved out of workout.html unchanged, so that a sheet opened on another page is built by the same code as
 * the workout it starts. Plain page functions, like workout-history.js. The page provides `supabaseClient`,
 * `currentUser` and `exerciseLibrary`. Load after program-catalog.js, entitlement-core.js, routine-core.js,
 * workout-duration.js and bodyweight-progression.js.
 * ────────────────────────────────────────────────────────────────────────── */

/* ── Program-session authorization (Phase 4.3.9B CP3d-1) ──────────────────
   Every program launch is URL-driven (?program=&session=&mode=), so all three
   parameters are UNTRUSTED input. Before CP3d-1 the launcher trusted them:
   loadProgramSession() correctly returned null for a Program the caller
   cannot read, but startProgramSession() fell through and inserted a
   `workouts` row anyway — attributing a blank workout to a Program the user
   has no access to. With mode=progression (also URL-supplied) finishWorkout()
   would then let advanceProgramSession() bootstrap a `user_programs`
   ENROLMENT for it. A draft Program was reachable this way.

   This gate is slug-GENERIC and re-derives authorization from the same
   boundaries every other surface uses. It never widens access — it only
   refuses to WRITE before access is proven, and every failure path denies.

   Note on the "belongs to this Program" check: loadProgramSession() queries
   program_routines filtered by BOTH session_key and programs.slug, so a
   single scoped read proves membership AND readability. A separate schedule
   -membership test is deliberately NOT used: the database still carries
   legacy session keys (`push`, `legs`, `session_a`, `upper`, …) that the
   current schedules no longer list, and denying an old bookmark that still
   resolves to a real Routine of an entitled Program would be a regression,
   not a security gain. */
var PROGRAM_ACCESS_MESSAGE = {
  invalid_input:   'That workout link is incomplete.',
  unknown_program: 'That program isn’t available.',
  no_access:       'You don’t have access to that program yet.',
  unavailable:     'That workout isn’t available yet.',
  lookup_failed:   'Couldn’t check your program access — please try again.',
};

function programAccessDenied(reason) {
  return { allowed: false, reason: reason, session: null };
}

async function authorizeProgramSession(programSlug, sessionKey) {
  if (typeof programSlug !== 'string' || typeof sessionKey !== 'string'
      || !programSlug || !sessionKey) {
    return programAccessDenied('invalid_input');
  }
  try {
    // 1. The catalog is published-only, so a draft or retired Program is
    //    simply absent. pcLoadCatalog() degrades to [] on failure, which is
    //    indistinguishable from an empty catalog — both must deny.
    var catalog = await pcLoadCatalog();
    if (!catalog || !catalog.length) return programAccessDenied('lookup_failed');

    var program = pcBySlug(catalog, programSlug);
    if (!program) return programAccessDenied('unknown_program');

    // 2. Entitlement via the shared resolver, never a page-local predicate.
    //    Purchases come from the ONE deduped fetch Train already uses, so
    //    the gate adds no extra request. That helper returns [] when the
    //    read fails, which the resolver turns into "no qualifying purchase"
    //    — a denial, so an unreadable purchases table still fails closed.
    if (!currentUser || !currentUser.id) return programAccessDenied('lookup_failed');
    var rows = await loadPurchaseRowsOnce();
    if (!Array.isArray(rows)) return programAccessDenied('lookup_failed');

    var access = resolveProgramAccess(program, rows);
    if (!access || !access.allowed) return programAccessDenied('no_access');

    // 3 + 4. Program-scoped Routine read. Proves the session key belongs to
    //        THIS Program and that the Routine is readable under RLS.
    var session = await loadProgramSession(programSlug, sessionKey);
    if (!session) return programAccessDenied('unavailable');

    return { allowed: true, reason: 'ok', session: session };
  } catch (e) {
    return programAccessDenied('lookup_failed');
  }
}

// ── Purchases, fetched once per page load ────────────────────────────
// Both the recommended card and the Programs pane need the user's purchase
// rows. One request serves both; before CP5 the recommended card fetched its
// own. Rows are UNFILTERED by status — entitlement-core is the only policy.
var trainPurchaseRows = null;
var trainPurchasesInflight = null;

async function loadPurchaseRowsOnce() {
  if (trainPurchaseRows) return trainPurchaseRows;
  if (trainPurchasesInflight) return trainPurchasesInflight;
  trainPurchasesInflight = (async function () {
    try {
      var res = await supabaseClient.from('purchases')
        .select('product, status').eq('user_id', currentUser.id);
      trainPurchaseRows = res.error ? [] : (res.data || []);
    } catch (e) {
      console.error('loadPurchaseRowsOnce:', e);
      trainPurchaseRows = [];
    } finally {
      trainPurchasesInflight = null;
    }
    return trainPurchaseRows;
  })();
  return trainPurchasesInflight;
}

// Bodyweight Exercise Progression v1 — this client's step-up choices for one
// Program, oldest first (the latest per exercise wins). Never throws.
async function loadProgressionSteps(programSlug) {
  if (!programSlug || !currentUser) return [];
  try {
    var res = await supabaseClient.from('user_exercise_progressions')
      .select('from_exercise_id,to_exercise_id,state,created_at')
      .eq('user_id', currentUser.id).eq('program_slug', programSlug)
      .order('created_at', { ascending: true });
    return (res && !res.error && res.data) ? res.data : [];
  } catch (e) { return []; }
}

/* ── Program session source (CP8b) ──────────────────────────────────────
   Program prescriptions now come from the canonical Routine reached through
   program_routines — program_workouts is frozen rollback data and is no
   longer read at runtime.

   One protected query, not a waterfall: the relationship, its Program and
   the Routine prescription arrive together. Both RLS policies apply, so an
   unentitled caller simply gets no row and never sees a prescription. There
   is deliberately NO fallback to program_workouts — a silent fallback would
   restore dual authority and hide exactly the defects this convergence
   exists to remove. Rollback is a deployment action, not a runtime branch. */
async function loadProgramSession(programSlug, sessionKey) {
  if (!programSlug || !sessionKey) return null;
  try {
    var res = await supabaseClient
      .from('program_routines')
      .select((typeof ADAPTIVE_EQUIPMENT_GATE !== 'undefined' && ADAPTIVE_EQUIPMENT_GATE === true &&
        programSlug === 'muscle_gain' ? 'id, ' : '') + 'session_key, sort_order, length_plan, programs!inner(slug), workout_templates!inner(id, name, exercises)')
      .eq('session_key', sessionKey)
      .eq('programs.slug', programSlug)
      .maybeSingle();
    if (res.error || !res.data || !res.data.workout_templates) return null;
    var routine = res.data.workout_templates;
    return {
      programRoutineId: res.data.id,
      routineId: routine.id,
      session_name: routine.name,
      // Normalized through the ONE shared contract — no Program-specific
      // prescription shape exists any more.
      exercises: rtNormalizeExercises(routine.exercises || []),
      // Phase 4.3.9G: per-session essentials and trim/add order. NULL means
      // the session is shown at its stored length.
      lengthPlan: res.data.length_plan || null,
    };
  } catch (e) {
    console.error('loadProgramSession:', e);
    return null;
  }
}

function catalogRowForExercise(ex) {
  if (!ex || ex.exercise_id == null) return null;      // custom / legacy / none
  var lib = (typeof exerciseLibrary !== 'undefined' && exerciseLibrary) ? exerciseLibrary : [];
  for (var i = 0; i < lib.length; i++) {
    if (lib[i] && lib[i].id === ex.exercise_id) return lib[i];
  }
  return null;                                          // not in the catalog
}

/* ── Workout length (Phase 4.3.9G) ───────────────────────────────────────
   The usual length comes from profiles.workout_minutes (NULL → 60). The
   pre-workout sheet can choose another one for ONE session: it is remembered
   per workout (wkt_len_<id>) so a resumed workout rebuilds the same version,
   and never written to the profile. The session is built by
   workout-duration.js from the Routine's own prescription and its stored
   length_plan; exercise identity, rep ranges and rest never change, so
   history and progression are untouched. */
var usualWorkoutMinutes = 60;
var hasUsualLength = false;     // false until the person has saved one

function wlWithTracking(list) {
  return (list || []).map(function (e) {
    return WorkoutDuration.withCatalog(e, catalogRowForExercise(e));
  });
}

// { exercises, estimateMin, changes, fits, planned } or null without the module.
function lengthAdjustedSession(sess, minutes) {
  if (!sess || typeof WorkoutDuration === 'undefined') return null;
  var list = wlWithTracking(sess.exercises);
  if (!sess.lengthPlan) {
    var sec = WorkoutDuration.estimate(list, 60, 'detailed');
    return { exercises: sess.exercises, changes: [], fits: true, planned: false, estimateSec: sec, estimateMin: Math.round(sec / 60) };
  }
  // strict: never longer than the length the person chose.
  var r = WorkoutDuration.build(list, sess.lengthPlan, minutes, { strict: true,
    catalog: function (id) { return catalogRowForExercise({ exercise_id: id }); } });
  r.planned = true;
  return r;
}

// The gym or standard version of a Program session for this person today: their accepted bodyweight
// step-ups first, then the length, so a harder variation can never push it past the time they have.
// The pre-workout sheet and Start both build with this and nothing else.
function todaysSession(sess, minutes, steps) {
  var stepped = sess;
  if (typeof BodyweightProgression !== 'undefined') {
    stepped = Object.assign({}, sess, { exercises: BodyweightProgression.applySteps(sess.exercises, steps),
      lengthPlan: BodyweightProgression.applyStepsToPlan(sess.lengthPlan, steps) });
  }
  return lengthAdjustedSession(stepped, minutes) || { exercises: stepped.exercises || [], planned: false };
}

/* Everything the pre-workout sheet needs to show one Program session: the lengths, the words and the builder
 * behind the preview. The page adds what happens on Start and on close.
 *   opts.asked   a length asked for by the address
 *   opts.setup   a place asked for by the address
 *   opts.pilot   Home/Gym, from workout.html while its switch is on:
 *                { load(session), choose(inputs, setup, equipment, min), setups(inputs), label(id) } */
async function programSessionSettings(programSlug, sessionKey, mode, session, opts) {
  var o = opts || {}, home = o.pilot || null, sess, steps, pilot;
  async function load(next) {
    sess = next;
    var got = await Promise.all([loadProgressionSteps(programSlug), home ? home.load(sess) : null]);
    steps = got[0]; pilot = got[1];
  }
  await load(session);

  // The one builder behind the preview. Start builds with the same functions and compares the result.
  function resolve(min, setup, equipment) {
    var choice = pilot ? home.choose(pilot, setup, equipment, min) : null;
    if (choice && choice.status === 'blocked') {
      var empty = setup === 'home' && Array.isArray(equipment) && !equipment.length;
      return { status: 'blocked', setup: setup, message: empty ? 'Add the equipment you have today. This workout needs at least dumbbells.' : choice.message };
    }
    if (choice && choice.status === 'variant') {
      return { status: 'ready', name: choice.name, result: choice.result, setup: choice.setup,
        note: choice.fit === 'standard' ? home.standardNote : '' };
    }
    var built = todaysSession(sess, min, steps);
    if (!built.exercises.length) return { status: 'blocked', message: 'We couldn’t load this workout. Please try again.' };
    return { status: 'ready', name: sess.session_name, setup: choice ? choice.setup : null,
      result: Object.assign({}, built, { exercises: wlWithTracking(built.exercises) }) };
  }

  var program = pcBySlug(await pcLoadCatalog(), programSlug) || {};
  var name = program.name || (typeof programName === 'function' && programName(programSlug)) || 'Program';
  var setups = pilot ? home.setups(pilot) : [];
  var kit = setups.indexOf('home') >= 0 && typeof EquipmentChecklist !== 'undefined'
    ? { groups: EquipmentChecklist.groups(), selected: EquipmentChecklist.fromProfile(pilot.profile).items.slice() } : null;
  var free = typeof ExerciseFilters !== 'undefined' && ExerciseFilters.isEquipmentFreeProgram(programSlug);
  var row = function (e) { return catalogRowForExercise(e) || {}; };
  return {
    title: sess.session_name, program: name,
    lengths: (sess.lengthPlan || pilot) ? WorkoutDuration.LENGTHS : null,
    usual: hasUsualLength ? usualWorkoutMinutes : null,
    usualHref: hasUsualLength ? null : 'profile.html?edit=length',
    preferred: WorkoutDuration.lengthForSession(usualWorkoutMinutes, o.asked),
    setups: setups.map(function (id) { return { id: id, label: home.label(id) }; }),
    setup: o.setup == null ? null : o.setup,
    equipment: kit,
    placeNote: setups.length > 1 ? '' : free ? 'No equipment needed. Train anywhere.'
      : program.equipmentSummary === 'Full Gym' ? 'This Program is written for a full gym. It doesn’t have a home version yet.'
      : program.equipmentSummary === 'Home Setup' ? 'This Program is written for training at home.' : '',
    notes: mode === 'progression' ? [] : ['This is an extra workout, so your Program schedule stays where it is.'],
    primaryOf: function (e) { return row(e).primary_muscle; },
    gearOf: function (list) { return ExerciseRequirements.gearFor(list.map(function (e) { return { exercise_id: e.exercise_id, equipment: row(e).equipment }; })); },
    resolve: resolve,
    reload: load
  };
}

// The exercise catalog with every fact the previews, the picker and the shared resolver use. [] when unreadable.
async function readExerciseCatalog() {
  var res = await supabaseClient.from('exercises')
    .select('id, name, category, equipment, aliases, primary_muscle, secondary_muscles, movement_pattern, force_type, difficulty, is_bodyweight, is_unilateral, tracking_type, default_unit, is_assisted')
    .order('name');
  return res.data || [];
}

// The person's usual length, from their profile. Until they have saved one, sessions open on 60.
function useProfileLength(profile) {
  var saved = parseInt(profile && profile.workout_minutes, 10);
  hasUsualLength = WorkoutDuration.LENGTHS.indexOf(saved) >= 0;
  if (hasUsualLength) usualWorkoutMinutes = saved;
}
