/* Roadmap 4.3.9H — catalog release 2: the seven additions from catalog proposal 2
 * (owner-approved 2026-12-04; applied to production 2026-12-05 as version 20261205231336).
 *
 * The single source for the seven rows and the one alias move. The migration
 * (supabase/migrations/20261205231336_phase_439h_home_catalog_additions_2.sql) and its
 * recovery are generated from this file by
 * benchmarks/build-home-catalog-migration-2.js, and the tests prove they match,
 * so the reviewed rows, the SQL and the fixtures cannot drift.
 *
 * Classification (plan §3.3a): equipment and is_bodyweight describe RESISTANCE.
 * Hamstring Walkout and Close-Grip Push-Up need nothing and join the reviewed
 * equipment-free list (owner-approved 2026-12-04). Negative Chin-Up uses
 * bodyweight resistance but needs a pull-up bar and a safe platform, so it is a
 * reviewed exclusion, like Pull-Up. Band-Assisted Chin-Up is classified like the
 * machine Assisted Pull-Up: the assistance sets the resistance, so its tag is
 * Band and is_bodyweight is false (it is never equipment-free).
 *
 * Catalog style: tips carry the safety notes (the catalog has no safety field).
 */
'use strict';

const ID = {
  DUMBBELL_BENT_OVER_ROW:  'a654e83f-dc8a-43d9-a860-2faa0ba9872b',
  FLOOR_DUMBBELL_PULLOVER: '76be692e-a88b-45c2-aaae-7f3d8e27d3ca',
  DUMBBELL_HIP_THRUST:     '5a710af9-c11c-4ab3-91b9-7e12354d8260',
  HAMSTRING_WALKOUT:       'c12c6fa0-e0cd-442f-8115-6ce0b8983ec2',
  BAND_ASSISTED_CHIN_UP:   '1cd73169-7ed1-4a13-b07d-b664f2b97201',
  NEGATIVE_CHIN_UP:        '6debc9ed-70d0-4bc2-ae12-819d7c1a90de',
  CLOSE_GRIP_PUSH_UP:      'b2993bba-0903-45e1-8754-f0cca728f47d'
};

const ROWS = [
  {
    id: ID.DUMBBELL_BENT_OVER_ROW, name: 'Dumbbell Bent-Over Row', category: 'Horizontal Pull', equipment: 'Dumbbell',
    primary_muscle: 'Back', secondary_muscles: ['Biceps'], movement_pattern: 'horizontal_pull', force_type: 'pull',
    difficulty: 'intermediate', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['bent over dumbbell row', 'two arm dumbbell row', 'db bent over row'],
    instructions: 'Hold a dumbbell in each hand. Hinge at the hips until your torso is about 45 degrees to the floor, knees slightly bent and back flat. Pull both dumbbells toward your lower ribs, pause, then lower them until your arms are straight.',
    tips: 'Keep your back flat and your head in line; the hinge stays fixed while your arms move. If your lower back tires before your upper back, switch to the Chest-Supported Dumbbell Row or rest the forehead on an incline bench. Set the dumbbells down by bending your knees, not by rounding over.'
  },
  {
    id: ID.FLOOR_DUMBBELL_PULLOVER, name: 'Floor Dumbbell Pullover', category: 'Vertical Pull', equipment: 'Dumbbell',
    primary_muscle: 'Lats', secondary_muscles: ['Chest'], movement_pattern: 'isolation', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['floor pullover', 'db floor pullover'],
    instructions: 'Lie on your back on the floor with your knees bent, holding one dumbbell in both hands above your chest. With a slight bend in your elbows, lower it in an arc behind your head until your upper arms reach the floor, then pull it back over your chest.',
    tips: 'Cup the top of the dumbbell with both palms and keep the elbow bend fixed. The floor stops the arc early, so the range is shorter than on a bench; let your arms touch down softly rather than bounce. Keep your ribs down and skip it if reaching overhead hurts.'
  },
  {
    id: ID.DUMBBELL_HIP_THRUST, name: 'Dumbbell Hip Thrust', category: 'Hinge', equipment: 'Dumbbell',
    primary_muscle: 'Glutes', secondary_muscles: ['Hamstrings'], movement_pattern: 'hinge', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'weight_reps',
    aliases: ['db hip thrust', 'dumbbell glute thrust'],
    instructions: 'Sit on the floor with your upper back against the long side of a bench and a dumbbell across your hips on a folded towel. Plant your feet hip-width apart. Drive through your heels to lift your hips until your body is straight from shoulders to knees, squeeze, then lower.',
    tips: 'Hold the dumbbell in place with both hands and keep your chin tucked. Push the bench against a wall so it cannot slide. If one dumbbell becomes too light, pause for two seconds at the top or move to a single-leg version.'
  },
  {
    id: ID.HAMSTRING_WALKOUT, name: 'Hamstring Walkout', category: 'Hinge', equipment: 'Bodyweight',
    primary_muscle: 'Hamstrings', secondary_muscles: ['Glutes'], movement_pattern: 'isolation', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['glute bridge walkout', 'bridge walkout', 'hamstring walkouts'],
    instructions: 'Lie on your back with your knees bent and lift your hips into a bridge. Keeping your hips up, take small steps with your heels away from you until your legs are almost straight, then walk them back. One walk out and back is one rep.',
    tips: 'Keep your hips high the whole time; the work comes from holding the bridge while your legs straighten. Take small, slow steps. Hamstring cramps are common at first: stop, stretch and lower the range. Not the same as a leg curl, it also works the hips, so start easy.'
  },
  {
    id: ID.BAND_ASSISTED_CHIN_UP, name: 'Band-Assisted Chin-Up', category: 'Vertical Pull', equipment: 'Band',
    primary_muscle: 'Lats', secondary_muscles: ['Biceps'], movement_pattern: 'vertical_pull', force_type: 'pull',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['assisted chin up', 'banded chin up', 'band chin up'],
    instructions: 'Loop a pull-up assistance band over the bar and put one foot or knee in the loop. Grip the bar with palms facing you, shoulder-width apart. Pull until your chin clears the bar, then lower to straight arms under control.',
    tips: 'Use a loop band made for pull-up assistance, not a band with handles. A thicker band helps more: when you can do 10 good reps, move to a lighter band. Step out of the loop carefully at the bottom, as a band slipping off your foot snaps back, and check the band for nicks before each session.'
  },
  {
    id: ID.NEGATIVE_CHIN_UP, name: 'Negative Chin-Up', category: 'Vertical Pull', equipment: 'Bodyweight',
    primary_muscle: 'Lats', secondary_muscles: ['Biceps'], movement_pattern: 'vertical_pull', force_type: 'pull',
    difficulty: 'intermediate', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['eccentric chin up', 'chin up negative'],
    instructions: 'Stand on a sturdy box or stair tall enough to put your chin over the bar, palms facing you. Step off holding the top position, then lower yourself slowly, over three to five seconds, to straight arms. Step back up for the next rep; never jump to the top.',
    tips: 'Only for someone who can hold the top position for about five seconds. Stop the set when a lowering gets shorter than two seconds. Use a platform that cannot tip or slide, not a chair, and land with bent knees.'
  },
  {
    id: ID.CLOSE_GRIP_PUSH_UP, name: 'Close-Grip Push-Up', category: 'Horizontal Push', equipment: 'Bodyweight',
    primary_muscle: 'Triceps', secondary_muscles: ['Chest', 'Shoulders'], movement_pattern: 'horizontal_push', force_type: 'push',
    difficulty: 'intermediate', is_bodyweight: true, is_unilateral: false, default_unit: 'lb', tracking_type: 'bodyweight_reps',
    aliases: ['narrow push up', 'triceps push up', 'close grip pushup'],
    instructions: 'Start in a push-up position with your hands just inside shoulder width. Lower your chest toward your hands with your elbows close to your sides, then press back up to straight arms.',
    tips: 'Keep your body in one straight line and your elbows tucked. Hands touching under the chest is a different, harder position on the wrists and elbows; keep them just inside shoulder width. Too hard for now? Do them from your knees or with your hands on a stair.'
  }
].map((r) => Object.assign({}, r, { is_active: true, is_assisted: false }));

// Join the reviewed equipment-free list (owner-approved 2026-12-04). Order is the
// order they are appended.
const EQUIPMENT_FREE_IDS = [ID.HAMSTRING_WALKOUT, ID.CLOSE_GRIP_PUSH_UP];
// Bodyweight resistance, but needs equipment: reviewed exclusions.
const BODYWEIGHT_NOT_FREE_IDS = [ID.NEGATIVE_CHIN_UP];

// The one approved change to an existing row (owner, 2026-12-04): the alias
// "bent over dumbbell row" moves from Dumbbell Row (one-arm) to the new
// bilateral Dumbbell Bent-Over Row. Ids, history, saved workouts and
// progression are keyed by exercise id, so they are untouched.
const ALIAS_MOVE = {
  alias: 'bent over dumbbell row',
  fromId: 'c06a8a91-151b-428d-9144-9e9730ca4652',     // Dumbbell Row
  fromName: 'Dumbbell Row',
  fromBefore: ['db row', 'one arm row', 'single arm dumbbell row', 'one arm dumbbell row', 'bent over dumbbell row'],
  fromAfter: ['db row', 'one arm row', 'single arm dumbbell row', 'one arm dumbbell row'],
  toId: ID.DUMBBELL_BENT_OVER_ROW
};

// The live 170-row catalog as it is before this release: a catalog (normally
// the test fixture, which carries the release) minus the seven rows, with the
// moved alias back on Dumbbell Row. Tests that pin the earlier releases use it.
function withoutRelease2(catalog) {
  const ids = new Set(ROWS.map((r) => r.id));
  return catalog.filter((e) => !ids.has(e.id))
    .map((e) => (e.id === ALIAS_MOVE.fromId ? Object.assign({}, e, { aliases: ALIAS_MOVE.fromBefore.slice() }) : e));
}

module.exports = { ID, ROWS, EQUIPMENT_FREE_IDS, BODYWEIGHT_NOT_FREE_IDS, ALIAS_MOVE, withoutRelease2 };
