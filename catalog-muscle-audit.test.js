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

/* ── the five, and the other 33 one by one ───────────────────────────── */
const read = (p) => fs.readFileSync(require('node:path').join(__dirname, p), 'utf8');

test('the pending SQL holds exactly the five verified rows and waits for Release 4', () => {
  const sql = read('supabase/pending/catalog_secondary_muscles.sql'), rec = read('supabase/pending/catalog_secondary_muscles_recovery.sql');
  const add = Object.assign({}, ...A.PROPOSALS.filter((p) => ['A1', 'A3'].includes(p.set)).map((p) => p.add));
  assert.deepStrictEqual(Object.keys(add), A.READY);
  assert.strictEqual(A.READY.length, 5);
  const list = (a) => `'{${a.join(',')}}'::text[]`;
  const want = A.READY.map((n) => { const e = A.byName.get(n); return `('${e.id}'::uuid,'${n}','${e.primary_muscle}',${list(e.secondary_muscles)},${list([...e.secondary_muscles, ...add[n]])})`; });
  for (const f of [sql, rec]) {
    assert.deepStrictEqual([...f.matchAll(/^ {4}(\('.*?\)),?$/gm)].map((m) => m[1]), want);
    const code = f.replace(/--.*/g, '').replace('ON COMMIT DROP', '');
    assert.ok(!/\b(INSERT|DELETE|DROP|ALTER|TRUNCATE|GRANT)\b/.test(code), 'only updates');
    assert.strictEqual((code.match(/\bUPDATE public\./g) || []).length, 1);
  }
  // The state it asks for is the one Release 4 documents.
  const r4 = read('supabase/pending/phase_439h_home_catalog_additions_4.sql');
  const value = (k) => r4.match(new RegExp(k + "\\s+CONSTANT text := '(\\w+)'"))[1];
  assert.ok(sql.includes(value('k_md5_after')) && sql.includes(value('k_fp_before')));
});

test('every one of the other 33 has its own recommendation, reason and measured effect in the audit', () => {
  assert.strictEqual(A.LATER.length, 33);
  assert.deepStrictEqual(A.LATER.map((r) => r.name).sort(), Object.keys(A.EACH).sort());
  const doc = read('docs/exercise-muscle-audit.md');
  assert.ok(doc.includes(A.eachTable()), 'run node benchmarks/catalog-muscle-audit.js --each');
  assert.ok(doc.includes(A.groupsTable()));
  assert.ok(doc.includes(A.readyTable()));
  assert.ok(read('docs/program-and-muscle-coverage.md').includes(A.coverageTable()));
});

test('every Program week comes from the recorded sessions and matches the production exercise list', () => {
  const { weeks } = require('./benchmarks/program-weeks.js').load();           // throws on a mismatch
  assert.deepStrictEqual(Object.fromEntries(Object.entries(weeks).map(([p, w]) => [p, w.length])), { 'Muscle Gain': 20, 'Fat Loss Blueprint': 5, 'Glute Builder': 5,
    'Bodyweight Foundations': 7, 'Home Strength': 7, 'Bodyweight Fat Loss': 10, 'Advanced Muscle': 13, 'Advanced Fat Loss': 5, 'Advanced Home Strength': 13 });
  for (const w of Object.values(weeks).flat()) { assert.strictEqual(w.sessions.length, w.days); assert.ok(w.sessions.every((s) => s.exercises.length && s.exercises.every((e) => e.sets > 0))); }
});

test('the five labels change no swap and no adaptive workout, only the review notes', () => {
  const e = A.effectOf(A.READY);
  assert.deepStrictEqual([e.reordered, e.first, e.offered].map((x) => x.length), [0, 0, 0]);
  const r = A.adaptiveReview(A.READY);
  assert.deepStrictEqual([r.runs, r.passed, r.samePlan], [5120, [5120, 5120], true]);
  // Home plans revision 5 (a Dead Bug counted on both sides); [1152, 1552] with revision 4 and the one-sided timer.
  assert.deepStrictEqual(r.moved, { 'volume Hamstrings': [1472, 1744] });
});
