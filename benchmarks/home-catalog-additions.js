/* Roadmap 4.3.9H phase 3 — the ten home catalog additions (owner-approved for
 * preparation and dry-run review 2026-12-03; NOT applied to production).
 *
 * The single source for the ten rows. The pending migration
 * (supabase/migrations/20261204142333_phase_439h_home_catalog_additions.sql, applied 2026-12-04) is generated from
 * this file by benchmarks/build-home-catalog-migration.js, and the tests prove
 * the two match, so the reviewed rows, the SQL and the fixtures cannot drift.
 *
 * Classification (plan §3.3a): the equipment tag and is_bodyweight describe
 * RESISTANCE. Only EQUIPMENT_FREE_IDS join the reviewed equipment-free list.
 * Slider Leg Curl uses bodyweight resistance but needs sliders, so it is a
 * reviewed exclusion (BODYWEIGHT_NOT_FREE_IDS), like Pull-Up.
 *
 * Catalog style: tips carry the safety notes (the catalog has no safety field).
 */
'use strict';

const ID = {
  DUMBBELL_FLOOR_PRESS:      '78e38f1f-b560-40e7-ac1d-770e56b2f96e',
  BAND_LAT_PULLDOWN:         'b3f2adba-39c3-44f2-bf28-899aabc2308d',
  DUMBBELL_PULLOVER:         'a3694127-7d5e-47e7-a3ed-2107972f94ee',
  SLIDER_LEG_CURL:           '2b6979a0-e50b-47ae-92db-a4c0b81d5c1d',
  BAND_LEG_EXTENSION:        '39138948-2515-4918-8135-27e4cbfedcf8',
  STANDING_BW_CALF_RAISE:    '67b27413-bf52-4b97-948b-6fe80dbfc8db',
  SINGLE_LEG_BW_CALF_RAISE:  '87af5d58-cc55-4cd2-96b5-1e6f97c0b4f3',
  STANDING_DB_CALF_RAISE:    '74914ea0-30e3-4852-91a2-194763d810f2',
  SINGLE_LEG_DB_CALF_RAISE:  '58a46efc-d166-47be-8b9e-2b26211e2e59',
  BRISK_WALK:                '445751b6-cf79-4253-ae21-92fbb71b1d57'
};

// Column order matches public.exercises insert columns used by the migration.
const ROWS = [
  {
    id: ID.DUMBBELL_FLOOR_PRESS, name: 'Dumbbell Floor Press', category: 'Horizontal Push', equipment: 'Dumbbell',
    primary_muscle: 'Chest', secondary_muscles: ['Triceps'], movement_pattern: 'horizontal_push', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['db floor press', 'floor press'],
    instructions: 'Lie on your back with your knees bent and feet flat, holding a dumbbell in each hand above your chest with straight arms. Lower the dumbbells until your upper arms rest on the floor, pause briefly, then press back up.',
    tips: 'Keep your elbows about 45 degrees from your body and let your upper arms settle rather than bounce. To set up, sit with the dumbbells on your thighs and roll back; to finish, lower them to your chest and then to the floor at your sides. The floor shortens the range, so it is a strong alternative to a bench press, not the same exercise.'
  },
  {
    id: ID.BAND_LAT_PULLDOWN, name: 'Band Lat Pulldown', category: 'Vertical Pull', equipment: 'Band',
    primary_muscle: 'Lats', secondary_muscles: ['Biceps'], movement_pattern: 'vertical_pull', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['band pulldown', 'resistance band lat pulldown', 'banded lat pulldown'],
    instructions: 'Anchor a band at the top of a door. Kneel facing the door with your arms overhead, holding the handles. Pull your elbows down to your sides with your chest up, then let the band rise back under control.',
    tips: 'Kneel far enough back that the band is taut at the top, and drive your elbows down rather than leaning back. Fix the anchor on the side of the door that closes away from you, keep the door shut, and check the band for nicks before each set.'
  },
  {
    id: ID.DUMBBELL_PULLOVER, name: 'Dumbbell Pullover', category: 'Vertical Pull', equipment: 'Dumbbell',
    primary_muscle: 'Lats', secondary_muscles: ['Chest'], movement_pattern: 'isolation', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['db pullover', 'dumbbell lat pullover'],
    instructions: 'Lie with your upper back across a flat bench, holding one dumbbell in both hands above your chest. With a slight bend in your elbows, lower it in an arc behind your head until you feel a stretch, then pull it back over your chest.',
    tips: 'Cup the top of the dumbbell with both palms and keep the elbow bend fixed. Keep your ribs down and stop where your shoulders stay comfortable; skip it if reaching overhead hurts.'
  },
  {
    id: ID.SLIDER_LEG_CURL, name: 'Slider Leg Curl', category: 'Hinge', equipment: 'Bodyweight',
    primary_muscle: 'Hamstrings', secondary_muscles: ['Glutes'], movement_pattern: 'isolation', force_type: 'pull',
    difficulty: 'intermediate', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['sliding leg curl', 'towel leg curl', 'slider hamstring curl'],
    instructions: 'Lie on your back with your knees bent and your heels on sliders, or on a towel on a smooth floor. Lift your hips into a bridge. Slide your heels out until your legs are almost straight, then pull them back toward you while keeping your hips up.',
    tips: 'Keep your hips high the whole time. If you cannot pull back in yet, slide out slowly and lower your hips to reset. Use a surface where the sliders glide evenly, and stop to stretch if a hamstring cramps.'
  },
  {
    id: ID.BAND_LEG_EXTENSION, name: 'Band Leg Extension', category: 'Squat', equipment: 'Band',
    primary_muscle: 'Quads', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: true, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['banded leg extension', 'resistance band leg extension', 'band knee extension'],
    instructions: 'Anchor a band low behind you at the bottom of a door. Sit tall on a bench or a sturdy chair with the band around one ankle. Straighten your knee fully, pause, then lower slowly. Finish your reps, then switch legs.',
    tips: 'Move only at the knee and keep your thigh on the seat. Use a stable seat that does not slide, anchor on the side of the door that closes away from you, and check the band before each set.'
  },
  {
    id: ID.STANDING_BW_CALF_RAISE, name: 'Standing Bodyweight Calf Raise', category: 'Calves', equipment: 'Bodyweight',
    primary_muscle: 'Calves', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['bodyweight calf raise', 'calf raise no weight'],
    instructions: 'Stand tall on the floor with your feet hip-width apart, a hand on a wall for balance. Rise as high as you can onto the balls of your feet, pause, then lower slowly. For more range, stand with the balls of your feet on a stair and lower your heels below it.',
    tips: 'Full stretch at the bottom, a pause at the top, no bouncing. When the top of your rep range is easy, move to the Single-Leg Bodyweight Calf Raise. On a stair, use a stable step, not a box that can tip, and control the lowering if your Achilles tendons are sensitive.'
  },
  {
    id: ID.SINGLE_LEG_BW_CALF_RAISE, name: 'Single-Leg Bodyweight Calf Raise', category: 'Calves', equipment: 'Bodyweight',
    primary_muscle: 'Calves', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: true, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['single leg calf raise', 'one leg calf raise'],
    instructions: 'Stand on one foot on the floor with a hand on a wall for balance. Rise as high as you can onto the ball of your foot, pause, then lower slowly. Finish your reps, then switch legs. For more range, do it on a stair and lower your heel below it.',
    tips: 'Keep the knee straight but not locked, and move slowly. With dumbbells, the next step is the Single-Leg Dumbbell Calf Raise. On a stair, use a stable step and keep hold of the wall or rail.'
  },
  {
    id: ID.STANDING_DB_CALF_RAISE, name: 'Standing Dumbbell Calf Raise', category: 'Calves', equipment: 'Dumbbell',
    primary_muscle: 'Calves', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['dumbbell calf raise', 'db calf raise'],
    instructions: 'Stand tall with your feet hip-width apart, holding a dumbbell in each hand at your sides. Rise as high as you can onto the balls of your feet, pause, then lower slowly. For more range, stand on a stair with your heels hanging off.',
    tips: 'Full stretch at the bottom, a pause at the top, no bouncing. If balance limits you, hold one dumbbell and rest the other hand on a wall.'
  },
  {
    id: ID.SINGLE_LEG_DB_CALF_RAISE, name: 'Single-Leg Dumbbell Calf Raise', category: 'Calves', equipment: 'Dumbbell',
    primary_muscle: 'Calves', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'intermediate', is_bodyweight: false, is_unilateral: true, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['single leg db calf raise', 'one leg dumbbell calf raise'],
    instructions: 'Stand on one foot, holding a dumbbell in the hand on the same side and resting the other hand on a wall. Rise as high as you can onto the ball of your foot, pause, then lower slowly. Finish your reps, then switch legs. For more range, do it on a stair.',
    tips: 'Add weight only when every rep reaches full height with a pause. On a stair, use a stable step and keep hold of the wall.'
  },
  {
    id: ID.BRISK_WALK, name: 'Brisk Walk', category: 'Cardio', equipment: 'Bodyweight',
    primary_muscle: 'Legs', secondary_muscles: ['Calves'], movement_pattern: 'gait', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: false, default_unit: 'sec', tracking_type: 'time',
    aliases: ['walk', 'outdoor walk', 'power walk'],
    instructions: 'Walk at a brisk, steady pace where you can talk but not sing, for the set time, outdoors or on any treadmill.',
    tips: 'Swing your arms and keep the pace steady; a hill route raises the effort. Wear supportive shoes and something visible after dark, and switch to March in Place indoors when the weather or route is unsafe.'
  }
].map((r) => Object.assign({}, r, { is_active: true, is_assisted: false }));

// Join the reviewed equipment-free list (owner-approved 2026-12-03, for Swap in
// equipment-free Programs). Order is the order they are appended.
const EQUIPMENT_FREE_IDS = [ID.STANDING_BW_CALF_RAISE, ID.SINGLE_LEG_BW_CALF_RAISE, ID.BRISK_WALK];
// Bodyweight resistance, but needs equipment: a reviewed exclusion.
const BODYWEIGHT_NOT_FREE_IDS = [ID.SLIDER_LEG_CURL];

module.exports = { ID, ROWS, EQUIPMENT_FREE_IDS, BODYWEIGHT_NOT_FREE_IDS };
