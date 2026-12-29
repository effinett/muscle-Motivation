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

/* ── the six, and the other 32 one by one ────────────────────────────── */
const read = (p) => fs.readFileSync(require('node:path').join(__dirname, p), 'utf8');

test('the pending SQL holds exactly the six recommended rows and waits for Release 4', () => {
  const sql = read('supabase/pending/catalog_secondary_muscles.sql'), rec = read('supabase/pending/catalog_secondary_muscles_recovery.sql');
  const add = Object.assign({}, ...A.PROPOSALS.filter((p) => ['A1', 'A2', 'A3'].includes(p.set)).map((p) => p.add));
  assert.deepStrictEqual(Object.keys(add), A.SIX);
  assert.strictEqual(A.SIX.length, 6);
  const list = (a) => `'{${a.join(',')}}'::text[]`;
  const want = A.SIX.map((n) => { const e = A.byName.get(n); return `('${e.id}'::uuid,'${n}','${e.primary_muscle}',${list(e.secondary_muscles)},${list([...e.secondary_muscles, ...add[n]])})`; });
  for (const f of [sql, rec]) {
    assert.deepStrictEqual([...f.matchAll(/^ {4}(\('.*?\)),?$/gm)].map((m) => m[1]), want);
    const code = f.replace(/--.*/g, '').replace('ON COMMIT DROP', '');
    assert.ok(!/\b(INSERT|DELETE|DROP|ALTER|TRUNCATE|GRANT)\b/.test(code), 'only updates');
    assert.strictEqual((code.match(/\bUPDATE public\./g) || []).length, 1);
  }
  // The state it asks for is the one Release 4 documents.
  const r4 = read('supabase/pending/phase_439h_home_catalog_additions_4.sql');
  const value = (k) => r4.match(new RegExp(k + "\\s+CONSTANT text := '(\\w+)'"))[1];
  assert.ok(sql.includes(value('k_md5_after')) && sql.includes(value('k_fp_before')) && rec.includes(value('k_md5_after')));
});

test('every one of the other 32 has its own recommendation, reason and measured effect in the audit', () => {
  assert.strictEqual(A.LATER.length, 32);
  assert.deepStrictEqual(A.LATER.map((r) => r.name).sort(), Object.keys(A.EACH).sort());
  const doc = read('docs/exercise-muscle-audit.md');
  assert.ok(doc.includes(A.eachTable()), 'run node benchmarks/catalog-muscle-audit.js --each');
  assert.ok(doc.includes(A.groupsTable()));
});
