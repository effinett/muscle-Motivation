/* Roadmap 4.3.9H — catalog release 4: the Front Raise and Upright Row families (six additions).
 *
 * DRAFT, NOT APPLIED. Owner-authorized 2026-12-17 for a guarded draft implementation only (PR #179 /
 * #203 handoff; the fitness review is docs/adaptive-programs-catalog-proposal-4.md, PR #215). Applying
 * the generated SQL needs a separate approval of the exact SQL and its recovery, after a fresh
 * read-only production read of the full-row fingerprint (see the builder); so does any publication.
 *
 * The single source for the rows. The pending migration
 * (supabase/pending/phase_439h_home_catalog_additions_4.sql) and its recovery are generated from this
 * file by benchmarks/build-home-catalog-migration-4.js, and the tests prove they match.
 *
 * Owner classification (2026-12-17):
 *   Cable Front Raise    direct to Front Raise      (same movement, constant load)
 *   Band Front Raise     close                      (elastic resistance)
 *   Plate Front Raise    close                      (two hands on one plate: a grip difference)
 *   Cable Upright Row    direct to Upright Row      (same movement, constant load)
 *   Dumbbell Upright Row close by default           (independent hand paths: a grip difference). Direct
 *                                                    only if equivalence is demonstrated and reviewed.
 *   Band Upright Row     close                      (elastic resistance)
 *
 * Four attributes, each independent (exercise-requirements.js):
 *   resistance — `equipment` / `is_bodyweight` (none is bodyweight);
 *   physical requirement — REQUIREMENTS: Band Front Raise and Band Upright Row need bands, Dumbbell
 *     Upright Row needs dumbbells; the cable and plate versions get no entry (unknown → gym only);
 *   difficulty — the family's own: raises beginner, upright rows intermediate (exercise-core uses it);
 *   Program eligibility — NONE. No row is in the equipment-free pool or the no-equipment list, and no
 *     Program, Routine or variant prescribes any of them. Adding one to a Program is its own review.
 *
 * Upright Row text (owner): controlled execution and a comfortable range. The text never sets a height
 * to reach; it tells the person to stop where the movement is comfortable.
 * Catalog style: tips carry the safety notes (the catalog has no safety field).
 */
'use strict';

const ID = {
  CABLE_FRONT_RAISE:    'f4fcf6d6-20ef-4f51-9fb4-4d2536f83862',
  BAND_FRONT_RAISE:     '8c09ef4f-58ae-48d4-b7c9-35072a8fdf32',
  PLATE_FRONT_RAISE:    'fe22fec1-b670-48ee-872f-f02cff7fc30e',
  CABLE_UPRIGHT_ROW:    'c9a5b3a7-5ad5-4f53-bbb6-c991fd72bb37',
  DUMBBELL_UPRIGHT_ROW: '922aec08-32a9-4bb7-a89b-4984e5e99e08',
  BAND_UPRIGHT_ROW:     '364b98f9-64fa-44d9-b56e-446ddb63282d'
};

const RAISE = { category: 'Vertical Push', primary_muscle: 'Front Delts', secondary_muscles: [], movement_pattern: 'isolation',
  force_type: 'push', difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, default_unit: 'lb',
  tracking_type: 'weight_reps', is_active: true, is_assisted: false };
const UPRIGHT = { category: 'Vertical Push', primary_muscle: 'Shoulders', secondary_muscles: ['Traps'], movement_pattern: 'vertical_pull',
  force_type: 'pull', difficulty: 'intermediate', is_bodyweight: false, is_unilateral: false, default_unit: 'lb',
  tracking_type: 'weight_reps', is_active: true, is_assisted: false };

const ROWS = [
  Object.assign({ id: ID.CABLE_FRONT_RAISE, name: 'Cable Front Raise', equipment: 'Cable' }, RAISE, {
    aliases: ['cable front raises', 'low cable front raise'],
    instructions: 'Set a straight bar or rope on the low pulley. Stand facing away from the stack with the cable between your legs, arms straight in front of your thighs. Raise the handle in front of you to shoulder height with a slight bend in the elbows, pause, and lower under control.',
    tips: 'Stop at shoulder height; going higher mostly works the traps and can pinch the shoulder. Keep your ribs down and do not lean back or swing. A neutral (thumbs-up) rope grip is often more comfortable for the shoulder than an overhand bar.'
  }),
  Object.assign({ id: ID.BAND_FRONT_RAISE, name: 'Band Front Raise', equipment: 'Band' }, RAISE, {
    aliases: ['resistance band front raise', 'band front raises'],
    instructions: 'Stand on the middle of a band with your feet hip-width apart, a handle in each hand in front of your thighs. Raise both arms straight in front of you to shoulder height with a slight bend in the elbows, pause, and lower slowly.',
    tips: 'The band is hardest at the top, so pick a band you can control there and lower it slowly instead of letting it snap back. Stop at shoulder height, keep your ribs down and do not lean back. Check the band for nicks before every set.'
  }),
  Object.assign({ id: ID.PLATE_FRONT_RAISE, name: 'Plate Front Raise', equipment: 'Plate' }, RAISE, {
    aliases: ['plate raise', 'weight plate front raise', 'plate front raises'],
    instructions: 'Hold a weight plate by its edges at about 3 and 9 o\'clock, arms straight in front of your thighs. Raise the plate in front of you to shoulder height with a slight bend in the elbows, pause, and lower under control.',
    tips: 'Grip the plate firmly with both hands and use a plate with a rim or grip holes. Stop at shoulder height, keep your ribs down and do not swing. Plate jumps are large, so increase reps before moving to the next plate.'
  }),
  Object.assign({ id: ID.CABLE_UPRIGHT_ROW, name: 'Cable Upright Row', equipment: 'Cable' }, UPRIGHT, {
    aliases: ['cable upright rows', 'low cable upright row'],
    instructions: 'Attach a straight bar or rope to the low pulley and stand close to the stack. Hold it in front of your thighs with your hands about shoulder-width apart. Lead with your elbows and pull the handle up along your body slowly, only as high as feels comfortable for your shoulders, then lower under control.',
    tips: 'Move slowly and keep the same controlled speed up and down. There is no height to reach: stop below the point where you feel any pinching, which for many people is below shoulder height. Use a shoulder-width or wider grip; a rope lets your hands move apart, which many shoulders prefer.'
  }),
  Object.assign({ id: ID.DUMBBELL_UPRIGHT_ROW, name: 'Dumbbell Upright Row', equipment: 'Dumbbell' }, UPRIGHT, {
    aliases: ['db upright row', 'dumbbell upright rows'],
    instructions: 'Hold a dumbbell in each hand in front of your thighs, palms facing you. Lead with your elbows and lift the dumbbells slowly up along your body, letting your hands drift apart slightly, only as high as feels comfortable for your shoulders, then lower under control.',
    tips: 'Move slowly and keep the dumbbells close to your body, with your elbows rather than your hands leading. There is no height to reach: stop below the point where you feel any pinching, which for many people is below shoulder height. Use a weight you can lift without swinging.'
  }),
  Object.assign({ id: ID.BAND_UPRIGHT_ROW, name: 'Band Upright Row', equipment: 'Band' }, UPRIGHT, {
    aliases: ['resistance band upright row', 'band upright rows'],
    instructions: 'Stand on the middle of a band with your feet hip-width apart, hands about shoulder-width apart in front of your thighs. Lead with your elbows and pull up slowly along your body, only as high as feels comfortable for your shoulders, then lower slowly.',
    tips: 'The band gets harder the higher you pull, and that is also where shoulders are most likely to pinch. There is no height to reach: stop below any pinching, and choose a lighter band rather than forcing the range. Check the band for nicks before every set.'
  })
];

// Program eligibility, explicit: none of the six joins the equipment-free pool or the no-equipment list.
const EQUIPMENT_FREE_IDS = [];
const BODYWEIGHT_NOT_FREE_IDS = [];

// The physical requirements the release adds to exercise-requirements.js REQUIREMENTS (home kit).
// The cable and plate versions get none: unknown → gym only (fail closed).
const REQUIREMENT_ADDITIONS = {
  [ID.BAND_FRONT_RAISE]: [['resistance_bands']],
  [ID.DUMBBELL_UPRIGHT_ROW]: [['dumbbells']],
  [ID.BAND_UPRIGHT_ROW]: [['resistance_bands']]
};

// The suitability each row has against the existing family member, in both directions.
const SUITABILITY = [
  { from: 'Front Raise', to: 'Cable Front Raise', class: 'direct' },
  { from: 'Front Raise', to: 'Band Front Raise', class: 'close' },
  { from: 'Front Raise', to: 'Plate Front Raise', class: 'close' },
  { from: 'Upright Row', to: 'Cable Upright Row', class: 'direct' },
  { from: 'Upright Row', to: 'Dumbbell Upright Row', class: 'close' },
  { from: 'Upright Row', to: 'Band Upright Row', class: 'close' }
];

module.exports = { ID, ROWS, EQUIPMENT_FREE_IDS, BODYWEIGHT_NOT_FREE_IDS, REQUIREMENT_ADDITIONS, SUITABILITY };
