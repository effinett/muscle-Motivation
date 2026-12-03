// api/_panel.js — shared "do the calories match the macros" rule for every
// external food source (USDA search + barcode, Open Food Facts). Every case
// below is a real USDA record (fdcId noted) from production search results or
// the 2026-12-03 audit of 1,960 real USDA foods.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { energyAgrees } = require('./api/_panel.js');
const { usablePanel, trimPool } = require('./api/usda-search.js')._internals;

test('rejects real USDA label errors (serving sizes as published)', () => {
  // KIND frozen dark chocolate PB pint (2493032): 0 kcal, 26.4 g carbs, 12.8 g fat, 125 g serving
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 4.8, carbs: 26.4, fat: 12.8, fiber: 3.2, servingGrams: 125 }), false);
  // Wild Planet tuna chorizo (2482440): 0 kcal, 21 g protein, 20 g fat, 85 g serving
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 21.2, carbs: 3.53, fat: 20, servingGrams: 85 }), false);
  // Pardes Farms strawberries (2419947): 0 kcal, 140 g serving
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 1.43, carbs: 8.57, fat: 0, fiber: 0.7, servingGrams: 140 }), false);
  // Banana Twin Pops (2504143): 69 kcal, no macros, 159 g serving
  assert.strictEqual(energyAgrees({ kcal: 69, protein: 0, carbs: 0, fat: 0, servingGrams: 159 }), false);
  // 365 Double Feature trail mix (2368382): 53 kcal, macros make ~565, 32 g serving
  assert.strictEqual(energyAgrees({ kcal: 53, protein: 12.5, carbs: 37.5, fat: 40.6, fiber: 6.2, servingGrams: 32 }), false);
  // Shima sweetened banana chips: 467 kcal but 0 g carbs, 30 g serving
  assert.strictEqual(energyAgrees({ kcal: 467, protein: 3.33, carbs: 0, fat: 0, fiber: 6.7, servingGrams: 30 }), false);
});

test('keeps real foods, including the tricky ones', () => {
  assert.ok(energyAgrees({ kcal: 680, protein: 1, carbs: 0.6, fat: 75 }));                 // mayonnaise
  assert.ok(energyAgrees({ kcal: 884, protein: 0, carbs: 0, fat: 100 }));                  // olive oil
  assert.ok(energyAgrees({ kcal: 0, protein: 0, carbs: 0, fat: 0 }));                      // water
  assert.ok(energyAgrees({ kcal: 2, protein: 0.1, carbs: 0, fat: 0 }));                    // black coffee
  assert.ok(energyAgrees({ kcal: 1, protein: 0.1, carbs: 0.3, fat: 0 }));                  // diet soda
  assert.ok(energyAgrees({ kcal: 231, protein: 0, carbs: 0, fat: 0, alcohol: 33.4 }));     // vodka
  assert.ok(energyAgrees({ kcal: 43, protein: 0.5, carbs: 3.6, fat: 0, alcohol: 3.9 }));   // beer
  assert.ok(energyAgrees({ kcal: 120, protein: 8, carbs: 50, fat: 2, fiber: 38 }));        // high-fiber bread
  assert.ok(energyAgrees({ kcal: 5, protein: 0, carbs: 70, fat: 0, polyols: 70 }));        // sugar-free gum (labelled polyols)
  assert.ok(energyAgrees({ kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6 }));  // banana
  assert.ok(energyAgrees({ kcal: 165, protein: 31, carbs: 0, fat: 3.6 }));                 // chicken breast
  assert.ok(energyAgrees({ kcal: 360, protein: 7, carbs: 79, fat: 1, servingGrams: 45 })); // rice
});

test('label rounding is judged per serving: "0 kcal" sweetener packets stay', () => {
  // Real Branded sweeteners (Equal, Publix, Tops…): 0 kcal, 1 g carbs on a 1 g packet = 100 g/100 g
  assert.ok(energyAgrees({ kcal: 0, carbs: 100, servingGrams: 1 }));
  assert.ok(energyAgrees({ kcal: 0, carbs: 100, servingGrams: 2 }));
  assert.ok(energyAgrees({ kcal: 0, carbs: 200, servingGrams: 0.5 }));   // Tops: label "<1 g" on 0.5 g
  // …but the same per-100 g panel on a full-size serving is a missing value
  assert.strictEqual(energyAgrees({ kcal: 0, carbs: 100, servingGrams: 100 }), false);
});

function usda(fdcId, dataType, list, extra) {
  return Object.assign({ fdcId, description: 'x' + fdcId, dataType,
    foodNutrients: list.map(([nutrientId, value]) => ({ nutrientId, value })) }, extra || {});
}

test('USDA pool: completeness for every dataType, label check for Branded only', () => {
  const pool = trimPool([
    // Foundation record with carbs only as "by summation" (1050) and fat as NLEA (1085)
    usda(1, 'Foundation', [[2047, 360], [1003, 7], [1050, 79], [1085, 1]]),
    // Spirits: energy from alcohol only (SR Legacy)
    usda(2, 'SR Legacy', [[1008, 231], [1003, 0], [1005, 0], [1004, 0], [1018, 33.4]]),
    // FNDDS stevia powder: USDA says 0 kcal with 100 g carbs — USDA-computed, trusted
    usda(3, 'Survey (FNDDS)', [[1008, 0], [1003, 0], [1005, 100], [1004, 0]]),
    // FNDDS sugar-free gum: 268 kcal for 94.8 g carbs (polyols not itemized) — trusted
    usda(4, 'Survey (FNDDS)', [[1008, 268], [1003, 0], [1005, 94.8], [1004, 0.4]]),
    // Branded 0 kcal sweetener packet, 1 g serving — label rounding, kept
    usda(5, 'Branded', [[1008, 0], [1005, 100]], { servingSize: 1, servingSizeUnit: 'g' }),
    // KIND-style Branded 0 kcal label error, 125 g serving — dropped
    usda(6, 'Branded', [[1008, 0], [1003, 4.8], [1005, 26.4], [1004, 12.8]], { servingSize: 125, servingSizeUnit: 'GRM' }),
    // Foundation oil with no energy value (fdcId 748608 pattern) — dropped
    usda(7, 'Foundation', [[1004, 93.7]]),
    // No energy at all (the mayo record, 2758986) — dropped
    usda(8, 'Foundation', [[1051, 16.6], [1003, 1.25]]),
  ]);
  assert.deepStrictEqual(pool.map((f) => f.fdcId), [1, 2, 3, 4, 5]);
  assert.strictEqual(pool[0].nutrients.carbs, 79);
  assert.strictEqual(pool[0].nutrients.fat, 1);
  assert.strictEqual(usablePanel(usda(9, 'SR Legacy', [[1008, 0], [1003, 0], [1005, 0], [1004, 0]])), true); // water
});
