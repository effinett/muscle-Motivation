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

/* ── basic sanity (every source) and USDA-computed band ─────────────────── */
const { panelSane, computedEnergyPlausible } = require('./api/_panel.js');

test('panelSane rejects physically impossible panels (real Branded records)', () => {
  // Wildflower maple whiskey caramel (2511300): 331 g fat per 100 g
  assert.strictEqual(panelSane({ kcal: 538, protein: 0, carbs: 88.5, fat: 331, servingGrams: 26 }), false);
  // Brooklyn "dairy-free secret sauce" (2150100): 1,700 kcal and 200 g fat per 100 g — passes energyAgrees alone
  assert.ok(energyAgrees({ kcal: 1700, protein: 0, carbs: 0, fat: 200, servingGrams: 5 }), 'consistency alone cannot catch it');
  assert.strictEqual(panelSane({ kcal: 1700, protein: 0, carbs: 0, fat: 200, servingGrams: 5 }), false);
  // Red wine vinegar (1836589): 2,000 kcal per 100 ml
  assert.strictEqual(panelSane({ kcal: 2000, protein: 0, carbs: 0, fat: 0, servingGrams: 30 }), false);
  assert.strictEqual(panelSane({ kcal: 100, protein: -2, carbs: 20, fat: 1 }), false, 'materially negative value');
  assert.strictEqual(panelSane({ kcal: -5, protein: 0, carbs: 0, fat: 0 }), false, 'negative energy');
  assert.strictEqual(panelSane({ kcal: null, protein: 1.25 }), false, 'missing energy is not 0');
  assert.strictEqual(panelSane({ kcal: 150, protein: null, carbs: null, fat: null }), false, 'energy with no macro reported');
});

test('panelSane keeps real foods, including label rounding on small servings', () => {
  assert.ok(panelSane({ kcal: 884, protein: 0, carbs: 0, fat: 100 }));                         // olive oil
  assert.ok(panelSane({ kcal: 0, protein: 0, carbs: 0, fat: 0 }));                             // water
  assert.ok(panelSane({ kcal: 0, protein: 0, carbs: 100, fat: 0, servingGrams: 1 }));          // sweetener packet
  assert.ok(panelSane({ kcal: 231, protein: 0, carbs: 0, fat: 0, alcohol: 33.4 }));            // vodka
  // USDA Foundation ground bison / lamb: carbs "by difference" a rounding hair below 0
  assert.ok(panelSane({ kcal: 164, protein: 19.9, carbs: -0.15, fat: 8.88 }));
  assert.ok(panelSane({ kcal: 242, protein: 17.5, carbs: -0.251, fat: 18.6 }));
  // World Class apple buns (2554355): macros sum 105.4 g on a 55 g serving — label rounding, kept
  assert.ok(panelSane({ kcal: 545, protein: 9.09, carbs: 67.3, fat: 29.1, servingGrams: 55 }));
});

test('computedEnergyPlausible: trusts USDA factors, catches gross errors', () => {
  assert.ok(computedEnergyPlausible({ kcal: 0, protein: 0, carbs: 100, fat: 0 }));             // FNDDS stevia
  assert.ok(computedEnergyPlausible({ kcal: 268, protein: 0, carbs: 94.8, fat: 0.4 }));        // FNDDS sugar-free gum
  assert.ok(computedEnergyPlausible({ kcal: 158, protein: 18, carbs: 4.05, fat: 17.6 }));      // SR chicken spread
  assert.ok(computedEnergyPlausible({ kcal: 680, protein: 0.96, carbs: 0.57, fat: 74.85 }));   // SR mayonnaise
  assert.ok(computedEnergyPlausible({ kcal: 164, protein: 19.9, carbs: -0.15, fat: 8.88 }));   // Foundation ground bison
  assert.strictEqual(computedEnergyPlausible({ kcal: 690, protein: 31, carbs: 0, fat: 3.6 }), false);  // kJ stored as kcal
  assert.strictEqual(computedEnergyPlausible({ kcal: 0, protein: 0.96, carbs: 0.57, fat: 74.85 }), false);
});

test('unlisted alcohol: liquids with ~0 protein/fat only', () => {
  // Real Branded "OATMEAL" (USDA #1 Branded result for "oatmeal"): 1,580 kJ stored as kcal
  assert.strictEqual(panelSane({ kcal: 1580, protein: null, carbs: 66.7, fat: 6.67, servingGrams: 45 }), false);
  // Real Branded cooking wines: energy with no listed alcohol, 30 ml servings
  assert.ok(energyAgrees({ kcal: 67, protein: 0, carbs: 0, fat: 0, servingGrams: 30, liquid: true }));
  assert.ok(energyAgrees({ kcal: 100, protein: 0, carbs: 10, fat: 0, servingGrams: 30, liquid: true }));
  // …the same panel on a solid is a missing-macro record (Banana Twin Pops)
  assert.strictEqual(energyAgrees({ kcal: 69, protein: 0, carbs: 0, fat: 0, servingGrams: 159 }), false);
  // …and never beyond 40 % ABV worth of energy
  assert.strictEqual(energyAgrees({ kcal: 400, protein: 0, carbs: 0, fat: 0, servingGrams: 30, liquid: true }), false);
  // …and never when the liquid has real protein or fat (a shake with understated macros)
  assert.strictEqual(energyAgrees({ kcal: 300, protein: 10, carbs: 10, fat: 2, servingGrams: 330, liquid: true }), false);
});

test('allowances are bounded per serving (worst cases)', () => {
  const { LABEL_ROUNDING_KCAL_PER_SERVING } = require('./api/_panel.js');
  // Rounding term: never more than one label's rounding (13.5 kcal) on the serving it was printed for.
  assert.strictEqual(LABEL_ROUNDING_KCAL_PER_SERVING, 13.5);
  // Small, dense serving: 15 g of a 600 kcal/100 g spread labelled "0 kcal" → hidden 90 kcal → rejected.
  assert.strictEqual(energyAgrees({ kcal: 0, protein: 20, carbs: 20, fat: 50, servingGrams: 15 }), false);
  // Low-calorie, large serving: 240 g broth stated at 60 kcal/100 g with macros worth 10 → rejected.
  assert.strictEqual(energyAgrees({ kcal: 60, protein: 1, carbs: 1.5, fat: 0, servingGrams: 240 }), false);
  // Macros make 330 kcal: a label up to 25 % over (412) is accepted, beyond is not.
  assert.ok(energyAgrees({ kcal: 400, protein: 10, carbs: 50, fat: 10, servingGrams: 100 }));
  assert.strictEqual(energyAgrees({ kcal: 430, protein: 10, carbs: 50, fat: 10, servingGrams: 100 }), false);
  // …and up to 25 % under (247) is accepted, beyond is not.
  assert.ok(energyAgrees({ kcal: 255, protein: 10, carbs: 50, fat: 10, servingGrams: 100 }));
  assert.strictEqual(energyAgrees({ kcal: 240, protein: 10, carbs: 50, fat: 10, servingGrams: 100 }), false);
});

// Representative independently sourced examples, accessed 2026-12-06. Values
// are per 100 g or 100 ml; labels are scaled without inventing missing data.
test('manufacturer alcohol labels and USDA high-fiber food remain plausible', () => {
  // Heineken Original US: 142 kcal, 2 g protein, 11 g carb, 0 g fat per
  // 12 US fl oz (355 ml rounded). The US label states ABV, not grams.
  // https://cms2.heineken.com/us/en/our-beers/heineken-original/
  const beer = { kcal: 142 / 3.55, protein: 2 / 3.55, carbs: 11 / 3.55,
    fat: 0, servingGrams: 355, liquid: true };
  assert.ok(panelSane(beer));
  assert.ok(energyAgrees(beer), 'beer with missing alcohol grams is accepted');
  // Manufacturer Trinidad/Tobago listing, values already per 100 ml.
  // https://www.heineken.com/tt/en/our-products/the-can
  assert.ok(energyAgrees({ kcal: 42, protein: 0, carbs: 3.2, fat: 0, liquid: true }));
  // Quest label: 190 kcal, 21 g protein, 22 g carbs, 12 g fiber,
  // 6 g sugar alcohols, 9 g fat per 60 g bar. Scale all values to 100 g.
  // https://www.questnutrition.com/products/chocolate-chip-cookie-dough-protein-bar/1000
  const quest = { kcal: 190 / 0.6, protein: 21 / 0.6, carbs: 22 / 0.6,
    fiber: 12 / 0.6, polyols: 6 / 0.6, fat: 9 / 0.6, servingGrams: 60 };
  assert.ok(panelSane(quest));
  assert.ok(energyAgrees(quest));
  // USDA SR27 cooked black beans (NDB 16015); USDA computed, not a label.
  // https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR27/reports/sr27fg16.pdf
  const beans = { kcal: 132, protein: 8.86, carbs: 23.71, fat: 0.54, fiber: 8.7 };
  assert.ok(panelSane(beans));
  assert.ok(computedEnergyPlausible(beans));
});

test('missing alcohol is distinct from a reported zero for a high-energy liquid', () => {
  // USDA, 80-proof spirits: 97 kcal per 1.5 US fl oz; nutrient values
  // use the reported 42 g edible portion, not an assumed liquid density.
  // https://www.ars.usda.gov/is/np/NutritiveValueofFoods/NutritiveValueofFoods.pdf
  const spirits = { kcal: 97 * 100 / 42, protein: 0, carbs: 0, fat: 0,
    servingGrams: 42, liquid: true };
  assert.ok(energyAgrees(spirits));
  assert.strictEqual(energyAgrees({ ...spirits, alcohol: 0 }), false);
  assert.strictEqual(energyAgrees({ ...spirits, liquid: false }), false);
  // Alcohol explicitly provided in USDA SR legacy (per 100 g).
  assert.ok(energyAgrees({ ...spirits, alcohol: 33.4 }));
});
