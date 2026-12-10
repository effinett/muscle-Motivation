// v2 nullable fiber/sugar (owner-approved 2026-12-09, separately versioned). Pure: no network.
// The v1 `nutrients` shape is unchanged for every existing client; `nutrientsV2` is additive.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { trimFood } = require('./api/usda-search.js')._internals;
const off = require('./api/_off.js');
const core = require('./food-core.js');

const usda = (nutrients) => ({ fdcId: 1, description: 'Test', dataType: 'SR Legacy', foodNutrients: nutrients });
const N = (id, value) => ({ nutrientId: id, value });

test('USDA: unreported fiber/sugar are 0 in v1 (unchanged) and null in v2; reported zero stays zero', () => {
  const t = trimFood(usda([N(1008, 100), N(1003, 5), N(1005, 20), N(1004, 1), N(2000, 0)]));
  assert.deepStrictEqual([t.nutrients.fiber, t.nutrients.sugar], [0, 0], 'v1 contract untouched');
  assert.deepStrictEqual(t.nutrientsV2, { fiber: null, sugar: 0 });
  const r = trimFood(usda([N(1008, 100), N(1003, 5), N(1005, 20), N(1004, 1), N(1079, 3.2), N(2000, -0.1)]));
  assert.deepStrictEqual(r.nutrientsV2, { fiber: 3.2, sugar: 0 }, 'clamped like v1');
});

test('Open Food Facts: unreported fiber/sugar null in v2 only', () => {
  const fn = off.offToFood || (off._internals && off._internals.offToFood);
  assert.strictEqual(typeof fn, 'function');
  const f = fn({ product_name: 'Bar', code: '00731234500015', nutriments: { 'energy-kcal_100g': 450, proteins_100g: 10,
    carbohydrates_100g: 60, fat_100g: 18, sugars_100g: 0 } }, '00731234500015');
  assert.ok(f, 'valid panel');
  assert.deepStrictEqual([f.nutrients.fiber, f.nutrients.sugar], [0, 0]);
  assert.deepStrictEqual(f.nutrientsV2, { fiber: null, sugar: 0 });
});

test('shared rule nuSupplementalV2: unknown only when the provider said so; history never reinterpreted', () => {
  const raw = { nutrientsV2: { fiber: null, sugar: 0 } };
  assert.deepStrictEqual(core.nuSupplementalV2({ fiber: 0, sugar: 0, raw }), { fiber: null, sugar: 0 });
  assert.deepStrictEqual(core.nuSupplementalV2({ fiber: 0, sugar: 2, raw: { fdcId: 1 } }), { fiber: 0, sugar: 2 },
    'an older snapshot without nutrientsV2 keeps its stored values');
  assert.deepStrictEqual(core.nuSupplementalV2({ fiber: null, sugar: undefined }), { fiber: null, sugar: null },
    'missing is never invented as zero');
  assert.deepStrictEqual(core.nuSupplementalV2({ fiber: 1.5, sugar: 4, raw: { nutrientsV2: { fiber: 3, sugar: 8 } } }), { fiber: 1.5, sugar: 4 });
});

test('totals: known values sum; some unknown → incomplete with an explanation; none known → unavailable', () => {
  const s = core.nuSumSupplementalV2([{ fiber: 2, sugar: null }, { fiber: 1.25, sugar: null }, { fiber: null, sugar: null }]);
  assert.deepStrictEqual(s.fiber, { value: 3.3, known: 2, unknown: 1, state: 'incomplete' });
  assert.deepStrictEqual(s.sugar, { value: null, known: 0, unknown: 3, state: 'unavailable' });
  assert.deepStrictEqual(core.nuFormatSupplementalV2(s.fiber), { text: '3.3g', incomplete: true,
    title: 'Some foods don’t report this, so the total may be higher' });
  assert.strictEqual(core.nuFormatSupplementalV2(s.sugar).text, '—');
  assert.strictEqual(core.nuSumSupplementalV2([{ fiber: 0, sugar: 0 }]).fiber.state, 'complete', 'a reported zero is complete');
  assert.strictEqual(core.nuSumSupplementalV2([]).fiber.state, 'unavailable');
});
