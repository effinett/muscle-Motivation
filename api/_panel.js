// Shared nutrition-panel plausibility rule for every external food source
// (USDA search + barcode, Open Food Facts, and any future provider — see
// docs/architecture.md "Nutrition data validation"). Pure: no fetch, env, clock.
//
// WHAT IT CHECKS — label-derived panels (USDA Branded, Open Food Facts): the
// stated energy must roughly agree with the stated macros. Panels USDA itself
// computes (Foundation, SR Legacy, FNDDS) are only required to HAVE an energy
// value (api/usda-search.js usablePanel), because USDA derives their energy
// with food-specific Atwater factors and fiber/sugar-alcohol/alcohol
// adjustments this panel cannot see.
//
// THE BAND. Estimate energy two ways and accept anything between them:
//   high = 4·protein + 4·carbs + 9·fat + 7·alcohol      (every carb counts 4)
//   low  = same, with fiber + sugar alcohols counted 0  (US labels include
//          both inside total carbs, yet they carry ~0–2 kcal/g)
//
// THE TOLERANCE at each end of the band, in kcal per 100 g — the largest of:
//   • 25 % of that end's estimate (symmetric: stated energy may sit 25 % below
//     `low` or 25 % above `high`; scaling by the estimate, not the stated
//     value, keeps an overstated label from widening its own band). Specific Atwater
//     factors differ from the general 4/4/9 by up to ~15 % (grains, legumes,
//     nuts, some dairy). On 1,843 real USDA foods (2026-12-03 audit) the
//     kcal / estimate ratio ran p1 0.87 … p99 1.10, and rejections were flat
//     from 20 % to 40 % tolerance — 25 % sits mid-plateau with margin, while
//     real label errors miss by 50–100 % (0 vs 240 kcal, 53 vs 565).
//   • 30 kcal — absolute floor for low-energy foods (vegetables, broths),
//     where a few grams of rounding is a large percentage.
//   • Label rounding for ONE serving, scaled to 100 g. US labels may print
//     <5 kcal as 0, <0.5 g of a macro as 0 g, and round the rest to whole
//     grams: up to 5 + 2 + 2 + 4.5 = 13.5 kcal per serving. On a 1 g
//     sweetener packet ("0 kcal, 1 g carbs") that is 1,350 kcal per 100 g —
//     the packet is right per serving, which is how it is logged. On a 90 g
//     serving it is 15 kcal per 100 g, so a "0 kcal" pint with 26 g carbs and
//     13 g fat still fails.
//
// ZERO RULE. Stated energy 0 while the low estimate exceeds max(10 kcal, the
// serving rounding) is a missing value, not a zero-calorie food.
//
// UNLISTED ALCOHOL. US alcohol labels (beer, wine, cooking wine) state energy
// but not grams of alcohol, so the energy looks unexplained. For a LIQUID
// serving (ml) with ~0 protein and fat, energy above the macros is accepted up
// to what 40 % ABV can supply (≈ 31.6 g × 7 = 221 kcal per 100 ml, rounded to
// 230). Solids never get this allowance (a 69 kcal popsicle with no macros is
// a missing-macro record).
//
// MISSING MACROS. A protein/carb/fat value that is NOT reported counts as 0 in
// both rules, so a missing macro is tolerated only when the reported values
// already account for the stated energy — i.e. only when it cannot be material.

'use strict';

const BAND_TOLERANCE = 0.25;
const MIN_TOLERANCE_KCAL = 30;
const LABEL_ROUNDING_KCAL_PER_SERVING = 13.5;
const ZERO_FLOOR_KCAL = 10;
const UNLISTED_ALCOHOL_MAX_KCAL = 230;     // per 100 ml, liquids with ~0 protein/fat only
const LABEL_ROUNDING_G_PER_MACRO = 0.5;    // labels round each macro to the nearest gram
const NEGATIVE_ROUNDING_G = 1;            // carbs "by difference" may dip just below 0

// Basic sanity (every source, USDA-computed and label alike). Physical limits:
// nothing exceeds 100 g of a nutrient per 100 g, and pure fat is ~900 kcal.
const MAX_KCAL_PER_100G = 920;             // 9.02 kcal/g × 100 g + margin
const MAX_MACRO_SUM_PER_100G = 105;        // protein + carbs + fat + alcohol (analytical slack)
// Loose energy band for USDA-COMPUTED panels, using the extreme food-specific
// Atwater factors USDA itself uses (protein 2.44–4.27, fat 8.37–9.02,
// carbs 0–4.2 — non-nutritive sweeteners and polyols are 0, alcohol 6.93–7.07).
const SPECIFIC_FACTORS = { pLo: 2.44, pHi: 4.27, cHi: 4.2, fLo: 8.37, fHi: 9.02, aLo: 6.93, aHi: 7.07 };

function num(v) {
  return (v == null || v === '' || !isFinite(+v)) ? 0 : +v;
}
function reported(v) {
  return v != null && v !== '' && isFinite(+v);
}

// p: per-100 g { kcal, protein, carbs, fat, fiber?, polyols?, alcohol?,
//               servingGrams?, liquid? } → true when energy is plausible for
// the macros on a LABEL-derived panel.
function energyAgrees(p) {
  const kcal    = num(p.kcal);
  const protein = num(p.protein);
  const carbs   = num(p.carbs);
  const fat     = num(p.fat);
  const alcohol = num(p.alcohol);
  const offCarbs = Math.min(carbs, num(p.fiber) + num(p.polyols));
  const lowCarbs = Math.max(0, carbs - offCarbs);
  const high = 4 * protein + 4 * carbs + 9 * fat + 7 * alcohol;
  const low  = 4 * protein + 4 * lowCarbs + 9 * fat + 7 * alcohol;
  const serving = num(p.servingGrams);
  const rounding = serving > 0 ? LABEL_ROUNDING_KCAL_PER_SERVING * 100 / serving : 0;
  if (kcal === 0 && low > Math.max(ZERO_FLOOR_KCAL, rounding)) return false;
  const tol = (e) => Math.max(BAND_TOLERANCE * e, MIN_TOLERANCE_KCAL, rounding);
  const alcoholRoom = (p.liquid && !reported(p.alcohol) && protein <= 1 && fat <= 1) ? UNLISTED_ALCOHOL_MAX_KCAL : 0;
  return !(kcal < low - tol(low) || kcal > high + tol(high) + alcoholRoom);
}

// Basic sanity for EVERY panel, whatever its source. Same nullable inputs as
// energyAgrees (null = not reported). Deliberately loose: on 3,731 real USDA
// Foundation/SR/FNDDS records it rejects none that report energy; it exists to stop physically
// impossible panels (negative values, >100 g of a nutrient per 100 g, energy
// beyond pure fat, kJ entered as kcal) and energy with nothing to explain it.
function panelSane(p) {
  if (!reported(p.kcal)) return false;                           // missing ≠ 0
  const keys = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'polyols', 'alcohol'];
  // USDA computes carbohydrate "by difference" (100 − water − protein − fat −
  // ash), so analytical rounding can leave it slightly below 0 (Foundation
  // ground bison −0.15 g, ground lamb −0.25 g). Down to −1 g is rounding and
  // reads as 0 (trimFood clamps); anything more negative, or negative energy,
  // is an error.
  if (reported(p.kcal) && +p.kcal < 0) return false;
  if (keys.some((k) => k !== 'kcal' && reported(p[k]) && +p[k] < -NEGATIVE_ROUNDING_G)) return false;
  const serving = num(p.servingGrams);
  const gSlack = serving > 0 ? LABEL_ROUNDING_G_PER_MACRO * 100 / serving : 0.5;
  if (['protein', 'carbs', 'fat', 'fiber', 'sugar', 'alcohol'].some((k) => num(p[k]) > 100 + gSlack)) return false;
  const sum = num(p.protein) + num(p.carbs) + num(p.fat) + num(p.alcohol);
  if (sum > MAX_MACRO_SUM_PER_100G + 3 * gSlack) return false;
  const kSlack = serving > 0 ? 5 * 100 / serving : 0;           // "<5 kcal" label rounding
  if (num(p.kcal) > MAX_KCAL_PER_100G + kSlack) return false;
  const anyMacro = ['protein', 'carbs', 'fat', 'alcohol'].some((k) => reported(p[k]));
  if (num(p.kcal) > 0 && !anyMacro) return false;               // energy with nothing behind it
  return true;
}

// Loose energy band for USDA-computed panels (Foundation, SR Legacy, FNDDS):
// catches gross errors (kJ stored as kcal, energy far beyond any possible
// macro mix) without second-guessing USDA's food-specific factors.
function computedEnergyPlausible(p) {
  const f = SPECIFIC_FACTORS;
  const kcal = num(p.kcal), P = num(p.protein), C = num(p.carbs), F = num(p.fat), A = num(p.alcohol);
  const low  = f.pLo * P + f.fLo * F + f.aLo * A;
  const high = f.pHi * P + f.cHi * C + f.fHi * F + f.aHi * A;
  const tol = (e) => Math.max(BAND_TOLERANCE * e, MIN_TOLERANCE_KCAL);
  return !(kcal < low - tol(low) || kcal > high + tol(high));
}

module.exports = {
  energyAgrees, panelSane, computedEnergyPlausible,
  BAND_TOLERANCE, MIN_TOLERANCE_KCAL, LABEL_ROUNDING_KCAL_PER_SERVING, ZERO_FLOOR_KCAL,
  UNLISTED_ALCOHOL_MAX_KCAL, NEGATIVE_ROUNDING_G, MAX_KCAL_PER_100G, MAX_MACRO_SUM_PER_100G, SPECIFIC_FACTORS,
};
