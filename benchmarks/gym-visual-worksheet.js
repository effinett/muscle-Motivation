#!/usr/bin/env node
/* Gym Visual procurement worksheet. Regenerate with
 * node benchmarks/gym-visual-worksheet.js --write
 * Source and review criteria appear in the generated report.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');
const PROGRAMS = require('./program-exercises-2026-12-06.json');
const MATCHES = require('./gym-visual-matches.json');

// Six of the original seven audit candidates entered the catalog in release 3.
// Keep the unresolved variation separate from the dumbbell exercise.
const CANDIDATES = [
  { name: 'Bodyweight Single-Leg Romanian Deadlift', equipment: 'Bodyweight', pattern: 'hinge' },
  ...require('./home-catalog-additions-4.js').ROWS.filter(e => !EXERCISE_CATALOG.some(x => x.id === e.id))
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
  if (!/^\d{6,7}$/.test(rec.id) || typeof rec.id !== 'string') return 'to match';
  if (rec.status === 'ambiguous') return 'ambiguous';
  return rec.status === 'exact' && rec.motionReviewed === true ? 'exact' : 'to match';
}

// Include ability-gated alternatives even if a default simulated member
// never gets them. Walk the stored rows, including nested beginner options.
function homeIds(variants) {
  const ids = new Set();
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (Object.hasOwn(value, 'exercise_id')) ids.add(value.exercise_id);
    Object.values(value).forEach(visit);
  }
  for (const row of variants) {
    visit(row.exercises);
    visit(row.slotSpec);
    visit(row.lengthPlan);
  }
  return ids;
}
const home = homeIds(require('./muscle-gain-home-applied-p5_4.json').rows);

function rows() {
  const used = new Map();
  for (const [slug, ids] of Object.entries(PROGRAMS)) if (Array.isArray(ids)) ids.forEach((id) => {
    if (!used.has(id)) used.set(id, new Set()); used.get(id).add(slug);
  });
  const known = new Set(EXERCISE_CATALOG.map(e => e.id));
  for (const id of [...used.keys(), ...home, ...Object.keys(MATCHES)]) {
    if (!known.has(id)) throw new Error('Unknown exercise ID in worksheet inputs: ' + id);
  }
  const out = EXERCISE_CATALOG.map((e) => ({
    key: e.id, home: home.has(e.id), name: e.name, equipment: e.equipment, pattern: e.movement_pattern || '—',
    programs: used.has(e.id) ? used.get(e.id).size : 0, term: searchTerm(e.name, e.equipment),
    flags: flags(e), status: matchState(MATCHES[e.id]), match: MATCHES[e.id] || null, candidate: false
  }));
  CANDIDATES.forEach((c) => out.push({ key: c.id || 'candidate:' + c.name, name: c.name, equipment: c.equipment, pattern: c.pattern,
    programs: 0, term: searchTerm(c.name, c.equipment), flags: flags({ name: c.name, equipment: c.equipment }),
    status: c.id ? 'release 4 proposal' : 'pending audit', match: null, candidate: true }));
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
  p('> Program counts use the December 6, 2026 routine snapshot. Refresh published routines and adaptive substitutions before ordering. This snapshot cannot certify live coverage.');
  p('> IDs come only from Gym Visual\'s own catalog (`benchmarks/gym-visual-matches.json`); none is guessed here.');
  p('> **No order is placed and nothing is bought without the owner\'s approval.**');
  p();
  p('| | Count |');
  p('|---|---|');
  p('| Catalog exercises | ' + cat.length + ' |');
  const used = cat.filter(r => r.programs > 0);
  p('| Exercises in the Program snapshot | ' + used.length + ' |');
  p('| Snapshot exercises with a candidate or reviewed ID | ' + used.filter(r => ['ambiguous', 'exact'].includes(r.status)).length + ' |');
  const combined = cat.filter(r => r.home || r.programs);
  const proposed = combined.filter(r => ['ambiguous', 'exact'].includes(r.status));
  p('| Stored Muscle Gain home options including ability gates | ' + home.size + ' |');
  p('| Unique exercises across both snapshots | ' + combined.length + ' |');
  p('| Combined exercises with candidate or reviewed video | ' + proposed.length + ' |');
  p('| Combined exercises with motion reviewed | ' + proposed.filter(r => r.status === 'exact').length + ' |');
  const ids = cat.filter(r => r.match?.id).map(r => r.match.id);
  p('| Distinct video references across the catalog | ' + new Set(ids).size + ' |');
  p('| Snapshot exercises with a reviewed match | ' + used.filter(r => r.status === 'exact').length + ' |');
  p('| Still to match in the catalog | ' + cat.filter(r => r.status === 'to match').length + ' |');
  p('| Matched to a Gym Visual ID (exact) | ' + cat.filter((r) => r.status === 'exact').length + ' |');
  p('| Ambiguous (ID recorded, not complete) | ' + cat.filter((r) => r.status === 'ambiguous').length + ' |');
  p('| No suitable video (`none`) | ' + cat.filter((r) => r.status === 'none').length + ' |');
  p('| Flagged as possibly ambiguous | ' + cat.filter((r) => r.flags.length).length + ' |');
  p('| Audit candidates (match only if approved) | ' + (rs.length - cat.length) + ' |');
  p();
  p('**Source** — [Exercise spreadsheet](https://docs.google.com/spreadsheets/d/1dUMCUSk8rqPoLZ5Xltg7shqgfqyHfALq/edit) · [Video gallery](https://gymvisual.com/12-videos), Videos tab, male model, checked December 27, 2026. Preserve leading zeros. The URL number is not the video reference.');
  p();
  p('**Review** — Look up the video ID and compare movement, equipment, position and range of motion. Keep uncertain choices ambiguous. Only set `status` to `exact` with `motionReviewed` true after visual verification. Record missing variants as `none`. Edit the JSON by exercise ID and regenerate this report.');
  p();
  p('Gym Visual confirmed its commercial license covers paid subscription web and mobile apps. Keep purchase and license records for each selected asset before publication. Deduplicate approved IDs before requesting the bulk order.');
  p();
  p('**Snapshot gaps** — ' + (used.filter(r => r.status === 'to match').map(r => r.name).join(', ') || 'None'));
  p();
  p('**Combined gaps** — ' + (combined.filter(r => !proposed.includes(r)).map(r => r.name).join(', ') || 'None'));
  p();
  p('The second snapshot covers the 13 stored Muscle Gain home variants (p5_4), including conditional substitutions. These are potential requirements. Selection depends on equipment, ability, experience and duration.');
  p();
  p('### Priority motion checks');
  p();
  p('These title matches need a visual comparison before any order. Reject a clip when its posture, support or movement differs from the prescribed exercise.');
  p();
  const previews = {
    'Hamstring Stretch': '9422-hamstring-stretch',
    'Dumbbell Lying on Floor Chest Press': '8012-dumbbell-lying-on-floor-chest-press',
    'Dumbbell Pullover on floor': '9772-dumbbell-pullover-on-floor',
    'Dumbbell Standing Single Leg Calf Raise': '12865-dumbbell-standing-single-leg-calf-raise',
    'Sliding Leg Curl on Floor with Towel': '7628-sliding-leg-curl-on-floor-with-towel'
  };
  p('Preview links open possible matches by title. Confirm the model and reference before ordering.');
  p();
  for (const r of combined.filter(r => r.status === 'ambiguous' && r.match?.check)) {
    const page = previews[r.match.title];
    const link = page ? ' [Preview](https://gymvisual.com/videos/' + page + '.html)' : '';
    p('- **' + r.name + '** · ' + r.match.id + ' · ' + r.match.title + ' — ' + r.match.check + '.' + link);
  }
  p();
  p('### Catalog review');
  p();
  for (const ref of new Set(ids)) {
    const shared = cat.filter(r => r.match?.id === ref);
    if (shared.length > 1) p('**Shared reference ' + ref + '** — ' + shared.map(r => r.name).join(', ') + '. Verify both before ordering.');
  }
  p();
  p('| # | Exercise | Equipment | Programs | Search term | Check | Gym Visual ID | Exercise ID |');
  p('|---|---|---|---|---|---|---|---|');
  rs.forEach((r, i) => {
    const id = r.status === 'exact' ? r.match.id : r.status === 'ambiguous' ? r.match.id + ' (ambiguous)' :
      r.status === 'none' ? 'none (no match)' : r.status;
    if (r.match?.check) r.flags.push(r.match.title + ' — ' + r.match.check);
    if (r.match?.equipment && r.match.equipment !== r.equipment) r.flags.push('vendor equipment ' + r.match.equipment);
    p('| ' + (i + 1) + ' | ' + r.name + ' | ' + r.equipment + ' | ' + (r.candidate ? '—' : r.programs) + ' | ' + r.term +
      ' | ' + (r.flags.join('; ') || '—') + ' | ' + id + ' | ' + r.key + ' |');
  });
  p();
  return L.join('\n');
}

if (require.main === module) {
  const out = report();
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(__dirname, '..', 'docs', 'gym-visual-worksheet.md'), out);
    console.log('wrote docs/gym-visual-worksheet.md');
  } else process.stdout.write(out);
}

module.exports = { homeIds, rows, report, searchTerm, matchState, CANDIDATES };
