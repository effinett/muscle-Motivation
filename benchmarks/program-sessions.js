/* Every Program's current workouts, read from the applied migrations (tests and reports only).
 *
 * Nothing here is typed in by hand. Muscle Gain, the Fat Loss Blueprint and Glute Builder come from their
 * locked 4.3.9G fixtures; the other Programs are parsed out of the migration that last wrote each Routine.
 * `published` is false for a Program or session that members cannot open yet. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'supabase', 'migrations');
const sql = (name) => fs.readFileSync(path.join(DIR, name), 'utf8');
const unquote = (s) => JSON.parse(s.replace(/''/g, "'"));

// "(k_var, v_owner, 'Name',\n '[...]'::jsonb" rows, by variable name.
function rows(text) {
  const out = {};
  const re = /\((k_\w+),\s*v_owner,\s*'([^']+)',\s*'(\[\{.*?\}\])'::jsonb/gs;
  for (let m; (m = re.exec(text));) out[m[1]] = { name: m[2], exercises: unquote(m[3]) };
  return out;
}
// "$tag$[...]$tag$" constants.
function constant(text, tag) {
  const open = '$' + tag + '$';
  const a = text.indexOf(open) + open.length;
  return JSON.parse(text.slice(a, text.indexOf(open, a)));
}

const homeStrength = rows(sql('20261117192044_phase_439l_home_strength_draft.sql'));
const advanced = rows(sql('20261118005437_phase_439l_advanced_drafts.sql'));
const splits = rows(sql('20261125200034_phase_439l_advanced_day_splits.sql'));
const bfl = rows(sql('20261119070922_phase_439l_bodyweight_fat_loss_draft.sql'));

const cp4c = sql('20261002173108_phase_439b_cp4c_bodyweight_guidance_pike_lean.sql');
const cp4d = sql('20261003000515_phase_439b_cp4d_bodyweight_frequency_routines.sql');
const ranges = sql('20261116183238_phase_439b_bodyweight_rep_ranges.sql');
const foundations = { full_a: { name: 'Full Body A', exercises: constant(cp4c, 'a_new') } };
cp4d.split('\n').forEach((line) => {
  const t = line.trim().replace(/,$/, '');
  if (!t.startsWith('{"id":') || !t.includes('"session_key"')) return;
  let r;
  try { r = JSON.parse(t); } catch (e) { return; }
  foundations[r.session_key] = { name: r.name, exercises: r.exercises };
});
[['full_b', 'fb_b_new', 'Full Body B'], ['full_c', 'fb_c_new', 'Full Body C'], ['lower_b', 'lower_b_new'],
  ['push_core_a', 'push_core_a_new'], ['push_core_b', 'push_core_b_new']].forEach(([key, tag, name]) => {
  foundations[key] = { name: name || foundations[key].name, exercises: constant(ranges, tag) };
});

const pick = (from, prefix, keys) => Object.fromEntries(keys.map(([key, v]) => [key, from[prefix + v]]));
const FOUR = [['upper_a', 'r1'], ['lower_a', 'r2'], ['upper_b', 'r3'], ['lower_b', 'r4']];
const SPLIT = ['full_a', 'full_b', 'full_c', 'push_a', 'pull_a', 'legs_a', 'push_b', 'pull_b', 'legs_b'].map((k) => [k, k]);

function fixture(file) {
  const f = require('./' + file);
  return Object.fromEntries(Object.keys(f.SESSIONS).map((k) => [k, { name: null, exercises: f.SESSIONS[k], plan: f.PLANS[k] || null }]));
}

const PROGRAMS = {
  muscle_gain: { published: true, equipment: 'Full Gym', sessions: fixture('muscle-gain-duration-fixtures.js') },
  fat_loss_blueprint: { published: true, equipment: 'Full Gym', sessions: fixture('fat-loss-blueprint-duration-fixtures.js') },
  glute_builder: { published: true, equipment: 'Full Gym', sessions: fixture('glute-builder-duration-fixtures.js') },
  bodyweight_foundations: { published: true, equipment: 'Bodyweight', sessions: foundations },
  home_strength: { published: true, equipment: 'Home Setup',
    sessions: pick(homeStrength, 'k_', [['full_a', 'ra'], ['full_b', 'rb'], ['full_c', 'rc'], ['conditioning_core', 'rcc']]) },
  advanced_muscle: { published: true, equipment: 'Full Gym', sessions: pick(advanced, 'k_am_', FOUR) },
  advanced_fat_loss: { published: true, equipment: 'Full Gym',
    sessions: pick(advanced, 'k_af_', [['lower', 'r1'], ['upper', 'r2'], ['full_body', 'r3'], ['conditioning_core', 'r4']]) },
  bodyweight_fat_loss: { published: false, equipment: 'Bodyweight',
    sessions: pick(bfl, 'k_', [['full_a', 'ra'], ['conditioning_a', 'rca'], ['full_b', 'rb'], ['conditioning_b', 'rcb']]) },
  advanced_home_strength: { published: false, equipment: 'Home Setup', sessions: pick(advanced, 'k_ah_', FOUR) },
};
// Stored private and unscheduled until PR #143 maps them (no plan is proposed for them here).
const UNSCHEDULED = {
  advanced_muscle: pick(splits, 'k_am_r_', SPLIT),
  advanced_home_strength: pick(splits, 'k_ah_r_', SPLIT),
};

module.exports = { PROGRAMS, UNSCHEDULED };
