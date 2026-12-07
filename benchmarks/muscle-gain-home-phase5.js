/* Muscle Gain home variants — Phase 5 storage source of truth (roadmap 4.3.9H).
 *
 * Production facts read 2026-12-06 (read-only) and the deterministic ids of the
 * rows the pending data migration inserts. The home Routines themselves come
 * from benchmarks/muscle-gain-home.js (the reviewed Phase 4 draft) at build
 * time, so the migration always stores exactly what the review package shows.
 *
 * NOT APPLIED. Owner decisions 2026-12-06: the home Routines are inserted
 * PRIVATE (visibility 'private'), so no member can read them until a separate,
 * approved publication step at activation; access rules are proven on an
 * isolated test database (benchmarks/test-phase5-access.sh).
 */
'use strict';

const crypto = require('crypto');

const PROGRAM_SLUG = 'muscle_gain';
const PROGRAM_ID = '75f23eeb-5f36-4508-8399-0c1207afaed1';
// Author of every Muscle Gain platform Routine (all 16 gym Routines).
const OWNER_ID = 'bc970eca-a522-44b3-b405-a6357ddebade';

// session_key → existing program_routines.id (gym rows; never modified).
const PROGRAM_ROUTINE_IDS = Object.freeze({
  full_a: 'c0a97e02-365b-4d99-a442-f5dc422ec24d',
  full_b: '80df2faf-a03c-4054-88c5-c7c484b80755',
  full_c: '29476062-62ac-4d8f-a035-51e33bf18d4c',
  upper_a: '558634f1-227f-4c5d-b65e-3b2218b032cf',
  lower_a: '6728677a-f2a9-4992-9a3e-e3ff888e02a6',
  upper_b: '419afcb2-5579-4f14-840f-3f41a4767318',
  lower_b: '56e97ea6-f32e-4f76-a5dc-6528789bd1be',
  push_a: 'f3c9d2e5-2965-4075-befb-e3a847694f27',
  pull_a: '6f4c4ab3-af55-4fa3-9ebe-564c7a26e409',
  legs_a: 'e4467675-43d4-4513-9315-84bd61f194ab',
  push_b: '3ad383f9-d38e-4350-99cd-d0b6043541ad',
  pull_b: '2999d775-58ff-4ab1-94ee-426ccce139c0',
  legs_b: 'e9254216-dcb5-443c-b2d8-6260bb1dc2bd'
});

// The gym Routines' names (Upper A, Full Body A, …) are reused with " (Home)".
const SESSION_NAMES = Object.freeze({
  full_a: 'Full Body A', full_b: 'Full Body B', full_c: 'Full Body C',
  upper_a: 'Upper A', lower_a: 'Lower A', upper_b: 'Upper B', lower_b: 'Lower B',
  push_a: 'Push A', pull_a: 'Pull A', legs_a: 'Legs A',
  push_b: 'Push B', pull_b: 'Pull B', legs_b: 'Legs B'
});

// Deterministic ids, so the migration is replay-safe and reviewable.
function stableId(label) {
  const h = crypto.createHash('md5').update('mm:4.3.9H:phase5:' + label).digest('hex');
  return [h.slice(0, 8), h.slice(8, 12), '5' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
}
const routineId = (key) => stableId('home-routine:' + key);
const variantId = (key) => stableId('home-variant:' + key);

// workout_templates_select USING expression in production on 2026-12-06,
// exactly as pg_get_expr prints it (the policy migration's preflight).
const SELECT_POLICY_BEFORE = "((auth.uid() = user_id) OR ((is_platform = true) AND (visibility = 'published'::text) AND (EXISTS ( SELECT 1\n   FROM ((program_routines pr\n     JOIN programs g ON ((g.id = pr.program_id)))\n     JOIN purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))\n  WHERE ((pr.routine_id = workout_templates.id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text))))))))";

// The complete expression pg_get_expr prints AFTER p5_3 (captured from the
// isolated test database, whose printing of the BEFORE text matches production
// character for character). Replay and p5_4 accept only this exact text, so a
// drifted policy (e.g. a variant path without visibility = 'published') is
// rejected rather than trusted (Codex review, PR #171).
const SELECT_POLICY_AFTER = "((auth.uid() = user_id) OR ((is_platform = true) AND (visibility = 'published'::text) AND (EXISTS ( SELECT 1\n   FROM ((program_routines pr\n     JOIN programs g ON ((g.id = pr.program_id)))\n     JOIN purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))\n  WHERE ((pr.routine_id = workout_templates.id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text))))))) OR ((is_platform = true) AND (visibility = 'published'::text) AND (EXISTS ( SELECT 1\n   FROM (((program_routine_variants v\n     JOIN program_routines pr ON ((pr.id = v.program_routine_id)))\n     JOIN programs g ON ((g.id = pr.program_id)))\n     JOIN purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))\n  WHERE ((v.routine_id = workout_templates.id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text))))))))";

// The same expression as SQL source, plus the variant path with identical
// conditions (is_platform, published, purchase or membership entitlement).
const SELECT_POLICY_ORIGINAL_SQL = `(auth.uid() = user_id)
    OR (is_platform = true AND visibility = 'published' AND EXISTS (
          SELECT 1
            FROM program_routines pr
            JOIN programs g ON g.id = pr.program_id
            JOIN purchases p ON p.user_id = auth.uid() AND p.status = ANY (ARRAY['active', 'past_due'])
           WHERE pr.routine_id = workout_templates.id
             AND (p.product = g.slug
                  OR (p.product = 'ai_membership' AND g.included_with_membership AND g.status = 'published'))))`;
const SELECT_POLICY_VARIANT_PATH_SQL = `(is_platform = true AND visibility = 'published' AND EXISTS (
          SELECT 1
            FROM program_routine_variants v
            JOIN program_routines pr ON pr.id = v.program_routine_id
            JOIN programs g ON g.id = pr.program_id
            JOIN purchases p ON p.user_id = auth.uid() AND p.status = ANY (ARRAY['active', 'past_due'])
           WHERE v.routine_id = workout_templates.id
             AND (p.product = g.slug
                  OR (p.product = 'ai_membership' AND g.included_with_membership AND g.status = 'published'))))`;

// program_routine_variants_read_entitled as PostgreSQL stores it (pg_get_expr), captured
// from the generated p5_1 on the isolated test database 2026-12-06. The Routine must be
// PUBLISHED (owner review 2026-12-06: the mapping alone never exposes unpublished
// content) and the member entitled exactly as for program_routines.
const VARIANT_POLICY = "(mm_private.platform_routine_published(routine_id) AND (EXISTS ( SELECT 1\n   FROM ((program_routines pr\n     JOIN programs g ON ((g.id = pr.program_id)))\n     JOIN purchases p ON (((p.user_id = auth.uid()) AND (p.status = ANY (ARRAY['active'::text, 'past_due'::text])))))\n  WHERE ((pr.id = program_routine_variants.program_routine_id) AND ((p.product = g.slug) OR ((p.product = 'ai_membership'::text) AND g.included_with_membership AND (g.status = 'published'::text)))))))";

module.exports = {
  PROGRAM_SLUG, PROGRAM_ID, OWNER_ID, PROGRAM_ROUTINE_IDS, SESSION_NAMES,
  stableId, routineId, variantId,
  SELECT_POLICY_BEFORE, SELECT_POLICY_AFTER, SELECT_POLICY_ORIGINAL_SQL, SELECT_POLICY_VARIANT_PATH_SQL,
  VARIANT_POLICY
};
