/* Roadmap 4.3.9H — catalog release 3: ten additions, one alias drop and one instruction rewrite.
 *
 * DRAFT, NOT APPLIED. Owner-approved for guarded draft preparation 2026-12-10 (Codex trainer
 * decisions, docs/development-takeover-checkpoint-2026-12-06.md "Release 3 trainer decisions").
 * Applying needs a separate approval of the exact generated SQL and its recovery; so do
 * publication and any Gym Visual purchase.
 *
 * The single source for the rows. The pending migration
 * (supabase/migrations/20261210183917_phase_439h_home_catalog_additions_3.sql, applied) and its recovery are generated from
 * this file by benchmarks/build-home-catalog-migration-3.js, and the tests prove they match, so the
 * reviewed rows, the SQL and the fixtures cannot drift.
 *
 * Trainer requirements carried here:
 *  - Suitcase Carry: unilateral anti-lateral-flexion; separate from Farmer Carry (bilateral, grip).
 *  - Standing Band Hip Adduction: one home version, secure low anchor + ankle attachment.
 *  - Bodyweight Step-Up: controlled, no jump, stable low step. Needs a step, so it is NOT on the
 *    equipment-free list. The pair with Box Jump (a different intent) is not encoded: see the
 *    release doc, "needs your decision".
 *  - Standing Bent-Knee Calf Raise: floor version, bent knees held, balance support only. Not a close
 *    substitute for the loaded Seated Calf Raise (related at most) until range and progression are reviewed.
 *  - Band Face Pull: secure high anchor, demonstrated finish; related to the rear-delt flyes.
 *  - Band Glute Kickback / Bodyweight Donkey Kick: distinct equipment/loading choices.
 *  - Side-Lying Hip Abduction: equipment-free alternative to standing band / seated machine abduction.
 *  - Floor Dumbbell Fly: shortened range, own alias; distinct from bench fly, cable fly/pec deck and floor press.
 *  - Bodyweight Good Morning: low-load hinge drill; never a replacement for a loaded RDL or a swing.
 *  - Band Chest Press (existing identity): instructions for BOTH approved setups (anchored, and the band
 *    wrapped behind the upper back). Text only; the equipment rule (#178) is a separate PR.
 * Deferred until a programming need exists: Bodyweight Single-Leg RDL, Front Raise / Upright Row variations,
 * a cable hip-adduction version.
 *
 * Classification (plan §3.3a): equipment and is_bodyweight describe RESISTANCE. Four of the five bodyweight
 * additions need nothing and join the reviewed equipment-free list (to be confirmed with the migration
 * approval); Bodyweight Step-Up needs a step, so it is a reviewed exclusion.
 *
 * Catalog style: tips carry the safety notes (the catalog has no safety field).
 */
'use strict';

const ID = {
  SUITCASE_CARRY:          'a7631ecc-4ea3-475a-99ec-30f03f58020a',
  STANDING_BAND_HIP_ADDUCTION: 'b4b4da00-7f90-49fa-87b5-43fcd13540ec',
  BODYWEIGHT_STEP_UP:      '868bab2c-ac59-4a4b-a08d-d07c3e0d3c6a',
  STANDING_BENT_KNEE_CALF_RAISE: '1f5a3ef0-90b7-4838-ad92-fafbee193b7a',
  BAND_FACE_PULL:          '9e8aa6e2-0ce5-4fa8-9b05-ce76c6714ca8',
  BAND_GLUTE_KICKBACK:     '75e29e34-abb8-4c5d-b1f0-f894a9777e0d',
  BODYWEIGHT_DONKEY_KICK:  '5e8a4b0f-49f8-4934-baf6-5fef814b736f',
  SIDE_LYING_HIP_ABDUCTION: '52a4da76-6108-408d-a98a-ba1efdbc5b7f',
  FLOOR_DUMBBELL_FLY:      'b907586a-bbb3-4c22-b767-24ba009adf41',
  BODYWEIGHT_GOOD_MORNING: '2330c564-65e0-4041-961d-5079b79592cc'
};

const ROWS = [
  {
    id: ID.SUITCASE_CARRY, name: 'Suitcase Carry', category: 'Carry', equipment: 'Dumbbell',
    primary_muscle: 'Core', secondary_muscles: ['Grip', 'Traps'], movement_pattern: 'carry', force_type: 'static',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: true, default_unit: 'm', tracking_type: 'distance',
    aliases: ['suitcase walk', 'single arm farmer carry', 'one hand carry', 'unilateral carry'],
    instructions: 'Hold one dumbbell at your side in one hand with your arm straight, and stand tall with your shoulders level. Walk for the target distance without leaning toward or away from the weight, then switch hands and repeat. Log each side as its own set.',
    tips: 'Keep your ribs stacked over your hips and your shoulders level; if the weight pulls you sideways, it is too heavy. Start light, take short steady steps and clear your path first. Lower the dumbbell with a bent-knee hinge, never by dropping it near your feet. Carry the same distance on both sides.'
  },
  {
    id: ID.STANDING_BAND_HIP_ADDUCTION, name: 'Standing Band Hip Adduction', category: 'Hinge', equipment: 'Band',
    primary_muscle: 'Adductors', secondary_muscles: ['Glutes'], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: true, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['band hip adduction', 'standing adduction', 'band adduction', 'resistance band hip adduction'],
    instructions: 'You need a resistance band, a low anchor and an ankle strap. Secure the band to the low anchor and clip it to an ankle strap fastened around the ankle of your working leg. Stand sideways to the anchor with the working leg closest to it, holding something stable for balance. Start with that leg out to the side, then sweep it across in front of your standing leg until your feet are together, and return slowly.',
    tips: 'Use a secure low anchor, such as a door anchor at the bottom of a closed door that opens away from you, a band rated for the load and an ankle strap that fits snugly without pinching. Check the strap and the band for wear and nicks before each set and control the return so it cannot snap back. Keep your hips square and your torso upright, and move only at the hip. Do the same reps on both legs.'
  },
  {
    id: ID.BODYWEIGHT_STEP_UP, name: 'Bodyweight Step-Up', category: 'Squat', equipment: 'Bodyweight',
    primary_muscle: 'Quads', secondary_muscles: ['Glutes'], movement_pattern: 'lunge', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: true, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['step up no weight', 'low step up', 'bw step up'],
    instructions: 'Stand facing a stable elevated surface, such as a sturdy step, a low box or the bottom stair, that puts your knee at or below hip height when your foot is on it. Place your whole foot on the step, then press through that foot to stand tall on top. Lower the other foot back down slowly and repeat on the same leg. Switch legs after the set.',
    tips: 'Use a surface that cannot slide or tip, and keep your whole foot on it. Drive through the foot on the step rather than pushing off the floor, and lower with control instead of dropping. Step, do not jump: this is a different exercise from a box jump. Rest a hand on a wall or rail for balance if you need it, and do the same reps on both legs.'
  },
  {
    id: ID.STANDING_BENT_KNEE_CALF_RAISE, name: 'Standing Bent-Knee Calf Raise', category: 'Calves', equipment: 'Bodyweight',
    primary_muscle: 'Calves', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['bent knee calf raise', 'soleus raise', 'standing soleus raise', 'bent knee calf raises'],
    instructions: 'Stand with your feet hip-width apart and your knees softly bent; if you want balance support, rest a fingertip on a wall or counter. Keeping the knee bend fixed, lift your heels as high as you can, pause, then lower slowly.',
    tips: 'Hold the same knee bend all the way up and down; straightening your legs turns it into a standing calf raise. Rise onto the balls of your feet, not the outside edges. Bodyweight is a light load and the range is shorter than on a seated machine, so take about three seconds to lower and pause at the top. Wall or counter contact is optional: use it for balance only, never to pull yourself up.'
  },
  {
    id: ID.BAND_FACE_PULL, name: 'Band Face Pull', category: 'Horizontal Pull', equipment: 'Band',
    primary_muscle: 'Rear Delts', secondary_muscles: ['Upper Back'], movement_pattern: 'horizontal_pull', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['resistance band face pull', 'banded face pull', 'band rope face pull'],
    instructions: 'Secure a resistance band to a high anchor at about head height, such as a door anchor on a closed door that opens away from you. Face the anchor holding an end in each hand, step back until the band is taut and stand tall. Pull the ends toward your face with your elbows high and wide until your hands are beside your ears, then return slowly.',
    tips: 'Step back far enough that the band never goes slack, and set the anchor at head height. Keep your elbows high and squeeze your shoulder blades together at the finish; do not lean back to pull. Check the band for nicks before each set, and let it return under control so it cannot snap back.'
  },
  {
    id: ID.BAND_GLUTE_KICKBACK, name: 'Band Glute Kickback', category: 'Hinge', equipment: 'Band',
    primary_muscle: 'Glutes', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: true, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['band kickback', 'banded glute kickback', 'resistance band glute kickback', 'band cable kickback'],
    instructions: 'You need a resistance band, a low anchor and an ankle strap. Secure the band to the low anchor and clip it to an ankle strap fastened around the ankle of your working leg. Face the anchor and hold something stable for balance. Keeping your torso still, kick the working leg straight back and squeeze your glute, then return slowly. Finish all reps on one leg before switching.',
    tips: 'Move from the hip, not the lower back: stop the kick when your hips start to tilt. A shorter, controlled kick with a glute squeeze beats a big swing. Use a secure low anchor, a band in good condition and an ankle strap that fits snugly without pinching, and control the return so the band cannot snap back.'
  },
  {
    id: ID.BODYWEIGHT_DONKEY_KICK, name: 'Bodyweight Donkey Kick', category: 'Hinge', equipment: 'Bodyweight',
    primary_muscle: 'Glutes', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: true, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['donkey kick', 'donkey kicks', 'quadruped glute kickback', 'bodyweight glute kickback'],
    instructions: 'Start on your hands and knees with your hands under your shoulders and your knees under your hips. Keeping the knee of your working leg bent at about 90 degrees, lift that heel toward the ceiling until your thigh is in line with your back, squeeze, then lower without touching down.',
    tips: 'Keep your hips square and your lower back neutral; if your back arches or your pelvis twists, you are lifting too high. Knee padding is optional: a mat or folded towel helps if the floor is hard. Pause for a second at the top instead of swinging, and finish one side before switching.'
  },
  {
    id: ID.SIDE_LYING_HIP_ABDUCTION, name: 'Side-Lying Hip Abduction', category: 'Hinge', equipment: 'Bodyweight',
    primary_muscle: 'Glutes', secondary_muscles: ['Abductors'], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: true, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['side lying leg raise', 'side lying leg lift', 'side lying abduction', 'lying hip abduction'],
    instructions: 'Lie on your side with your legs straight and stacked and your hips and shoulders in one line, resting your head on your lower arm. Lift the top leg toward the ceiling with your toes pointing forward, then lower it slowly without touching the bottom leg.',
    tips: 'Keep your hips stacked and still; if your pelvis rolls backward, lower the leg. Lift only as high as you can stay level, with no swinging. Do the same reps on both sides.'
  },
  {
    id: ID.FLOOR_DUMBBELL_FLY, name: 'Floor Dumbbell Fly', category: 'Horizontal Push', equipment: 'Dumbbell',
    primary_muscle: 'Chest', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['floor fly', 'floor flye', 'floor chest fly', 'dumbbell floor fly'],
    instructions: 'Lie on your back on the floor with your knees bent and a dumbbell in each hand, arms straight above your chest with your palms facing each other and a slight bend in your elbows. Open your arms out to the sides in a wide arc until your upper arms touch the floor, then bring the dumbbells back together above your chest.',
    tips: 'Touch the floor softly with your upper arms, pause, then bring them back up. The floor stops the stretch early, so the range is shorter than a bench fly. Start light, keep the same elbow bend throughout, and stop the set if your shoulders feel pinched. To finish, bring the dumbbells to your chest and roll to the side before sitting up.'
  },
  {
    id: ID.BODYWEIGHT_GOOD_MORNING, name: 'Bodyweight Good Morning', category: 'Hinge', equipment: 'Bodyweight',
    primary_muscle: 'Hamstrings', secondary_muscles: ['Glutes', 'Lower Back'], movement_pattern: 'hinge', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['bodyweight good mornings', 'bw good morning', 'good morning no weight', 'hip hinge drill'],
    instructions: 'Stand with your feet hip-width apart, knees slightly bent and your hands behind your head or crossed on your chest. Keeping your back flat, push your hips back and lower your torso until it is about parallel to the floor or you feel a stretch in your hamstrings, then drive your hips forward to stand tall.',
    tips: 'This is a light hip-hinge drill, not a replacement for a loaded Romanian deadlift or a kettlebell swing. Keep your back flat and your neck long with the knee bend fixed, and stop lowering when your back starts to round. Move slowly with your weight over the middle of your feet.'
  }
].map((r) => Object.assign({}, r, { is_active: true, is_assisted: false }));

// Join the reviewed equipment-free list (to be confirmed with the migration approval). Bodyweight
// Step-Up needs a step: a reviewed exclusion.
const EQUIPMENT_FREE_IDS = [ID.STANDING_BENT_KNEE_CALF_RAISE, ID.BODYWEIGHT_DONKEY_KICK,
  ID.SIDE_LYING_HIP_ABDUCTION, ID.BODYWEIGHT_GOOD_MORNING];
const BODYWEIGHT_NOT_FREE_IDS = [ID.BODYWEIGHT_STEP_UP];

// The one alias DROP (trainer decision 2026-12-10, "resolve existing 'step up' alias ownership
// without moving stored IDs"): the bare alias 'step up' stops pointing at the loaded Dumbbell Step-Up
// and is owned by no row, so the plain words are ambiguous between the loaded and the bodyweight
// version and the member chooses (ask, never guess). Names and the other aliases still resolve.
// Ids, history, saved workouts and progression are keyed by exercise id and are untouched.
const ALIAS_DROPS = [{
  alias: 'step up',
  id: 'eb94f2b0-c6a9-443c-a597-e56006fa3127',   // Dumbbell Step-Up
  name: 'Dumbbell Step-Up',
  before: ['db step up', 'step up'],
  after: ['db step up']
}];

// The one text rewrite of an existing row: Band Chest Press gets instructions for BOTH approved
// setups. Only `instructions` and `tips` change; the guard proves every other column is untouched.
const TEXT_UPDATES = [{
  id: '6d7b582c-02cd-4a69-9c4d-490c15a6abc2',
  name: 'Band Chest Press',
  beforeInstructions: 'Anchor a band behind you and press the handles forward until your arms are extended in front of your chest, then return under control.',
  beforeTips: 'Keep tension on the band the whole rep and squeeze your chest at full extension.',
  instructions: 'Choose one setup. Anchored: secure the band behind you at chest height, such as a door anchor on a closed door that opens away from you, face away from it, hold the handles at your chest and step forward until the band is taut. Wrapped: loop the band across your shoulder blades, below your neck and under your arms, hold an end in each hand at chest height with a firm grip and stand in a staggered stance. Either way, press the handles forward until your arms are straight in front of your chest, then return under control.',
  tips: 'Check the band for nicks before every set and never use a damaged one. In the wrapped setup keep the band across your shoulder blades, never on your neck, and keep a firm grip on both ends so it cannot slip or ride up; in the anchored setup make sure the anchor sits fully in the door frame. Keep tension on the band the whole rep and squeeze your chest at full extension.'
}];

// The live 177-row catalog as it is before this release: a catalog (normally the test fixture, which
// carries the release) minus the ten rows, with the dropped alias back and the original Band Chest
// Press text. Tests that pin the earlier releases use it. Fixture rows carry no instruction text, so
// the text restore only applies where the fields exist.
function withoutRelease3(catalog) {
  const ids = new Set(ROWS.map((r) => r.id));
  const drops = new Map(ALIAS_DROPS.map((d) => [d.id, d]));
  const texts = new Map(TEXT_UPDATES.map((t) => [t.id, t]));
  return catalog.filter((e) => !ids.has(e.id)).map((e) => {
    let out = e;
    if (drops.has(e.id)) out = Object.assign({}, out, { aliases: drops.get(e.id).before.slice() });
    if (texts.has(e.id) && 'instructions' in out) {
      out = Object.assign({}, out, { instructions: texts.get(e.id).beforeInstructions, tips: texts.get(e.id).beforeTips });
    }
    return out;
  });
}

module.exports = { ID, ROWS, EQUIPMENT_FREE_IDS, BODYWEIGHT_NOT_FREE_IDS, ALIAS_DROPS, TEXT_UPDATES, withoutRelease3 };
