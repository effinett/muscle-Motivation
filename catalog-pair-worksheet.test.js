'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

test('Swap pair worksheet lists only eligible, shown pairs and flags without judging', () => {
  const { rows, empty, flags } = require('./benchmarks/catalog-pair-worksheet.js');
  const S = require('./exercise-substitution.js');
  const catalog = require('./benchmarks/exercise-fixtures.js').EXERCISE_CATALOG;
  assert.ok(rows.length > 0);
  for (const r of rows.slice(0, 200)) {
    const a = catalog.find((x) => x.name === r.src), b = catalog.find((x) => x.name === r.cand);
    assert.ok(a && b && r.src !== r.cand);
    assert.strictEqual(S.explain(a, b).eligible, true, r.src + ' -> ' + r.cand);
    assert.ok(['best', 'other'].includes(r.tier) && Array.isArray(r.flags));
  }
  assert.ok(empty.every((n) => !rows.some((r) => r.src === n)));
  const swing = { name: 'Kettlebell Swing', is_unilateral: false, is_bodyweight: false, equipment: 'Kettlebell', movement_pattern: 'hinge', difficulty: 'intermediate' };
  const pull = { name: 'Cable Pull-Through', is_unilateral: false, is_bodyweight: false, equipment: 'Cable', movement_pattern: 'hinge', difficulty: 'beginner' };
  assert.deepStrictEqual(flags(swing, pull), ['INTENT', 'GUIDED-vs-FREE']);
  assert.ok(path.basename(__filename).endsWith('.test.js'));
});
