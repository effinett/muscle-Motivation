// Legacy v1 characterization only. Missing supplemental nutrients are not
// evidence of zero; these tests record where the existing v1 contract loses the
// distinction, so a separately versioned v2 can be evaluated without silently
// changing current consumers. Synthetic inputs; no network or database.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./food-core.js');
const off = require('./api/_off.js');
const usda = require('./api/usda-search.js')._internals;

function usdaFood(extra) {
  return { fdcId: 1234567, description: 'Synthetic food', dataType: 'Foundation',
    foodNutrients: [
      { nutrientId: 1008, value: 100 }, { nutrientId: 1003, value: 5 },
      { nutrientId: 1005, value: 15 }, { nutrientId: 1004, value: 2 },
      ...(extra || []),
    ] };
}
function offFood(extra) {
  return { code: '0123456789012', product_name: 'Synthetic food',
    nutriments: { 'energy-kcal_100g': 100,
      proteins_100g: 5, carbohydrates_100g: 15, fat_100g: 2, ...(extra || {}) } };
}
function nutrients(f) { return [f.nutrients.fiber, f.nutrients.sugar]; }

test('v1 USDA trim cannot distinguish absent supplemental nutrients from explicit zero', () => {
  const missing = usda.trimFood(usdaFood());
  const zero = usda.trimFood(usdaFood([{ nutrientId: 1079, value: 0 }, { nutrientId: 2000, value: 0 }]));
  const known = usda.trimFood(usdaFood([{ nutrientId: 1079, value: 4 }, { nutrientId: 2000, value: 7 }]));
  assert.deepEqual(nutrients(missing), [0, 0]);
  assert.deepEqual(nutrients(zero), [0, 0]);
  assert.deepEqual(nutrients(known), [4, 7]);
});

test('v1 OFF response similarly loses missing versus reported-zero distinction', () => {
  const missing = off.offToFood(offFood(), '0123456789012');
  const zero = off.offToFood(offFood({ fiber_100g: 0, sugars_100g: 0 }), '0123456789012');
  const known = off.offToFood(offFood({ fiber_100g: 4, sugars_100g: 7 }), '0123456789012');
  assert.ok(missing && zero && known, 'synthetic panels meet current plausibility checks');
  assert.deepEqual(nutrients(missing), [0, 0]);
  assert.deepEqual(nutrients(zero), [0, 0]);
  assert.deepEqual(nutrients(known), [4, 7]);
});

test('v1 normalization, scaling and SaveSrc preserve existing coercion without proving a value was reported', () => {
  const normalized = core.nuNormalizeUsdaFood({ fdcId: 1234567, description: 'Synthetic food',
    servingSize: 50, servingSizeUnit: 'g', nutrients: { kcal: 100, fiber: null, sugar: null } });
  assert.deepEqual([normalized.fiber, normalized.sugar], [0, 0]);
  assert.deepEqual([core.nuScaleMacros({ fiber: null, sugar: null }, 2).fiber,
    core.nuScalePer100({ fiber: null, sugar: null }, 50).sugar], [0, 0]);
  const replay = core.nuBuildSaveSrc({ name: 'Synthetic food', fiber: null, sugar: null });
  assert.deepEqual([replay.fiber, replay.sugar], [0, 0]);
});
