// Phase 6 read adapter for the published home mapping. No authoring or profile writes.
'use strict';

// Only called after the Program access check. Both the mapping and the joined Routine
// must be readable by this user under the existing row-level policies.
async function readHomeVariants(client, parentId) {
  if (!parentId || typeof SessionLoader === 'undefined') return null;
  try {
    var res = await client.from('program_routine_variants')
      .select('id, program_routine_id, setup, routine_id, length_plan, slot_spec, workout_templates!inner(id, name, exercises, visibility, is_platform)')
      .eq('program_routine_id', parentId).eq('setup', 'home');
    if (res.error || !Array.isArray(res.data)) return null;
    return SessionLoader.publishedHome(res.data, parentId) ? res.data : [];
  } catch (e) { return null; }
}
