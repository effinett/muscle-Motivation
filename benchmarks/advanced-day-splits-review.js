/* benchmarks/advanced-day-splits-review.js — reproducible fitness review of the Advanced Muscle and Advanced Home
 * Strength day splits (#143, migration 20261125200034) against today's four-session rotation (20261118005437).
 * Reads ONLY the two applied migration files and the exercise fixture catalog (synthetic, in-repo). No database.
 *   node benchmarks/advanced-day-splits-review.js          → markdown tables
 *   require(...).analyse()                                  → data (used by advanced-day-splits.test.js)
 *
 * CORRECTIONS (owner corrections 2026-12-17) is a SYNTHETIC, REVIEWABLE PROPOSAL: edits to the private split
 * Routines only, expressed as data and applied here in memory. Nothing is written, published or scheduled, no
 * applied migration is edited, and the four approved Upper/Lower sessions are never touched. A data migration
 * implementing it needs the owner's fitness sign-off and its own approval.
 * APPROVED_AMENDMENTS (owner review 2026-12-18) is a second, separate proposal for the approved sessions (the
 * live 4-day week). It is reported only as the "amended" view and needs separate authorization. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');

const MIG = path.join(__dirname, '..', 'supabase', 'migrations');
const FILES = { drafts: '20261118005437_phase_439l_advanced_drafts.sql', splits: '20261125200034_phase_439l_advanced_day_splits.sql' };
const PROGRAMS = { advanced_muscle: '13c8ee8a-dc10-5858-afa5-cf2402300268', advanced_home_strength: '2ab5945b-5436-5024-ad96-8bed32c2c572' };
const DAYS = [2, 3, 4, 5, 6];
// Today's live mapping (schedules.js on main) and #143's proposal, for both Programs.
const CURRENT = Object.fromEntries(DAYS.map((d) => [d, ['upper_a', 'lower_a', 'upper_b', 'lower_b']]));
const PROPOSED = { 2: ['full_a', 'full_b'], 3: ['full_a', 'full_b', 'full_c'], 4: ['upper_a', 'lower_a', 'upper_b', 'lower_b'],
  5: ['upper_a', 'lower_a', 'push_b', 'pull_b', 'legs_b'], 6: ['push_a', 'pull_a', 'legs_a', 'push_b', 'pull_b', 'legs_b'] };
// Catalog muscles grouped as a coach counts weekly volume (Upper Chest is chest, Lats are back, …).
const GROUP = { 'Upper Chest': 'Chest', Lats: 'Back', 'Upper Back': 'Back', 'Lower Back': 'Back', Traps: 'Back', 'Rear Delts': 'Shoulders',
  'Front Delts': 'Shoulders', 'Side Delts': 'Shoulders', Abs: 'Core', Obliques: 'Core', Forearms: 'Biceps', Adductors: 'Quads', Abductors: 'Glutes' };
const group = (m) => GROUP[m] || m;
const WORK_SEC = 40;   // average time under load per set, for the duration estimate only
const APPROVED = ['upper_a', 'lower_a', 'upper_b', 'lower_b'];   // the four approved sessions: never corrected here
// Shoulder volume, counted the way a coach separates it: direct (presses and raises that target the delts),
// rear-delt work, and indirect front-delt work from horizontal pressing (0.5 per set by convention, never from
// flyes or isolation).
const DIRECT_DELTS = ['Shoulders', 'Front Delts', 'Side Delts'];
const PRESS_PRIMARY = ['Chest', 'Upper Chest', 'Triceps'];

// The proposal. Ops apply in order to a copy of the split Routine:
//   { set: [name, sets] } · { remove: name } · { replace: [name, add] } · { add: add } · { insertAfter: [name, add] }
// where add = { name, sets, reps_low, reps_high, rest_sec } and the exercise id comes from the catalog by name.
const CORRECTIONS = {
  advanced_muscle: {
    // Recovery at 5–6 days: the conventional deadlift on Pull A sat the day before Legs A's Romanian deadlift
    // (two heavy hamstring hinges on consecutive days). Pull A rows instead; Legs B gains the second hinge, so
    // hamstrings keep 2 hinge days a week, three days apart.
    pull_a: [{ replace: ['Conventional Deadlift', { name: 'Seated Cable Row', sets: 3, reps_low: 8, reps_high: 12, rest_sec: 90 }] },
      { remove: 'Hammer Curl' }],                                   // arm volume: rows already train biceps
    pull_b: [{ remove: 'Cable Curl' }],
    legs_b: [{ insertAfter: ['Hip Thrust', { name: 'Romanian Deadlift', sets: 3, reps_low: 8, reps_high: 10, rest_sec: 120 }] }],
    // Arm/chest balance at 6 days: one triceps finisher less, one chest movement more.
    push_a: [{ replace: ['Rope Pushdown', { name: 'Pec Deck', sets: 3, reps_low: 10, reps_high: 15, rest_sec: 60 }] }],
    // Direct shoulder volume: Push B already presses 7 sets for chest/triceps the front delts share; the
    // machine shoulder press becomes a chest press and the raise drops to 3 sets.
    push_b: [{ replace: ['Machine Shoulder Press', { name: 'Machine Chest Press', sets: 3, reps_low: 8, reps_high: 12, rest_sec: 90 }] },
      { set: ['Lateral Raise', 3] }, { set: ['Overhead Cable Triceps Extension', 2] }],
    // 2–3 day coverage: calves trained at 2 days (Full B), and twice a week at 3 days (with Full C).
    full_b: [{ insertAfter: ['Leg Curl', { name: 'Standing Calf Raise', sets: 3, reps_low: 10, reps_high: 15, rest_sec: 60 }] }],
    // 2–3 day recovery (owner review 2026-12-18): Full A's Romanian deadlift and Full B's conventional deadlift
    // were heavy hamstring hinges on consecutive days for a member who trains back to back. Full A curls
    // instead; Full B keeps the week's one heavy hinge, and hamstrings stay trained on both days.
    full_a: [{ replace: ['Romanian Deadlift', { name: 'Lying Leg Curl', sets: 3, reps_low: 10, reps_high: 12, rest_sec: 75 }] }],
  },
  advanced_home_strength: {
    // Shoulders reached 24 (5 days) and 35 (6 days) weighted sets, 4× a week: one vertical press and the front
    // raise leave Push B, the raise and the pull-aparts are trimmed. Chest takes the freed sets.
    push_a: [{ set: ['Lateral Raise', 3] },
      { replace: ['Triceps Kickback', { name: 'Dumbbell Floor Press', sets: 3, reps_low: 8, reps_high: 12, rest_sec: 75 }] }],
    push_b: [{ replace: ['Arnold Press', { name: 'Dumbbell Fly', sets: 3, reps_low: 10, reps_high: 15, rest_sec: 60 }] },
      { remove: 'Front Raise' }],
    // Rear delts had 13 sets a week at 6 days from two pull-aparts and two rear-delt flyes: one of each per day.
    pull_a: [{ remove: 'Band Pull-Apart' }, { remove: 'Hammer Curl' }],
    // 5-day calves (owner review 2026-12-18): at 5 days only Legs B trained calves (1×), because Lower A is
    // approved. Pull B, which runs at 5 and 6 days, ends with a calf raise: 2× a week at 5 days, 3× at 6.
    pull_b: [{ set: ['Band Pull-Apart', 2] }, { remove: 'Band Bicep Curl' },
      { add: { name: 'Standing Dumbbell Calf Raise', sets: 3, reps_low: 12, reps_high: 20, rest_sec: 45 } }],
    // Home calf work (none at any frequency before): dumbbell calf raises, both in the dumbbell+band pool.
    legs_a: [{ insertAfter: ['Standing Hip Abduction', { name: 'Standing Dumbbell Calf Raise', sets: 3, reps_low: 12, reps_high: 20, rest_sec: 45 }] }],
    legs_b: [{ insertAfter: ['Lateral Lunge', { name: 'Single-Leg Dumbbell Calf Raise', sets: 3, reps_low: 10, reps_high: 15, notes: 'Reps are per leg.', rest_sec: 45 }] }],
    // 2–3 day recovery (owner review 2026-12-18): Full B's single-leg RDL followed Full A's dumbbell RDL; a
    // hamstring walkout (no equipment) trains the hamstrings without a second hinge on a consecutive day.
    full_b: [{ replace: ['Single-Leg Romanian Deadlift', { name: 'Hamstring Walkout', sets: 3, reps_low: 8, reps_high: 12, rest_sec: 60 }] },
      { insertAfter: ['Overhead Tricep Extension', { name: 'Standing Dumbbell Calf Raise', sets: 3, reps_low: 12, reps_high: 20, rest_sec: 45 }] }],
    full_c: [{ insertAfter: ['Rear Delt Fly', { name: 'Single-Leg Dumbbell Calf Raise', sets: 3, reps_low: 10, reps_high: 15, notes: 'Reps are per leg.', rest_sec: 45 }] }],
  },
};

// SEPARATE AUTHORIZATION REQUIRED. Amendments to the APPROVED four sessions, which are the live 4-day schedule.
// Kept apart from CORRECTIONS on purpose: the review reports them as their own "amended" view, never in
// `corrected`, so the approved 4-day week stays exactly as live unless the owner separately authorizes this.
const APPROVED_AMENDMENTS = {
  advanced_home_strength: {
    // The approved 4-day home week has no calf work at all: one calf raise on each lower day (2× a week).
    lower_a: [{ insertAfter: ['Single-Leg Glute Bridge', { name: 'Standing Dumbbell Calf Raise', sets: 3, reps_low: 12, reps_high: 20, rest_sec: 45 }] }],
    lower_b: [{ insertAfter: ['Standing Hip Abduction', { name: 'Single-Leg Dumbbell Calf Raise', sets: 3, reps_low: 10, reps_high: 15, notes: 'Reps are per leg.', rest_sec: 45 }] }],
  },
};

function applyCorrections(slug, key, exercises, byName) {
  const ops = (CORRECTIONS[slug] || {})[key];
  if (!ops) return exercises;
  if (APPROVED.includes(key)) throw new Error(slug + ': ' + key + ' is an approved session and is never corrected here');
  return applyOps(slug, key, exercises, byName, ops);
}

// Only the approved sessions, only from APPROVED_AMENDMENTS (separately authorized; never part of `corrected`).
function applyAmendments(slug, key, exercises, byName) {
  const ops = (APPROVED_AMENDMENTS[slug] || {})[key];
  if (!ops) return exercises;
  if (!APPROVED.includes(key)) throw new Error(slug + ': ' + key + ' is not an approved session: use CORRECTIONS');
  return applyOps(slug, key, exercises, byName, ops);
}

function applyOps(slug, key, exercises, byName, ops) {
  const list = exercises.map((x) => Object.assign({}, x));
  const at = (name) => { const i = list.findIndex((x) => x.name === name); if (i < 0) throw new Error(slug + ':' + key + ': no ' + name); return i; };
  const make = (a) => {
    const e = byName[a.name];
    if (!e) throw new Error('not in the catalog: ' + a.name);
    // The stored Routine shape (routine-core.js): name · sets · reps_low · reps_high · notes · rest_sec · exercise_id.
    return { name: e.name, sets: a.sets, reps_low: a.reps_low, reps_high: a.reps_high, notes: a.notes || '', rest_sec: a.rest_sec, exercise_id: e.id };
  };
  for (const op of ops) {
    if (op.set) list[at(op.set[0])].sets = op.set[1];
    else if (op.remove) list.splice(at(op.remove), 1);
    else if (op.replace) list.splice(at(op.replace[0]), 1, make(op.replace[1]));
    else if (op.insertAfter) list.splice(at(op.insertAfter[0]) + 1, 0, make(op.insertAfter[1]));
    else if (op.add) list.push(make(op.add));
    else throw new Error('unknown op');
  }
  return list;
}

function parse(file) {
  const sql = fs.readFileSync(path.join(MIG, file), 'utf8');
  const consts = {};
  for (const m of sql.matchAll(/(k_\w+)\s+constant uuid := '([0-9a-f-]{36})'/g)) consts[m[1]] = m[2];
  const routines = {};
  for (const m of sql.matchAll(/\((k_\w+), v_owner, '([^']+)',\s*'(\[[\s\S]*?\])'/g)) {
    routines[consts[m[1]]] = { name: m[2], exercises: JSON.parse(m[3]) };
  }
  const vis = {};
  for (const m of sql.matchAll(/\((k_\w+), v_owner, '[^']+',\s*'\[[\s\S]*?\]'[\s\S]*?, (true|false), '(private|published)'/g)) vis[consts[m[1]]] = m[3];
  const links = [];
  for (const m of sql.matchAll(/\((k_\w+), (k_\w+|'[0-9a-f-]{36}'::uuid), (k_\w+), '(\w+)', (\d+), NULL\)/g)) {
    const prog = m[2].startsWith('k_') ? consts[m[2]] : m[2].slice(1, 37);
    links.push({ program: prog, routine: consts[m[3]], session_key: m[4], sort_order: Number(m[5]) });
  }
  return { routines, links, vis };
}

function analyse() {
  const a = parse(FILES.drafts), b = parse(FILES.splits);
  const routines = Object.assign({}, a.routines, b.routines);
  const links = a.links.concat(b.links);
  const byId = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.id, e]));
  const byName = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.name, e]));
  const out = { programs: {}, unknownExercises: [], splitVisibility: b.vis };
  for (const [slug, pid] of Object.entries(PROGRAMS)) {
    const sessions = {};
    links.filter((l) => l.program === pid).forEach((l) => { sessions[l.session_key] = { routine: l.routine, ...routines[l.routine] }; });
    const corrected = {};
    Object.entries(sessions).forEach(([k, v]) => { corrected[k] = Object.assign({}, v, { exercises: applyCorrections(slug, k, v.exercises, byName) }); });
    const amended = {};
    Object.entries(corrected).forEach(([k, v]) => { amended[k] = Object.assign({}, v, { exercises: applyAmendments(slug, k, v.exercises, byName) }); });
    const week = (keys, set) => {
      const pool = set || sessions;
      const sets = {}, freq = {}, minutes = [], equipment = new Set();
      const delts = { direct: 0, rear: 0, indirect: 0 };
      const hinge = [];
      keys.forEach((k) => {
        const s = pool[k];
        if (!s) throw new Error(slug + ': no session ' + k);
        const hit = new Set();
        let sec = 0;
        s.exercises.forEach((x) => {
          const e = byId[x.exercise_id];
          if (!e) { out.unknownExercises.push(slug + ':' + k + ':' + x.name); return; }
          equipment.add(e.equipment);
          sets[group(e.primary_muscle)] = (sets[group(e.primary_muscle)] || 0) + x.sets;
          [...new Set((e.secondary_muscles || []).map(group))].filter((m) => m !== group(e.primary_muscle)).forEach((m) => { sets[m] = (sets[m] || 0) + x.sets * 0.5; });
          hit.add(group(e.primary_muscle));
          sec += x.sets * (WORK_SEC + (x.rest_sec || 90));
          if (DIRECT_DELTS.includes(e.primary_muscle)) delts.direct += x.sets;
          else if (e.primary_muscle === 'Rear Delts') delts.rear += x.sets;
          else if (e.movement_pattern === 'horizontal_push' && PRESS_PRIMARY.includes(e.primary_muscle)) delts.indirect += x.sets * 0.5;
        });
        hit.forEach((m) => { freq[m] = (freq[m] || 0) + 1; });
        minutes.push(Math.round(sec / 60));
        // A hamstring-primary hinge (deadlift, RDL): the heavy lower-back/hamstring stress that needs a day between.
        hinge.push(s.exercises.some((x) => { const e = byId[x.exercise_id]; return e && e.movement_pattern === 'hinge' && e.primary_muscle === 'Hamstrings'; }));
      });
      // Back-to-back hinge days if the sessions run on consecutive days (as they must at 5–6 days a week).
      let backToBack = 0;
      for (let i = 0; i + 1 < hinge.length; i++) if (hinge[i] && hinge[i + 1]) backToBack++;
      return { sets, freq, minutes, equipment: [...equipment].sort(), delts, backToBack };
    };
    // The current rotation at d days covers 4 sessions over 4/d weeks: report the average week.
    const avg = (keys, d) => {
      const cycle = week(keys);
      const scale = d / keys.length;
      const s = {}; Object.entries(cycle.sets).forEach(([m, v]) => { s[m] = +(v * scale).toFixed(1); });
      const f = {}; Object.entries(cycle.freq).forEach(([m, v]) => { f[m] = +(v * scale).toFixed(2); });
      return { sets: s, freq: f, minutes: cycle.minutes, equipment: cycle.equipment, delts: cycle.delts, backToBack: cycle.backToBack };
    };
    out.programs[slug] = { sessions: Object.keys(sessions).sort(), current: {}, proposed: {}, corrected: {}, amended: {},
      correctedSessions: Object.fromEntries(Object.keys(CORRECTIONS[slug] || {}).map((k) => [k, corrected[k].exercises])),
      amendedSessions: Object.fromEntries(Object.keys(APPROVED_AMENDMENTS[slug] || {}).map((k) => [k, amended[k].exercises])),
      originalSessions: Object.fromEntries(Object.keys(sessions).map((k) => [k, sessions[k].exercises])) };
    DAYS.forEach((d) => {
      out.programs[slug].current[d] = avg(CURRENT[d], d);
      out.programs[slug].proposed[d] = week(PROPOSED[d]);
      out.programs[slug].corrected[d] = week(PROPOSED[d], corrected);
      out.programs[slug].amended[d] = week(PROPOSED[d], amended);
    });
  }
  return out;
}

if (require.main === module) {
  const r = analyse();
  const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Biceps', 'Triceps', 'Calves', 'Core'];
  for (const [slug, p] of Object.entries(r.programs)) {
    console.log('\n### ' + slug + '\n');
    console.log('| days | plan | ' + MUSCLES.join(' | ') + ' | session min | equipment |');
    console.log('|' + '---|'.repeat(MUSCLES.length + 4));
    DAYS.forEach((d) => ['current', 'proposed', 'corrected'].concat(APPROVED_AMENDMENTS[slug] ? ['amended'] : []).forEach((k) => {
      const w = p[k][d];
      const cell = (m) => (w.sets[m] ? w.sets[m] + ' (' + (w.freq[m] || 0) + '×)' : '–');
      console.log('| ' + d + ' | ' + k + ' | ' + MUSCLES.map(cell).join(' | ') + ' | ' + w.minutes.join('/') + ' | ' + w.equipment.join(', ') + ' |');
    }));
    console.log('\nShoulders, sets per week (direct presses/raises · rear delts · indirect from pressing at 0.5) and back-to-back hamstring hinge days:\n');
    console.log('| days | proposed direct / rear / indirect | proposed hinge pairs | corrected direct / rear / indirect | corrected hinge pairs |');
    console.log('|---|---|---|---|---|');
    DAYS.forEach((d) => {
      const a = p.proposed[d], c = p.corrected[d];
      console.log('| ' + d + ' | ' + a.delts.direct + ' / ' + a.delts.rear + ' / ' + a.delts.indirect + ' | ' + a.backToBack + ' | '
        + c.delts.direct + ' / ' + c.delts.rear + ' / ' + c.delts.indirect + ' | ' + c.backToBack + ' |');
    });
  }
  console.log('\nunknown exercises:', r.unknownExercises.length ? [...new Set(r.unknownExercises)].join('; ') : 'none');
  console.log('split Routine visibility:', [...new Set(Object.values(r.splitVisibility))].join(','), '(' + Object.keys(r.splitVisibility).length + ' Routines)');
}
// The exact rows each planned data migration would change (docs/advanced-routines-s6/s7-migration-plan.md):
// { plan: 's6'|'s7', program, slug, session_key, id, name, before, after } — before from the applied migration files,
// after from CORRECTIONS / APPROVED_AMENDMENTS. Data only: the plans' synthetic harness and fingerprint test read it.
function migrationRows() {
  const a = parse(FILES.drafts), b = parse(FILES.splits);
  const routines = Object.assign({}, a.routines, b.routines);
  const links = a.links.concat(b.links);
  const byName = Object.fromEntries(EXERCISE_CATALOG.map((e) => [e.name, e]));
  const rows = [];
  for (const [plan, table, apply] of [['s6', CORRECTIONS, applyCorrections], ['s7', APPROVED_AMENDMENTS, applyAmendments]]) {
    for (const [slug, keys] of Object.entries(table)) {
      for (const key of Object.keys(keys)) {
        const l = links.find((x) => x.program === PROGRAMS[slug] && x.session_key === key);
        const r = routines[l.routine];
        rows.push({ plan, program: PROGRAMS[slug], slug, session_key: key, id: l.routine, name: r.name, before: r.exercises, after: apply(slug, key, r.exercises, byName) });
      }
    }
  }
  return rows;
}

module.exports = { migrationRows, analyse, group, applyCorrections, applyAmendments, CORRECTIONS, APPROVED_AMENDMENTS, APPROVED, PROPOSED, CURRENT, PROGRAMS, DAYS };
