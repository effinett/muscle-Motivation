/* ──────────────────────────────────────────────────────────────────────────
 * DEMONSTRATION DATA. Invented numbers for the prototype only.
 *
 * Nothing in the app loads this file: docs/ is left out of the deployment
 * (.vercelignore), and body-map-prototype.test.js checks no app page asks for
 * it. Exercise ids and muscles are copied from the 2026-12-03 catalog snapshot
 * in benchmarks/. Dates are relative to `today`, so the graphs stay current.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  // id, name, primary, secondary, pattern, tracking
  var LIFTS = [
    ['b691b1f7-73a0-415a-854d-41941bdfb5de', 'Bench Press', 'Chest', ['Triceps'], 'horizontal_push', 'weight_reps'],
    ['d37f2707-82db-4e79-ae7f-e313bd805780', 'Incline Dumbbell Press', 'Upper Chest', ['Triceps'], 'horizontal_push', 'weight_reps'],
    ['e21edf28-1d59-45e0-b717-c9622a9768c6', 'Cable Fly', 'Chest', [], 'isolation', 'weight_reps'],
    ['0b12ed6d-3123-4001-ae94-c62a10b95a7e', 'Overhead Press', 'Shoulders', ['Triceps'], 'vertical_push', 'weight_reps'],
    ['d327531a-34fa-4ffa-a019-5bd03db30c57', 'Lateral Raise', 'Shoulders', [], 'isolation', 'weight_reps'],
    ['8e94d39c-9a50-4a2e-b4ba-7b08cc6f65e4', 'Face Pull', 'Rear Delts', ['Upper Back'], 'horizontal_pull', 'weight_reps'],
    ['8be8652d-266e-46a1-99ea-2105695ed84d', 'Barbell Row', 'Back', ['Biceps'], 'horizontal_pull', 'weight_reps'],
    ['91b39e1b-1fb1-4e0f-9742-e851c61a201d', 'Lat Pulldown', 'Lats', ['Biceps'], 'vertical_pull', 'weight_reps'],
    ['39e89b3b-bc0c-4cf3-b78f-dff5fcdc6481', 'Pull-Up', 'Lats', ['Biceps'], 'vertical_pull', 'bodyweight_reps'],
    ['ced48a22-86f4-445c-a0c7-1e490791dbb4', 'Farmer Carry', 'Traps', ['Core', 'Grip'], 'carry', 'distance'],
    ['159d6166-afbb-4932-b60b-a28b80b492ee', 'Barbell Curl', 'Biceps', [], 'isolation', 'weight_reps'],
    ['f19396bd-a73c-442e-a705-9439c6d5b575', 'Hammer Curl', 'Biceps', ['Brachialis'], 'isolation', 'weight_reps'],
    ['0f482fbe-5898-4d19-b66c-619a49e7983a', 'Rope Pushdown', 'Triceps', [], 'isolation', 'weight_reps'],
    ['1b4b6bf8-83df-4c8e-836a-48f1fea82d8d', 'Overhead Tricep Extension', 'Triceps', [], 'isolation', 'weight_reps'],
    ['53cd6807-eb7e-4e5f-bccd-d9621176c35c', 'Barbell Back Squat', 'Quads', ['Glutes'], 'squat', 'weight_reps'],
    ['e3b57420-d4b6-4f4a-9045-4ad9419ee788', 'Leg Extension', 'Quads', [], 'isolation', 'weight_reps'],
    ['425ff2e8-ba5a-4f0c-85b1-6fc86fb3ef9d', 'Romanian Deadlift', 'Hamstrings', ['Glutes'], 'hinge', 'weight_reps'],
    ['857f62b9-f5e4-4317-a31e-96746815f81b', 'Leg Curl', 'Hamstrings', [], 'isolation', 'weight_reps'],
    ['cfdf913e-7079-4756-a830-71d26540ddd8', 'Hip Thrust', 'Glutes', [], 'hinge', 'weight_reps'],
    ['0c1546bd-bd09-44e5-a2e1-70f1939d2486', 'Standing Calf Raise', 'Calves', [], 'isolation', 'weight_reps'],
    ['c320bf46-9f16-4483-bd2f-9ae9e88b7ad5', 'Plank', 'Core', [], 'core', 'time'],
    ['5e02a1cf-e84c-47ae-943d-e01a5ffc7575', 'Cable Crunch', 'Abs', [], 'core', 'weight_reps'],
    ['b2168db4-fb33-4dd0-a8e2-ab5fa81677e4', '90/90 Hip Rotation', 'Glutes', ['Hip Flexors'], 'mobility', 'bodyweight_reps'],
  ];
  var CATALOG = {}, ID = {};
  LIFTS.forEach(function (l) {
    CATALOG[l[0]] = { name: l[1], primary: l[2], secondary: l[3], pattern: l[4], tracking: l[5], assisted: false };
    ID[l[1]] = l[0];
  });

  // name, sets, starting load, reps, load added every `every` weeks
  var PLAN = [
    { name: 'Upper Body A', dow: 0, lifts: [['Bench Press', 4, 165, 8, 5, 4], ['Barbell Row', 4, 135, 8, 5, 3], ['Overhead Press', 3, 95, 8, 5, 6], ['Lat Pulldown', 3, 130, 10, 5, 4], ['Barbell Curl', 3, 65, 10, 5, 7], ['Rope Pushdown', 3, 50, 12, 5, 6]] },
    { name: 'Lower Body A', dow: 1, lifts: [['90/90 Hip Rotation', 1, 0, 10, 0, 1], ['Barbell Back Squat', 4, 205, 6, 5, 2], ['Romanian Deadlift', 3, 165, 8, 5, 3], ['Leg Extension', 3, 90, 12, 5, 5], ['Standing Calf Raise', 4, 140, 12, 10, 6], ['Plank', 3, 0, 40, 0, 1]] },
    { name: 'Upper Body B', dow: 3, lifts: [['Incline Dumbbell Press', 4, 55, 10, 5, 7], ['Pull-Up', 3, 0, 6, 0, 1], ['Lateral Raise', 4, 15, 14, 2.5, 8], ['Cable Fly', 3, 30, 12, 5, 9], ['Face Pull', 3, 45, 15, 5, 8], ['Hammer Curl', 3, 30, 10, 5, 10], ['Overhead Tricep Extension', 3, 45, 12, 5, 8]] },
    { name: 'Lower Body B', dow: 4, lifts: [['Hip Thrust', 4, 185, 8, 10, 3], ['Leg Curl', 4, 80, 10, 5, 5], ['Farmer Carry', 3, 60, 40, 5, 8], ['Cable Crunch', 3, 70, 12, 5, 6]] },
  ];

  function iso(day) { return new Date(day * 86400000).toISOString().slice(0, 10); }

  function workouts(today) {
    var end = Math.floor(Date.parse(today + 'T00:00:00Z') / 86400000);
    var thisMonday = end - ((end + 3) % 7), out = [], WEEKS = 40;
    for (var w = 0; w < WEEKS; w++) {
      var monday = thisMonday - 7 * (WEEKS - 1 - w);
      if (w === 26) continue;                                // a week off
      PLAN.forEach(function (day, p) {
        var date = monday + day.dow;
        if (date > end || (w * 5 + p * 3) % 11 === 0) return; // some sessions missed
        var light = w % 9 === 8;
        var exercises = day.lifts.filter(function (l, i) { return !(light && i > 3); }).map(function (l) {
          var load = l[2] + l[4] * Math.floor(w / l[5]);
          if (light && load) load = Math.round(load * 0.85 / 5) * 5;
          var up = l[1] === 1 ? 0 : (l[0] === 'Pull-Up' ? Math.floor(w / 9) : l[0] === 'Plank' ? Math.floor(w * 1.5) : (w % l[5]) % 3);
          var sets = [];
          if (load > 60) sets.push({ weight_lbs: Math.round(load / 10) * 5, reps: 8, completed: true, is_warmup: true });
          for (var s = 0; s < l[1]; s++) sets.push({ weight_lbs: load, reps: Math.max(1, l[3] + up - (s > 1 ? 1 : 0)), completed: true, is_warmup: false });
          return { name: l[0], exercise_id: ID[l[0]], user_exercise_id: null, sets: sets };
        });
        // An exercise the person added: the app stores no muscle for these.
        if (p === 2 && w % 2 === 0) exercises.push({ name: 'Landmine twist press', exercise_id: null, user_exercise_id: 'demo-custom-1', sets: [{ weight_lbs: 45, reps: 10, completed: true, is_warmup: false }, { weight_lbs: 45, reps: 10, completed: true, is_warmup: false }] });
        out.push({ id: 'w' + w + '-' + p, date: iso(date), name: day.name, completed: true, exercises: exercises });
      });
    }
    return out;
  }

  // Many entries, a few, one and none are all here on purpose.
  function logs(today) {
    var end = Math.floor(Date.parse(today + 'T00:00:00Z') / 86400000);
    var rows = [];
    [[322, 36.5, 15, 41.5, 14.2, 23.4], [287, 36.2, 15, 41.6, 14.3, 23.5], [251, 35.8, 15.1, 41.9, 14.4, 23.7], [214, 35.4, 15.1, 42, 14.4, 23.7],
      [180, 35, 15.2, 42.3, 14.6, 24], [146, 34.8, 15.2, 42.4, 14.7, 24.1], [118, 34.9, 15.2, 42.6, 14.8, 24.3], [88, 34.4, 15.3, 42.9, 14.9, 24.4],
      [72, 34.1, null, 43, 15, null], [57, 34, 15.4, 43, 15, 24.6], [43, 33.8, null, 43.2, null, 24.6], [29, 33.9, 15.4, 43.3, null, 24.8],
      [15, 33.6, null, 43.4, null, 24.9], [3, 33.5, 15.5, 43.6, null, 25]].forEach(function (r, i) {
      rows.push({ id: 'm' + i, logged_on: iso(end - r[0]), waist_in: r[1], neck_in: r[2], chest_in: r[3], arm_in: r[4], thigh_in: r[5] });
    });
    // Sides were recorded later. The older entries keep having no side.
    var by = {};
    rows.forEach(function (r) { by[r.id] = r; });
    Object.assign(by.m10, { arm_left_in: 14.9, arm_right_in: 15.2 });
    Object.assign(by.m11, { arm_left_in: 15, arm_right_in: 15.2, forearm_left_in: 11.8, forearm_right_in: 12 });
    Object.assign(by.m13, { arm_left_in: 15.1, arm_right_in: 15.3, forearm_left_in: 11.9, forearm_right_in: 12.1, calf_in: 15.3, shoulders_in: 50.5 });
    by.m9.shoulders_in = 50;
    return rows;
  }

  function set(kind, today) {
    if (kind === 'empty') return { logs: [], workouts: [], catalog: CATALOG };
    if (kind === 'first') {
      var w = workouts(today).slice(-1);
      return { logs: [{ id: 'm0', logged_on: today, waist_in: 34, chest_in: 42, arm_in: 14.5 }], workouts: w, catalog: CATALOG };
    }
    return { logs: logs(today), workouts: workouts(today), catalog: CATALOG };
  }

  var api = { set: set, CATALOG: CATALOG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.BodyDemo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
