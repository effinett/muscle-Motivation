'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, 'benchmarks', 'catalog-snapshot-review.js');
const failure = 'Unable to review catalog snapshot; check input and app checkpoint privately.';

test('catalog snapshot errors do not reveal malformed input or private paths', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-private-path-'));
  try {
    const input = path.join(directory, 'private-row.jsonl');
    const privateValue = 'PRIVATE_ROW_SENTINEL';
    fs.writeFileSync(input, '{"instructions":"' + privateValue + '"\n');
    for (const source of [input, path.join(directory, 'missing-private-file')]) {
      const result = spawnSync(process.execPath, [script, source, __dirname], { encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.equal(result.stderr.trim(), failure);
      assert.doesNotMatch(result.stderr, new RegExp(privateValue));
      assert.equal(result.stderr.includes(directory), false);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('catalog summary counts pair gates without printing private row contents', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-review-'));
  try {
    fs.mkdirSync(path.join(directory, 'benchmarks'));
    fs.writeFileSync(path.join(directory, 'benchmarks', 'exercise-fixtures.js'),
      "exports.EXERCISE_CATALOG = [{id:'1',name:'a',aliases:[]},{id:'2',name:'b',aliases:[]}];\n");
    fs.writeFileSync(path.join(directory, 'exercise-core.js'),
      "exports.buildExerciseLookupKey = s => s; exports.classifySuitability = () => ({class:'close',basis:'pattern'});\n");
    fs.writeFileSync(path.join(directory, 'exercise-substitution.js'),
      "exports.explain = (a,b) => ({rejectedBy: a.id === '1' ? 'tracking_mismatch' : null});\n");
    const rows = [
      { id: '1', name: 'a', aliases: [], instructions: 'PRIVATE_CONTENT', tips: 'x' },
      { id: '2', name: 'b', aliases: [], instructions: 'ok', tips: 'x' }
    ];
    const input = path.join(directory, 'rows.jsonl');
    fs.writeFileSync(input, rows.map(JSON.stringify).join('\n'));
    const result = spawnSync(process.execPath, [script, input, directory], { encoding: 'utf8' });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout.includes('PRIVATE_CONTENT'), false);
    const summary = JSON.parse(result.stdout);
    assert.equal(summary.row_count, 2);
    assert.deepEqual(summary.unordered_pair_classes, { close: 1 });
    assert.deepEqual(summary.classifier_direct_close_but_swap_rejects_by_first_reason, { tracking_mismatch: 1 });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
