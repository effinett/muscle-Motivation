/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Exercise equipment requirements (roadmap 4.3.9H, phase 6)
 *
 * The ONE requirement model. Four attributes of an exercise are independent and
 * are never read from each other (owner-approved 2026-12-17, follow-up review):
 *   1. Resistance type — "Bodyweight" is the catalog's own equipment / is_bodyweight
 *      classification (exercise-filters getExerciseEquipment). A pull-up is bodyweight.
 *   2. Physical requirements — what equipment or apparatus the prescribed execution
 *      needs (this module). A pull-up needs a bar; an unassisted Pistol Squat needs
 *      nothing. A floor or a wall is never equipment; optional support (a step for
 *      extra calf-raise range, a wall for balance) is never a requirement.
 *   3. Difficulty and ability — catalog `difficulty` and program-variants.js
 *      ABILITY_REQUIREMENTS. Never read here.
 *   4. Program eligibility — the curated pools approved for specific Programs and
 *      setups. Needing no equipment never admits an exercise to a pool.
 *
 * Contents:
 *   EQUIPMENT_FREE_EXERCISE_IDS  (4) the reviewed pool for equipment-free Programs
 *                                (Bodyweight Foundations, Bodyweight Fat Loss) and the
 *                                adaptive bodyweight setup. Moved verbatim from
 *                                exercise-filters.js. Every member also needs nothing (2).
 *   NO_EQUIPMENT_OUTSIDE_POOL    (2) exercises that physically need nothing but are NOT in
 *                                the pool, each with the reason it stays out.
 *   REQUIREMENTS                 (2) home-kit any-of / all-of requirements; moved from
 *                                program-variants.js (one row corrected 2026-12-17: Negative
 *                                Chin-Up needs a box or stair to start, as its instructions say).
 *   APPARATUS                    (2) Bodyweight-classified exercises that need apparatus no
 *                                home-kit item covers (gym only), in plain words.
 *   GYM_GEAR                     (2) the bench, rack or trap bar a gym lift needs besides what its
 *                                catalog tag names. For the "You'll use" line only (gearFor): it
 *                                never makes an exercise available, free or eligible anywhere.
 *   NOUNS                        how each home-kit item is named in a note.
 *
 * Notes are DERIVED from REQUIREMENTS and APPARATUS, so a note can never say something
 * the equipment rule does not enforce. Unknown requirements fail closed: an id in none of
 * the tables needs equipment (never "no equipment"), is in no pool, and is unavailable
 * outside a full gym.
 *
 * Consumers: exercise-filters.js (pool, No equipment chip), program-variants.js
 * (canPerform, allowedInSetup, hardChecks), session-equipment.js and Swap's
 * candidateFilter (through program-variants), the picker note (workout.html), and the
 * pre-workout sheet's equipment line (gearFor, through session-source.js).
 * Pure data + lookups. Browser global `ExerciseRequirements` (load BEFORE
 * exercise-filters.js and program-variants.js); Node module.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  function freezeDeep(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.keys(o).forEach(function (k) { freezeDeep(o[k]); });
    }
    return o;
  }

  /* ── Equipment-free pool (Phase 4.3.9B; moved from exercise-filters.js §6b) ──
   * A Bodyweight Foundations session must not be able to pick up an exercise
   * that needs equipment through Swap or the manual picker. This section is the
   * ONE place that decides it; Swap and discovery both consume it.
   *
   * The catalog's own equipment classification is necessary but not sufficient:
   * Pull-Up, Dips, Bench Dip, Box Jump and others are stored as Bodyweight yet
   * need a bar, bench or box. So an exercise qualifies only when it is BOTH
   * classified bodyweight by getExerciseEquipment AND in the reviewed
   * equipment-free pool: the 38 exercises approved for Phase 4.3.9B CP4d and
   * guarded by migration 20261003000515 (its k_pool, in the same order), then
   * the 3 approved for roadmap 4.3.9H phase 3 (owner, 2026-12-03: Standing and
   * Single-Leg Bodyweight Calf Raise, Brisk Walk), recorded as k_equipment_free
   * in migration phase_439h_home_catalog_additions. Every other
   * Bodyweight-classified row is a reviewed exclusion: CP4d's 14, plus 4.3.9H's
   * k_bodyweight_not_free (Slider Leg Curl: bodyweight resistance, but it needs
   * sliders). A new catalog row is never admitted without review. */
  var EQUIPMENT_FREE_EXERCISE_IDS = [
    '784a0508-84c3-42a6-98b1-c00cc780e5cd', 'a1bb3980-ae49-48ce-a0b5-91bffd5daeda',
    'dfb48ed7-a1b9-4dc3-91c2-eabf52c821ac', 'c3d81925-04dc-4caf-b5ef-5b42740028e8',
    'b1f4c7a2-3e58-4d91-9c26-7a0d8e5f1b34', 'c320bf46-9f16-4483-bd2f-9ae9e88b7ad5',
    'be4abe1a-93fa-4e87-9250-2627fe45ad3c', '9c8998ab-9713-43f4-940b-5f8feec39d3c',
    'd3b6e9c4-5a7a-4f13-9e48-2c0f1a7b3d56', 'a224a468-28c0-4ba2-b6f9-c8a3f45d2147',
    '694c48ac-9251-4fa7-bb25-23353048963c', 'ed45d50d-5411-4e47-8309-97314b94adfb',
    'e3f12784-cf40-4aa5-ae41-6770416c4d1f', '97501496-7f81-4552-82ab-d3f326b8ff06',
    'd2812c92-d4c6-420c-b2d9-d2c5757871c9', 'a7942454-736c-4d84-980d-39b40298a1b2',
    'eee8a605-10d6-41ad-9b79-65d626b598db', 'ff15ede3-a361-415a-8e20-6a7244bad0b3',
    'da2d9535-6e82-4790-84c9-8e1a0d549718', 'c2a5d8b3-4f69-4e02-8d37-1b9e0f6a2c45',
    '7948f9c4-2ec1-432b-ad79-7f27c5961577', '53c57e39-51e9-42e5-991a-3357bd610b4a',
    '6962172b-18eb-4def-88d3-acc67c62f9ce', '7fae5cd2-712d-4df2-982d-850091d10329',
    '1b836b2c-af56-40a6-9afe-023c3ccd5361', '41fe1cb7-ffc7-48a0-8ad4-c0b4d46c0fa5',
    '6d50c3a6-0dde-46e4-bc3a-508c2f358803', 'ead731d6-bfdd-4119-bd0b-bb3092457e69',
    '44ebe984-c8e9-4842-8617-7f54f1179d2b', 'b2168db4-fb33-4dd0-a8e2-ab5fa81677e4',
    '4b0b5faa-4704-4959-a550-c01de705a540', 'fd10bcf3-a09f-41fe-aca5-7996972d496f',
    '04429fae-c385-47dd-91ec-7e1fe3a4a83c', 'a3ffb069-e0ea-4d01-a038-f9f72b1dd7fe',
    '0d28f8c9-7485-4b0a-9552-b56cf3c556bf', '0b519d3f-6a32-4883-955c-ad9c87f7385f',
    'c84d3609-cca3-4652-a1ee-b119105aac1a', 'e4015387-bed0-43e2-9129-4ca3c2b67414',
    // 4.3.9H phase 3 (owner-approved 2026-12-03)
    '67b27413-bf52-4b97-948b-6fe80dbfc8db', '87af5d58-cc55-4cd2-96b5-1e6f97c0b4f3',
    '445751b6-cf79-4253-ae21-92fbb71b1d57',
    // 4.3.9H catalog release 2 (owner-approved 2026-12-04; live since 2026-12-05):
    // Hamstring Walkout, Close-Grip Push-Up.
    'c12c6fa0-e0cd-442f-8115-6ce0b8983ec2', 'b2993bba-0903-45e1-8754-f0cca728f47d',
    // 4.3.9H catalog release 3 (DRAFT, not applied; same rule: an id not yet in the catalog matches
    // nothing): Standing Bent-Knee Calf Raise, Bodyweight Donkey Kick, Side-Lying Hip Abduction,
    // Bodyweight Good Morning. Bodyweight Step-Up needs a step and is a reviewed exclusion.
    '1f5a3ef0-90b7-4838-ad92-fafbee193b7a', '5e8a4b0f-49f8-4934-baf6-5fef814b736f',
    '52a4da76-6108-408d-a98a-ba1efdbc5b7f', '2330c564-65e0-4041-961d-5079b79592cc'
  ];
  freezeDeep(EQUIPMENT_FREE_EXERCISE_IDS);
  var FREE = Object.create(null);
  EQUIPMENT_FREE_EXERCISE_IDS.forEach(function (id) { FREE[id] = true; });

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
    // Negative Chin-Up: the prescribed execution starts from a box or stair ("Stand on a sturdy box or stair
    // tall enough to put your chin over the bar … never jump to the top"), so the support is required, not
    // optional (corrected 2026-12-17; the approved programming hash is unchanged). Also ability-gated.
    '6debc9ed-70d0-4bc2-ae12-819d7c1a90de': [['pull_up_bar', 'step']], // Negative Chin-Up
    // 4.3.9H catalog release 3 (DRAFT, migration not applied). The four equipment-free additions (Bent-Knee
    // Calf Raise, Donkey Kick, Side-Lying Hip Abduction, Bodyweight Good Morning) need nothing: allowlist.
    'a7631ecc-4ea3-475a-99ec-30f03f58020a': [DB], // Suitcase Carry
    'b4b4da00-7f90-49fa-87b5-43fcd13540ec': [['resistance_bands', 'door_anchor', 'ankle_strap']], // Standing Band Hip Adduction (anchor LOW + ankle strap)
    '868bab2c-ac59-4a4b-a08d-d07c3e0d3c6a': [['step']], // Bodyweight Step-Up (a stable elevated surface; not equipment-free)
    '9e8aa6e2-0ce5-4fa8-9b05-ce76c6714ca8': [['resistance_bands', 'door_anchor']], // Band Face Pull (anchor HIGH)
    '75e29e34-abb8-4c5d-b1f0-f894a9777e0d': [['resistance_bands', 'door_anchor', 'ankle_strap']], // Band Glute Kickback (anchor LOW + ankle strap)
    'b907586a-bbb3-4c22-b767-24ba009adf41': [DB], // Floor Dumbbell Fly (floor, no bench)
    // 4.3.9H catalog release 4 (DRAFT, migration not applied; inert until the rows exist). Standing on
    // the band needs no anchor. Cable Front Raise, Plate Front Raise and Cable Upright Row get no entry:
    // gym only (benchmarks/home-catalog-additions-4.js REQUIREMENT_ADDITIONS is the reviewed list).
    '8c09ef4f-58ae-48d4-b7c9-35072a8fdf32': [['resistance_bands']], // Band Front Raise
    '922aec08-32a9-4bb7-a89b-4984e5e99e08': [DB], // Dumbbell Upright Row
    '364b98f9-64fa-44d9-b56e-446ddb63282d': [['resistance_bands']] // Band Upright Row
  });

  // ── Needs nothing, but outside the Program pool ─────────────────────────
  var NO_EQUIPMENT_OUTSIDE_POOL = freezeDeep({
    // An advanced single-leg skill (difficulty advanced; ability-gated in program-variants.js).
    // Shown under the picker's No equipment chip; never added to an approved Program pool.
    '8a56a474-29e1-47b1-a68f-8cb98718223e': 'advanced skill, not reviewed for equipment-free Programs' // Pistol Squat
  });

  // ── Apparatus no home-kit item covers (gym only) ─────────────────────────
  // Bodyweight-classified rows with no REQUIREMENTS entry. Kept gym-only: a home
  // version needs its own review (never broadened without evidence).
  var APPARATUS = freezeDeep({
    'd609a511-99d8-46a2-8dad-674b03c7f1ec': 'Needs parallel bars or a dip station.',             // Dips
    '0d298f82-6688-46ab-82e1-2ea3e914fc84': 'Needs a sturdy plyo box.',                          // Box Jump
    'b0c178b6-bd81-477d-ae23-2a9aa40d67b4': 'Needs a back-extension (hyperextension) bench.',    // Back Extension
    'd75c33fa-5435-47f5-93fc-e796ad22322e': 'Needs a fixed bar or rings at about waist height.', // Inverted Row
    '9d60b74a-91d4-4059-89fa-ac53160ca767': 'Needs an ab wheel.',                                // Ab Wheel Rollout
    'db9208d9-0190-40dd-849b-38724ec9e09d': 'Needs a bench for your upper back.'                 // Single-Leg Hip Thrust
  });

  // ── What a gym lift needs besides its catalog tag (2026-12-30) ──────────
  // Only what the named lift cannot be done without, matching the approved Program equipment copy
  // (program-page.js EQUIPMENT_NOTES: squat rack, benches, trap bar). A lift that is also done without it
  // (Overhead Press from the floor, Skull Crusher on the floor) gets no row. These ids stay kind 'unknown'
  // in physicalRequirement: gym only, exactly as before.
  var GYM_GEAR = freezeDeep({
    'b691b1f7-73a0-415a-854d-41941bdfb5de': ['bench'],            // Bench Press
    '11a1f4e3-88d5-4660-817b-6e904b1a731c': ['adjustable_bench'], // Incline Bench Press
    '9e91fb9f-c790-4890-abad-0a2e4cc13374': ['decline_bench'],    // Decline Bench Press
    '2205e63b-3486-4d1b-bc9d-189ee9d4b3bd': ['bench'],            // Close-Grip Bench Press
    'b7f0edb8-f473-45da-8488-8a325265b26f': ['bench'],            // Smith Machine Bench Press
    'cfdf913e-7079-4756-a830-71d26540ddd8': ['bench'],            // Hip Thrust
    '9e3f944f-fee5-45bc-bd5c-c28dafeb676f': ['bench'],            // Smith Machine Hip Thrust
    '53cd6807-eb7e-4e5f-bccd-d9621176c35c': ['squat_rack'],       // Barbell Back Squat
    '7665f3c7-a2d4-4456-a9fa-000ce24e3ed8': ['squat_rack']        // Front Squat
  });

  // How each home-kit item reads in a note. Pinned by test to ProgramVariants.ITEMS.
  var NOUNS = freezeDeep({
    dumbbells: 'dumbbells', kettlebell: 'a kettlebell', adjustable_bench: 'an adjustable bench',
    flat_bench: 'a flat bench', resistance_bands: 'resistance bands', door_anchor: 'a door anchor',
    ankle_strap: 'an ankle strap', loop_band: 'a loop band', pull_up_bar: 'a pull-up bar',
    sliders: 'sliders (or a towel on a smooth floor)', step: 'a step or sturdy box',
    sturdy_chair: 'a sturdy chair', cardio_machine: 'a cardio machine'
  });
  // The item an exercise's own equipment tag already names, so a note says only what is extra.
  var TAG_ITEM = { dumbbell: 'dumbbells', band: 'resistance_bands', kettlebell: 'kettlebell' };

  var POOL_ID = EQUIPMENT_FREE_EXERCISE_IDS;
  function key(id) { return id == null ? null : String(id); }
  function has(o, id) { var k = key(id); return k !== null && Object.prototype.hasOwnProperty.call(o, k); }

  function isEquipmentFreeId(id) { var k = key(id); return k !== null && FREE[k] === true; }
  function requirementsFor(id) { return has(REQUIREMENTS, id) ? REQUIREMENTS[key(id)] : null; }

  // (2) Physically needs nothing: the pool or the reviewed list outside it. Unknown → false.
  function needsNoEquipmentId(id) { return isEquipmentFreeId(id) || has(NO_EQUIPMENT_OUTSIDE_POOL, id); }

  // (2) The physical requirement: { kind: 'none' } | { kind: 'items', anyOf } |
  // { kind: 'apparatus', note } | { kind: 'unknown' } (not reviewed: gym only, never free).
  function physicalRequirement(id) {
    if (needsNoEquipmentId(id)) return { kind: 'none' };
    if (has(REQUIREMENTS, id)) return { kind: 'items', anyOf: REQUIREMENTS[key(id)] };
    if (has(APPARATUS, id)) return { kind: 'apparatus', note: APPARATUS[key(id)] };
    return { kind: 'unknown' };
  }

  function list(nouns) {
    if (nouns.length <= 1) return nouns.join('');
    return nouns.slice(0, -1).join(', ') + ' and ' + nouns[nouns.length - 1];
  }
  function normTag(tag) {
    var t = String(tag || '').toLowerCase();
    if (/band/.test(t)) return 'band';
    if (/dumbbell/.test(t)) return 'dumbbell';
    if (/kettlebell/.test(t)) return 'kettlebell';
    return t;
  }

  // A plain-language note of what the exercise needs beyond what its equipment tag
  // already says. Derived from the same tables the equipment rule enforces, so the
  // note and the gate cannot disagree. null when nothing extra is needed or nothing
  // is known (a gym exercise's tag already names its equipment).
  function noteFor(id, equipmentTag) {
    var r = physicalRequirement(id);
    if (r.kind === 'apparatus') return r.note;
    if (r.kind !== 'items') return null;
    var own = TAG_ITEM[normTag(equipmentTag)];
    var options = r.anyOf.map(function (allOf) {
      return allOf.filter(function (item) { return item !== own; }).map(function (item) { return NOUNS[item] || item.replace(/_/g, ' '); });
    });
    if (options.some(function (o) { return o.length === 0; })) return null;   // the tag alone is enough for one option
    var seen = {}, phrases = [];
    options.forEach(function (o) { var p = list(o); if (!seen[p]) { seen[p] = true; phrases.push(p); } });
    return 'Needs ' + phrases.join(', or ') + '.';
  }

  /* The equipment a workout uses, in plain words and in the order it is met, for the pre-workout sheet.
   *   list: [{ exercise_id, equipment }], equipment = the catalog tag
   * Reads the tables above. An any-of requirement something else in the workout already covers adds nothing;
   * otherwise the choice is named ("a bench or step"). A row nothing is known about adds nothing, so the line
   * can be short but never claims equipment the workout does not use. */
  var TAG_GEAR = { barbell: 'barbell', dumbbell: 'dumbbells', cable: 'cable machine', machine: 'machines', band: 'resistance_bands',
    smith: 'smith', kettlebell: 'kettlebell' };
  var GEAR = { smith: 'Smith machine', resistance_bands: 'resistance bands', kettlebell: 'kettlebell', door_anchor: 'door anchor', ankle_strap: 'ankle strap',
    loop_band: 'loop band', pull_up_bar: 'pull-up bar', bench: 'bench', flat_bench: 'bench', adjustable_bench: 'adjustable bench', decline_bench: 'decline bench',
    squat_rack: 'squat rack', trap_bar: 'trap bar', step: 'step or sturdy box', sturdy_chair: 'sturdy chair', cardio_machine: 'cardio machine' };
  var APPARATUS_GEAR = freezeDeep({
    'd609a511-99d8-46a2-8dad-674b03c7f1ec': 'dip bars', '0d298f82-6688-46ab-82e1-2ea3e914fc84': 'plyo box',
    'b0c178b6-bd81-477d-ae23-2a9aa40d67b4': 'back-extension bench', 'd75c33fa-5435-47f5-93fc-e796ad22322e': 'low bar or rings',
    '9d60b74a-91d4-4059-89fa-ac53160ca767': 'ab wheel', 'db9208d9-0190-40dd-849b-38724ec9e09d': 'bench'
  });
  var TRAP_BAR_DEADLIFT = '939dc433-4dc7-45ce-bc2a-e1dd5f10405a';
  function gearFor(rows) {
    var out = [], choices = [];
    function word(item) { return GEAR[item] || item.replace(/_/g, ' '); }
    // An adjustable bench does everything a flat one does.
    function covered(item) { return out.indexOf(word(item)) >= 0 || (word(item) === 'bench' && out.indexOf('adjustable bench') >= 0); }
    function add(item) { if (!covered(item)) out.push(word(item)); }
    (rows || []).forEach(function (e) {
      var id = key(e.exercise_id), r = physicalRequirement(id), tag = TAG_GEAR[normTag(e.equipment)];
      if (id === TRAP_BAR_DEADLIFT) return add('trap_bar');
      if (tag && r.kind !== 'none') add(tag);
      if (has(GYM_GEAR, id)) GYM_GEAR[id].forEach(add);
      if (r.kind === 'apparatus') add(APPARATUS_GEAR[id]);
      if (r.kind === 'items') {
        if (r.anyOf.length === 1) r.anyOf[0].forEach(add); else choices.push(r.anyOf);
      }
    });
    choices.forEach(function (anyOf) {
      var left = anyOf.map(function (allOf) { return allOf.filter(function (i) { return !covered(i); }); });
      if (left.some(function (o) { return !o.length; })) return;
      if (left.every(function (o) { return o.length === 1; })) {
        var both = left.map(function (o) { return o[0]; });
        var text = both.indexOf('flat_bench') >= 0 && both.indexOf('step') >= 0 ? 'bench or step' : both.map(word).join(' or ');
        if (out.indexOf(text) < 0) out.push(text);
      } else left[0].forEach(add);
    });
    // "bench" met before an adjustable bench turned up: one bench is enough.
    return out.indexOf('adjustable bench') >= 0 ? out.filter(function (g) { return g !== 'bench'; }) : out;
  }

  var api = {
    EQUIPMENT_FREE_EXERCISE_IDS: EQUIPMENT_FREE_EXERCISE_IDS,   // (4) Program pool
    EQUIPMENT_FREE_PROGRAM_POOL: POOL_ID,                       // (4) the same pool, by its meaning
    NO_EQUIPMENT_OUTSIDE_POOL: NO_EQUIPMENT_OUTSIDE_POOL,       // (2)
    REQUIREMENTS: REQUIREMENTS,                                 // (2)
    APPARATUS: APPARATUS,                                       // (2)
    GYM_GEAR: GYM_GEAR,                                         // (2) for gearFor only
    NOUNS: NOUNS,
    isEquipmentFreeId: isEquipmentFreeId,                       // (4) in the Program pool
    needsNoEquipmentId: needsNoEquipmentId,                     // (2) physically needs nothing
    physicalRequirement: physicalRequirement,
    requirementsFor: requirementsFor,
    noteFor: noteFor,
    gearFor: gearFor
  };
  root.ExerciseRequirements = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
