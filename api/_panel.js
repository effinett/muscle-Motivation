// Shared nutrition-panel plausibility check for every food source we serve
// (USDA search + barcode, Open Food Facts). Pure: no fetch, env or clock.
//
// Energy must roughly agree with the macros (Atwater: 4 kcal/g protein and
// carbs, 9 fat, 7 alcohol). US labels count fiber and sugar alcohols inside
// total carbs, yet they carry ~0–2 kcal/g, so a high-fiber or keto product
// (Royo bread: 50 g carbs, 38 g of it fiber) is legitimately far below 4 kcal
// per carb gram. Energy is accepted anywhere in the band from "those carbs count
// zero" to "every carb counts 4", with a tolerance at each end. Without
// fiber/polyol data the band collapses to a single estimate.
//
// A 0 kcal panel whose macros clearly carry energy is a missing value, not a
// zero-calorie food (USDA label errors: KIND pint, Wild Planet tuna chorizo).

'use strict';

function num(v) {
  return (v == null || v === '' || !isFinite(+v)) ? 0 : +v;
}

// → true when energy (kcal per 100 g) is plausible for the given macros.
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
  if (kcal === 0 && low > 10) return false;            // energy missing, read as 0
  const tol = (e) => Math.max(0.25 * Math.max(kcal, e), 30);
  return !(kcal < low - tol(low) || kcal > high + tol(high));
}

module.exports = { energyAgrees };
