/* Prints SQL that creates the three tables the length-plan migrations touch and fills them with the
 * Programs' current workouts (synthetic ids). For benchmarks/test-length-plans.sh only. */
'use strict';
const { PROGRAMS } = require('./program-sessions.js');
const q = (v) => "'" + (typeof v === 'string' ? v : JSON.stringify(v)).replace(/'/g, "''") + "'";
console.log(`CREATE TABLE public.programs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, published boolean);
CREATE TABLE public.workout_templates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, exercises jsonb, updated_at timestamptz DEFAULT now());
CREATE TABLE public.program_routines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), program_id uuid REFERENCES public.programs, session_key text,
  routine_id uuid REFERENCES public.workout_templates, length_plan jsonb, updated_at timestamptz DEFAULT now(), UNIQUE (program_id, session_key));`);
for (const [slug, p] of Object.entries(PROGRAMS)) {
  console.log(`INSERT INTO public.programs (slug, published) VALUES (${q(slug)}, ${p.published});`);
  for (const [key, s] of Object.entries(p.sessions)) {
    console.log(`WITH t AS (INSERT INTO public.workout_templates (name, exercises) VALUES (${q(s.name)}, ${q(s.exercises)}::jsonb) RETURNING id)
INSERT INTO public.program_routines (program_id, session_key, routine_id, length_plan) SELECT p.id, ${q(key)}, t.id, ${s.plan ? q(s.plan) + '::jsonb' : 'NULL'} FROM t, public.programs p WHERE p.slug = ${q(slug)};`);
  }
}
