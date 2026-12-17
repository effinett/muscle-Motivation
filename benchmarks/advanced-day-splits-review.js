/* benchmarks/advanced-day-splits-review.js — reproducible fitness review of the Advanced Muscle and Advanced Home
 * Strength day splits (#143, migration 20261125200034) against today's four-session rotation (20261118005437).
 * Reads ONLY the two applied migration files and the exercise fixture catalog (synthetic, in-repo). No database.
 *   node benchmarks/advanced-day-splits-review.js          → markdown tables
 *   require(...).analyse()                                  → data (used by advanced-day-splits.test.js) */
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
  const out = { programs: {}, unknownExercises: [], splitVisibility: b.vis };
  for (const [slug, pid] of Object.entries(PROGRAMS)) {
    const sessions = {};
    links.filter((l) => l.program === pid).forEach((l) => { sessions[l.session_key] = { routine: l.routine, ...routines[l.routine] }; });
    const week = (keys) => {
      const sets = {}, freq = {}, minutes = [], equipment = new Set();
      keys.forEach((k) => {
        const s = sessions[k];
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
        });
        hit.forEach((m) => { freq[m] = (freq[m] || 0) + 1; });
        minutes.push(Math.round(sec / 60));
      });
      return { sets, freq, minutes, equipment: [...equipment].sort() };
    };
    // The current rotation at d days covers 4 sessions over 4/d weeks: report the average week.
    const avg = (keys, d) => {
      const cycle = week(keys);
      const scale = d / keys.length;
      const s = {}; Object.entries(cycle.sets).forEach(([m, v]) => { s[m] = +(v * scale).toFixed(1); });
      const f = {}; Object.entries(cycle.freq).forEach(([m, v]) => { f[m] = +(v * scale).toFixed(2); });
      return { sets: s, freq: f, minutes: cycle.minutes, equipment: cycle.equipment };
    };
    out.programs[slug] = { sessions: Object.keys(sessions).sort(), current: {}, proposed: {} };
    DAYS.forEach((d) => {
      out.programs[slug].current[d] = avg(CURRENT[d], d);
      out.programs[slug].proposed[d] = week(PROPOSED[d]);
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
    DAYS.forEach((d) => ['current', 'proposed'].forEach((k) => {
      const w = p[k][d];
      const cell = (m) => (w.sets[m] ? w.sets[m] + ' (' + (w.freq[m] || 0) + '×)' : '–');
      console.log('| ' + d + ' | ' + k + ' | ' + MUSCLES.map(cell).join(' | ') + ' | ' + w.minutes.join('/') + ' | ' + w.equipment.join(', ') + ' |');
    }));
  }
  console.log('\nunknown exercises:', r.unknownExercises.length ? [...new Set(r.unknownExercises)].join('; ') : 'none');
  console.log('split Routine visibility:', [...new Set(Object.values(r.splitVisibility))].join(','), '(' + Object.keys(r.splitVisibility).length + ' Routines)');
}
module.exports = { analyse, group, PROPOSED, CURRENT, PROGRAMS, DAYS };
