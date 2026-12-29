/* The catalog muscle audit stays a proposal, and its claims stay true. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const A = require('./benchmarks/catalog-muscle-audit.js');
const G = require('./muscle-groups.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');
const cells = JSON.parse(fs.readFileSync(require('./benchmarks/muscle-gain-baseline.js').FILE, 'utf8')).cells;
const ALL = A.PROPOSALS.map((p) => p.set);

test('every proposal names a real exercise, uses a catalog word and adds something new', () => {
  const seen = new Set();
  for (const p of A.PROPOSALS) for (const [name, add] of Object.entries(p.add)) {
    const row = A.byName.get(name);
    assert.ok(row, name);
    for (const w of add) {
      assert.ok(w in G.CATALOG, w);
      assert.ok(w !== row.primary_muscle && !row.secondary_muscles.includes(w), `${name} already has ${w}`);
      assert.ok(!seen.has(name + w), `${name} ${w} twice`); seen.add(name + w);
    }
  }
});

test('the audit does not change the catalog, main muscles or direct sets', () => {
  const before = JSON.stringify(EXERCISE_CATALOG), rows = A.applied(ALL);
  assert.strictEqual(JSON.stringify(EXERCISE_CATALOG), before);
  assert.deepStrictEqual(rows.map((r) => r.primary_muscle), EXERCISE_CATALOG.map((r) => r.primary_muscle));
  A.programEffect(rows, cells);                                    // throws if a direct set moves
});

test('no proposal adds or removes a swap suggestion', () => {
  const s = A.swapEffect(A.applied(ALL));
  assert.strictEqual(s.membersChanged, 0);
  assert.ok(s.changed > 0, 'order does change, so this is not free of effect');
});

test('forearms and neck have no direct exercise, and nothing is relabelled to fill them', () => {
  for (const rows of [EXERCISE_CATALOG, A.applied(ALL)]) {
    const c = A.coverage(rows).groups;
    assert.deepStrictEqual([c.forearms.direct, c.neck.direct, c.neck.assisting], [0, 0, 0]);
  }
  assert.deepStrictEqual(A.coverage(EXERCISE_CATALOG).outside, { Legs: 2, 'Full Body': 5, Adductors: 2, 'Hip Flexors': 1, Diaphragm: 1 });
});
