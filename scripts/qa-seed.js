#!/usr/bin/env node
/* scripts/qa-seed.js — SQL that turns an EMPTY Supabase project into the isolated QA database
 * (docs/qa-environment-boundary.md §4). Reads only this repository: no production data, no account, no secret.
 *
 *   node scripts/qa-seed.js <folder>   writes 01-structure.sql … 05-tester.sql, to be applied in order
 *
 *   01 structure      supabase/schema/current-schema.sql plus progress_measurements_and_custom_muscles (live since 2026-12-29)
 *   02 catalog        the exercises, every Program and its workouts as they are live today
 *   03 gym lengths    supabase/pending/training_2_gym_length_versions.sql, unchanged
 *   04 other lengths  supabase/pending/training_2_length_plans_live.sql, unchanged
 *   05 tester         membership and a finished onboarding for the synthetic tester accounts
 *
 * 01 and 02 refuse to run on a database that already has workouts, Programs or people, so none of this can
 * run on production by mistake. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { EXERCISE_CATALOG } = require('../benchmarks/exercise-fixtures.js');
const { PROGRAMS } = require('../benchmarks/program-sessions.js');
const ROOT = path.join(__dirname, '..');
const read = (...f) => fs.readFileSync(path.join(ROOT, 'supabase', ...f), 'utf8');

// As written in the applied migrations. Drafts stay drafts: nobody sees them, as in production.
const DETAILS = {
  fat_loss_blueprint: ['90 Day Fat Loss Blueprint', '12-week fat loss system', 'fatloss', 'Beginner – Intermediate', 12, 4, 'Any Setup', true, 'program-fat-loss.html'],
  muscle_gain: ['Muscle Gain', '8-week hypertrophy program', 'muscle', 'Beginner', 8, 3, 'Any Setup', true, 'program-muscle-gain.html'],
  glute_builder: ['Glute Builder', "Women's lower-body program", 'muscle', 'All Levels', 8, 3, 'Any Setup', true, 'program-glute-builder.html'],
  bodyweight_foundations: ['Bodyweight Foundations', 'Equipment-free full-body strength program', 'muscle', 'Beginner – Intermediate', 8, 3, 'Bodyweight', false, 'program-bodyweight.html'],
  home_strength: ['Home Strength', 'Builds muscle with dumbbells and bands, three full-body sessions a week. Each session pairs a squat and a hinge with a push, a pull, and core work.', 'muscle', 'Beginner – Intermediate', 8, 3, 'Home Setup', false],
  advanced_muscle: ['Advanced Muscle', 'Builds muscle with a four-day upper/lower split. Each session starts with heavy compound lifts, then adds machine and cable work for volume.', 'muscle', 'Intermediate – Advanced', 12, 4, 'Full Gym', false],
  advanced_fat_loss: ['Advanced Fat Loss', 'Four full-gym sessions that build strength while you lose fat: lower, upper, full body, and a conditioning and core day.', 'fatloss', 'Intermediate – Advanced', 12, 4, 'Full Gym', false],
  advanced_home_strength: ['Advanced Home Strength', 'Builds muscle at home with dumbbells and bands, in a four-day upper/lower split.', 'muscle', 'Intermediate – Advanced', 10, 4, 'Home Setup', false],
  bodyweight_fat_loss: ['Bodyweight Fat Loss', 'A no-equipment, four-day fat-loss plan with two full-body strength days and two conditioning circuits.', 'fatloss', 'Beginner – Intermediate', 8, 4, 'Bodyweight', false],
};
const OWNER = '00000000-0000-4000-8000-0000000000aa';       // owns the Programs; has no password, cannot sign in
const TESTERS = ['iphone@example.invalid', 'checker@example.invalid'];

const q = (v) => (v == null ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
const json = (v) => (v ? q(JSON.stringify(v)) + '::jsonb' : 'NULL');
const list = (a) => 'ARRAY[' + (a || []).map(q).join(',') + ']::text[]';

function structure() {
  const guard = `DO $guard$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public') OR EXISTS (SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'QA seed: this project is not empty. Nothing was changed.';
  END IF;
END $guard$;\n`;
  return guard + read('schema', 'current-schema.sql') + '\n' + read('pending', 'progress_measurements_and_custom_muscles.sql');
}

function catalog() {
  const out = [`DO $guard$ BEGIN
  IF EXISTS (SELECT 1 FROM public.programs) OR EXISTS (SELECT 1 FROM public.exercises) OR EXISTS (SELECT 1 FROM public.workouts)
    OR EXISTS (SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'QA seed: this database already holds data. Nothing was changed.';
  END IF;
END $guard$;
INSERT INTO auth.users (instance_id, id, aud, role, email, created_at, updated_at)
VALUES ('00000000-0000-0000-0000-000000000000', '${OWNER}', 'authenticated', 'authenticated', 'platform-owner@example.invalid', now(), now());`];
  const cols = ['id', 'name', 'category', 'equipment', 'primary_muscle', 'movement_pattern', 'force_type', 'difficulty', 'is_bodyweight', 'is_unilateral', 'default_unit', 'tracking_type'];
  out.push(`INSERT INTO public.exercises (${cols.join(', ')}, is_assisted, aliases, secondary_muscles) VALUES`,
    EXERCISE_CATALOG.map((e) => '(' + cols.map((c) => q(e[c])).concat(q(e.is_assisted === true), list(e.aliases), list(e.secondary_muscles)).join(', ') + ')').join(',\n') + ';');
  Object.keys(PROGRAMS).forEach((slug, i) => {
    const p = PROGRAMS[slug], d = DETAILS[slug], page = d[8] || 'program.html?slug=' + slug;
    out.push(`INSERT INTO public.programs (slug, name, description, goal, difficulty, duration_weeks, recommended_days_per_week, equipment_summary,
  included_with_membership, standalone_purchasable, status, sort_order, page_path)
VALUES (${[slug, d[0], d[1], d[2], d[3], d[4], d[5], d[6], true, d[7], p.published ? 'published' : 'draft', i + 1, page].map(q).join(', ')});`);
    Object.keys(p.sessions).forEach((key, n) => {
      const s = p.sessions[key], open = p.published && s.published !== false;
      const name = s.name || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      out.push(`WITH t AS (INSERT INTO public.workout_templates (user_id, name, exercises, source_program_slug, is_platform, visibility)
  VALUES ('${OWNER}', ${q(name)}, ${json(s.exercises)}, ${q(slug)}, true, ${q(open ? 'published' : 'private')}) RETURNING id)
INSERT INTO public.program_routines (program_id, routine_id, session_key, sort_order, length_plan)
SELECT p.id, t.id, ${q(key)}, ${n + 1}, ${json(s.plan)} FROM t, public.programs p WHERE p.slug = ${q(slug)};`);
    });
  });
  return out.join('\n') + '\n';
}

// Accounts are created by a person in the QA project (Authentication, Add user). Only these two addresses, on a
// domain that cannot exist, ever get membership here.
function tester() {
  return TESTERS.map((email) => `INSERT INTO public.purchases (user_id, product, status, stripe_session_id)
SELECT id, 'ai_membership', 'active', 'qa-synthetic-' || id FROM auth.users WHERE email = ${q(email)} ON CONFLICT (stripe_session_id) DO NOTHING;
UPDATE public.profiles SET full_name = 'QA Tester', onboarding_complete = true, goal = 'muscle', training_days = 3, training_experience = 'intermediate',
  gym_access = 'full_gym', workout_minutes = 60, active_program = 'muscle_gain' WHERE id = (SELECT id FROM auth.users WHERE email = ${q(email)});
INSERT INTO public.user_programs (user_id, program_slug, training_days, schedule_keys)
SELECT id, 'muscle_gain', 3, ARRAY['full_a','full_b','full_c'] FROM auth.users WHERE email = ${q(email)} ON CONFLICT (user_id, program_slug) DO NOTHING;`).join('\n') + '\n';
}

function files() {
  return { '01-structure.sql': structure(), '02-catalog.sql': catalog(), '03-gym-lengths.sql': read('pending', 'training_2_gym_length_versions.sql'),
    '04-other-lengths.sql': read('pending', 'training_2_length_plans_live.sql'), '05-tester.sql': tester() };
}
if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node scripts/qa-seed.js <folder>'); process.exitCode = 2; } else {
    fs.mkdirSync(dir, { recursive: true });
    for (const [f, text] of Object.entries(files())) { fs.writeFileSync(path.join(dir, f), text); console.log(f, Math.round(text.length / 1024) + ' KB'); }
  }
}
module.exports = { files, OWNER, TESTERS };
