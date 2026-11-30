/* Glute Builder — workout-length fixtures (Phase 4.3.9G).
 *
 * LIVE (snapshot 2026-11-29): three distinct lower sessions, each stored under
 * several keys — Hip Thrust lead (glute_a = glute_lower_a = session_a =
 * full_body_glute), RDL lead (glute_b = glute_lower_b = session_b) and Squat
 * lead (glute_c = session_c = glute_pump) — and ONE upper session stored as
 * upper, upper_a, upper_b, upper_push_a and upper_pull_a.
 *
 * OWNER-APPROVED (2026-11-29/30), not yet applied: distinct Upper B, Upper Push,
 * Upper Pull, Glute Pump (no bridge burnout) and Full Body Glute; Hip Thrust in
 * Glute B's Cable Pull-Through slot; 2/3-day schedules with Full Body Glute;
 * and the per-session length plans below (30-minute and 45/60/90 priorities). Muscle-building rules: never longer than the chosen length; longer
 * sessions add lifting first; at 90 only, an optional easy walk (8–15 min)
 * may finish the session if time is left. */

const ID = {
  hipThrust: 'cfdf913e-7079-4756-a830-71d26540ddd8', rdl: '425ff2e8-ba5a-4f0c-85b1-6fc86fb3ef9d',
  revLunge: 'd2812c92-d4c6-420c-b2d9-d2c5757871c9', legCurl: '857f62b9-f5e4-4317-a31e-96746815f81b',
  kickback: '75bcf925-81b7-44d7-9582-6376303bf7da', seatedAbd: '11c63aee-e1dd-409a-9d4d-836ed3f22ee4',
  deadBug: '9c8998ab-9713-43f4-940b-5f8feec39d3c', legPress: 'aaa33fcc-dd0b-46e2-9099-8ca74f5ec253',
  bss: '19b2ab5c-b3ad-444c-8d44-a42b3700765a', pullThrough: 'af49030e-c7d6-4854-b14a-32e2e1d9a8b3',
  standAbd: '00ac1d4d-cb22-46ab-89ac-0fb1618110cc', plank: 'c320bf46-9f16-4483-bd2f-9ae9e88b7ad5',
  squat: '53cd6807-eb7e-4e5f-bccd-d9621176c35c', slHipThrust: 'db9208d9-0190-40dd-849b-38724ec9e09d',
  stepUp: 'eb94f2b0-c6a9-443c-a597-e56006fa3127', calf: '0c1546bd-bd09-44e5-a2e1-70f1939d2486',
  dbPress: '1afc0077-569c-4120-aee3-18d821056a15', cableRow: 'a1af028a-ea95-413c-af2a-3ab24b836177',
  dbShoulder: '3180d0e0-3cd1-4bed-b699-cf8cb9a4a2ac', pulldown: '91b39e1b-1fb1-4e0f-9742-e851c61a201d',
  facePull: '8e94d39c-9a50-4a2e-b4ba-7b08cc6f65e4', curl: 'a3882f86-1868-4143-8a8b-494880366993',
  pushdown: '2f5892bb-8050-46de-9978-da3153527c2c', inclineDb: 'd37f2707-82db-4e79-ae7f-e313bd805780',
  ngPulldown: 'a1d03bc5-97cc-40df-9412-bceeab10f668', csDbRow: '1b45741b-4326-4158-ac56-ede5744d3e54',
  lateral: 'd327531a-34fa-4ffa-a019-5bd03db30c57', hammer: 'f19396bd-a73c-442e-a705-9439c6d5b575',
  ohTri: '1b4b6bf8-83df-4c8e-836a-48f1fea82d8d', dbRow: 'c06a8a91-151b-428d-9144-9e9730ca4652',
  walkLunge: 'ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88', gluteBridge: 'ff15ede3-a361-415a-8e20-6a7244bad0b3',
  goblet: '72f1d568-5da2-4351-8bac-9656c99f3557', backExt: 'b0c178b6-bd81-477d-ae23-2a9aa40d67b4',
  walk: '41836fa8-d808-4ca1-893b-39e01c95766b', seatedCalf: 'c48b4a24-86b3-4f7e-9ef8-922642209b91',
};

const ex = (name, id, sets, lo, hi, rest, notes, tracking) =>
  Object.assign({ name, exercise_id: id, sets, reps_low: lo, reps_high: hi, rest_sec: rest, notes: notes || '' },
    tracking ? { tracking } : {});

const HT_NOTE = 'Drive through heels. Squeeze and hold 1 second at the top. Hips do the work — not the lower back.';
const SQ_NOTE = "Sit back and down. Squeeze the glutes at lockout — don't just stand up, finish the movement.";

// ── Live sessions ─────────────────────────────────────────────────────────
const HIP_LEAD = [ex('Hip Thrust', ID.hipThrust, 4, 6, 12, 120, HT_NOTE),
  ex('Romanian Deadlift', ID.rdl, 3, 8, 12, 90, 'Hinge at hips, feel the hamstrings and glutes load.'),
  ex('Reverse Lunge', ID.revLunge, 3, 8, 12, 90, 'Per leg. Control the descent.'),
  ex('Leg Curl', ID.legCurl, 3, 10, 15, 60),
  ex('Cable Kickback', ID.kickback, 3, 12, 15, 60, 'Per leg. Squeeze the glute at peak extension.'),
  ex('Seated Hip Abduction', ID.seatedAbd, 3, 15, 20, 60), ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')];
const RDL_LEAD = [ex('Romanian Deadlift', ID.rdl, 4, 6, 10, 120, 'Hinge at the hips. Bar stays close to the legs. Feel the hamstrings and glutes load on the way down.'),
  ex('Leg Press', ID.legPress, 3, 8, 12, 90, 'Feet high on the platform to bias glutes.'),
  ex('Bulgarian Split Squat', ID.bss, 3, 8, 10, 120, 'Per leg. Front foot far enough forward.'),
  ex('Cable Pull-Through', ID.pullThrough, 3, 12, 15, 60, 'Hip hinge pattern. Drive hips forward at the top.'),
  ex('Leg Curl', ID.legCurl, 3, 10, 15, 60), ex('Standing Hip Abduction', ID.standAbd, 3, 15, 20, 60, 'Per leg.'),
  ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')];
const SQUAT_LEAD = [ex('Barbell Back Squat', ID.squat, 4, 6, 10, 120, SQ_NOTE),
  ex('Single-Leg Hip Thrust', ID.slHipThrust, 3, 10, 12, 90, 'Per leg. Drive through heel, squeeze hard at the top.'),
  ex('Dumbbell Step-Up', ID.stepUp, 3, 10, 12, 90, 'Per leg. Push through the heel of the working leg.'),
  ex('Cable Kickback', ID.kickback, 3, 12, 15, 60, 'Per leg.'), ex('Standing Calf Raise', ID.calf, 3, 15, 20, 60),
  ex('Seated Hip Abduction', ID.seatedAbd, 3, 15, 20, 60), ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')];
const UPPER = [ex('Dumbbell Press', ID.dbPress, 3, 8, 12, 90), ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90),
  ex('Dumbbell Shoulder Press', ID.dbShoulder, 3, 8, 12, 90), ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90),
  ex('Face Pull', ID.facePull, 3, 12, 20, 60), ex('Bicep Curl', ID.curl, 3, 10, 15, 60),
  ex('Tricep Pushdown', ID.pushdown, 3, 10, 15, 60), ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')];

const LIVE = {
  glute_a: HIP_LEAD, glute_lower_a: HIP_LEAD, session_a: HIP_LEAD, full_body_glute: HIP_LEAD,
  glute_b: RDL_LEAD, glute_lower_b: RDL_LEAD, session_b: RDL_LEAD,
  glute_c: SQUAT_LEAD, session_c: SQUAT_LEAD, glute_pump: SQUAT_LEAD,
  upper: UPPER, upper_a: UPPER, upper_b: UPPER, upper_push_a: UPPER, upper_pull_a: UPPER,
};

// ── Proposed sessions (each replaces a copy) ──────────────────────────────
// Glute B keeps the RDL lead and leg press; Hip Thrust takes the Cable
// Pull-Through slot so the RDL day trains the glutes directly even at 30.
const GLUTE_B = RDL_LEAD.map((e) => (e.exercise_id === ID.pullThrough
  ? ex('Hip Thrust', ID.hipThrust, 3, 8, 12, 90, HT_NOTE) : e));

const PROPOSED = {
  glute_b: GLUTE_B, glute_lower_b: GLUTE_B,
  upper_b: [ex('Incline Dumbbell Press', ID.inclineDb, 3, 8, 12, 90), ex('Neutral-Grip Lat Pulldown', ID.ngPulldown, 3, 8, 12, 90),
    ex('Chest-Supported Dumbbell Row', ID.csDbRow, 3, 8, 12, 90), ex('Lateral Raise', ID.lateral, 3, 12, 20, 60),
    ex('Hammer Curl', ID.hammer, 3, 10, 15, 60), ex('Overhead Tricep Extension', ID.ohTri, 3, 10, 15, 60),
    ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')],
  upper_push_a: [ex('Dumbbell Press', ID.dbPress, 3, 8, 12, 90), ex('Dumbbell Shoulder Press', ID.dbShoulder, 3, 8, 12, 90),
    ex('Incline Dumbbell Press', ID.inclineDb, 3, 10, 12, 90), ex('Lateral Raise', ID.lateral, 3, 12, 20, 60),
    ex('Tricep Pushdown', ID.pushdown, 3, 10, 15, 60), ex('Overhead Tricep Extension', ID.ohTri, 2, 10, 15, 60),
    ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')],
  upper_pull_a: [ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90), ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90),
    ex('Dumbbell Row', ID.dbRow, 3, 8, 12, 90, 'Per arm.'), ex('Face Pull', ID.facePull, 3, 12, 20, 60),
    ex('Bicep Curl', ID.curl, 3, 10, 15, 60), ex('Hammer Curl', ID.hammer, 2, 10, 15, 60),
    ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')],
  glute_pump: [ex('Hip Thrust', ID.hipThrust, 3, 12, 15, 75, 'Lighter than Glute A. Pause 2 seconds at the top of every rep.'),
    ex('Walking Lunge', ID.walkLunge, 3, 12, 15, 60, 'Per leg. Long stride, lean slightly forward.'),
    ex('Cable Pull-Through', ID.pullThrough, 3, 15, 20, 60, 'Drive hips forward at the top.'),
    ex('Cable Kickback', ID.kickback, 3, 15, 20, 45, 'Per leg. Squeeze the glute at peak extension.'),
    ex('Seated Hip Abduction', ID.seatedAbd, 3, 20, 25, 45)],
  // Owner decision 2026-11-30: no Glute Bridge burnout — it repeated the hip thrust.
  full_body_glute: [ex('Goblet Squat', ID.goblet, 3, 10, 12, 90, 'Sit into it. Chest tall, knees out.'),
    ex('Single-Leg Hip Thrust', ID.slHipThrust, 3, 10, 12, 90, 'Per leg. Drive through heel, squeeze hard at the top.'),
    ex('Incline Dumbbell Press', ID.inclineDb, 3, 8, 12, 90), ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90),
    ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90), ex('Dumbbell Shoulder Press', ID.dbShoulder, 2, 8, 12, 90),
    ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')],
};

// Sessions as they would be after the proposal (legacy keys keep their copies).
const SESSIONS = Object.assign({}, LIVE, PROPOSED);

const cut = (ref) => ({ cut: ref });
const sets = (ref, to) => ({ sets: ref, to });
const add = (exercise) => ({ exercise });
const WALK = () => ex('Incline Treadmill Walk', ID.walk, 1, 480, 900, 0,
  'Optional easy cardio: up to 15 min at a pace you can talk at.', 'time');
// Walk rule: optional, 90 minutes only, always last. It is the last add step, so
// it is considered only after the planned lifting is in; it is added only when at
// least 8 minutes (plus the changeover) remain, and it never runs past 15 minutes.
// If more than 15 minutes remain, the session shows its honest, shorter estimate.
const addWalk = () => ({ exercise: WALK(), fromLength: 90 });

// Longer sessions add hamstrings, quads, calves and core — not more thrusts,
// bridges, kickbacks or abductions (owner review 2026-11-30). One extra Hip
// Thrust set (the main lift) is the last lifting step, so it only lands at 90.
const P_HIP = { essential: [ID.hipThrust, ID.rdl], minSets: { [ID.hipThrust]: 3, [ID.rdl]: 2 },
  // At 30 the reverse lunge outlasts the kickback so the week keeps a single-leg pattern.
  trim: [sets(ID.seatedAbd, 2), sets(ID.legCurl, 2), cut(ID.legCurl), sets(ID.kickback, 2), sets(ID.revLunge, 2),
    sets(ID.deadBug, 2), cut(ID.seatedAbd), cut(ID.kickback), sets(ID.rdl, 2), cut(ID.revLunge)],
  add: [sets(ID.legCurl, 4), add(ex('Leg Extension', 'e3b57420-d4b6-4f4a-9045-4ad9419ee788', 3, 12, 15, 60)), add(ex('Standing Calf Raise', ID.calf, 3, 12, 20, 60)),
    add(ex('Cable Crunch', '5e02a1cf-e84c-47ae-943d-e01a5ffc7575', 3, 10, 15, 60)), sets(ID.hipThrust, 5), addWalk()] };
const P_RDL = { essential: [ID.rdl, ID.legPress, ID.hipThrust], minSets: { [ID.rdl]: 3, [ID.legPress]: 2, [ID.hipThrust]: 2 },
  // Accessories go first; the hip thrust, leg press and RDL keep their full rest.
  trim: [sets(ID.standAbd, 2), sets(ID.legCurl, 2), cut(ID.legCurl), sets(ID.plank, 2), sets(ID.bss, 2),
    cut(ID.standAbd), cut(ID.bss), cut(ID.plank), sets(ID.legPress, 2), sets(ID.hipThrust, 2), sets(ID.rdl, 3)],
  // No extra hinge, thrust or abduction: hamstrings, quads, calves and core instead.
  add: [sets(ID.legCurl, 4), add(ex('Leg Extension', 'e3b57420-d4b6-4f4a-9045-4ad9419ee788', 3, 12, 15, 60)), add(ex('Seated Calf Raise', ID.seatedCalf, 3, 12, 20, 60)),
    sets(ID.legPress, 4), add(ex('Cable Crunch', '5e02a1cf-e84c-47ae-943d-e01a5ffc7575', 3, 10, 15, 60)), addWalk()] };
const P_SQUAT = { essential: [ID.squat, ID.slHipThrust], minSets: { [ID.squat]: 3, [ID.slHipThrust]: 2 },
  trim: [cut(ID.calf), sets(ID.seatedAbd, 2), sets(ID.kickback, 2), sets(ID.stepUp, 2), sets(ID.plank, 2),
    cut(ID.seatedAbd), cut(ID.stepUp), cut(ID.kickback)],
  add: [sets(ID.squat, 5), add(ex('Romanian Deadlift', ID.rdl, 3, 8, 12, 90)), sets(ID.slHipThrust, 4),
    sets(ID.kickback, 4), add(ex('Leg Curl', ID.legCurl, 3, 10, 15, 60)), addWalk()] };
const P_UPPER = { essential: [ID.dbPress, ID.cableRow], minSets: { [ID.dbPress]: 3, [ID.cableRow]: 3 },
  trim: [sets(ID.curl, 2), sets(ID.pushdown, 2), cut(ID.facePull), sets(ID.dbShoulder, 2), sets(ID.pulldown, 2),
    cut(ID.curl), cut(ID.pushdown), sets(ID.plank, 2), cut(ID.pulldown)],
  add: [sets(ID.dbPress, 4), sets(ID.cableRow, 4), add(ex('Lateral Raise', ID.lateral, 3, 12, 20, 60)),
    sets(ID.pulldown, 4), sets(ID.dbShoulder, 4), add(ex('Hammer Curl', ID.hammer, 2, 10, 15, 60)), addWalk()] };

// Plans only for the keys the proposed schedules use. Legacy keys (session_a/b/c,
// upper) and the now-unscheduled glute_c keep their stored content and no plan.
const PLANS = {
  glute_a: P_HIP, glute_lower_a: P_HIP,
  glute_b: P_RDL, glute_lower_b: P_RDL,
  glute_c: P_SQUAT,   // fixture only: not stored, Glute C leaves the schedules
  upper_a: P_UPPER,
  upper_b: { essential: [ID.inclineDb, ID.ngPulldown], minSets: { [ID.inclineDb]: 3, [ID.ngPulldown]: 3 },
    trim: [sets(ID.hammer, 2), sets(ID.ohTri, 2), sets(ID.lateral, 2), cut(ID.hammer), cut(ID.ohTri), sets(ID.csDbRow, 2),
      sets(ID.deadBug, 2), cut(ID.lateral)],
    add: [sets(ID.inclineDb, 4), sets(ID.ngPulldown, 4), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60)),
      sets(ID.csDbRow, 4), sets(ID.lateral, 4), add(ex('Tricep Pushdown', ID.pushdown, 2, 10, 15, 60)),
      sets(ID.hammer, 4), sets(ID.ohTri, 4), add(ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90)), addWalk()] },
  upper_push_a: { essential: [ID.dbPress, ID.dbShoulder], minSets: { [ID.dbPress]: 3, [ID.dbShoulder]: 3 },
    trim: [cut(ID.ohTri), sets(ID.pushdown, 2), sets(ID.lateral, 2), sets(ID.inclineDb, 2), cut(ID.pushdown),
      sets(ID.plank, 2), cut(ID.inclineDb)],
    add: [sets(ID.dbPress, 4), sets(ID.lateral, 4), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60)),
      sets(ID.dbShoulder, 4), sets(ID.inclineDb, 4), sets(ID.ohTri, 3),
      add(ex('Triceps Kickback', '62d76b3c-e7ee-4cfe-871d-f302d0b6bf72', 3, 12, 15, 60)), sets(ID.pushdown, 4),
      add(ex('Cable Lateral Raise', '0a93b1f0-8548-4290-bf58-0fdb6a6db3bd', 3, 12, 20, 60)), addWalk()] },
  upper_pull_a: { essential: [ID.pulldown, ID.cableRow], minSets: { [ID.pulldown]: 3, [ID.cableRow]: 3 },
    trim: [cut(ID.hammer), sets(ID.curl, 2), sets(ID.facePull, 2), sets(ID.dbRow, 2), cut(ID.curl), sets(ID.deadBug, 2),
      cut(ID.dbRow)],
    // One extra set on each main pull, then rear delts and arms — no stacked rows or pulldowns.
    add: [sets(ID.pulldown, 4), sets(ID.cableRow, 4), add(ex('Reverse Pec Deck', 'e13b981a-d39c-498a-9db2-419c9f953126', 3, 12, 20, 60)),
      sets(ID.hammer, 3), add(ex('Incline Dumbbell Curl', '820e77e6-ea59-4767-987f-618f6f7cfc01', 3, 10, 12, 60)),
      sets(ID.facePull, 4), sets(ID.curl, 4), addWalk()] },
  // Glute Pump stays the light day (it comes right before Full Body Glute in the
  // 6-day week): longer sessions add NO glute work, only light hamstring, quad,
  // calf and core sets.
  glute_pump: { essential: [ID.hipThrust, ID.walkLunge], minSets: { [ID.hipThrust]: 3, [ID.walkLunge]: 2 },
    trim: [sets(ID.seatedAbd, 2), sets(ID.kickback, 2), sets(ID.pullThrough, 2), cut(ID.seatedAbd), sets(ID.walkLunge, 2)],
    add: [add(ex('Leg Curl', ID.legCurl, 3, 12, 15, 60)), add(ex('Leg Extension', 'e3b57420-d4b6-4f4a-9045-4ad9419ee788', 3, 15, 20, 45)),
      add(ex('Standing Calf Raise', ID.calf, 3, 15, 20, 45)), add(ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')),
      sets(ID.legCurl, 4), addWalk()] },
  // Row and incline press are the required upper work at 30 (2- and 3-day weeks
  // get a press and a row even at 30); the pulldown is the first upper lift back.
  full_body_glute: { essential: [ID.goblet, ID.slHipThrust, ID.inclineDb, ID.cableRow],
    minSets: { [ID.goblet]: 2, [ID.slHipThrust]: 2, [ID.inclineDb]: 2, [ID.cableRow]: 2 },
    trim: [sets(ID.plank, 2), sets(ID.pulldown, 2), sets(ID.cableRow, 2), cut(ID.dbShoulder), sets(ID.goblet, 2),
      sets(ID.slHipThrust, 2), cut(ID.pulldown), sets(ID.inclineDb, 2), cut(ID.plank)],
    // The day after Glute Pump: longer sessions add upper body and calves, not glute work.
    add: [sets(ID.dbShoulder, 3), add(ex('Lateral Raise', ID.lateral, 3, 12, 20, 60)), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60)),
      add(ex('Bicep Curl', ID.curl, 2, 10, 15, 60)), add(ex('Tricep Pushdown', ID.pushdown, 2, 10, 15, 60)),
      sets(ID.goblet, 4), add(ex('Standing Calf Raise', ID.calf, 3, 12, 20, 60)), addWalk()] },
};
// Never longer than the chosen length, and use the whole length when it grows.
new Set(Object.values(PLANS)).forEach((p) => { p.overToleranceSec = 0; p.fillToTarget = true; });

// Proposed schedules: 2 and 3 days gain upper-body work through Full Body Glute;
// 4–6 days keep today's keys (whose content changes above).
const SCHEDULE = {
  2: ['glute_a', 'full_body_glute'],
  3: ['glute_a', 'glute_b', 'full_body_glute'],
  4: ['glute_lower_a', 'upper_a', 'glute_lower_b', 'upper_b'],
  5: ['glute_lower_a', 'upper_push_a', 'glute_lower_b', 'upper_pull_a', 'glute_pump'],
  6: ['glute_lower_a', 'upper_push_a', 'glute_lower_b', 'upper_pull_a', 'glute_pump', 'full_body_glute'],
};

const CORE = [ID.plank, ID.deadBug];
// Compound lifts that also load the glutes (squats, hinges, lunges) — reported apart.
const GLUTE_COMPOUND = [ID.squat, ID.goblet, ID.legPress, ID.rdl, ID.revLunge, ID.bss, ID.walkLunge, ID.stepUp];
const GLUTE_PRIMARY = [ID.hipThrust, ID.slHipThrust, ID.gluteBridge, ID.kickback, ID.pullThrough, ID.seatedAbd, ID.standAbd, ID.backExt];

// Movement pattern per exercise, a snapshot of exercises.movement_pattern (2026-11-29).
const PATTERN = {"72f1d568-5da2-4351-8bac-9656c99f3557": "squat", "aaa33fcc-dd0b-46e2-9099-8ca74f5ec253": "squat", "ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88": "lunge", "c320bf46-9f16-4483-bd2f-9ae9e88b7ad5": "core", "2b30eeef-8550-44ea-8190-67bdeab5c724": "isolation", "2fc0c511-e456-4275-8cf8-15ebda4a7028": "isolation", "0c1546bd-bd09-44e5-a2e1-70f1939d2486": "isolation", "c48b4a24-86b3-4f7e-9ef8-922642209b91": "isolation", "ced48a22-86f4-445c-a0c7-1e490791dbb4": "carry", "41836fa8-d808-4ca1-893b-39e01c95766b": "gait", "ced6dc23-e063-4dad-a460-1e3f7b034613": "horizontal_pull", "89ccfccf-3e25-4c79-9417-c4086d5f0921": "horizontal_pull", "a3882f86-1868-4143-8a8b-494880366993": "isolation", "f19396bd-a73c-442e-a705-9439c6d5b575": "isolation", "9c8998ab-9713-43f4-940b-5f8feec39d3c": "core", "cfdf913e-7079-4756-a830-71d26540ddd8": "hinge", "425ff2e8-ba5a-4f0c-85b1-6fc86fb3ef9d": "hinge", "8e94d39c-9a50-4a2e-b4ba-7b08cc6f65e4": "horizontal_pull", "a1af028a-ea95-413c-af2a-3ab24b836177": "horizontal_pull", "1afc0077-569c-4120-aee3-18d821056a15": "horizontal_push", "d37f2707-82db-4e79-ae7f-e313bd805780": "horizontal_push", "19b2ab5c-b3ad-444c-8d44-a42b3700765a": "lunge", "e3b57420-d4b6-4f4a-9045-4ad9419ee788": "isolation", "a7942454-736c-4d84-980d-39b40298a1b2": "lunge", "1b4b6bf8-83df-4c8e-836a-48f1fea82d8d": "isolation", "91b39e1b-1fb1-4e0f-9742-e851c61a201d": "vertical_pull", "3180d0e0-3cd1-4bed-b699-cf8cb9a4a2ac": "vertical_push", "d327531a-34fa-4ffa-a019-5bd03db30c57": "isolation", "a1d03bc5-97cc-40df-9412-bceeab10f668": "vertical_pull", "6537df39-e313-4679-93b1-946f906667d5": "vertical_push", "0a93b1f0-8548-4290-bf58-0fdb6a6db3bd": "isolation", "e13b981a-d39c-498a-9db2-419c9f953126": "isolation", "820e77e6-ea59-4767-987f-618f6f7cfc01": "isolation", "0f482fbe-5898-4d19-b66c-619a49e7983a": "isolation", "5e02a1cf-e84c-47ae-943d-e01a5ffc7575": "core", "857f62b9-f5e4-4317-a31e-96746815f81b": "isolation", "c06a8a91-151b-428d-9144-9e9730ca4652": "horizontal_pull", "5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5": "core", "2f5892bb-8050-46de-9978-da3153527c2c": "isolation", "53cd6807-eb7e-4e5f-bccd-d9621176c35c": "squat", "b0c178b6-bd81-477d-ae23-2a9aa40d67b4": "hinge", "ff15ede3-a361-415a-8e20-6a7244bad0b3": "hinge", "da2d9535-6e82-4790-84c9-8e1a0d549718": "hinge", "75bcf925-81b7-44d7-9582-6376303bf7da": "isolation", "af49030e-c7d6-4854-b14a-32e2e1d9a8b3": "hinge", "11c63aee-e1dd-409a-9d4d-836ed3f22ee4": "isolation", "db9208d9-0190-40dd-849b-38724ec9e09d": "hinge", "00ac1d4d-cb22-46ab-89ac-0fb1618110cc": "isolation", "eb94f2b0-c6a9-443c-a597-e56006fa3127": "lunge", "d2812c92-d4c6-420c-b2d9-d2c5757871c9": "lunge", "5507d975-d03b-48ac-b461-821cd91d8663": "isolation", "1b45741b-4326-4158-ac56-ede5744d3e54": "horizontal_pull", "ba29c34a-4443-49e8-8aa3-5024311fb31f": "vertical_pull", "62d76b3c-e7ee-4cfe-871d-f302d0b6bf72": "isolation"};

module.exports = { ID, LIVE, PROPOSED, SESSIONS, PLANS, SCHEDULE, CORE, GLUTE_PRIMARY, GLUTE_COMPOUND, PATTERN };
