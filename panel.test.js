// api/_panel.js — shared "do the calories match the macros" rule for every
// food source (USDA search + barcode, Open Food Facts). Bad cases are real
// USDA records seen in production search results on 2026-12-03.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { energyAgrees } = require('./api/_panel.js');
const { usablePanel, trimPool } = require('./api/usda-search.js')._internals;

test('rejects real USDA label errors', () => {
  // KIND frozen dark chocolate PB pint (2493032): 0 kcal, 26.4 g carbs, 12.8 g fat
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 4.8, carbs: 26.4, fat: 12.8 }), false);
  // Wild Planet tuna chorizo (2482440): 0 kcal, 21 g protein, 20 g fat
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 21.2, carbs: 3.53, fat: 20 }), false);
  // Pardes Farms strawberries (2419947): 0 kcal
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 1.43, carbs: 8.57, fat: 0 }), false);
  // Banana Twin Pops (2504143): 69 kcal, no macros at all
  assert.strictEqual(energyAgrees({ kcal: 69, protein: 0, carbs: 0, fat: 0 }), false);
  // 365 Double Feature trail mix (2368382): 53 kcal, macros make ~565
  assert.strictEqual(energyAgrees({ kcal: 53, protein: 12.5, carbs: 37.5, fat: 40.6 }), false);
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
  assert.ok(energyAgrees({ kcal: 5, protein: 0, carbs: 70, fat: 0, polyols: 70 }));        // sugar-free gum
  assert.ok(energyAgrees({ kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6 }));  // banana
  assert.ok(energyAgrees({ kcal: 165, protein: 31, carbs: 0, fat: 3.6 }));                 // chicken breast
});

function usda(fdcId, list) {
  return { fdcId, description: 'x' + fdcId, foodNutrients: list.map(([nutrientId, value]) => ({ nutrientId, value })) };
}

test('USDA pool: alternate carb/fat fields, alcohol, and bad labels', () => {
  const pool = trimPool([
    // Foundation record with carbs only as "by summation" (1050) and fat as NLEA (1085)
    usda(1, [[2047, 360], [1003, 7], [1050, 79], [1085, 1]]),
    // Spirits: energy from alcohol only
    usda(2, [[1008, 231], [1003, 0], [1005, 0], [1004, 0], [1018, 33.4]]),
    // KIND-style 0 kcal label error
    usda(3, [[1008, 0], [1003, 4.8], [1005, 26.4], [1004, 12.8]]),
    // No energy at all (the mayo record)
    usda(4, [[1051, 16.6], [1003, 1.25]]),
  ]);
  assert.deepStrictEqual(pool.map((f) => f.fdcId), [1, 2]);
  assert.strictEqual(pool[0].nutrients.carbs, 79);
  assert.strictEqual(pool[0].nutrients.fat, 1);
  assert.strictEqual(usablePanel(usda(5, [[1008, 0], [1003, 0], [1005, 0], [1004, 0]])), true);
});
