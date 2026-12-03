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
//   • 25 % of the larger of (stated energy, estimate). Specific Atwater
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

'use strict';

const BAND_TOLERANCE = 0.25;
const MIN_TOLERANCE_KCAL = 30;
const LABEL_ROUNDING_KCAL_PER_SERVING = 13.5;
const ZERO_FLOOR_KCAL = 10;

function num(v) {
  return (v == null || v === '' || !isFinite(+v)) ? 0 : +v;
}

// p: per-100 g { kcal, protein, carbs, fat, fiber?, polyols?, alcohol?,
//               servingGrams? } → true when energy is plausible for the macros.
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
  const tol = (e) => Math.max(BAND_TOLERANCE * Math.max(kcal, e), MIN_TOLERANCE_KCAL, rounding);
  return !(kcal < low - tol(low) || kcal > high + tol(high));
}

module.exports = {
  energyAgrees,
  BAND_TOLERANCE, MIN_TOLERANCE_KCAL, LABEL_ROUNDING_KCAL_PER_SERVING, ZERO_FLOOR_KCAL,
};
