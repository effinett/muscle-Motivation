'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { run } = require('./benchmarks/muscle-gain-mixed-week');

test('mixed-length short weeks retain hamstrings without new zero-coverage groups or overruns', () => {
  const result = run();
  assert.equal(result.weeks, 40960);
  assert.equal(result.noHamstrings, 0);
  assert.equal(result.overLength, 0);
  assert.equal(result.unknown, 0);
  assert.deepEqual(result.newZero, {});
});
