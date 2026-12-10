// Inactive additive v2 primitive; it does not establish end-to-end preservation.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { nuScaleMacros, nuScaleSupplementalV2 } = require('./food-core.js');

test('v2 supplemental nutrient benchmark cases preserve unknown and zero', () => {
  const file = path.join(__dirname, 'benchmarks/supplemental-v2-cases.jsonl');
  const cases = fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(cases.length >= 4);
  for (const c of cases) assert.deepEqual(nuScaleSupplementalV2(c.perServing, c.quantity), c.expected, c.id);
});

test('v2 refuses omitted or malformed fields and unsafe quantities instead of guessing zero', () => {
  for (const value of [undefined, '', '0', -1, NaN, Infinity, {}]) {
    assert.throws(() => nuScaleSupplementalV2({ fiber: value, sugar: 0 }, 1));
    assert.throws(() => nuScaleSupplementalV2({ fiber: 0, sugar: value }, 1));
  }
  for (const base of [null, {}, { fiber: 1 }, { sugar: 1 }, []]) {
    assert.throws(() => nuScaleSupplementalV2(base, 1));
  }
  for (const qty of [0, -1, NaN, Infinity, null, '1', undefined]) {
    assert.throws(() => nuScaleSupplementalV2({ fiber: 1, sugar: 1 }, qty));
  }
  assert.throws(() => nuScaleSupplementalV2({ fiber: Number.MAX_VALUE, sugar: 0 }, 10), RangeError);
});

test('v2 does not mutate inputs or change v1 zero-default behavior', () => {
  const base = Object.freeze({ fiber: null, sugar: 2 });
  assert.deepEqual(nuScaleSupplementalV2(base, 2), { fiber: null, sugar: 4 });
  assert.deepEqual([nuScaleMacros(base, 2).fiber, nuScaleMacros(base, 2).sugar], [0, 4]);
});

test('browser global and Node export use the same v2 scaling behavior', () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'food-core.js'), 'utf8'), context);
  const browserResult = context.nuScaleSupplementalV2({ fiber: null, sugar: 2 }, 1.5);
  assert.equal(browserResult.fiber, null);
  assert.equal(browserResult.sugar, 3);
});
