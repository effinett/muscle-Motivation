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
  assert.strictEqual(rs.filter((r) => r.candidate).length, G.CANDIDATES.length);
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
  assert.strictEqual(G.matchState({ status: 'ambiguous', id: '033412' }), 'ambiguous');
  assert.strictEqual(G.matchState({ status: 'ambiguous' }), 'to match');
  assert.strictEqual(G.matchState({ id: '033412', title: 'Dumbbell Lateral Raise' }), 'to match');
  assert.strictEqual(G.matchState({ status: 'exact', id: '033412' }), 'to match');
  assert.strictEqual(G.matchState({ status: 'exact' }), 'to match');
});

test('motion review is required and video references preserve leading zeros', () => {
  const reviewed = { status: 'exact', id: '033412', motionReviewed: true };
  assert.strictEqual(G.matchState(reviewed), 'exact');
  for (const id of [33412, '0334', '033412junk', null]) {
    assert.strictEqual(G.matchState({ ...reviewed, id }), 'to match');
  }
  assert.strictEqual(G.matchState({ ...reviewed, status: 'typo' }), 'to match');
});

test('snapshot rows are unique, with release 4 excluded from current coverage', () => {
  const rows = G.rows();
  assert.strictEqual(new Set(rows.map(r => r.key)).size, rows.length);
  assert.strictEqual(rows.filter(r => r.programs).length, 113);
  for (const r of rows) {
    if (r.match) assert.notStrictEqual(r.status, 'to match');
    if (r.candidate) assert.strictEqual(r.programs, 0);
  }
  assert.strictEqual(rows.find(r => r.name === 'Cable Kickback').match.id, '022812');
  assert.strictEqual(rows.find(r => r.name === 'Band Face Pull').candidate, false);
});

test('stored variants cover conditional exercises beyond the routine snapshot', () => {
  const rows = G.rows();
  assert.strictEqual(rows.filter(r => r.home).length, 51);
  assert.strictEqual(rows.filter(r => r.home || r.programs).length, 130);
  const conditional = rows.find(r => r.name === 'Negative Chin-Up');
  assert.ok(conditional.home && !conditional.programs);
  for (const name of ['Negative Chin-Up','Slider Leg Curl','Single-Leg Dumbbell Calf Raise']) {
    const row = rows.find(r => r.name === name);
    assert.ok(row.home && row.match.check);
    assert.strictEqual(row.status,'ambiguous');
  }
});

test('counts nested exercise options once and ignores unrelated IDs', () => {
  const ids = G.homeIds([{routineId:'other',exercises:[{exercise_id:'a',beginner_option:{exercise_id:'b'}}],
    slotSpec:{a:{options:[{exercise_id:'a'},{exercise_id:'c'}]}}}]);
  assert.deepStrictEqual([...ids].sort(),['a','b','c']);
});

test('floor exercise candidates stay distinct from bench versions and await movement review', () => {
  const rows = G.rows();
  for (const [exercise, ref, bench] of [
    ['Dumbbell Floor Press','366812','Dumbbell Press'],
    ['Floor Dumbbell Pullover','431812','Dumbbell Pullover']
  ]) {
    const floor = rows.find(r=>r.name===exercise);
    assert.strictEqual(floor.match.id,ref);
    assert.strictEqual(floor.status,'ambiguous');
    assert.match(floor.match.title,/floor/i);
    assert.notStrictEqual(floor.match.id,rows.find(r=>r.name===bench).match.id);
  }
});

test('title-only leads remain unapproved and their review questions stay visible', () => {
  const report = G.report();
  for (const [name,ref,detail] of [
    ['Pike Lean','1094112','forward shoulder lean'],
    ['Supine Hamstring Stretch','151112','lying on back'],
    ['Hamstring Walkout','731912','heel steps out and back']
  ]) {
    const row = G.rows().find(r=>r.name === name);
    assert.strictEqual(row.status,'ambiguous');
    assert.strictEqual(row.match.id,ref);
    assert.ok(row.match.check.includes(detail));
    assert.ok(report.includes('**'+name+'** · '+ref+' · '+row.match.title+' — '+row.match.check));
  }
});

test('direct previews preserve candidate references and the separate motion review', () => {
  const report = G.report();
  assert.ok(report.includes('https://docs.google.com/spreadsheets/d/'));
  assert.ok(report.includes('https://gymvisual.com/12-videos'));
  assert.match(report, /Dumbbell Floor Press.*366812.*Preview.*8012-dumbbell-lying-on-floor-chest-press/);
  assert.equal(G.rows().find(r => r.name === 'Dumbbell Floor Press').status, 'ambiguous');
});
