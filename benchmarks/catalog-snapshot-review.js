#!/usr/bin/env node
// Read an approved private reference export locally; print aggregate findings only.
// Usage: node benchmarks/catalog-snapshot-review.js <private-rows.jsonl> <app-checkpoint-directory>
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const [source, appRoot] = process.argv.slice(2);
if (!source || !appRoot) {
  console.error('Usage: node benchmarks/catalog-snapshot-review.js <private-rows.jsonl> <app-checkpoint-directory>');
  process.exit(2);
}
try {
  const bytes = fs.readFileSync(source);
  const rows = bytes.toString('utf8').split('\n').filter(Boolean).map(JSON.parse);
  const fixture = require(path.resolve(appRoot, 'benchmarks/exercise-fixtures.js')).EXERCISE_CATALOG;
  const core = require(path.resolve(appRoot, 'exercise-core.js'));
  const substitutions = require(path.resolve(appRoot, 'exercise-substitution.js'));
  const expected = new Map(fixture.map(row => [row.id, row]));
  const actual = new Map(rows.map(row => [row.id, row]));
  const differences = {};
  for (const row of rows) {
    const prior = expected.get(row.id);
    if (!prior) continue;
    for (const key of Object.keys(prior)) {
      if (JSON.stringify(row[key]) !== JSON.stringify(prior[key])) differences[key] = (differences[key] || 0) + 1;
    }
  }
  const lookups = new Map();
  for (const row of rows) for (const alias of [row.name, ...(row.aliases || [])]) {
    const key = core.buildExerciseLookupKey(alias);
    if (!key) continue;
    if (!lookups.has(key)) lookups.set(key, new Set());
    lookups.get(key).add(row.id);
  }
  const nonempty = key => rows.filter(row => typeof row[key] === 'string' && row[key].trim()).length;
  const pairClasses = {}, swapRejections = {};
  let asymmetricPairs = 0;
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j];
    const ab = core.classifySuitability(a, b), ba = core.classifySuitability(b, a);
    pairClasses[ab.class] = (pairClasses[ab.class] || 0) + 1;
    if (ab.class !== ba.class || ab.basis !== ba.basis) asymmetricPairs++;
    if (ab.class === 'direct' || ab.class === 'close') {
      const rejection = substitutions.explain(a, b).rejectedBy || substitutions.explain(b, a).rejectedBy;
      if (rejection) swapRejections[rejection] = (swapRejections[rejection] || 0) + 1;
    }
  }
  const result = {
    export_sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    row_count: rows.length,
    duplicate_ids: rows.length - actual.size,
    absent_from_fixture: rows.filter(row => !expected.has(row.id)).length,
    absent_from_export: fixture.filter(row => !actual.has(row.id)).length,
    projection_differences_by_field: differences,
    cross_identity_lookup_collisions: [...lookups.values()].filter(ids => ids.size > 1).length,
    unordered_pair_classes: pairClasses,
    asymmetric_class_or_basis_pairs: asymmetricPairs,
    // Directional difficulty filtering means at least one direction is rejected.
    classifier_direct_close_but_swap_rejects_by_first_reason: swapRejections,
    nonempty_instructions: nonempty('instructions'),
    nonempty_tips: nonempty('tips'),
    // Text markers are review queues, not automatic safety or quality judgments.
    rows_mentioning_parallel: rows.filter(row => /\bparallel\b/i.test((row.instructions || '') + ' ' + (row.tips || ''))).length,
    rows_mentioning_cramps: rows.filter(row => /\bcramp/i.test((row.instructions || '') + ' ' + (row.tips || ''))).length
  };
  console.log(JSON.stringify(result, null, 2));
} catch (_) {
  // The source may be private: Node parse/read errors can include input snippets
  // or filesystem paths. Never echo the error or identify a failing row.
  console.error('Unable to review catalog snapshot; check input and app checkpoint privately.');
  process.exitCode = 1;
}
