#!/usr/bin/env node
/* Gym Visual matching worksheet (roadmap 5.1.6-L procurement safeguard; owner
 * 2026-12-06: begin matching the existing 177 exercises to Gym Visual male-model
 * video IDs in parallel, and keep ONE deduplicated procurement list with unmatched
 * and ambiguous matches flagged).
 *
 * This builds the worksheet: one row per catalog exercise (plus the seven
 * catalog-audit candidates, marked pending), ordered by how many Programs use it,
 * with the search term to use on Gym Visual and the reasons a match may be
 * ambiguous. The IDs themselves are filled in from Gym Visual's own site
 * (benchmarks/gym-visual-matches.json, empty until matched); this file never
 * invents one. Nothing is ordered or bought.
 *
 *   node benchmarks/gym-visual-worksheet.js           print
 *   node benchmarks/gym-visual-worksheet.js --write   write docs/gym-visual-worksheet.md
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');
const PROGRAMS = require('./program-exercises-2026-12-06.json');
const MATCHES = require('./gym-visual-matches.json');

// The seven candidates the owner put into the comprehensive catalog audit (2026-12-06).
const CANDIDATES = [
  { name: 'Band Face Pull', equipment: 'Band', pattern: 'horizontal_pull' },
  { name: 'Band Glute Kickback', equipment: 'Band', pattern: 'hinge' },
  { name: 'Donkey Kick', equipment: 'Bodyweight', pattern: 'hinge' },
  { name: 'Side-Lying Hip Abduction', equipment: 'Bodyweight', pattern: 'isolation' },
  { name: 'Floor Dumbbell Fly', equipment: 'Dumbbell', pattern: 'isolation' },
  { name: 'Bodyweight Single-Leg Romanian Deadlift', equipment: 'Bodyweight', pattern: 'hinge' },
  { name: 'Bodyweight Good Morning', equipment: 'Bodyweight', pattern: 'hinge' }
];

const EQUIP_WORD = { Barbell: 'Barbell', Dumbbell: 'Dumbbell', Cable: 'Cable', Machine: 'Lever',
  Band: 'Band', Smith: 'Smith', Kettlebell: 'Kettlebell', Bodyweight: '' };

function searchTerm(name, equipment) {
  const w = EQUIP_WORD[equipment] || '';
  if (!w) return name;
  const words = name.toLowerCase();
  if (words.includes(w.toLowerCase()) || (equipment === 'Machine' && /machine|lever|press|pulldown|extension|curl/.test(words))) return name;
  return w + ' ' + name;
}

// Why a match may be ambiguous: a human must choose between Gym Visual variants.
function flags(e) {
  const f = [];
  const n = e.name.toLowerCase();
  if (e.equipment === 'Band') f.push('band set-up (anchor height, loop or long band) must match ours');
  if (e.equipment === 'Machine') f.push('machine design varies (lever vs selectorised)');
  if (e.equipment === 'Cable') f.push('attachment and cable height must match');
  if (/incline|decline/.test(n)) f.push('bench angle');
  if (/grip|close|wide|neutral|reverse/.test(n)) f.push('grip variant');
  if (e.is_unilateral) f.push('confirm one-side vs alternating version');
  if (/slider|walkout|pike lean|step jack|ankle rock|wall slide|90\/90|brisk walk|march/.test(n)) f.push('uncommon name: may be missing');
  if (e.movement_pattern === 'mobility' || e.movement_pattern === 'breathing') f.push('mobility/stretch set, not strength');
  if (/negative|assisted/.test(n)) f.push('tempo/assistance detail may not show');
  return f;
}

// A recorded match's state. Only an exact match with an ID counts as matched;
// 'ambiguous' keeps its ID but is not complete; 'none' means no suitable video;
// a record without an ID (and not 'none') is still to match.
function matchState(rec) {
  if (!rec) return 'to match';
  if (rec.status === 'none') return 'none';
  if (!rec.id) return 'to match';
  if (rec.status === 'ambiguous') return 'ambiguous';
  return 'exact';
}

function rows() {
  const used = new Map();
  for (const [slug, ids] of Object.entries(PROGRAMS)) if (Array.isArray(ids)) ids.forEach((id) => {
    if (!used.has(id)) used.set(id, new Set()); used.get(id).add(slug);
  });
  const out = EXERCISE_CATALOG.map((e) => ({
    key: e.id, name: e.name, equipment: e.equipment, pattern: e.movement_pattern || '—',
    programs: used.has(e.id) ? used.get(e.id).size : 0, term: searchTerm(e.name, e.equipment),
    flags: flags(e), status: matchState(MATCHES[e.id]), match: MATCHES[e.id] || null, candidate: false
  }));
  CANDIDATES.forEach((c) => out.push({ key: 'candidate:' + c.name, name: c.name, equipment: c.equipment, pattern: c.pattern,
    programs: 0, term: searchTerm(c.name, c.equipment), flags: flags({ name: c.name, equipment: c.equipment }),
    status: 'pending audit', match: null, candidate: true }));
  return out.sort((a, b) => Number(a.candidate) - Number(b.candidate) || b.programs - a.programs || a.name.localeCompare(b.name));
}

function report() {
  const rs = rows();
  const L = [];
  const p = (s = '') => L.push(s);
  const cat = rs.filter((r) => !r.candidate);
  p('# Gym Visual matching worksheet (male model)');
  p();
  p('> **Generated** by `node benchmarks/gym-visual-worksheet.js --write`. Roadmap 5.1.6-L procurement safeguard.');
  p('> One deduplicated list: every catalog exercise once, plus the seven catalog-audit candidates (pending).');
  p('> IDs come only from Gym Visual\'s own catalog (`benchmarks/gym-visual-matches.json`); none is guessed here.');
  p('> **No order is placed and nothing is bought without the owner\'s approval.**');
  p();
  p('| | Count |');
  p('|---|---|');
  p('| Catalog exercises | ' + cat.length + ' |');
  p('| Used by at least one Program | ' + cat.filter((r) => r.programs > 0).length + ' |');
  p('| Matched to a Gym Visual ID (exact) | ' + cat.filter((r) => r.status === 'exact').length + ' |');
  p('| Ambiguous (ID recorded, not complete) | ' + cat.filter((r) => r.status === 'ambiguous').length + ' |');
  p('| No suitable video (`none`) | ' + cat.filter((r) => r.status === 'none').length + ' |');
  p('| Flagged as possibly ambiguous | ' + cat.filter((r) => r.flags.length).length + ' |');
  p('| Audit candidates (match only if approved) | ' + (rs.length - cat.length) + ' |');
  p();
  p('**How to match:** search Gym Visual for the term, choose the **male model** animation, and record the ID');
  p('with the exact Gym Visual title in `benchmarks/gym-visual-matches.json`. Mark it `ambiguous` when the');
  p('closest video differs in any flagged detail, or `none` when nothing fits. Regenerate this file. An exercise');
  p('stays one row however many Programs use it, so it is bought once.');
  p();
  p('| # | Exercise | Equipment | Programs | Search term | Check | Gym Visual ID |');
  p('|---|---|---|---|---|---|---|');
  rs.forEach((r, i) => {
    const id = r.status === 'exact' ? r.match.id : r.status === 'ambiguous' ? r.match.id + ' (ambiguous)' :
      r.status === 'none' ? 'none (no match)' : r.status;
    p('| ' + (i + 1) + ' | ' + r.name + ' | ' + r.equipment + ' | ' + (r.candidate ? '—' : r.programs) + ' | ' + r.term +
      ' | ' + (r.flags.join('; ') || '—') + ' | ' + id + ' |');
  });
  p();
  return L.join('\n') + '\n';
}

if (require.main === module) {
  const out = report();
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(__dirname, '..', 'docs', 'gym-visual-worksheet.md'), out);
    console.log('wrote docs/gym-visual-worksheet.md');
  } else process.stdout.write(out);
}

module.exports = { rows, report, searchTerm, matchState, CANDIDATES };
