/* 90-Day Fat Loss Blueprint — workout-length fixtures (Phase 4.3.9G).
 *
 * SESSIONS: read-only snapshot of the live `fat_loss_blueprint` Routines taken
 * 2026-11-29, with one owner-approved content change (2026-11-29): Full Body B's
 * Tricep Pushdown 2 × 10–15 becomes Dumbbell Shoulder Press 3 × 8–12, so the
 * 2-day week presses overhead. push_a/push_b, pull_a/pull_b, legs_a/legs_b are identical to
 * push, pull and legs live, so they alias those sessions here.
 *
 * PLANS: direction and rules owner-approved 2026-11-29; exact rows under review,
 * stored nowhere. Every Blueprint plan sets overToleranceSec: 0, so a session
 * never runs longer than the length the user chose. Fat-loss rule: short
 * sessions keep the main lifts; longer sessions add conditioning first (an easy
 * Incline Treadmill Walk that flexes between 10 and 25 minutes), then extra
 * sets and accessories. */

const ID = {
  dbPress: '1afc0077-569c-4120-aee3-18d821056a15', cableRow: 'a1af028a-ea95-413c-af2a-3ab24b836177',
  dbShoulder: '3180d0e0-3cd1-4bed-b699-cf8cb9a4a2ac', pulldown: '91b39e1b-1fb1-4e0f-9742-e851c61a201d',
  pushdown: '2f5892bb-8050-46de-9978-da3153527c2c', curl: 'a3882f86-1868-4143-8a8b-494880366993',
  plank: 'c320bf46-9f16-4483-bd2f-9ae9e88b7ad5', goblet: '72f1d568-5da2-4351-8bac-9656c99f3557',
  rdl: '425ff2e8-ba5a-4f0c-85b1-6fc86fb3ef9d', split: 'a7942454-736c-4d84-980d-39b40298a1b2',
  legCurl: '857f62b9-f5e4-4317-a31e-96746815f81b', calf: '0c1546bd-bd09-44e5-a2e1-70f1939d2486',
  deadBug: '9c8998ab-9713-43f4-940b-5f8feec39d3c', inclineDb: 'd37f2707-82db-4e79-ae7f-e313bd805780',
  lateral: 'd327531a-34fa-4ffa-a019-5bd03db30c57', hammer: 'f19396bd-a73c-442e-a705-9439c6d5b575',
  ohTri: '1b4b6bf8-83df-4c8e-836a-48f1fea82d8d', legPress: 'aaa33fcc-dd0b-46e2-9099-8ca74f5ec253',
  bss: '19b2ab5c-b3ad-444c-8d44-a42b3700765a', hipThrust: 'cfdf913e-7079-4756-a830-71d26540ddd8',
  seatedCalf: 'c48b4a24-86b3-4f7e-9ef8-922642209b91', hkr: '5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5',
  dbRow: 'c06a8a91-151b-428d-9144-9e9730ca4652', facePull: '8e94d39c-9a50-4a2e-b4ba-7b08cc6f65e4',
  farmer: 'ced48a22-86f4-445c-a0c7-1e490791dbb4', walk: '41836fa8-d808-4ca1-893b-39e01c95766b',
};

const ex = (name, id, sets, lo, hi, rest, notes, tracking) =>
  Object.assign({ name, exercise_id: id, sets, reps_low: lo, reps_high: hi, rest_sec: rest, notes: notes || '' },
    tracking ? { tracking } : {});

const SESSIONS = {
  upper_a: [ex('Dumbbell Press', ID.dbPress, 3, 6, 10, 90, 'Control the lowering phase. 1-2 reps in reserve.'),
    ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90, 'Drive elbows back, hold 1 second at peak.'),
    ex('Dumbbell Shoulder Press', ID.dbShoulder, 3, 8, 12, 90),
    ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90, 'Full stretch at top, pull to upper chest.'),
    ex('Tricep Pushdown', ID.pushdown, 3, 10, 15, 60), ex('Bicep Curl', ID.curl, 3, 10, 15, 60),
    ex('Plank', ID.plank, 3, 30, 60, 60, 'Hold for 30-60 seconds.', 'time')],
  lower_a: [ex('Goblet Squat', ID.goblet, 3, 6, 10, 90, 'Sit into it. Chest tall, knees out.'),
    ex('Romanian Deadlift', ID.rdl, 3, 8, 12, 90, 'Hinge from the hip, keep bar close to legs.'),
    ex('Split Squat', ID.split, 3, 8, 12, 90, 'Per leg. Control the descent.'),
    ex('Leg Curl', ID.legCurl, 3, 10, 15, 60),
    ex('Standing Calf Raise', ID.calf, 3, 12, 20, 60, 'Full range — all the way up, all the way down.'),
    ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side. Slow and controlled.')],
  upper_b: [ex('Incline Dumbbell Press', ID.inclineDb, 3, 6, 10, 90), ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90),
    ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90), ex('Lateral Raise', ID.lateral, 3, 12, 20, 60, 'Control up and down. No swinging.'),
    ex('Hammer Curl', ID.hammer, 3, 10, 15, 60), ex('Overhead Tricep Extension', ID.ohTri, 3, 10, 15, 60),
    ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')],
  lower_b: [ex('Leg Press', ID.legPress, 3, 6, 10, 90, 'Full depth. Feet shoulder-width.'), ex('Romanian Deadlift', ID.rdl, 3, 8, 12, 90),
    ex('Bulgarian Split Squat', ID.bss, 3, 8, 12, 90, 'Per leg. Front foot far enough forward.'),
    ex('Hip Thrust', ID.hipThrust, 3, 10, 15, 60, 'Squeeze glutes at the top.'),
    ex('Seated Calf Raise', ID.seatedCalf, 3, 12, 20, 60), ex('Hanging Knee Raise', ID.hkr, 3, 10, 15, 60)],
  push: [ex('Dumbbell Press', ID.dbPress, 3, 6, 10, 90), ex('Dumbbell Shoulder Press', ID.dbShoulder, 3, 8, 12, 90),
    ex('Incline Dumbbell Press', ID.inclineDb, 3, 8, 12, 90), ex('Lateral Raise', ID.lateral, 3, 12, 20, 60),
    ex('Tricep Pushdown', ID.pushdown, 3, 10, 15, 60), ex('Overhead Tricep Extension', ID.ohTri, 3, 10, 15, 60),
    ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')],
  pull: [ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90), ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90),
    ex('Dumbbell Row', ID.dbRow, 3, 8, 12, 90, 'Per arm.'), ex('Face Pull', ID.facePull, 3, 12, 20, 60, 'Pull to forehead, elbows high.'),
    ex('Bicep Curl', ID.curl, 3, 10, 15, 60), ex('Hammer Curl', ID.hammer, 3, 10, 15, 60), ex('Hanging Knee Raise', ID.hkr, 3, 10, 15, 60)],
  legs: [ex('Goblet Squat', ID.goblet, 3, 6, 10, 90), ex('Romanian Deadlift', ID.rdl, 3, 8, 12, 90),
    ex('Split Squat', ID.split, 3, 8, 12, 90, 'Per leg.'), ex('Leg Curl', ID.legCurl, 3, 10, 15, 60),
    ex('Standing Calf Raise', ID.calf, 3, 12, 20, 60), ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')],
  full_a: [ex('Goblet Squat', ID.goblet, 3, 6, 10, 90), ex('Dumbbell Press', ID.dbPress, 3, 6, 10, 90),
    ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90), ex('Romanian Deadlift', ID.rdl, 3, 8, 12, 90),
    ex('Bicep Curl', ID.curl, 2, 10, 15, 60), ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')],
  full_b: [ex('Split Squat', ID.split, 3, 8, 12, 90, 'Per leg.'), ex('Incline Dumbbell Press', ID.inclineDb, 3, 6, 10, 90),
    ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90), ex('Hip Thrust', ID.hipThrust, 3, 8, 12, 90),
    ex('Dumbbell Shoulder Press', ID.dbShoulder, 3, 8, 12, 90), ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')],
  full_c: [ex('Leg Press', ID.legPress, 3, 6, 10, 90), ex('Dumbbell Shoulder Press', ID.dbShoulder, 3, 8, 12, 90),
    ex('Dumbbell Row', ID.dbRow, 3, 8, 12, 90, 'Per arm.'), ex('Leg Curl', ID.legCurl, 3, 10, 15, 60),
    ex('Lateral Raise', ID.lateral, 2, 12, 20, 60), ex('Farmer Carry', ID.farmer, 3, 30, 40, 60, 'Walk 30-40 seconds per set.', 'time')],
};
['push', 'pull', 'legs'].forEach((k) => { SESSIONS[k + '_a'] = SESSIONS[k]; });

Object.assign(ID, {
  machinePress: '6537df39-e313-4679-93b1-946f906667d5', pecDeck: '2fc0c511-e456-4275-8cf8-15ebda4a7028',
  cableLateral: '0a93b1f0-8548-4290-bf58-0fdb6a6db3bd', rope: '0f482fbe-5898-4d19-b66c-619a49e7983a',
  cableCrunch: '5e02a1cf-e84c-47ae-943d-e01a5ffc7575', ngPulldown: 'a1d03bc5-97cc-40df-9412-bceeab10f668',
  csRow: '89ccfccf-3e25-4c79-9417-c4086d5f0921', saCableRow: 'ced6dc23-e063-4dad-a460-1e3f7b034613',
  revPec: 'e13b981a-d39c-498a-9db2-419c9f953126', incCurl: '820e77e6-ea59-4767-987f-618f6f7cfc01',
  seatedCurl: '2b30eeef-8550-44ea-8190-67bdeab5c724', walkLunge: 'ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88',
});

// PROPOSED distinct B sessions (same idea as Muscle Gain's, Blueprint volume: 3 sets, 60–90 s rest).
SESSIONS.push_b = [ex('Incline Dumbbell Press', ID.inclineDb, 3, 8, 12, 90), ex('Machine Shoulder Press', ID.machinePress, 3, 8, 12, 90),
  ex('Pec Deck', ID.pecDeck, 3, 10, 15, 60), ex('Cable Lateral Raise', ID.cableLateral, 3, 12, 20, 60),
  ex('Rope Pushdown', ID.rope, 3, 10, 15, 60), ex('Cable Crunch', ID.cableCrunch, 3, 10, 15, 60)];
SESSIONS.pull_b = [ex('Neutral-Grip Lat Pulldown', ID.ngPulldown, 3, 8, 12, 90), ex('Chest-Supported Row', ID.csRow, 3, 8, 12, 90),
  ex('Single-Arm Cable Row', ID.saCableRow, 3, 10, 12, 60), ex('Reverse Pec Deck', ID.revPec, 3, 12, 20, 60),
  ex('Incline Dumbbell Curl', ID.incCurl, 3, 10, 12, 60), ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')];
SESSIONS.legs_b = [ex('Leg Press', ID.legPress, 3, 8, 12, 90), ex('Hip Thrust', ID.hipThrust, 3, 8, 12, 90),
  ex('Walking Lunge', ID.walkLunge, 3, 10, 12, 90, 'Per leg.'), ex('Seated Leg Curl', ID.seatedCurl, 3, 10, 15, 60),
  ex('Seated Calf Raise', ID.seatedCalf, 3, 12, 20, 60), ex('Plank', ID.plank, 3, 30, 60, 60, '', 'time')];

const cut = (ref) => ({ cut: ref });
const sets = (ref, to) => ({ sets: ref, to });
const add = (exercise) => ({ exercise });
// The walk is added only at 60 and 90 (owner decision 2026-11-29).
const addWalk = () => ({ exercise: WALK(), fromLength: 60 });
// Conditioning that leads every fat-loss add list: easy incline walk, 8–25 min
// (8 so it still fits after a full 50-minute lift at 60).
const WALK = () => ex('Incline Treadmill Walk', ID.walk, 1, 480, 1500, 0,
  'Optional easy conditioning: up to 25 min at a brisk pace you can still talk at.', 'time');

const PLANS = {
  upper_a: { essential: [ID.dbPress, ID.cableRow], minSets: { [ID.dbPress]: 3, [ID.cableRow]: 3 },
    trim: [cut(ID.plank), sets(ID.curl, 2), sets(ID.pushdown, 2), cut(ID.curl), sets(ID.dbShoulder, 2), sets(ID.pulldown, 2), cut(ID.pushdown), cut(ID.dbShoulder)],
    add: [addWalk(), sets(ID.dbPress, 4), sets(ID.cableRow, 4), add(ex('Lateral Raise', ID.lateral, 3, 12, 20, 60)), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60)),
      sets(ID.dbShoulder, 4), sets(ID.pulldown, 4), add(ex('Hammer Curl', ID.hammer, 2, 10, 15, 60))] },
  lower_a: { essential: [ID.goblet, ID.rdl], minSets: { [ID.goblet]: 3, [ID.rdl]: 3 },
    trim: [sets(ID.calf, 2), sets(ID.legCurl, 2), cut(ID.calf), sets(ID.split, 2), sets(ID.deadBug, 2), cut(ID.legCurl), cut(ID.split), cut(ID.deadBug)],
    add: [addWalk(), sets(ID.goblet, 4), sets(ID.rdl, 4), add(ex('Hip Thrust', ID.hipThrust, 3, 10, 15, 60)), add(ex('Farmer Carry', ID.farmer, 3, 30, 40, 60, 'Walk 30-40 seconds per set.', 'time')),
      sets(ID.split, 4), sets(ID.legCurl, 4)] },
  upper_b: { essential: [ID.inclineDb, ID.cableRow], minSets: { [ID.inclineDb]: 3, [ID.cableRow]: 3 },
    trim: [cut(ID.plank), sets(ID.hammer, 2), sets(ID.ohTri, 2), cut(ID.hammer), sets(ID.lateral, 2), cut(ID.ohTri), sets(ID.pulldown, 2), cut(ID.lateral)],
    add: [addWalk(), sets(ID.inclineDb, 4), sets(ID.pulldown, 4), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60)), add(ex('Dumbbell Row', ID.dbRow, 3, 8, 12, 90, 'Per arm.')),
      sets(ID.cableRow, 4), sets(ID.lateral, 4)] },
  lower_b: { essential: [ID.legPress, ID.rdl], minSets: { [ID.legPress]: 3, [ID.rdl]: 3 },
    trim: [cut(ID.hkr), sets(ID.seatedCalf, 2), sets(ID.hipThrust, 2), cut(ID.seatedCalf), sets(ID.bss, 2), cut(ID.hipThrust), cut(ID.bss)],
    add: [addWalk(), sets(ID.legPress, 4), sets(ID.rdl, 4), add(ex('Leg Curl', ID.legCurl, 3, 10, 15, 60)), add(ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')),
      sets(ID.bss, 4), sets(ID.hipThrust, 4)] },
  push: { essential: [ID.dbPress, ID.dbShoulder], minSets: { [ID.dbPress]: 3, [ID.dbShoulder]: 3 },
    trim: [cut(ID.plank), cut(ID.ohTri), sets(ID.pushdown, 2), sets(ID.lateral, 2), sets(ID.inclineDb, 2), cut(ID.pushdown), cut(ID.inclineDb), cut(ID.lateral)],
    add: [addWalk(), sets(ID.dbPress, 4), sets(ID.lateral, 4), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60)),
      sets(ID.dbShoulder, 4), sets(ID.inclineDb, 4)] },
  pull: { essential: [ID.pulldown, ID.cableRow], minSets: { [ID.pulldown]: 3, [ID.cableRow]: 3 },
    trim: [cut(ID.hkr), cut(ID.hammer), sets(ID.curl, 2), sets(ID.facePull, 2), sets(ID.dbRow, 2), cut(ID.curl), cut(ID.facePull), cut(ID.dbRow)],
    add: [addWalk(), sets(ID.pulldown, 4), sets(ID.cableRow, 4), add(ex('Farmer Carry', ID.farmer, 3, 30, 40, 60, 'Walk 30-40 seconds per set.', 'time')),
      sets(ID.dbRow, 4), sets(ID.facePull, 4)] },
  legs: { essential: [ID.goblet, ID.rdl], minSets: { [ID.goblet]: 3, [ID.rdl]: 3 },
    trim: [sets(ID.calf, 2), sets(ID.legCurl, 2), cut(ID.calf), sets(ID.split, 2), sets(ID.deadBug, 2), cut(ID.legCurl), cut(ID.split), cut(ID.deadBug)],
    add: [addWalk(), sets(ID.goblet, 4), sets(ID.rdl, 4), add(ex('Hip Thrust', ID.hipThrust, 3, 10, 15, 60)),
      sets(ID.legCurl, 4), add(ex('Farmer Carry', ID.farmer, 3, 30, 40, 60, 'Walk 30-40 seconds per set.', 'time')),
      sets(ID.split, 4), add(ex('Leg Extension', 'e3b57420-d4b6-4f4a-9045-4ad9419ee788', 3, 12, 15, 60))] },
  // Romanian Deadlift is the only hinge in the 2- and 3-day weeks at 30 min, so it is a main lift here.
  full_a: { essential: [ID.goblet, ID.dbPress, ID.cableRow, ID.rdl], minSets: { [ID.goblet]: 2, [ID.dbPress]: 3, [ID.cableRow]: 3, [ID.rdl]: 2 },
    trim: [cut(ID.curl), sets(ID.rdl, 2), sets(ID.plank, 2), sets(ID.goblet, 2), cut(ID.plank)],
    add: [addWalk(), sets(ID.rdl, 4), add(ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90)), add(ex('Lateral Raise', ID.lateral, 3, 12, 20, 60)),
      sets(ID.goblet, 4), sets(ID.cableRow, 4)] },
  // At 30 the shoulder press replaces the incline press (Full Body A covers
  // horizontal pressing); at 45+ both stay. Dead Bug is the week's core at 30.
  full_b: { essential: [ID.split, ID.pulldown, ID.dbShoulder, ID.deadBug],
    minSets: { [ID.split]: 2, [ID.pulldown]: 3, [ID.dbShoulder]: 3, [ID.deadBug]: 2 },
    trim: [sets(ID.hipThrust, 2), cut(ID.hipThrust), sets(ID.inclineDb, 2), cut(ID.inclineDb), sets(ID.deadBug, 2), sets(ID.split, 2)],
    add: [addWalk(), sets(ID.hipThrust, 4), add(ex('Seated Cable Row', ID.cableRow, 3, 8, 12, 90)), sets(ID.inclineDb, 4),
      add(ex('Bicep Curl', ID.curl, 2, 10, 15, 60)), add(ex('Leg Curl', ID.legCurl, 3, 10, 15, 60)),
      add(ex('Standing Calf Raise', ID.calf, 3, 12, 20, 60)),
      sets(ID.pulldown, 4), sets(ID.split, 4)] },
  full_c: { essential: [ID.legPress, ID.dbShoulder, ID.dbRow], minSets: { [ID.legPress]: 3, [ID.dbShoulder]: 3, [ID.dbRow]: 3 },
    trim: [cut(ID.lateral), sets(ID.legCurl, 2), sets(ID.farmer, 2), cut(ID.legCurl)],
    add: [addWalk(), sets(ID.legPress, 4), add(ex('Incline Dumbbell Press', ID.inclineDb, 3, 8, 12, 90)), add(ex('Dead Bug', ID.deadBug, 3, 10, 15, 60, 'Per side.')),
      add(ex('Lat Pulldown', ID.pulldown, 3, 8, 12, 90)), sets(ID.dbShoulder, 4), add(ex('Hip Thrust', ID.hipThrust, 3, 10, 15, 60))] },
};
['push', 'pull', 'legs'].forEach((k) => { PLANS[k + '_a'] = PLANS[k]; });

PLANS.push_b = { essential: [ID.inclineDb, ID.machinePress], minSets: { [ID.inclineDb]: 3, [ID.machinePress]: 3 },
  trim: [cut(ID.cableCrunch), sets(ID.rope, 2), sets(ID.pecDeck, 2), sets(ID.cableLateral, 2), cut(ID.rope), cut(ID.pecDeck), cut(ID.cableLateral)],
  add: [addWalk(), sets(ID.inclineDb, 4), sets(ID.cableLateral, 4), add(ex('Overhead Tricep Extension', ID.ohTri, 3, 10, 15, 60)),
    sets(ID.pecDeck, 4), sets(ID.machinePress, 4), add(ex('Face Pull', ID.facePull, 3, 12, 20, 60, 'Pull to forehead, elbows high.')),
    sets(ID.rope, 4)] };
PLANS.pull_b = { essential: [ID.ngPulldown, ID.csRow], minSets: { [ID.ngPulldown]: 3, [ID.csRow]: 3 },
  trim: [sets(ID.incCurl, 2), sets(ID.revPec, 2), sets(ID.saCableRow, 2), cut(ID.incCurl), sets(ID.deadBug, 2), cut(ID.saCableRow), cut(ID.revPec), cut(ID.deadBug)],
  add: [addWalk(), sets(ID.ngPulldown, 4), sets(ID.csRow, 4), add(ex('Hammer Curl', ID.hammer, 3, 10, 15, 60)),
    add(ex('Face Pull', ID.facePull, 3, 12, 20, 60, 'Pull to forehead, elbows high.')),
      sets(ID.saCableRow, 4), sets(ID.revPec, 4)] };
PLANS.legs_b = { essential: [ID.legPress, ID.hipThrust], minSets: { [ID.legPress]: 3, [ID.hipThrust]: 3 },
  trim: [cut(ID.plank), sets(ID.seatedCalf, 2), sets(ID.seatedCurl, 2), cut(ID.seatedCalf), sets(ID.walkLunge, 2), cut(ID.seatedCurl), cut(ID.walkLunge)],
  add: [addWalk(), sets(ID.legPress, 4), sets(ID.hipThrust, 4), add(ex('Leg Extension', 'e3b57420-d4b6-4f4a-9045-4ad9419ee788', 3, 12, 15, 60)),
    add(ex('Farmer Carry', ID.farmer, 3, 30, 40, 60, 'Walk 30-40 seconds per set.', 'time')),
      sets(ID.walkLunge, 4), sets(ID.seatedCurl, 4)] };

// Never longer than the chosen length (owner decision 2026-11-29).
// and use the whole length when it grows.
Object.keys(PLANS).forEach((k) => { PLANS[k].overToleranceSec = 0; PLANS[k].fillToTarget = true; });

const CORE = [ID.plank, ID.deadBug, ID.hkr, ID.cableCrunch];

// Movement pattern per exercise, a snapshot of exercises.movement_pattern (2026-11-29).
const PATTERN = { "72f1d568-5da2-4351-8bac-9656c99f3557": "squat", "aaa33fcc-dd0b-46e2-9099-8ca74f5ec253": "squat", "ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88": "lunge", "c320bf46-9f16-4483-bd2f-9ae9e88b7ad5": "core", "2b30eeef-8550-44ea-8190-67bdeab5c724": "isolation", "2fc0c511-e456-4275-8cf8-15ebda4a7028": "isolation", "0c1546bd-bd09-44e5-a2e1-70f1939d2486": "isolation", "c48b4a24-86b3-4f7e-9ef8-922642209b91": "isolation", "ced48a22-86f4-445c-a0c7-1e490791dbb4": "carry", "41836fa8-d808-4ca1-893b-39e01c95766b": "gait", "ced6dc23-e063-4dad-a460-1e3f7b034613": "horizontal_pull", "89ccfccf-3e25-4c79-9417-c4086d5f0921": "horizontal_pull", "a3882f86-1868-4143-8a8b-494880366993": "isolation", "f19396bd-a73c-442e-a705-9439c6d5b575": "isolation", "9c8998ab-9713-43f4-940b-5f8feec39d3c": "core", "cfdf913e-7079-4756-a830-71d26540ddd8": "hinge", "425ff2e8-ba5a-4f0c-85b1-6fc86fb3ef9d": "hinge", "8e94d39c-9a50-4a2e-b4ba-7b08cc6f65e4": "horizontal_pull", "a1af028a-ea95-413c-af2a-3ab24b836177": "horizontal_pull", "1afc0077-569c-4120-aee3-18d821056a15": "horizontal_push", "d37f2707-82db-4e79-ae7f-e313bd805780": "horizontal_push", "19b2ab5c-b3ad-444c-8d44-a42b3700765a": "lunge", "e3b57420-d4b6-4f4a-9045-4ad9419ee788": "isolation", "a7942454-736c-4d84-980d-39b40298a1b2": "lunge", "1b4b6bf8-83df-4c8e-836a-48f1fea82d8d": "isolation", "91b39e1b-1fb1-4e0f-9742-e851c61a201d": "vertical_pull", "3180d0e0-3cd1-4bed-b699-cf8cb9a4a2ac": "vertical_push", "d327531a-34fa-4ffa-a019-5bd03db30c57": "isolation", "a1d03bc5-97cc-40df-9412-bceeab10f668": "vertical_pull", "6537df39-e313-4679-93b1-946f906667d5": "vertical_push", "0a93b1f0-8548-4290-bf58-0fdb6a6db3bd": "isolation", "e13b981a-d39c-498a-9db2-419c9f953126": "isolation", "820e77e6-ea59-4767-987f-618f6f7cfc01": "isolation", "0f482fbe-5898-4d19-b66c-619a49e7983a": "isolation", "5e02a1cf-e84c-47ae-943d-e01a5ffc7575": "core", "857f62b9-f5e4-4317-a31e-96746815f81b": "isolation", "c06a8a91-151b-428d-9144-9e9730ca4652": "horizontal_pull", "5df17fbb-fe7e-4a33-bc4b-a8be97e3d9e5": "core", "2f5892bb-8050-46de-9978-da3153527c2c": "isolation" };

module.exports = { ID, SESSIONS, PLANS, CORE, PATTERN };
