/* Generates the Glute Builder length migration (applied 2026-11-30 as 20261130153827) and its
   rollback-only validation from benchmarks/glute-builder-duration-fixtures.js.
   Run: node benchmarks/glute-builder-sql.js */
const crypto=require('crypto');
const G=require('./glute-builder-duration-fixtures.js');
const q=(s)=>"'"+s.replace(/'/g,"''")+"'";
const ids=(l)=>l.map(e=>e.exercise_id);
const clean=(l)=>l.map(e=>({name:e.name,sets:e.sets,notes:e.notes||'',reps_low:e.reps_low,rest_sec:e.rest_sec,reps_high:e.reps_high,exercise_id:e.exercise_id}));
function pg(v){if(Array.isArray(v))return '['+v.map(pg).join(', ')+']';if(v&&typeof v==='object'){const k=Object.keys(v).sort((a,b)=>Buffer.byteLength(a)-Buffer.byteLength(b)||Buffer.compare(Buffer.from(a),Buffer.from(b)));return '{'+k.map(x=>JSON.stringify(x)+': '+pg(v[x])).join(', ')+'}';}return JSON.stringify(v);}
const md5=(v)=>crypto.createHash('md5').update(pg(v)).digest('hex');
const KEYS=['glute_a','glute_lower_a','glute_b','glute_lower_b','upper_a','upper_b','upper_push_a','upper_pull_a','glute_pump','full_body_glute'];
const rows=[],checks=[];
for(const k of KEYS){
  const before=ids(G.LIVE[k]);
  const content=G.PROPOSED[k]?clean(G.PROPOSED[k]):null;
  const plan=JSON.parse(JSON.stringify(G.PLANS[k]));
  rows.push(`    (${q(k)}, ${q(JSON.stringify(before))}::jsonb, ${content?q(JSON.stringify(content))+'::jsonb':'NULL::jsonb'}, ${q(JSON.stringify(plan))}::jsonb)`);
  checks.push({k, plan:md5(plan), ex: content?md5(content):null, ids: ids(G.SESSIONS[k])});
}
const body=`DO $$
DECLARE
  r record;
  n int := 0;
BEGIN
  FOR r IN SELECT * FROM (VALUES
${rows.join(',\n')}
  ) AS v(session_key, expect_ids, new_exercises, plan)
  LOOP
    PERFORM 1
      FROM public.program_routines pr
      JOIN public.programs p ON p.id = pr.program_id AND p.slug = 'glute_builder'
      JOIN public.workout_templates wt ON wt.id = pr.routine_id
     WHERE pr.session_key = r.session_key
       AND pr.length_plan IS NULL
       AND (SELECT count(*) FROM public.program_routines x WHERE x.routine_id = pr.routine_id) = 1
       AND (SELECT jsonb_agg(e->'exercise_id' ORDER BY ord)
              FROM jsonb_array_elements(wt.exercises) WITH ORDINALITY AS t(e, ord)) = r.expect_ids;
    IF NOT FOUND THEN
      RAISE EXCEPTION '4.3.9G: glute_builder % does not match the expected state', r.session_key;
    END IF;
    IF r.new_exercises IS NOT NULL THEN
      UPDATE public.workout_templates wt
         SET exercises = r.new_exercises, updated_at = now()
        FROM public.program_routines pr JOIN public.programs p ON p.id = pr.program_id
       WHERE p.slug = 'glute_builder' AND pr.session_key = r.session_key AND wt.id = pr.routine_id;
    END IF;
    UPDATE public.program_routines pr
       SET length_plan = r.plan, updated_at = now()
      FROM public.programs p
     WHERE p.id = pr.program_id AND p.slug = 'glute_builder' AND pr.session_key = r.session_key;
    n := n + 1;
  END LOOP;
  IF n <> ${KEYS.length} THEN RAISE EXCEPTION '4.3.9G: expected ${KEYS.length} sessions, wrote %', n; END IF;
  IF EXISTS (SELECT 1 FROM public.program_routines pr JOIN public.programs p ON p.id = pr.program_id
              WHERE p.slug = 'glute_builder' AND pr.session_key IN ('session_a','session_b','session_c','upper','glute_c')
                AND pr.length_plan IS NOT NULL) THEN
    RAISE EXCEPTION '4.3.9G: a legacy glute_builder session was given a plan';
  END IF;
__CHECKS__
END $$;`;
const header=`-- Phase 4.3.9G — Glute Builder workout length (owner-approved 2026-11-29/30)
--
-- Content (scheduled names only): Glute B and Glute & Lower B get Hip Thrust 3 x 8-12 in the
-- Cable Pull-Through slot; Upper B, Upper Push, Upper Pull, Glute Pump (no bridge burnout) and
-- Full Body Glute replace copies of other workouts. length_plan for the ${KEYS.length} scheduled names.
-- Legacy names (Session A/B/C, Upper) and Glute C are untouched: same workouts, no plan.
-- Pair: schedules.js 2-day = Glute A + Full Body Glute, 3-day = Glute A + Glute B + Full Body Glute
-- (merge only after this is applied).
--
-- Guards: each Routine linked once, plan starts NULL, current exercise ids equal the expected
-- "before" list in order; any mismatch aborts everything. No Glute Builder user, enrolment or
-- logged workout existed (checked 2026-11-29).
`;
const fs=require('fs'),path=require('path');
const APPLY=header+'--\n-- NOT APPLIED. Prepared 2026-11-30 for owner review.\n'+body.replace('__CHECKS__\n','');
// Validation: same body, then verify every stored value by hash and ALWAYS roll back.
const chk=checks.map(c=>`  SELECT md5(pr.length_plan::text), md5(wt.exercises::text) INTO h_plan, h_ex
    FROM public.program_routines pr JOIN public.programs p ON p.id = pr.program_id AND p.slug = 'glute_builder'
    JOIN public.workout_templates wt ON wt.id = pr.routine_id WHERE pr.session_key = ${q(c.k)};
  IF h_plan <> ${q(c.plan)}${c.ex?` OR h_ex <> ${q(c.ex)}`:''} THEN bad := bad || ${q(c.k)} || ' '; END IF;`).join('\n');
const val=body.replace('DECLARE\n','DECLARE\n  h_plan text; h_ex text; bad text := \'\'; plans int; legacy int;\n').replace('__CHECKS__',`${chk}
  SELECT count(*) INTO plans FROM public.program_routines pr JOIN public.programs p ON p.id = pr.program_id
   WHERE p.slug = 'glute_builder' AND pr.length_plan IS NOT NULL;
  RAISE EXCEPTION 'ROLLBACK-ONLY VALIDATION: % plans stored, mismatches: [%]', plans, bad;`);
const VALIDATE='-- Rollback-only validation: the final RAISE always undoes everything.\n'+val;
// The migration as applied to production on 2026-11-30 (version 20261130153827): this short header
// plus the same body. Production's stored statement text matches this byte for byte.
const APPLIED_HEADER='-- Phase 4.3.9G — Glute Builder workout length (owner-approved 2026-11-29/30; apply approved 2026-11-30)\n'+
  '-- Content (scheduled names only) + length_plan for the 10 scheduled names. Legacy names and Glute C untouched.\n';
const APPLIED=APPLIED_HEADER+body.replace('__CHECKS__\n','');
const FILES={applied:path.join(__dirname,'..','supabase','migrations','20261130153827_phase_439g_glute_builder_length.sql')};
module.exports={APPLY,APPLIED,VALIDATE,FILES};
if(require.main===module){fs.writeFileSync(FILES.applied,APPLIED);console.log(APPLIED.length,require('crypto').createHash('md5').update(APPLIED).digest('hex'));}
