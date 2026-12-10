#!/usr/bin/env node
// Trainer-review worksheet for Swap: what a member is actually shown for every catalog exercise, with
// mechanical review flags. Uses only the public test catalog projection and the shipped Swap code.
// Flags are review prompts from metadata and names, NOT judgements of fitness equivalence.
// Usage: node benchmarks/catalog-pair-worksheet.js <app-root> [--tsv]   (app-root holds the catalog + Swap code)
'use strict';
const path = require('path');
const root = process.argv[2] || path.resolve(__dirname, '..');
const catalog = require(path.join(root, 'benchmarks/exercise-fixtures.js')).EXERCISE_CATALOG;
const S = require(path.join(root, 'exercise-substitution.js'));

const BALLISTIC = /\b(swing|clean|snatch|jump|slam|thruster|throw|burpee|high pull)\b/i;
const POSITIONS = [/\bincline\b/i, /\bdecline\b/i, /\bseated\b/i, /\bstanding\b/i, /\blying\b/i, /\bkneeling\b/i, /\bfloor\b/i];
const MACHINE = /machine|cable|smith|lever|sled/i;

function flags(a, b) {
  const f = [];
  if (BALLISTIC.test(a.name) !== BALLISTIC.test(b.name)) f.push('INTENT');
  const pa = POSITIONS.map((r) => r.test(a.name)), pb = POSITIONS.map((r) => r.test(b.name));
  if (pa.some((v, i) => v !== pb[i])) f.push('POSITION');
  if (!!a.is_unilateral !== !!b.is_unilateral) f.push('LATERALITY');
  if (!!a.is_bodyweight !== !!b.is_bodyweight) f.push('LOAD-SOURCE');
  if (MACHINE.test(a.equipment || '') !== MACHINE.test(b.equipment || '')) f.push('GUIDED-vs-FREE');
  if ((a.equipment || '').toLowerCase() !== (b.equipment || '').toLowerCase() && /band/i.test(a.equipment + b.equipment)) f.push('BAND');
  if (a.movement_pattern !== b.movement_pattern) f.push('PATTERN');
  const rank = { beginner: 0, intermediate: 1, advanced: 2 };
  if (Math.abs((rank[a.difficulty] ?? 1) - (rank[b.difficulty] ?? 1)) >= 2) f.push('DIFFICULTY-JUMP');
  return f;
}

const rows = [];
for (const src of catalog) {
  const r = S.findSubstitutions({ exerciseId: src.id, name: src.name }, catalog);
  for (const [tier, list] of [['best', r.best], ['other', r.other]]) {
    (list || []).forEach((cand, i) => {
      const b = catalog.find((x) => x.id === (cand.id || (cand.exercise && cand.exercise.id))) || cand.exercise || cand;
      const e = S.explain(src, b);
      rows.push({ src: src.name, cand: b.name, tier, rank: i + 1, suitability: e.suitability, score: e.score,
        differences: (e.differences || []).join(','), flags: flags(src, b) });
    });
  }
}
const sources = new Set(rows.map((r) => r.src));
const empty = catalog.filter((c) => !sources.has(c.name)).map((c) => c.name).sort();
module.exports = { rows, empty, flags };
if (require.main === module && process.argv[3] === '--tsv') {
  console.log(['source', 'candidate', 'tier', 'rank', 'suitability', 'score', 'differences', 'review_flags'].join('\t'));
  for (const r of rows) console.log([r.src, r.cand, r.tier, r.rank, r.suitability, r.score, r.differences, r.flags.join(',')].join('\t'));
  console.log(['(no suggestion)', empty.join('; '), '', '', '', '', '', ''].join('\t'));
} else if (require.main === module) {
  const flagged = rows.filter((r) => r.flags.length);
  const byFlag = {};
  for (const r of flagged) for (const f of r.flags) byFlag[f] = (byFlag[f] || 0) + 1;
  console.log(JSON.stringify({ exercises: catalog.length, shownPairs: rows.length,
    best: rows.filter((r) => r.tier === 'best').length, other: rows.filter((r) => r.tier === 'other').length,
    flaggedPairs: flagged.length, flaggedBest: flagged.filter((r) => r.tier === 'best').length, byFlag,
    exercisesWithNoSuggestion: empty.length }, null, 1));
}
