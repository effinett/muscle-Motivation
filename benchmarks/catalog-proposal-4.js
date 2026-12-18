/* Roadmap 4.3.9H — catalog proposal 4: Front Raise and Upright Row families (FITNESS REVIEW ONLY).
 *
 * Owner-authorized 2026-12-17 for preparation and fitness review only (PR #179 / #203 handoff).
 * NOT a migration, NOT in the live catalog, NOT applied. No SQL is generated from this file.
 * Inserting any row needs a separate approval of the exact rows, the generated SQL and its recovery,
 * plus the exercise-core detail and exercise-requirements entries named in the proposal doc.
 * The ids are reserved placeholders for synthetic validation (catalog-proposal-4.test.js).
 *
 * Why: Front Raise (Dumbbell) and Upright Row (Barbell) are each the only member of their family,
 * so Swap offers nothing direct or close for them, and a band-only home has no version at all.
 * The review doc is docs/adaptive-programs-catalog-proposal-4.md.
 *
 * Amended 2026-12-17 (owner): Dumbbell Upright Row is close by default; Upright Row text asks for a slow,
 * comfortable range with no height to reach; Plate Front Raise's equipment string is 'Plate'. The guarded
 * implementation is catalog release 4 (PR #216, benchmarks/home-catalog-additions-4.js), which supersedes
 * this file; the tests check the two agree whenever release 4 is present.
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

// Same field set and vocabulary as the live rows they join (Front Raise d230aa81…, Upright Row 14b53488…).
const ROWS = [
  {
    id: ID.CABLE_FRONT_RAISE, name: 'Cable Front Raise', category: 'Vertical Push', equipment: 'Cable',
    primary_muscle: 'Front Delts', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, tracking_type: 'weight_reps', default_unit: 'lb',
    aliases: ['cable front raises', 'low cable front raise'],
    instructions: 'Set a straight bar or rope on the low pulley. Stand facing away from the stack with the cable between your legs, arms straight in front of your thighs. Raise the handle in front of you to shoulder height with a slight bend in the elbows, pause, and lower under control.',
    tips: 'Stop at shoulder height; going higher mostly works the traps and can pinch the shoulder. Keep your ribs down and do not lean back or swing. A neutral (thumbs-up) rope grip is often more comfortable for the shoulder than an overhand bar.'
  },
  {
    id: ID.BAND_FRONT_RAISE, name: 'Band Front Raise', category: 'Vertical Push', equipment: 'Band',
    primary_muscle: 'Front Delts', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, tracking_type: 'weight_reps', default_unit: 'lb',
    aliases: ['resistance band front raise', 'band front raises'],
    instructions: 'Stand on the middle of a band with your feet hip-width apart, a handle in each hand in front of your thighs. Raise both arms straight in front of you to shoulder height with a slight bend in the elbows, pause, and lower slowly.',
    tips: 'The band is hardest at the top, so pick a band you can control there and lower it slowly instead of letting it snap back. Stop at shoulder height, keep your ribs down and do not lean back. Check the band for nicks before every set.'
  },
  {
    id: ID.PLATE_FRONT_RAISE, name: 'Plate Front Raise', category: 'Vertical Push', equipment: 'Plate',
    primary_muscle: 'Front Delts', secondary_muscles: [], movement_pattern: 'isolation', force_type: 'push',
    difficulty: 'beginner', is_bodyweight: false, is_unilateral: false, tracking_type: 'weight_reps', default_unit: 'lb',
    aliases: ['plate raise', 'weight plate front raise', 'plate front raises'],
    instructions: "Hold a weight plate by its edges at about 3 and 9 o'clock, arms straight in front of your thighs. Raise the plate in front of you to shoulder height with a slight bend in the elbows, pause, and lower under control.",
    tips: "Grip the plate firmly with both hands and use a plate with a rim or grip holes. Stop at shoulder height, keep your ribs down and do not swing. Plate jumps are large, so increase reps before moving to the next plate."
  },
  {
    id: ID.CABLE_UPRIGHT_ROW, name: 'Cable Upright Row', category: 'Vertical Push', equipment: 'Cable',
    primary_muscle: 'Shoulders', secondary_muscles: ['Traps'], movement_pattern: 'vertical_pull', force_type: 'pull',
    difficulty: 'intermediate', is_bodyweight: false, is_unilateral: false, tracking_type: 'weight_reps', default_unit: 'lb',
    aliases: ['cable upright rows', 'low cable upright row'],
    instructions: "Attach a straight bar or rope to the low pulley and stand close to the stack. Hold it in front of your thighs with your hands about shoulder-width apart. Lead with your elbows and pull the handle up along your body slowly, only as high as feels comfortable for your shoulders, then lower under control.",
    tips: "Move slowly and keep the same controlled speed up and down. There is no height to reach: stop below the point where you feel any pinching, which for many people is below shoulder height. Use a shoulder-width or wider grip; a rope lets your hands move apart, which many shoulders prefer."
  },
  {
    id: ID.DUMBBELL_UPRIGHT_ROW, name: 'Dumbbell Upright Row', category: 'Vertical Push', equipment: 'Dumbbell',
    primary_muscle: 'Shoulders', secondary_muscles: ['Traps'], movement_pattern: 'vertical_pull', force_type: 'pull',
    difficulty: 'intermediate', is_bodyweight: false, is_unilateral: false, tracking_type: 'weight_reps', default_unit: 'lb',
    aliases: ['db upright row', 'dumbbell upright rows'],
    instructions: "Hold a dumbbell in each hand in front of your thighs, palms facing you. Lead with your elbows and lift the dumbbells slowly up along your body, letting your hands drift apart slightly, only as high as feels comfortable for your shoulders, then lower under control.",
    tips: "Move slowly and keep the dumbbells close to your body, with your elbows rather than your hands leading. There is no height to reach: stop below the point where you feel any pinching, which for many people is below shoulder height. Use a weight you can lift without swinging."
  },
  {
    id: ID.BAND_UPRIGHT_ROW, name: 'Band Upright Row', category: 'Vertical Push', equipment: 'Band',
    primary_muscle: 'Shoulders', secondary_muscles: ['Traps'], movement_pattern: 'vertical_pull', force_type: 'pull',
    difficulty: 'intermediate', is_bodyweight: false, is_unilateral: false, tracking_type: 'weight_reps', default_unit: 'lb',
    aliases: ['resistance band upright row', 'band upright rows'],
    instructions: "Stand on the middle of a band with your feet hip-width apart, hands about shoulder-width apart in front of your thighs. Lead with your elbows and pull up slowly along your body, only as high as feels comfortable for your shoulders, then lower slowly.",
    tips: "The band gets harder the higher you pull, and that is also where shoulders are most likely to pinch. There is no height to reach: stop below any pinching, and choose a lighter band rather than forcing the range. Check the band for nicks before every set."
  }
];

// The requirement entries each row would need in exercise-requirements.js REQUIREMENTS
// (home kit). Cable and plate versions get none: gym only, fail closed.
const PROPOSED_REQUIREMENTS = {
  [ID.BAND_FRONT_RAISE]: [['resistance_bands']],
  [ID.DUMBBELL_UPRIGHT_ROW]: [['dumbbells']],
  [ID.BAND_UPRIGHT_ROW]: [['resistance_bands']]
};

// The suitability each new row is proposed to have against the existing family member.
// 'direct' = same movement, loading and range; 'close' = same movement, one meaningful difference.
const PROPOSED_SUITABILITY = [
  { from: 'Front Raise', to: 'Cable Front Raise', class: 'direct' },
  { from: 'Front Raise', to: 'Band Front Raise', class: 'close' },
  { from: 'Front Raise', to: 'Plate Front Raise', class: 'close', needs: 'grip detail (two hands on one plate)' },
  { from: 'Upright Row', to: 'Cable Upright Row', class: 'direct' },
  // Owner 2026-12-17: close by default (independent hand paths); direct only if demonstrated and reviewed.
  { from: 'Upright Row', to: 'Dumbbell Upright Row', class: 'close', needs: 'grip detail (independent hand paths)' },
  { from: 'Upright Row', to: 'Band Upright Row', class: 'close' }
];

module.exports = { ID, ROWS, PROPOSED_REQUIREMENTS, PROPOSED_SUITABILITY };
