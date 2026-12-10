/* program-requirements-survey.test.js — the all-Program exercise requirements survey
 * (roadmap 5.1.6-L procurement safeguard). The report must be fresh, built only from
 * the shared rules, and cover every Program's prescribed exercises. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const S = require('./benchmarks/program-requirements-survey.js');
const PROGRAMS = require('./benchmarks/program-exercises-2026-12-06.json');
const EXERCISE_CATALOG = require('./benchmarks/home-catalog-additions-3.js').withoutRelease3(require('./benchmarks/exercise-fixtures.js').EXERCISE_CATALOG);

test('the committed survey equals a fresh run', () => {
  assert.strictEqual(fs.readFileSync('docs/program-exercise-requirements-survey.md', 'utf8'), S.report(),
    'run: node benchmarks/program-requirements-survey.js --write');
});

test('every prescribed exercise is in the catalog and every Program has an expected-setup entry', () => {
  const known = new Set(EXERCISE_CATALOG.map((e) => e.id));
  for (const [slug, ids] of Object.entries(PROGRAMS)) {
    if (slug[0] === '_') continue;
    assert.ok(slug in S.EXPECTED, slug + ' has no expected setups');
    for (const id of ids) assert.ok(known.has(id), slug + ': unknown ' + id);
  }
});

test('every Program × exercise × setup is classified once', () => {
  const { rows } = S.survey();
  const n = Object.entries(PROGRAMS).filter(([k]) => k[0] !== '_').reduce((a, [, v]) => a + v.length, 0);
  assert.strictEqual(rows.length, n * S.SETUPS.length);
  for (const r of rows) assert.ok(['as written', 'direct', 'close', 'related', 'none'].includes(r.result), r.result);
});

test('equipment-free Programs need nothing; the reference kit covers what it should', () => {
  const { rows } = S.survey();
  for (const slug of ['bodyweight_fat_loss', 'bodyweight_foundations']) {
    assert.ok(rows.filter((r) => r.slug === slug).every((r) => r.result === 'as written'), slug);
  }
  const at = (slug, name, setup) => rows.find((r) => r.slug === slug && r.setup === setup &&
    EXERCISE_CATALOG.find((e) => e.id === r.id).name === name).result;
  assert.strictEqual(at('muscle_gain', 'Dumbbell Shoulder Press', 'C'), 'as written');
  assert.ok(['direct', 'close'].includes(at('muscle_gain', 'Lat Pulldown', 'D')), 'a pull-up bar gives a genuine vertical pull');
  assert.ok(['related', 'none'].includes(at('glute_builder', 'Cable Kickback', 'C')));
});

test('owner setup direction 2026-12-06: equipment-free Programs pass BW, no forced BW for home strength', () => {
  const { survey, EXPECTED } = require('./benchmarks/program-requirements-survey.js');
  assert.deepStrictEqual(EXPECTED.home_strength, ['C', 'D', 'A']);
  assert.deepStrictEqual(EXPECTED.advanced_home_strength, ['C', 'D', 'A']);
  assert.deepStrictEqual(EXPECTED.advanced_fat_loss, ['C', 'D']);
  const { rows } = survey();
  for (const slug of ['bodyweight_fat_loss', 'bodyweight_foundations']) {
    assert.deepStrictEqual(EXPECTED[slug], ['BW']);
    const bad = rows.filter((r) => r.slug === slug && r.setup === 'BW' && r.result !== 'as written');
    assert.deepStrictEqual(bad.map((r) => r.name), [], slug + ' must be genuinely equipment-free');
  }
});
