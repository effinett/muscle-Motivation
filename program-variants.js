/* program-variants.js — adaptive goal Programs engine (roadmap 4.3.9H, phase 2).
 *
 * Owns the shared reasoning that lets one goal Program adapt to the person:
 *   • equipment as individual ownership (items, reference kit, test configurations)
 *   • per-exercise equipment requirements (reviewed table, fail closed)
 *   • restructuring a workout when the person can't do an exercise (options, fallbacks)
 *   • experience rules that never read equipment (beginner options, starting-volume ramp, effort)
 *   • the weekly evaluation that compares a variant with the gym baseline
 *     (hard checks, and review triggers that never add volume)
 *
 * STATUS: not loaded by any page. Nothing here reads or writes the database.
 * Design: docs/adaptive-programs-plan.md. Owner decisions D1–D7 (2026-12-03).
 *
 * Pure: no DOM, fetch, DB, env or clock. Runs in the browser as the global
 * `ProgramVariants` and in Node via module.exports. Every function returns new
 * objects and never mutates its inputs.
 */
(function (root) {
  'use strict';

  var VERSION = 1;

  function freezeDeep(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.keys(o).forEach(function (k) { freezeDeep(o[k]); });
    }
    return o;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ── Dependencies (shared modules; injected in the browser, required in Node) ──
  function filters() {
    if (root && root.ExerciseFilters) return root.ExerciseFilters;
    if (typeof require === 'function') return require('./exercise-filters.js');
    return null;
  }
  function duration() {
    if (root && root.WorkoutDuration) return root.WorkoutDuration;
    if (typeof require === 'function') return require('./workout-duration.js');
    return null;
  }
  function exerciseCore() {
    if (root && root.ExerciseIntelligence) return root.ExerciseIntelligence;
    if (typeof require === 'function') return require('./exercise-core.js');
    return null;
  }

  // ── Equipment: individual ownership (D1) ──────────────────────────────────
  // `door_anchor` is one anchor, fixed high or low on a door as the exercise
  // says. `sturdy_chair` is an exercise-specific household seat: only Band Leg
  // Extension lists it, so owning a chair never stands in for a bench anywhere
  // else (owner decision 2026-12-03). `loop_band` is a pull-up assistance band (a
  // closed loop strong enough to take bodyweight); ordinary resistance bands with
  // handles never stand in for it (owner review 2026-12-04). `ankle_strap` is a padded
  // ankle cuff that a band clips to (catalog release 3, trainer decisions 2026-12-10):
  // the standing band hip exercises need it, and a band with only an anchor does not
  // establish a safe ankle attachment.
  var ITEMS = ['dumbbells', 'adjustable_bench', 'flat_bench', 'resistance_bands', 'door_anchor',
    'pull_up_bar', 'sliders', 'step', 'kettlebell', 'cardio_machine', 'sturdy_chair', 'loop_band', 'ankle_strap'];
  var ITEM_SET = {};
  ITEMS.forEach(function (i) { ITEM_SET[i] = true; });
  // Owning one item means owning another (an adjustable bench lies flat).
  var IMPLIES = { adjustable_bench: ['flat_bench'] };
  var FULL_GYM = 'full_gym';

  // What the home workouts are written for. Only `required` is needed for the
  // home setup to apply at all.
  var REFERENCE_KIT = freezeDeep({
    required: ['dumbbells'],
    included: ['adjustable_bench', 'resistance_bands', 'door_anchor', 'sliders'],
    extras: ['pull_up_bar', 'step']
  });

  // Safe household alternatives (plan §3.3a): owning one counts as owning the
  // item. Listed only when safe for every exercise that requires the item; a
  // flat bench, door anchor, dumbbells, bands and a pull-up bar have none.
  var HOUSEHOLD_ALTERNATIVES = freezeDeep({
    sliders: ['A towel or paper plates on a smooth hard floor', 'Paper plates or furniture gliders on carpet'],
    step: ['The bottom stair', 'A sturdy low box'],
    sturdy_chair: ['A stable chair that does not slide (seat for Band Leg Extension only)']
  });

  var TEST_CONFIGURATIONS = freezeDeep([
    { id: 'A', label: 'Dumbbells only', items: ['dumbbells'] },
    { id: 'B', label: 'Dumbbells + adjustable bench', items: ['dumbbells', 'adjustable_bench'] },
    { id: 'C', label: 'Reference kit', items: ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'sliders'] },
    { id: 'D', label: 'Fully equipped home', items: ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'sliders', 'pull_up_bar', 'step'] }
  ]);

  // Normalize what a person owns. Unknown items are ignored (fail closed);
  // implied items are added. `full_gym` means every exercise is available.
  function normalizeInventory(input) {
    var list = Array.isArray(input) ? input : (input == null ? [] : [input]);
    if (list.indexOf(FULL_GYM) !== -1) return freezeDeep({ fullGym: true, items: ITEMS.slice() });
    var owned = {};
    list.forEach(function (i) {
      if (!ITEM_SET[i]) return;
      owned[i] = true;
      (IMPLIES[i] || []).forEach(function (j) { owned[j] = true; });
    });
    return freezeDeep({ fullGym: false, items: ITEMS.filter(function (i) { return owned[i]; }) });
  }
  function asInventory(inv) {
    return (inv && typeof inv === 'object' && !Array.isArray(inv) && Array.isArray(inv.items))
      ? inv : normalizeInventory(inv);
  }
  function owns(inv, item) { return inv.fullGym || inv.items.indexOf(item) !== -1; }

  // The home setup applies only when the person owns the required kit.
  function hasHomeMinimum(inventory) {
    var inv = asInventory(inventory);
    return REFERENCE_KIT.required.every(function (i) { return owns(inv, i); });
  }

  // ── Per-exercise requirements (R5), reviewed 2026-12-03 ──────────────────
  // exercise_id → any-of [ all-of [items] ]. Exercises on the reviewed
  // equipment-free allowlist (exercise-filters.js) need nothing and are not
  // repeated here. Anything else that is absent is unavailable outside a full
  // gym (fail closed): Inverted Row, Dips, Box Jump, Back Extension, Ab Wheel
  // Rollout and Pistol Squat stay out until reviewed.
  var DB = ['dumbbells'];
  var REQUIREMENTS = freezeDeep({
    // Dumbbells only
    '5f9b8812-feca-4bbd-92ab-2df3a752ef39': [DB], // Arnold Press
    'a3882f86-1868-4143-8a8b-494880366993': [DB], // Bicep Curl
    '1815fccc-48d2-41f2-966a-8e67f8ee9fd6': [DB], // Concentration Curl
    '6107df4c-5295-4268-9dc5-46e922ca9db9': [DB], // Dumbbell Romanian Deadlift
    'c06a8a91-151b-428d-9144-9e9730ca4652': [DB], // Dumbbell Row (hand braced on the knee)
    '3180d0e0-3cd1-4bed-b699-cf8cb9a4a2ac': [DB], // Dumbbell Shoulder Press
    '9beb1336-4ba4-49bd-936d-f64abc0c94d9': [DB], // Dumbbell Shrug
    '889e224a-c534-48b4-a5f8-55d8bada6af3': [DB], // Dumbbell Squat
    'ced48a22-86f4-445c-a0c7-1e490791dbb4': [DB], // Farmer Carry
    'd230aa81-cd32-42f5-9505-34855af61f04': [DB], // Front Raise
    '72f1d568-5da2-4351-8bac-9656c99f3557': [DB], // Goblet Squat
    'f19396bd-a73c-442e-a705-9439c6d5b575': [DB], // Hammer Curl
    'd327531a-34fa-4ffa-a019-5bd03db30c57': [DB], // Lateral Raise
    '1b4b6bf8-83df-4c8e-836a-48f1fea82d8d': [DB], // Overhead Tricep Extension
    'd215f1b8-3c36-45d9-9767-0517b5f29232': [DB], // Rear Delt Fly
    '38afdd22-387a-4b76-a895-e815ea24f28c': [DB], // Single-Leg Romanian Deadlift
    '62d76b3c-e7ee-4cfe-871d-f302d0b6bf72': [DB], // Triceps Kickback
    'ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88': [DB], // Walking Lunge
    // Dumbbells + a bench (or a step where either works)
    '1afc0077-569c-4120-aee3-18d821056a15': [['dumbbells', 'flat_bench']], // Dumbbell Press
    'd4b9f7e6-06f3-4caf-aaee-977061ee9258': [['dumbbells', 'flat_bench']], // Dumbbell Fly
    'd37f2707-82db-4e79-ae7f-e313bd805780': [['dumbbells', 'adjustable_bench']], // Incline Dumbbell Press
    '1b45741b-4326-4158-ac56-ede5744d3e54': [['dumbbells', 'adjustable_bench']], // Chest-Supported Dumbbell Row
    '820e77e6-ea59-4767-987f-618f6f7cfc01': [['dumbbells', 'adjustable_bench']], // Incline Dumbbell Curl
    '0b493aa0-a10c-4b39-97c1-38a9ba394fab': [['dumbbells', 'adjustable_bench']], // Spider Curl
    '19b2ab5c-b3ad-444c-8d44-a42b3700765a': [['dumbbells', 'flat_bench'], ['dumbbells', 'step']], // Bulgarian Split Squat
    'eb94f2b0-c6a9-443c-a597-e56006fa3127': [['dumbbells', 'step'], ['dumbbells', 'flat_bench']], // Dumbbell Step-Up
    // Bodyweight, but needs support (not on the equipment-free allowlist)
    'b3661213-09f8-45bf-83fa-72edebca5001': [['flat_bench']], // Bench Dip
    'eecf2677-57d4-4bc1-a0e9-bd3ffe59ab15': [['flat_bench'], ['step']], // Decline Push-Up (feet raised)
    'c6b852dd-8773-4417-9244-b51989a308b1': [['flat_bench'], ['step']], // Incline Push-Up (hands raised)
    '9daedcaa-e007-488f-8a4d-17957361b10e': [['pull_up_bar']], // Chin-Up
    '39e89b3b-bc0c-4cf3-b78f-dff5fcdc6481': [['pull_up_bar']], // Pull-Up
    '5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5': [['pull_up_bar']], // Hanging Knee Raise
    'd06aa93c-276f-4b9e-ad8f-3477c96f4f4e': [['pull_up_bar']], // Hanging Leg Raise
    // Bands
    '2c6c689e-c443-4a2f-afc7-05aae25ff549': [['resistance_bands', 'door_anchor']], // Band Row
    // Band Chest Press: anchored behind on a door, or the band wrapped behind the
    // upper back (no anchor), as the Program pages promise (reconciled 2026-12-06).
    '6d7b582c-02cd-4a69-9c4d-490c15a6abc2': [['resistance_bands', 'door_anchor'], ['resistance_bands']], // Band Chest Press
    '7033cf0a-6ce8-4008-a698-b6e10fc497f2': [['resistance_bands']], // Band Bicep Curl
    '4331a223-ad04-4b87-9f36-817ee2b8dea5': [['resistance_bands']], // Band Lateral Raise
    '66255be0-4c5d-4ea1-9b75-02029ab88d4b': [['resistance_bands']], // Band Pull-Apart
    '72f01eeb-6e45-4165-b575-154917a1aa8d': [['resistance_bands']], // Band Squat
    'eb428a86-18d8-42cc-b7bf-f2808897bf74': [['resistance_bands', 'door_anchor']], // Band Triceps Extension (high-anchored pushdown)
    '00ac1d4d-cb22-46ab-89ac-0fb1618110cc': [['resistance_bands']], // Standing Hip Abduction
    // Other
    '1d49b4cb-7006-4a4b-99ed-390d0f7c2072': [['kettlebell']], // Kettlebell Swing
    // 4.3.9H phase 3 catalog additions (pending migration phase_439h_home_catalog_additions).
    // The two bodyweight calf raises and Brisk Walk need nothing: they are on the
    // equipment-free allowlist, not here.
    '78e38f1f-b560-40e7-ac1d-770e56b2f96e': [DB], // Dumbbell Floor Press
    'b3f2adba-39c3-44f2-bf28-899aabc2308d': [['resistance_bands', 'door_anchor']], // Band Lat Pulldown (anchor high)
    'a3694127-7d5e-47e7-a3ed-2107972f94ee': [['dumbbells', 'flat_bench']], // Dumbbell Pullover
    '2b6979a0-e50b-47ae-92db-a4c0b81d5c1d': [['sliders']], // Slider Leg Curl (bodyweight resistance, not equipment-free)
    // Band Leg Extension: bands, the anchor fixed LOW, and a supported seat.
    '39138948-2515-4918-8135-27e4cbfedcf8': [['resistance_bands', 'door_anchor', 'flat_bench'],
                                             ['resistance_bands', 'door_anchor', 'sturdy_chair']],
    '74914ea0-30e3-4852-91a2-194763d810f2': [DB], // Standing Dumbbell Calf Raise
    '58a46efc-d166-47be-8b9e-2b26211e2e59': [DB], // Single-Leg Dumbbell Calf Raise
    // 4.3.9H catalog release 2 (migration 20261205231336, live since 2026-12-05).
    // Hamstring Walkout and Close-Grip Push-Up need nothing: equipment-free allowlist.
    'a654e83f-dc8a-43d9-a860-2faa0ba9872b': [DB], // Dumbbell Bent-Over Row
    '76be692e-a88b-45c2-aaae-7f3d8e27d3ca': [DB], // Floor Dumbbell Pullover
    '5a710af9-c11c-4ab3-91b9-7e12354d8260': [['dumbbells', 'flat_bench']], // Dumbbell Hip Thrust (upper back on a bench)
    '1cd73169-7ed1-4a13-b07d-b664f2b97201': [['pull_up_bar', 'loop_band']], // Band-Assisted Chin-Up (a loop band, not any band)
    '6debc9ed-70d0-4bc2-ae12-819d7c1a90de': [['pull_up_bar']], // Negative Chin-Up (also ability-gated: ABILITY_REQUIREMENTS)
    // 4.3.9H catalog release 3 (DRAFT, migration not applied). The four equipment-free additions (Bent-Knee
    // Calf Raise, Donkey Kick, Side-Lying Hip Abduction, Bodyweight Good Morning) need nothing: allowlist.
    'a7631ecc-4ea3-475a-99ec-30f03f58020a': [DB], // Suitcase Carry
    'b4b4da00-7f90-49fa-87b5-43fcd13540ec': [['resistance_bands', 'door_anchor', 'ankle_strap']], // Standing Band Hip Adduction (anchor LOW + ankle strap)
    '868bab2c-ac59-4a4b-a08d-d07c3e0d3c6a': [['step']], // Bodyweight Step-Up (a stable elevated surface; not equipment-free)
    '9e8aa6e2-0ce5-4fa8-9b05-ce76c6714ca8': [['resistance_bands', 'door_anchor']], // Band Face Pull (anchor HIGH)
    '75e29e34-abb8-4c5d-b1f0-f894a9777e0d': [['resistance_bands', 'door_anchor', 'ankle_strap']], // Band Glute Kickback (anchor LOW + ankle strap)
    'b907586a-bbb3-4c22-b767-24ba009adf41': [DB]  // Floor Dumbbell Fly (floor, no bench)
  });

  // Exercises that need a demonstrated ability, not just equipment (owner review
  // 2026-12-04). The engine never chooses one unless ctx.abilities records it;
  // nothing records abilities yet (a future personalization input), so today
  // they are offered only when a person picks them. Equipment is still checked.
  //
  // Every experience level (owner decision 2026-12-06, PR #173): an unknown
  // ability is never treated as a demonstrated one, so an intermediate or
  // advanced person without the ability on record gets the slot's options or
  // fallback, exactly like a beginner. Gym Routines are written by a trainer for
  // the gym and are not adapted here (their review is separate), so the gate
  // applies to every adapted setup except 'gym'.
  var ABILITY_REQUIREMENTS = freezeDeep({
    '6debc9ed-70d0-4bc2-ae12-819d7c1a90de': { ability: 'chin_up_top',
      note: 'Can hold the top of a chin-up (chin over the bar) for about 5 seconds, and has a sturdy box or stair to reach the top safely, never a chair.' },
    '9daedcaa-e007-488f-8a4d-17957361b10e': { ability: 'chin_up',            // Chin-Up
      note: 'Can do at least 3 full chin-ups with control, from a dead hang to chin over the bar.' },
    '39e89b3b-bc0c-4cf3-b78f-dff5fcdc6481': { ability: 'pull_up',            // Pull-Up
      note: 'Can do at least 3 full pull-ups (overhand grip) with control.' },
    'd609a511-99d8-46a2-8dad-674b03c7f1ec': { ability: 'dip',                // Dips
      note: 'Can do at least 5 full bodyweight dips without shoulder pain.' },
    '5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5': { ability: 'hang_knee_raise',    // Hanging Knee Raise
      note: 'Can hang from a bar for 20 seconds and raise both knees to hip height with control.' },
    'd06aa93c-276f-4b9e-ad8f-3477c96f4f4e': { ability: 'hang_leg_raise',     // Hanging Leg Raise
      note: 'Can raise straight legs to hip height from a hang, with control, for 5 reps.' },
    '8a56a474-29e1-47b1-a68f-8cb98718223e': { ability: 'pistol_squat',       // Pistol Squat
      note: 'Can lower to a low box on one leg and stand back up with control, each side.' }
  });
  function hasAbility(exerciseId, abilities) {
    var gate = ABILITY_REQUIREMENTS[exerciseId];
    return !gate || (Array.isArray(abilities) && abilities.indexOf(gate.ability) !== -1);
  }

  // Optional range-of-motion variations: when the person owns the item, the
  // exercise carries a note offering it. The exercise itself never requires it.
  var STEP_NOTE = 'Got a stair? Stand on its edge and lower your heels below it for more range.';
  var OPTIONAL_VARIATIONS = freezeDeep({
    '67b27413-bf52-4b97-948b-6fe80dbfc8db': { item: 'step', note: STEP_NOTE }, // Standing Bodyweight Calf Raise
    '87af5d58-cc55-4cd2-96b5-1e6f97c0b4f3': { item: 'step', note: STEP_NOTE }, // Single-Leg Bodyweight Calf Raise
    '74914ea0-30e3-4852-91a2-194763d810f2': { item: 'step', note: STEP_NOTE }, // Standing Dumbbell Calf Raise
    '58a46efc-d166-47be-8b9e-2b26211e2e59': { item: 'step', note: STEP_NOTE }  // Single-Leg Dumbbell Calf Raise
  });

  // Membership of the reviewed equipment-free allowlist in exercise-filters.js,
  // the single source of truth for "needs nothing" (R7). No allowlist → false.
  var freeSet = null;
  function isEquipmentFree(exerciseId) {
    if (!freeSet) {
      var f = filters();
      var ids = (f && f.EQUIPMENT_FREE_EXERCISE_IDS) || [];
      freeSet = {};
      ids.forEach(function (id) { freeSet[String(id)] = true; });
    }
    return freeSet[String(exerciseId)] === true;
  }

  // Can a person with this inventory do this exercise? Fail closed.
  function canPerform(exerciseId, inventory) {
    var inv = asInventory(inventory);
    if (inv.fullGym) return true;
    if (isEquipmentFree(exerciseId)) return true;
    var req = REQUIREMENTS[exerciseId];
    if (!req) return false;
    return req.some(function (allOf) {
      return allOf.every(function (item) { return owns(inv, item); });
    });
  }

  // The bodyweight setup is genuinely equipment-free: only the reviewed
  // allowlist counts, whatever the person owns (R7).
  var EQUIPMENT_FREE_SETUPS = { bodyweight: true };
  function allowedInSetup(exerciseId, setup, inventory) {
    if (EQUIPMENT_FREE_SETUPS[setup]) return isEquipmentFree(exerciseId);
    if (setup === 'gym') return true;
    return canPerform(exerciseId, inventory);
  }

  // Phase 6 (roadmap §10.16c): the ONE equipment gate Swap (candidateFilter) and the exercise picker
  // share, so neither re-derives "can this person do it?". A row predicate; fails closed on a missing
  // row or id. Not wired into any page until the adaptive flag and profiles.equipment exist.
  function equipmentCandidateFilter(setup, inventory) {
    var inv = asInventory(inventory);
    return function (row) {
      return !!row && row.id != null && allowedInSetup(row.id, setup, inv);
    };
  }

  // ── Experience rules (R2, R13): never read equipment ──────────────────────
  var EXPERIENCE_RULES = freezeDeep({
    beginner: { level: 'foundation', rampWeeks: 2, beginnerOptions: true, effort: 'Stop 2–3 reps short of failure.' },
    intermediate: { level: 'foundation', rampWeeks: 0, beginnerOptions: false, effort: 'Stop 1–2 reps short of failure.' },
    advanced: { level: 'advanced', rampWeeks: 0, beginnerOptions: false, effort: 'On the last set, stop 0–1 reps short of failure.' }
  });
  // Where the experience rules apply. Pilot (D3): the home variant only, so the
  // gym baseline stays unchanged. Widening this needs owner approval.
  var PILOT_POLICY = freezeDeep({ experienceRulesSetups: ['home'] });

  function experienceRulesApply(setup, policy) {
    var p = policy || PILOT_POLICY;
    return (p.experienceRulesSetups || []).indexOf(setup) !== -1;
  }

  function normalizeExperience(x) {
    return Object.prototype.hasOwnProperty.call(EXPERIENCE_RULES, x) ? x : null;
  }

  // Apply experience rules to one session's exercises. ctx:
  //   experience          'beginner' | 'intermediate' | 'advanced'
  //   completedInProgram  workouts already completed in this Program
  //   trainingDays        2–6
  //   plan                the session's length plan (for essentials' minSets)
  // An exercise may carry `beginner_option` (a full exercise row, written by
  // the author). Unknown experience → no change.
  function applyExperience(exercises, ctx) {
    ctx = ctx || {};
    var exp = normalizeExperience(ctx.experience);
    var out = clone(exercises || []);
    var changes = [];
    if (!exp) return { exercises: out, changes: changes };
    var rules = EXPERIENCE_RULES[exp];
    // Essentials and their floors resolve exactly as WorkoutDuration.build does:
    // refs are exercise_id or name, and an essential's floor defaults to 3.
    var minSets = (ctx.plan && ctx.plan.minSets) || {};
    var essentialRefs = (ctx.plan && ctx.plan.essential) || [];
    function isEssential(ex) {
      return essentialRefs.indexOf(ex.exercise_id) >= 0 || essentialRefs.indexOf(ex.name) >= 0;
    }
    function essentialFloor(ex) {
      var f = minSets[ex.exercise_id];
      if (f == null) f = minSets[ex.name];
      var n = parseInt(f, 10);
      return isNaN(n) ? 3 : n;
    }
    var days = Number(ctx.trainingDays) || 0;
    var done = Number(ctx.completedInProgram) || 0;
    var ramping = rules.rampWeeks > 0 && days > 0 && done < rules.rampWeeks * days;

    out = out.map(function (ex) {
      var original = ex;
      var row = ex;
      if (rules.beginnerOptions && ex.beginner_option && ex.beginner_option.exercise_id) {
        // slot_id keeps the slot's identity (the exercise as written) so the
        // equipment step still finds this slot's options and fallback.
        // slot_written keeps the exercise as written, so the equipment step can
        // go back to it when the beginner option isn't possible with the
        // person's equipment (experience itself never reads equipment, R13).
        var written = Object.assign({}, ex);
        delete written.beginner_option;
        row = Object.assign({}, ex.beginner_option, { sets: ex.sets, slot_id: ex.slot_id || ex.exercise_id });
        // Unless the written exercise needs an ability a beginner may not have
        // yet (written_needs_ability: a full chin-up), in which case the slot's
        // own options and fallback decide.
        if (ex.beginner_option.written_needs_ability !== true) row.slot_written = written;
        delete row.written_needs_ability;
        changes.push({ type: 'beginner_option', from: ex.name, to: row.name });
      }
      delete row.beginner_option;
      if (ramping) {
        var to;
        if (isEssential(original)) to = Math.min(row.sets, essentialFloor(original));
        else to = row.sets > 2 ? row.sets - 1 : row.sets;
        if (to !== row.sets) {
          changes.push({ type: 'ramp', name: row.name, from: row.sets, to: to });
          row = Object.assign({}, row, { sets: to });
        }
      }
      return Object.assign({}, row, { effort_note: rules.effort });
    });
    return { exercises: out, changes: changes };
  }

  // ── Restructuring for equipment (R5, R6) ──────────────────────────────────
  // slots: { <exercise_id as written>: { options: [exercise rows], fallback } }
  // fallback: { type: 'move_sets', to: <exercise_id>, max?: 2, else?: <exercise row>, reason?: '<when neither>' }
  //         | { type: 'option', exercise: <exercise row> }
  //         | { type: 'drop', reason: '<written reason>' }
  // A swapped exercise keeps the built `sets`; everything else comes from the
  // option row. Never substitutes an exercise for a different target muscle:
  // the author writes options and fallbacks, this only applies them.
  var MOVE_SETS_MAX = 2;
  // Moved sets never take an exercise past this many sets in one session (the
  // most any gym Muscle Gain session programs for one exercise). Past it the
  // slot uses its authored alternative or is skipped and reported: piling
  // volume onto one exercise is not a substitute for variety (owner, 2026-12-04).
  var EXERCISE_SETS_MAX = 5;

  function adaptForEquipment(exercises, ctx) {
    ctx = ctx || {};
    var inv = asInventory(ctx.inventory);
    var slots = ctx.slots || {};
    var setup = ctx.setup || 'home';
    var abilities = ctx.abilities || [];
    var ok = function (id) { return allowedInSetup(id, setup, inv) && (setup === 'gym' || hasAbility(id, abilities)); };
    var changes = [];
    var unresolved = [];
    var rows = clone(exercises || []).map(function (ex) { return { ex: ex, from: ex.slot_id || ex.exercise_id, pending: null }; });

    // A session never lists the same exercise twice (Phase 4): an option already
    // in the session is skipped, and when the only usable choice is one the
    // session already has, the missing slot's sets move onto it instead
    // (capped like any move). Kept exercises are claimed first.
    var used = {};
    // ctx.taken: exercise ids already in the session from elsewhere (adaptSession
    // adapting a length-plan addition), so an option never duplicates them.
    (ctx.taken || []).forEach(function (t) { used[String(t)] = true; });
    rows.forEach(function (r) { if (ok(r.ex.exercise_id)) used[String(r.ex.exercise_id)] = true; });
    var fresh = function (o) { return o && ok(o.exercise_id) && !used[String(o.exercise_id)]; };

    // Pass 1: keep, swap to an option, or mark for a set move / drop.
    rows.forEach(function (r) {
      if (ok(r.ex.exercise_id)) return;
      var slot = slots[r.from];
      // A beginner option the person can't do: the exercise as written comes
      // first, at the beginner's sets and effort, before any other option.
      var w = r.ex.slot_written;
      if (w && fresh(w)) {
        used[String(w.exercise_id)] = true;
        changes.push({ type: 'swap', from: r.ex.name, to: w.name, sets: r.ex.sets });
        var keepW = { sets: r.ex.sets };
        if (r.ex.effort_note != null) keepW.effort_note = r.ex.effort_note;
        r.ex = Object.assign({}, clone(w), keepW);
        return;
      }
      var opt = slot && (slot.options || []).filter(fresh)[0];
      if (!opt && slot && slot.fallback && slot.fallback.type === 'option' && fresh(slot.fallback.exercise)) {
        opt = slot.fallback.exercise;
      }
      if (!opt && slot) {
        var dup = (slot.options || []).concat(slot.fallback && slot.fallback.type === 'option' ? [slot.fallback.exercise] : [])
          .filter(function (o) { return o && ok(o.exercise_id) && used[String(o.exercise_id)]; })[0];
        if (dup) { r.pending = { type: 'move_sets', to: dup.exercise_id }; return; }
      }
      if (opt) {
        used[String(opt.exercise_id)] = true;
        changes.push({ type: 'swap', from: r.ex.name, to: opt.name, sets: r.ex.sets });
        // The replacement keeps the built sets and any experience effort note,
        // so the experience prescription never depends on equipment.
        var keep = { sets: r.ex.sets };
        if (r.ex.effort_note != null) keep.effort_note = r.ex.effort_note;
        if (r.ex.optional != null) keep.optional = r.ex.optional;     // optional cardio stays optional
        if (r.ex.slot_id != null) keep.slot_id = r.ex.slot_id;
        r.ex = Object.assign({}, clone(opt), keep);
        return;
      }
      r.pending = slot && slot.fallback ? slot.fallback : { type: 'none' };
    });

    // Pass 2: move sets onto a kept exercise, or drop with the written reason.
    var extra = {};
    rows.forEach(function (r) {
      if (!r.pending) return;
      var fb = r.pending;
      if (fb.type === 'move_sets') {
        var target = rows.filter(function (t) {
          return !t.pending && (t.from === fb.to || t.ex.exercise_id === fb.to);
        })[0];
        // An authored max may lower the limit, never raise it (+2 per target).
        var cap = fb.max != null ? Math.min(Number(fb.max) || 0, MOVE_SETS_MAX) : MOVE_SETS_MAX;
        var key = target ? target.from : null;
        var room = target ? Math.min(cap - (extra[key] || 0), EXERCISE_SETS_MAX - (Number(target.ex.sets) || 0)) : 0;
        if (target && room > 0) {
          var add = Math.min(room, Number(r.ex.sets) || 0);
          extra[key] = (extra[key] || 0) + add;
          target.ex = Object.assign({}, target.ex, { sets: target.ex.sets + add });
          changes.push({ type: 'move_sets', from: r.ex.name, to: target.ex.name, sets: add });
        } else if (fb.else && fresh(fb.else)) {
          // The lift to move onto isn't in today's session (a shorter length
          // cut it, or the plan adds it only at longer lengths), or it is
          // already at its set limit: use the authored alternative instead.
          used[String(fb.else.exercise_id)] = true;
          var keep2 = { sets: r.ex.sets };
          if (r.ex.effort_note != null) keep2.effort_note = r.ex.effort_note;
          changes.push({ type: 'swap', from: r.ex.name, to: fb.else.name, sets: r.ex.sets });
          r.ex = Object.assign({}, clone(fb.else), keep2);
          r.pending = null;
        } else {
          changes.push({ type: 'drop', name: r.ex.name, reason: target ? 'set limit reached on ' + target.ex.name
            : (fb.reason || 'move_sets target unavailable') });
        }
      } else if (fb.type === 'drop') {
        changes.push({ type: 'drop', name: r.ex.name, reason: fb.reason || '' });
      } else {
        changes.push({ type: 'drop', name: r.ex.name, reason: 'no usable option or fallback' });
        unresolved.push(r.ex.name);
      }
    });

    var out = rows.filter(function (r) { return !r.pending; }).map(function (r) { return r.ex; });
    // Optional variations the person can use (never in a gym session, whose
    // output stays exactly as built).
    if (setup !== 'gym') {
      out = out.map(function (ex) {
        var v = OPTIONAL_VARIATIONS[ex.exercise_id];
        return (v && owns(inv, v.item)) ? Object.assign({}, ex, { variation_note: v.note }) : ex;
      });
    }
    // Which exercise now stands in for each exercise as written, so adapt can
    // apply the session's own length plan to what the person will really do.
    var standsFor = {};
    rows.forEach(function (r) { if (!r.pending && r.from != null) standsFor[r.from] = r.ex.exercise_id; });
    return { exercises: out, changes: changes, unresolved: unresolved, standsFor: standsFor };
  }

  // One session, end to end: experience (when the policy covers this setup),
  // then equipment, then a re-estimate against the target length. Mirrors
  // workout-duration.js: a session that no longer fits is flagged, never cut.
  // The one exception is sets the engine itself moved (move_sets): they only
  // use spare time, so when the session runs long they give way first, newest
  // first (`length_moved_sets`, owner-approved 2026-12-04). Gym sessions always
  // fit as built, so this never touches them. Home sessions use adaptSession,
  // which applies the length plan to the adapted exercises instead.
  function adapt(built, ctx) {
    ctx = ctx || {};
    var setup = ctx.setup || 'home';
    var exercises = (built && built.exercises) || built || [];
    var changes = [];
    if (experienceRulesApply(setup, ctx.policy)) {
      var e = applyExperience(exercises, ctx);
      exercises = e.exercises;
      changes = changes.concat(e.changes);
    }
    var q = adaptForEquipment(exercises, { inventory: ctx.inventory, slots: ctx.slots, setup: setup, abilities: ctx.abilities });
    changes = changes.concat(q.changes);
    // slot_id is internal bookkeeping; the session handed back carries none.
    var finalRows = q.exercises.map(function (ex) {
      if (!('slot_id' in ex) && !('slot_written' in ex)) return ex;
      var c = Object.assign({}, ex);
      delete c.slot_id;
      delete c.slot_written;
      return c;
    });
    var W = duration();
    // The target comes from ctx, or from the build result itself.
    var lengthMin = ctx.lengthMin || (built && !Array.isArray(built) && built.lengthMin) || null;
    if (W && lengthMin && setup !== 'gym') {
      var plan0 = ctx.plan || {};
      var over0 = (plan0.overToleranceSec != null && isFinite(plan0.overToleranceSec))
        ? Math.max(0, plan0.overToleranceSec) : W.OVER_TOLERANCE_SEC;
      var limit0 = lengthMin * 60 + over0;
      var moves = changes.filter(function (c) { return c.type === 'move_sets'; }).reverse();
      moves.forEach(function (c) {
        while (c.sets > 0 && W.estimate(finalRows, lengthMin, plan0.durationModel) > limit0) {
          var i = -1;
          finalRows.forEach(function (ex, k) { if (ex.name === c.to && i < 0) i = k; });
          if (i < 0) break;
          finalRows = finalRows.slice();
          finalRows[i] = Object.assign({}, finalRows[i], { sets: finalRows[i].sets - 1 });
          c.sets -= 1;
          changes.push({ type: 'length_moved_sets', name: c.to, from: c.from, sets: 1 });
        }
      });
      changes = changes.filter(function (c) { return !(c.type === 'move_sets' && c.sets === 0); });
    }
    var result = { exercises: finalRows, changes: changes, unresolved: q.unresolved };
    if (W && lengthMin) {
      var sec = W.estimate(finalRows, lengthMin, (ctx.plan || {}).durationModel);
      result.estimateMin = Math.round(sec / 60);
      // Same tolerance rule as WorkoutDuration.build: a plan may tighten it.
      var plan = ctx.plan || {};
      var overSec = (plan.overToleranceSec != null && isFinite(plan.overToleranceSec))
        ? Math.max(0, plan.overToleranceSec) : W.OVER_TOLERANCE_SEC;
      result.lengthMin = lengthMin;
      result.fits = sec <= lengthMin * 60 + overSec;
    }
    return result;
  }

  // One session from its written Routine (roadmap 4.3.9H phase 4): the length
  // plan is applied to the exercises the person will actually do, so a
  // substitute that takes longer (unilateral work, longer rest) or a slot that
  // can't be filled is accounted for by the session's own priorities rather
  // than cut afterwards. Order:
  //   1. beginner options (experience never reads equipment, R13)
  //   2. equipment: options and fallbacks over the full Routine, and over every
  //      exercise the length plan can add (an add that can't be done is skipped)
  //   3. moved sets give way first if the Routine is over the length
  //      (owner-approved 2026-12-04), newest first
  //   4. WorkoutDuration.build with the plan's refs mapped to their stand-ins:
  //      the same trim/add rules, essentials and floors as the gym build
  //   5. the beginner starting-volume ramp and effort note on the built session
  // A gym session is exactly build → adapt, unchanged (baseline lock).
  // An authored short-week plan is selected before both equipment mapping and
  // the beginner ramp. Without an exact frequency/length match the base plan
  // remains authoritative; the saved plan can therefore be used independently.
  function sessionPlan(plan, ctx) {
    plan = plan || {};
    ctx = ctx || {};
    var choices = Array.isArray(plan.sessionPlans) ? plan.sessionPlans : [];
    var days = Number(ctx.trainingDays);
    var length = Number(ctx.lengthMin);
    if (choices.some(function (p) { return p && p.lengthMin === length; }) &&
        (!Number.isInteger(days) || days < 2 || days > 6)) {
      throw new Error('trainingDays is required for this session plan');
    }
    var match = choices.find(function (p) {
      return p && p.trainingDays === days && p.lengthMin === length;
    });
    return match ? Object.assign({}, plan, match.plan) : plan;
  }

  // Which authored prescription a session uses: the ONE selection adaptSession
  // builds from, and the only evidence for calling a session personalized.
  // A separately authored experience-specific session is a whole workout,
  // not a substitute for an exercise with a different movement pattern.
  // Only select it where experience rules already apply; unknown experience,
  // gym sessions and legacy plans retain their previous behavior.
  function selectAuthored(routine, plan, ctx) {
    ctx = ctx || {};
    plan = plan || {};
    var setup = ctx.setup || 'home';
    var experience = false;
    var authored = setup !== 'gym' && experienceRulesApply(setup, ctx.policy) && plan.experiencePlans &&
      plan.experiencePlans[normalizeExperience(ctx.experience)];
    if (authored && authored.trainingDays != null && Number(ctx.trainingDays) !== authored.trainingDays) authored = null;
    if (authored && Array.isArray(authored.routine) && authored.plan) {
      routine = authored.routine;
      plan = authored.plan;
      experience = true;
    }
    var chosen = setup === 'gym' ? plan : sessionPlan(plan, ctx);
    return { routine: routine, plan: chosen, experiencePlan: experience, sessionPlan: chosen !== plan };
  }

  function adaptSession(routine, plan, ctx) {
    ctx = ctx || {};
    var setup = ctx.setup || 'home';
    var W = duration();
    var lengthMin = ctx.lengthMin;
    var sel = selectAuthored(routine, plan, ctx);
    routine = sel.routine;
    plan = sel.plan;
    if (setup === 'gym' || !W) return adapt(W ? W.build(routine, plan, lengthMin) : routine, ctx);
    var changes = [];
    var useExp = experienceRulesApply(setup, ctx.policy);
    var expCtx = { experience: ctx.experience, plan: plan };     // no ramp yet
    // A purpose-built short session may add authored rows before equipment and
    // ability checks. The base Routine and all other lengths stay unchanged.
    var rows = (routine || []).concat(plan.routineAdd || []);
    if (useExp) { var e1 = applyExperience(rows, expCtx); rows = e1.exercises; changes = changes.concat(e1.changes); }
    var q = adaptForEquipment(rows, { inventory: ctx.inventory, slots: ctx.slots, setup: setup, abilities: ctx.abilities });
    changes = changes.concat(q.changes);
    var sf = Object.assign({}, q.standsFor);
    var inSession = {};
    q.exercises.forEach(function (ex) { inSession[String(ex.exercise_id)] = true; });
    var m = function (ref) { return sf[ref] != null ? sf[ref] : ref; };
    // Plan additions, each adapted on its own.
    var add = [];
    (plan.add || []).forEach(function (step) {
      if (!step.exercise) { add.push({ sets: m(step.sets), to: step.to }); return; }
      var r = [step.exercise];
      if (useExp) r = applyExperience(r, expCtx).exercises;
      var a = adaptForEquipment(r, { inventory: ctx.inventory, slots: ctx.slots, setup: setup, abilities: ctx.abilities, taken: Object.keys(inSession) });
      var ex = a.exercises[0];
      if (!ex || inSession[String(ex.exercise_id)]) {
        changes.push({ type: 'length_add_unavailable', name: step.exercise.name });
        return;
      }
      inSession[String(ex.exercise_id)] = true;
      if (ex.exercise_id !== step.exercise.exercise_id) {
        changes.push({ type: 'swap', from: step.exercise.name, to: ex.name, sets: ex.sets, length_add: true });
        sf[step.exercise.exercise_id] = ex.exercise_id;
      }
      add.push(Object.assign({}, step, { exercise: ex }));
    });
    var p2 = Object.assign({}, plan, {
      essential: (plan.essential || []).map(m),
      minSets: Object.keys(plan.minSets || {}).reduce(function (o, k) { o[m(k)] = plan.minSets[k]; return o; }, {}),
      trim: (plan.trim || []).map(function (t) { return t.cut != null ? { cut: m(t.cut) } : { sets: m(t.sets), to: t.to }; }),
      add: add
    });
    var overSec = (plan.overToleranceSec != null && isFinite(plan.overToleranceSec))
      ? Math.max(0, plan.overToleranceSec) : W.OVER_TOLERANCE_SEC;
    var limit = lengthMin * 60 + overSec;
    var full = q.exercises;
    changes.filter(function (c) { return c.type === 'move_sets'; }).reverse().forEach(function (c) {
      while (c.sets > 0 && W.estimate(full, lengthMin, plan.durationModel) > limit) {
        var i = -1;
        full.forEach(function (ex, k) { if (ex.name === c.to && i < 0) i = k; });
        if (i < 0) break;
        full = full.slice();
        full[i] = Object.assign({}, full[i], { sets: full[i].sets - 1 });
        c.sets -= 1;
        changes.push({ type: 'length_moved_sets', name: c.to, from: c.from, sets: 1 });
      }
    });
    changes = changes.filter(function (c) { return !(c.type === 'move_sets' && c.sets === 0); });
    var built = W.build(full, p2, lengthMin);
    built.changes.forEach(function (c) {
      var t = { removed: 'length_cut', sets_reduced: 'length_sets', added: 'length_added', sets_added: 'length_sets_added' }[c.action];
      changes.push(Object.assign({ type: t }, c));
    });
    var out = built.exercises;
    if (useExp) {
      var e2 = applyExperience(out, { experience: ctx.experience, plan: p2,
        completedInProgram: ctx.completedInProgram, trainingDays: ctx.trainingDays });
      out = e2.exercises;
      changes = changes.concat(e2.changes.filter(function (c) { return c.type === 'ramp'; }));
    }
    out = out.map(function (ex) {
      var c = Object.assign({}, ex);
      delete c.slot_id;
      delete c.slot_written;
      return c;
    });
    var sec = W.estimate(out, lengthMin, plan.durationModel);
    // standsFor: written exercise id → the exercise that stands in for it today
    // (equipment and beginner swaps, and length-plan additions); a written id
    // with no entry was dropped or moved. Lets callers check what the length
    // plan kept for each essential.
    return { exercises: out, changes: changes, unresolved: q.unresolved, lengthMin: lengthMin,
      estimateMin: Math.round(sec / 60), fits: sec <= limit, standsFor: sf };
  }

  // ── Weekly evaluation (D2) ────────────────────────────────────────────────
  // Catalog muscles roll up into these groups. Others (Traps, Lower Back,
  // Grip, Hip Flexors, Adductors, Abductors, Legs, Full Body, Diaphragm) are
  // reported under `other` and never trigger a review.
  var MUSCLE_GROUPS = freezeDeep({
    'Chest': 'Chest', 'Upper Chest': 'Chest',
    'Back': 'Back', 'Lats': 'Back', 'Upper Back': 'Back',
    'Shoulders': 'Shoulders', 'Front Delts': 'Shoulders', 'Rear Delts': 'Shoulders',
    'Biceps': 'Biceps', 'Brachialis': 'Biceps',
    'Triceps': 'Triceps',
    'Quads': 'Quads', 'Hamstrings': 'Hamstrings', 'Glutes': 'Glutes', 'Calves': 'Calves',
    'Core': 'Core', 'Abs': 'Core'
  });
  var GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'];
  var NON_VOLUME_PATTERNS = { gait: true, mobility: true };
  var INDIRECT_WEIGHT = 0.5;      // applied once, in effective volume
  var HARD_SESSION_SETS = 6;      // direct sets that make a session "hard" for a muscle
  var REVIEW_RATIO = 0.8;         // effective volume below 80% of gym → review (not a minimum)

  // sessions: [{ key, exercises: [{ exercise_id, sets }] }] in schedule order.
  // catalog: { <exercise_id>: { primary, secondary, pattern, difficulty } }
  function evaluateWeek(sessions, catalog) {
    var muscles = {};
    GROUPS.forEach(function (g) { muscles[g] = { direct: 0, indirect: 0, effective: 0 }; });
    var patterns = {};
    var difficulty = { beginner: 0, intermediate: 0, advanced: 0 };
    var perSession = [];
    var unknown = [];
    (sessions || []).forEach(function (s) {
      var direct = {};
      (s.exercises || []).forEach(function (ex) {
        var meta = catalog && catalog[ex.exercise_id];
        if (!meta) { unknown.push(ex.exercise_id); return; }
        if (NON_VOLUME_PATTERNS[meta.pattern]) return;
        var sets = Number(ex.sets) || 0;
        patterns[meta.pattern] = (patterns[meta.pattern] || 0) + sets;
        if (difficulty[meta.difficulty] != null) difficulty[meta.difficulty] += sets;
        var pg = MUSCLE_GROUPS[meta.primary];
        if (pg) { muscles[pg].direct += sets; direct[pg] = (direct[pg] || 0) + sets; }
        var seen = {};
        (meta.secondary || []).forEach(function (m) {
          var g = MUSCLE_GROUPS[m];
          if (!g || g === pg || seen[g]) return;
          seen[g] = true;
          muscles[g].indirect += sets;
        });
      });
      perSession.push(direct);
    });
    GROUPS.forEach(function (g) {
      muscles[g].effective = muscles[g].direct + INDIRECT_WEIGHT * muscles[g].indirect;
    });
    var recovery = { maxSessionDirect: {}, backToBack: {} };
    GROUPS.forEach(function (g) {
      recovery.maxSessionDirect[g] = perSession.reduce(function (m, d) { return Math.max(m, d[g] || 0); }, 0);
      var n = perSession.length, count = 0;
      if (n > 1) {
        for (var i = 0; i < n; i++) {
          var next = perSession[(i + 1) % n];   // the week repeats
          if (n === 2 && i === 1) break;       // two sessions form one pair, not two
          if ((perSession[i][g] || 0) >= HARD_SESSION_SETS && (next[g] || 0) >= HARD_SESSION_SETS) count++;
        }
      }
      recovery.backToBack[g] = count;
    });
    return { muscles: muscles, patterns: patterns, difficulty: difficulty, recovery: recovery, unknown: unknown };
  }

  // Review triggers: a variant week compared with the gym week. Triggers ask
  // for the owner's review and a written explanation; they never fail a build
  // and never add volume (D2).
  function reviewTriggers(variant, gym, opts) {
    var ratio = (opts && opts.ratio) || REVIEW_RATIO;
    var out = [];
    GROUPS.forEach(function (g) {
      var v = variant.muscles[g].effective, b = gym.muscles[g].effective;
      if (b > 0 && v < ratio * b) out.push({ kind: 'volume', group: g, variant: v, gym: b, share: Math.round((v / b) * 100) / 100 });
    });
    Object.keys(gym.patterns).forEach(function (p) {
      if (gym.patterns[p] > 0 && !variant.patterns[p]) out.push({ kind: 'coverage', pattern: p });
    });
    GROUPS.forEach(function (g) {
      // More sets in one session than the gym asks only matters for recovery
      // once it is a hard session for that muscle (owner review 2026-12-04:
      // 2 triceps sets where the gym had none is not a recovery concern).
      if (variant.recovery.maxSessionDirect[g] > gym.recovery.maxSessionDirect[g] &&
          variant.recovery.maxSessionDirect[g] >= HARD_SESSION_SETS) {
        out.push({ kind: 'recovery', group: g, measure: 'session_sets', variant: variant.recovery.maxSessionDirect[g], gym: gym.recovery.maxSessionDirect[g] });
      }
      if (variant.recovery.backToBack[g] > gym.recovery.backToBack[g]) {
        out.push({ kind: 'recovery', group: g, measure: 'back_to_back', variant: variant.recovery.backToBack[g], gym: gym.recovery.backToBack[g] });
      }
    });
    return out;
  }

  // Hard checks for one week of built sessions (any failure blocks). Each
  // session must carry `fits: true`; a missing duration check fails.
  // week: { setup, inventory, scheduleKeys, expectedKeys, sessions: [{ key, exercises, fits }] }
  // ── Slot suitability (roadmap §10.16): the engine and Swap share one rule ──
  // Every option and `option` fallback an author writes for a slot is classified
  // by exercise-core's classifySuitability against the exercise the slot replaces:
  //   direct / close  → a swap (fine)
  //   related         → a restructure: a different movement for the same muscles,
  //                     reported so the author accepts it explicitly
  //   not_replacement → an authoring error (a squat slot filled by a leg extension)
  // An exercise id missing from the catalog is an error too (fail closed).
  // `catalog` is the exercises rows; `slots` is adaptForEquipment's slots shape.
  function reviewSlots(slots, catalog) {
    var EC = exerciseCore();
    var byId = {};
    (catalog || []).forEach(function (r) { if (r && r.id != null) byId[String(r.id)] = r; });
    var out = { swaps: [], restructures: [], errors: [] };
    Object.keys(slots || {}).forEach(function (slotId) {
      var slot = slots[slotId] || {};
      var src = byId[String(slotId)];
      var picks = (slot.options || []).map(function (o) { return { via: 'option', ex: o }; });
      if (slot.fallback && slot.fallback.type === 'option' && slot.fallback.exercise) {
        picks.push({ via: 'fallback', ex: slot.fallback.exercise });
      }
      // A move's alternative (used when its target isn't in the session) is a
      // substitute like any other.
      if (slot.fallback && slot.fallback.type === 'move_sets' && slot.fallback.else) {
        picks.push({ via: 'fallback_else', ex: slot.fallback.else });
      }
      picks.forEach(function (p) {
        var cand = p.ex && byId[String(p.ex.exercise_id)];
        if (!src || !cand || !EC || typeof EC.classifySuitability !== 'function') {
          out.errors.push({ slot: slotId, via: p.via, exercise: p.ex && p.ex.name, reason: 'unknown_exercise' });
          return;
        }
        var c = EC.classifySuitability(src, cand);
        var entry = { slot: src.name, via: p.via, exercise: cand.name, suitability: c.class, basis: c.basis };
        if (c.class === 'direct' || c.class === 'close') out.swaps.push(entry);
        else if (c.class === 'related') out.restructures.push(entry);
        else out.errors.push(Object.assign(entry, { reason: 'not_a_replacement' }));
      });
    });
    return out;
  }

  function hardChecks(week) {
    var failures = [];
    var inv = asInventory(week.inventory);
    if (JSON.stringify(week.scheduleKeys || []) !== JSON.stringify(week.expectedKeys || [])) {
      failures.push({ kind: 'split', scheduleKeys: week.scheduleKeys, expectedKeys: week.expectedKeys });
    }
    (week.sessions || []).forEach(function (s) {
      // Fail closed: a session whose duration was never checked does not pass.
      if (s.fits !== true) failures.push({ kind: 'duration', session: s.key, checked: s.fits === false });
      (s.exercises || []).forEach(function (ex) {
        if (EQUIPMENT_FREE_SETUPS[week.setup]) {
          if (!isEquipmentFree(ex.exercise_id)) failures.push({ kind: 'equipment_free', session: s.key, exercise: ex.name });
        } else if (!allowedInSetup(ex.exercise_id, week.setup || 'home', inv)) {
          failures.push({ kind: 'equipment', session: s.key, exercise: ex.name });
        }
      });
    });
    return failures;
  }

  var api = {
    VERSION: VERSION,
    ITEMS: freezeDeep(ITEMS.slice()),
    REFERENCE_KIT: REFERENCE_KIT,
    HOUSEHOLD_ALTERNATIVES: HOUSEHOLD_ALTERNATIVES,
    OPTIONAL_VARIATIONS: OPTIONAL_VARIATIONS,
    TEST_CONFIGURATIONS: TEST_CONFIGURATIONS,
    REQUIREMENTS: REQUIREMENTS, ABILITY_REQUIREMENTS: ABILITY_REQUIREMENTS,
    EXPERIENCE_RULES: EXPERIENCE_RULES,
    PILOT_POLICY: PILOT_POLICY,
    MUSCLE_GROUPS: MUSCLE_GROUPS,
    GROUPS: freezeDeep(GROUPS.slice()),
    INDIRECT_WEIGHT: INDIRECT_WEIGHT,
    HARD_SESSION_SETS: HARD_SESSION_SETS,
    REVIEW_RATIO: REVIEW_RATIO,
    MOVE_SETS_MAX: MOVE_SETS_MAX, EXERCISE_SETS_MAX: EXERCISE_SETS_MAX,
    normalizeInventory: normalizeInventory,
    hasHomeMinimum: hasHomeMinimum,
    canPerform: canPerform,
    allowedInSetup: allowedInSetup,
    equipmentCandidateFilter: equipmentCandidateFilter,
    experienceRulesApply: experienceRulesApply,
    applyExperience: applyExperience,
    adaptForEquipment: adaptForEquipment,
    reviewSlots: reviewSlots,
    adapt: adapt, adaptSession: adaptSession,
    sessionPlan: sessionPlan, selectAuthored: selectAuthored,
    evaluateWeek: evaluateWeek,
    reviewTriggers: reviewTriggers,
    hardChecks: hardChecks
  };

  root.ProgramVariants = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
