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
