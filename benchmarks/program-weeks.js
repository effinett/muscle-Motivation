/* The training weeks of every Program, from what the repository already records.
 *
 * Muscle Gain, Fat Loss Blueprint and Glute Builder have reviewed fixtures. The
 * other six were created by migrations that hold their sessions word for word;
 * this reads them from there. Every Program's exercises must equal the list read
 * from production on 2026-12-06 (program-exercises-2026-12-06.json), or load() throws.
 *
 *   load().weeks['Home Strength'] = [{ days, sessions: [{ key, exercises }] }, …]
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..', 'supabase', 'migrations');
const read = (prefix) => fs.readFileSync(path.join(DIR, fs.readdirSync(DIR).find((f) => f.startsWith(prefix))), 'utf8');
const PROD = require('./program-exercises-2026-12-06.json');
const NAMES = { muscle_gain: 'Muscle Gain', fat_loss_blueprint: 'Fat Loss Blueprint', glute_builder: 'Glute Builder', bodyweight_foundations: 'Bodyweight Foundations',
  home_strength: 'Home Strength', bodyweight_fat_loss: 'Bodyweight Fat Loss', advanced_muscle: 'Advanced Muscle', advanced_fat_loss: 'Advanced Fat Loss', advanced_home_strength: 'Advanced Home Strength' };
// Creation, then the two later content edits of Bodyweight Foundations, oldest first.
const FILES = ['20260920231151', '20261002173108', '20261003000515', '20261116183238', '20261117192044', '20261118005437', '20261119070922', '20261125200034'];
const PROGRAM_ID = { 'e8c5a1f6-5d74-4bc9-8ea5-4a7c1b9d65d8': 'bodyweight_foundations', 'ed50e0e1-5280-4680-a730-2a6be2a46f0b': 'home_strength', '80f5e790-6328-4d6b-91cf-c2ef9501b412': 'bodyweight_fat_loss',
  '13c8ee8a-dc10-5858-afa5-cf2402300268': 'advanced_muscle', '4299697c-b0f2-5cd2-a4a0-2d28ba2e8022': 'advanced_fat_loss', '2ab5945b-5436-5024-ad96-8bed32c2c572': 'advanced_home_strength' };

// { slug: { session_key: exercises } } as the applied migrations left them.
function routinesFromMigrations() {
  const content = {}, out = {};
  FILES.forEach((f) => {
    const sql = read(f), id = {};
    for (const m of sql.matchAll(/^\s*(k_\w+)\s+constant\s+uuid\s*:=\s*'([0-9a-f-]{36})'/gim)) id[m[1]] = m[2];
    const at = (s) => id[s] || s.replace(/'|::uuid/g, '');
    for (const m of sql.matchAll(/\((k_\w+),\s*(?:v_owner|k_owner),\s*'(?:[^']|'')*',\s*'(\[(?:[^']|'')*\])'/g)) content[at(m[1])] = JSON.parse(m[2].replace(/''/g, "'"));
    for (const m of sql.matchAll(/^\s*\((k_\w+),\s*(k_\w+|'[0-9a-f-]{36}'::uuid),\s*(k_\w+),\s*'(\w+)',\s*\d+, NULL\)/gm)) (out[PROGRAM_ID[at(m[2])]] = out[PROGRAM_ID[at(m[2])]] || {})[m[4]] = at(m[3]);
    const made = sql.match(/\$new\$(\[[\s\S]*?\])\$new\$/);
    if (made) JSON.parse(made[1]).forEach((r) => { content[r.id] = r.exercises; out.bodyweight_foundations[r.session_key] = r.id; });
    // UPDATE public.workout_templates SET exercises = k_x_new … WHERE id = k_y
    for (const m of sql.matchAll(/UPDATE public\.workout_templates SET exercises = (k_\w+)\s+WHERE id = (k_\w+)/g)) {
      const json = sql.match(new RegExp(m[1] + '\\s+CONSTANT\\s+jsonb\\s*:=\\s*\\$(\\w+)\\$([\\s\\S]*?)\\$\\1\\$', 'i'));
      content[at(m[2])] = JSON.parse(json[2]);
    }
  });
  Object.values(out).forEach((r) => Object.keys(r).forEach((k) => { if (!content[r[k]]) throw new Error('no content for ' + k); r[k] = content[r[k]]; }));
  return out;
}

function schedules() {
  const box = { module: { exports: {} } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'schedules.js'), 'utf8') + ';this.S = PROGRAM_SCHEDULES;', box);
  return JSON.parse(JSON.stringify(box.S));
}

/* A schedule is a loop that a person walks through `days` sessions a week, so a
 * list longer or shorter than the week gives several different weeks. */
function weeksOf(schedule, sessions) {
  const seen = new Set(), out = [];
  Object.entries(schedule).forEach(([days, keys]) => {
    let at = 0;
    do {
      const week = Array.from({ length: +days }, (_, i) => keys[(at + i) % keys.length]), id = [...week].join();
      if (!seen.has(id)) { seen.add(id); out.push({ days: +days, sessions: week.map((k) => { if (!sessions[k]) throw new Error('no session ' + k); return { key: k, exercises: sessions[k] }; }) }); }
      at = (at + +days) % keys.length;
    } while (at);
  });
  return out;
}

let cache = null;
function load() {
  if (cache) return cache;
  const S = schedules(), made = routinesFromMigrations(), weeks = {}, sessions = {};
  const cells = JSON.parse(fs.readFileSync(require('./muscle-gain-baseline.js').FILE, 'utf8')).cells;
  sessions.fat_loss_blueprint = require('./fat-loss-blueprint-duration-fixtures.js').SESSIONS;
  sessions.glute_builder = require('./glute-builder-duration-fixtures.js').SESSIONS;
  Object.assign(sessions, made);
  Object.keys(made).forEach((slug) => {
    const have = [...new Set(Object.values(made[slug]).flat().map((e) => e.exercise_id))].sort();
    if (have.join() !== [...PROD[slug]].sort().join()) throw new Error(slug + ' does not match what production had');
  });
  Object.keys(NAMES).forEach((slug) => {
    weeks[NAMES[slug]] = slug === 'muscle_gain' ? Object.values(cells).map((c) => ({ days: c.sessions.length, sessions: c.sessions })) : weeksOf(S[slug], sessions[slug]);
  });
  return (cache = { weeks, sessions, names: NAMES });
}
module.exports = { load, routinesFromMigrations, weeksOf, NAMES };

if (require.main === module) Object.entries(load().weeks).forEach(([p, w]) => console.log(p.padEnd(24), w.length, 'different weeks'));
