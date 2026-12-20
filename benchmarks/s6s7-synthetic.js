/* benchmarks/s6s7-synthetic.js — SYNTHETIC test material for the §6/§7 Routine migration PLANS
 * (docs/advanced-routines-s6-migration-plan.md, docs/advanced-routines-s7-migration-plan.md).
 *
 * NOT a migration and NOT a production draft. The owner approved it on 2026-12-20 as test material only, not as a
 * production migration. It is not in supabase/, it is never applied, and drafting production SQL is still a separate,
 * unapproved gate. benchmarks/test-s6s7-synthetic.sh runs its output ONLY against a
 * throwaway local PostgreSQL cluster with synthetic accounts, to demonstrate the properties the plans require:
 * - only the named platform rows change;
 * - unrelated rows and workout history are preserved;
 * - row locks only, with bounded waits;
 * - FRESH / REPLAY / abort, and metadata-aware rollback.
 *
 *   node benchmarks/s6s7-synthetic.js seed               → synthetic schema rows (platform + synthetic members)
 *   node benchmarks/s6s7-synthetic.js apply|rollback s6|s7 → the guarded demonstration block for that plan
 */
'use strict';
const { migrationRows, PROGRAMS } = require('./advanced-day-splits-review.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');

const OWNER = '00000000-0000-4000-8000-0000000000aa';     // synthetic platform owner
const MEMBERS = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
// Synthetic stand-ins for the metadata the plans require the owner's targeted read to confirm.
const PROGRAM_STATUS = { [PROGRAMS.advanced_muscle]: 'published', [PROGRAMS.advanced_home_strength]: 'draft' };

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const j = (v) => q(JSON.stringify(v)) + '::jsonb';
const uuid = (n) => '0000' + String(n).padStart(4, '0') + '-0000-4000-8000-' + String(n).padStart(12, '0');

function seed() {
  const rows = migrationRows();
  const ids = new Set();
  for (const r of rows) for (const e of r.before.concat(r.after)) ids.add(e.exercise_id);
  const cat = EXERCISE_CATALOG.filter((e) => ids.has(e.id));
  const out = [];
  out.push('INSERT INTO auth.users VALUES (' + [OWNER].concat(MEMBERS).map(q).join('),(') + ');');
  out.push('INSERT INTO public.exercises (id,name,category,equipment,primary_muscle) VALUES '
    + cat.map((e) => '(' + [e.id, e.name, e.category, e.equipment, e.primary_muscle].map(q).join(',') + ')').join(',\n') + ';');
  out.push('INSERT INTO public.programs (id,slug,name,status,included_with_membership) VALUES '
    + Object.entries(PROGRAMS).map(([slug, id]) => '(' + [id, slug, slug, PROGRAM_STATUS[id]].map(q).join(',') + ',true)').join(',') + ';');
  // The 17 target platform Routines (before state) and their links.
  rows.forEach((r, i) => {
    out.push('INSERT INTO public.workout_templates (id,user_id,name,exercises,is_platform,visibility,updated_at) VALUES ('
      + [q(r.id), q(OWNER), q(r.name), j(r.before), 'true', q('private'), q('2026-11-25T00:00:00Z')].join(',') + ');');
    out.push('INSERT INTO public.program_routines (id,program_id,routine_id,session_key,sort_order) VALUES ('
      + [q(uuid(100 + i)), q(r.program), q(r.id), q(r.session_key), i].join(',') + ');');
  });
  // Unrelated rows: another platform Routine (published) and synthetic members' own templates.
  out.push("INSERT INTO public.workout_templates (id,user_id,name,exercises,is_platform,visibility) VALUES "
    + "(" + q(uuid(900)) + "," + q(OWNER) + ",'Unrelated platform Routine'," + j([{ name: 'Push-Up', sets: 3 }]) + ",true,'published'),"
    + "(" + q(uuid(901)) + "," + q(MEMBERS[0]) + ",'Member A own Routine'," + j([{ name: 'Pull A', sets: 9 }]) + ",false,'private'),"
    + "(" + q(uuid(902)) + "," + q(MEMBERS[1]) + ",'Member B own Routine'," + j(rows[0].before) + ",false,'private');");
  // Synthetic workout history: a logged session of a target Routine (template_id) with exercises and sets.
  rows.slice(0, 3).forEach((r, i) => {
    const w = uuid(500 + i), we = uuid(600 + i);
    out.push('INSERT INTO public.workouts (id,user_id,name,program_slug,session_key,completed,template_id) VALUES ('
      + [q(w), q(MEMBERS[i % 2]), q(r.name), q(r.slug), q(r.session_key), 'true', q(r.id)].join(',') + ');');
    out.push('INSERT INTO public.workout_exercises (id,workout_id,exercise_name,exercise_id,target_sets) VALUES ('
      + [q(we), q(w), q(r.before[0].name), q(r.before[0].exercise_id), r.before[0].sets].join(',') + ');');
    out.push('INSERT INTO public.workout_sets (id,workout_exercise_id,set_number,weight_lbs,reps,completed) VALUES ('
      + [q(uuid(700 + i)), q(we), 1, 135, 8, 'true'].join(',') + ');');
  });
  return out.join('\n');
}

// One guarded demonstration block. mode 'apply': before → after; 'rollback': after → before.
function block(mode, plan) {
  const rows = migrationRows().filter((r) => r.plan === plan);
  if (!rows.length || (mode !== 'apply' && mode !== 'rollback')) throw new Error('usage: apply|rollback s6|s7');
  const from = mode === 'apply' ? 'before' : 'after', to = mode === 'apply' ? 'after' : 'before';
  const progs = [...new Set(rows.map((r) => r.program))];
  const catalog = [...new Map(rows.flatMap((r) => r[to]).map((e) => [e.exercise_id, e.name])).entries()];
  const values = rows.map((r) => '(' + [q(r.id), q(r.program), q(r.session_key), q(r.name), j(r[from]), j(r[to])].join(',') + ')').join(',\n    ');
  return `-- SYNTHETIC DEMONSTRATION ONLY (${plan} ${mode}); never production, never a migration file.
BEGIN;
SET LOCAL lock_timeout = '2s';                       -- bounded wait for the named rows
SET LOCAL statement_timeout = '15s';                 -- bounded statement
SET LOCAL idle_in_transaction_session_timeout = '30s';
CREATE TEMP TABLE _t (id uuid PRIMARY KEY, program_id uuid, session_key text, name text, src jsonb, dst jsonb) ON COMMIT DROP;
INSERT INTO _t VALUES
    ${values};
DO $guard$
DECLARE n int := (SELECT count(*) FROM _t); n_src int; n_dst int; n_upd int;
BEGIN
  -- Row locks only: the named Routines (FOR UPDATE), their links, Programs and catalog rows (FOR SHARE).
  -- No table lock; no member table (workouts, workout_exercises, workout_sets, purchases) is read or locked.
  PERFORM 1 FROM public.workout_templates w JOIN _t USING (id) ORDER BY w.id FOR UPDATE OF w;
  PERFORM 1 FROM public.program_routines l WHERE l.routine_id IN (SELECT id FROM _t) FOR SHARE;
  PERFORM 1 FROM public.programs g WHERE g.id IN (${progs.map(q).join(',')}) FOR SHARE;
  PERFORM 1 FROM public.exercises e WHERE e.id IN (${catalog.map(([id]) => q(id)).join(',')}) FOR SHARE;
  -- Metadata preconditions, named rows only (the plan's targeted read supplies production's expected values).
  IF (SELECT count(*) FROM public.workout_templates w JOIN _t USING (id)
      WHERE w.user_id = ${q(OWNER)} AND w.is_platform AND w.visibility = 'private' AND w.name = _t.name) <> n THEN
    RAISE EXCEPTION '${plan} abort: a named Routine is missing, not platform-owned, not private or renamed';
  END IF;
  IF (SELECT count(*) FROM _t WHERE (SELECT count(*) FROM public.program_routines l WHERE l.routine_id = _t.id) = 1
      AND EXISTS (SELECT 1 FROM public.program_routines l WHERE l.routine_id = _t.id AND l.program_id = _t.program_id AND l.session_key = _t.session_key)) <> n THEN
    RAISE EXCEPTION '${plan} abort: a named Routine is not linked exactly once, to its Program and session';
  END IF;
  IF EXISTS (SELECT 1 FROM public.program_routine_variants v WHERE v.routine_id IN (SELECT id FROM _t)
      OR v.program_routine_id IN (SELECT l.id FROM public.program_routines l WHERE l.routine_id IN (SELECT id FROM _t))) THEN
    RAISE EXCEPTION '${plan} abort: a named Routine or its link has a variant';
  END IF;
  IF (SELECT count(*) FROM public.programs g WHERE ${progs.map((p) => '(g.id = ' + q(p) + ' AND g.status = ' + q(PROGRAM_STATUS[p]) + ')').join(' OR ')}) <> ${progs.length} THEN
    RAISE EXCEPTION '${plan} abort: a Program status is not the expected one';
  END IF;
  IF (SELECT count(*) FROM public.exercises e WHERE ${catalog.map(([id, name]) => '(e.id = ' + q(id) + ' AND e.name = ' + q(name) + ')').join(' OR ')}) <> ${catalog.length} THEN
    RAISE EXCEPTION '${plan} abort: a catalog exercise is missing or renamed';
  END IF;
  -- State machine on the named rows.
  SELECT count(*) FILTER (WHERE w.exercises = _t.src), count(*) FILTER (WHERE w.exercises = _t.dst)
    INTO n_src, n_dst FROM public.workout_templates w JOIN _t USING (id);
  IF n_dst = n THEN RAISE NOTICE '${plan} ${mode} REPLAY: already in the target state, nothing written'; RETURN; END IF;
  IF n_src <> n THEN RAISE EXCEPTION '${plan} ${mode} abort: % of % rows in the source state, % in the target state', n_src, n, n_dst; END IF;
  UPDATE public.workout_templates w SET exercises = _t.dst, updated_at = now()
    FROM _t WHERE w.id = _t.id AND w.exercises = _t.src;
  GET DIAGNOSTICS n_upd = ROW_COUNT;
  IF n_upd <> n THEN RAISE EXCEPTION '${plan} ${mode} abort: % rows updated, expected %', n_upd, n; END IF;
  IF (SELECT count(*) FROM public.workout_templates w JOIN _t USING (id) WHERE w.exercises = _t.dst AND w.visibility = 'private') <> n THEN
    RAISE EXCEPTION '${plan} ${mode} abort: post-write check failed';
  END IF;
  RAISE NOTICE '${plan} ${mode} FRESH: % rows', n;
END $guard$;
COMMIT;
`;
}

if (require.main === module) {
  const [cmd, plan] = process.argv.slice(2);
  process.stdout.write(cmd === 'seed' ? seed() + '\n' : block(cmd, plan));
}
module.exports = { seed, block, OWNER, MEMBERS, PROGRAM_STATUS };
