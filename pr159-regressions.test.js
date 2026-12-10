// Pending regressions for PR #159. Synthetic identities only; no production data.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function quarantineWithSyntheticGtin(key = 'gtin:123456789012') {
  const source = fs.readFileSync(path.join(__dirname, 'food-quarantine.js'), 'utf8')
    .replace('var NQ_ENTRIES = [', `var NQ_ENTRIES = [{ key: '${key}', name: 'Synthetic', reason: 'test', since: '2026-12-06' },`);
  const context = { module: { exports: {} } };
  vm.runInNewContext(source, context);
  return context.module.exports;
}

test('GTIN quarantine also applies when a USDA identity is present', () => {
  const q = quarantineWithSyntheticGtin();
  assert.equal(q.nqIsQuarantined({ gtin_upc: '00123456789012' }), true);
  assert.equal(q.nqIsQuarantined({ usda_fdc_id: 42, gtin_upc: '00123456789012' }), true);
  assert.equal(q.nqIsQuarantined({ usda_fdc_id: 42, raw_food: { gtinUpc: '00123456789012' } }), true);
  assert.equal(q.nqIsQuarantined({ usda_fdc_id: 42, gtin_upc: '123456789013' }), false);
});

test('GTIN quarantine canonicalizes padded stored keys and catalog entries', () => {
  for (const entry of ['gtin:123456789012', 'gtin:00123456789012']) {
    const q = quarantineWithSyntheticGtin(entry);
    for (const candidate of [
      'gtin:123456789012', 'gtin:00123456789012',
      { food_key: 'gtin:00123456789012' },
      { raw_food: { food_key: 'gtin:00123456789012' } },
      { usda_fdc_id: 42, gtin_upc: '00123456789012' },
    ]) assert.equal(q.nqIsQuarantined(candidate), true);
    for (const candidate of ['gtin:00123456789013', 'gtin:ABC123456789012',
      { food_key: 'gtin:ABC123456789012' }]) assert.equal(q.nqIsQuarantined(candidate), false);
  }
});

test('USDA search applies a GTIN quarantine to raw records', () => {
  const q = require('./food-quarantine.js');
  const original = q.nqIsQuarantined;
  try {
    q.nqIsQuarantined = (food) => String(food.gtinUpc || '').replace(/^0+/, '') === '123456789012';
    const { usablePanel } = require('./api/usda-search.js')._internals;
    const foodNutrients = [[1008, 100], [1003, 0], [1005, 25], [1004, 0]].map(([nutrientId, value]) => ({ nutrientId, value }));
    assert.equal(usablePanel({ fdcId: 42, gtinUpc: '00123456789012', dataType: 'Branded', servingSize: 100, servingSizeUnit: 'g', foodNutrients }), false);
  } finally { q.nqIsQuarantined = original; }
});

test('unknown alcohol in a liquid is distinguished from explicitly reported zero', () => {
  const { energyAgrees } = require('./api/_panel.js');
  const panel = { kcal: 100, protein: 0, carbs: 0, fat: 0, servingGrams: 100, liquid: true };
  assert.equal(energyAgrees({ ...panel, alcohol: null }), true);
  assert.equal(energyAgrees({ ...panel, alcohol: 0 }), false);
});

test('label conversion preserves the difference between missing and zero alcohol', () => {
  const { usablePanel } = require('./api/usda-search.js')._internals;
  const { offToFood } = require('./api/_off.js');
  const foodNutrients = [[1008, 100], [1003, 0], [1005, 0], [1004, 0]].map(([nutrientId, value]) => ({ nutrientId, value }));
  const food = { fdcId: 42, dataType: 'Branded', servingSize: 100, servingSizeUnit: 'ml', foodNutrients };
  assert.equal(usablePanel(food), true);
  assert.equal(usablePanel({ ...food, foodNutrients: [...foodNutrients, { nutrientId: 1018, value: 0 }] }), false);
  const product = { product_name: 'Synthetic liquid', serving_quantity: 100, serving_quantity_unit: 'ml', nutriments: {
    'energy-kcal_100g': 100, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0,
  } };
  assert.ok(offToFood(product, '123456789013'));
  assert.equal(offToFood({ ...product, nutriments: { ...product.nutriments, alcohol_100g: 0 } }, '123456789013'), null);
});

test('alcoholic liquids with gram servings and unreported alcohol are not automatically identified as liquids', () => {
  const { usablePanel } = require('./api/usda-search.js')._internals;
  const foodNutrients = [[1008, 67], [1003, 0], [1005, 0], [1004, 0]].map(([nutrientId, value]) => ({ nutrientId, value }));
  const food = { fdcId: 42, dataType: 'Branded', servingSize: 100, foodNutrients };
  assert.equal(usablePanel({ ...food, servingSizeUnit: 'ml' }), true);
  assert.equal(usablePanel({ ...food, servingSizeUnit: 'g' }), false);
});

test('community barcode conversion respects GTIN quarantine', () => {
  const q = require('./food-quarantine.js');
  const original = q.nqIsQuarantined;
  try {
    q.nqIsQuarantined = () => true;
    const { offToFood } = require('./api/_off.js');
    const product = { product_name: 'Synthetic product', code: '123456789012', nutriments: {
      'energy-kcal_100g': 100, proteins_100g: 0, carbohydrates_100g: 25, fat_100g: 0,
    } };
    assert.equal(offToFood(product, product.code), null);
  } finally { q.nqIsQuarantined = original; }
  const { offToFood } = require('./api/_off.js');
  assert.ok(offToFood({ product_name: 'Ordinary food', code: '123456789013', nutriments: {
    'energy-kcal_100g': 100, proteins_100g: 0, carbohydrates_100g: 25, fat_100g: 0,
  } }, '123456789013'));
});

test('community conversion checks supplied and product barcodes independently', () => {
  const q = require('./food-quarantine.js');
  const original = q.nqIsQuarantined;
  try {
    q.nqIsQuarantined = (food) => [food.gtinUpc, food.raw && food.raw.gtinUpc].some((id) => id === '123456789012');
    const { offToFood } = require('./api/_off.js');
    const product = { product_name: 'Synthetic', code: '123456789012', nutriments: {
      'energy-kcal_100g': 100, proteins_100g: 0, carbohydrates_100g: 25, fat_100g: 0,
    } };
    assert.equal(offToFood(product, '123456789013'), null);
    assert.equal(offToFood({ ...product, code: '123456789013' }, '123456789012'), null);
    assert.ok(offToFood({ ...product, code: '123456789013' }, '123456789013'));
  } finally { q.nqIsQuarantined = original; }
});
