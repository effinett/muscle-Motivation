/* gym-visual-worksheet.test.js — the Gym Visual matching worksheet (roadmap 5.1.6-L). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const G = require('./benchmarks/gym-visual-worksheet.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

test('the worksheet file is exactly what the generator builds', () => {
  assert.strictEqual(fs.readFileSync('docs/gym-visual-worksheet.md', 'utf8'), G.report(),
    'run: node benchmarks/gym-visual-worksheet.js --write');
});

test('one row per catalog exercise plus the seven audit candidates, no duplicates', () => {
  const rs = G.rows();
  assert.strictEqual(rs.filter((r) => !r.candidate).length, EXERCISE_CATALOG.length);
  assert.strictEqual(rs.filter((r) => r.candidate).length, 7);
  assert.strictEqual(new Set(rs.map((r) => r.name.toLowerCase())).size, rs.length);
});

test('no Gym Visual id is invented: every match comes from the matches file', () => {
  const M = require('./benchmarks/gym-visual-matches.json');
  for (const r of G.rows()) {
    if (r.match) assert.deepStrictEqual(r.match, M[r.key]);
    if (r.candidate) assert.strictEqual(r.match, null);
  }
});

test('only an exact match with an ID counts as matched (Codex review, PR #174)', () => {
  assert.strictEqual(G.matchState(undefined), 'to match');
  assert.strictEqual(G.matchState({ status: 'none' }), 'none');
  assert.strictEqual(G.matchState({ status: 'none', id: '0001' }), 'none');
  assert.strictEqual(G.matchState({ status: 'ambiguous', id: '0334' }), 'ambiguous');
  assert.strictEqual(G.matchState({ status: 'ambiguous' }), 'to match');
  assert.strictEqual(G.matchState({ id: '0334', title: 'Dumbbell Lateral Raise' }), 'exact');
  assert.strictEqual(G.matchState({ status: 'exact', id: '0334' }), 'exact');
  assert.strictEqual(G.matchState({ status: 'exact' }), 'to match');
});
