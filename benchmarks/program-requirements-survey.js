#!/usr/bin/env node
/* All-Program exercise requirements survey (roadmap 5.1.6-L procurement safeguard,
 * 4.3.9H; owner 2026-12-06: prioritise, do not wait for every adaptive Program).
 *
 * For every Program with Routines (benchmarks/program-exercises-2026-12-06.json,
 * read from production), every prescribed exercise is checked against four
 * setups:
 *   C  reference home kit   dumbbells + adjustable bench + bands + door anchor + sliders
 *   D  fully equipped home  C + pull-up bar + step
 *   A  dumbbells only
 *   BW no equipment         the reviewed equipment-free allowlist
 * using the shared rules only: program-variants.js (who can do what with which
 * equipment) and exercise-core.js classifySuitability (can B replace A?). When
 * an exercise can't be done in a setup, the best stand-in the catalog already
 * has is its suitability class: direct / close (a genuine substitute), related
 * (a restructure the author must approve) or none.
 *
 * A "gap" is a prescribed exercise with no direct or close stand-in in a setup
 * the Program is expected to support. Gaps are where catalog additions (and so
 * demo videos) may be needed. This is an automated first pass for trainer
 * review, not a final list: a related stand-in may be an approved restructure,
 * and some gaps are genuinely equipment limits with no honest home equivalent.
 *
 *   node benchmarks/program-requirements-survey.js           print the report
 *   node benchmarks/program-requirements-survey.js --write   write docs/…-survey.md
 */
'use strict';

const fs = require('fs');
const path = require('path');
const PV = require('../program-variants.js');
const EX = require('../exercise-core.js');
// The survey describes the LIVE catalog (177 rows). Release 3 is a draft until its migration is applied;
// when it is, drop withoutRelease3 here and regenerate the committed survey (--write).
const EXERCISE_CATALOG = require('./home-catalog-additions-3.js').withoutRelease3(require('./exercise-fixtures.js').EXERCISE_CATALOG);
const PROGRAMS = require('./program-exercises-2026-12-06.json');

const BY_ID = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
const CONFIG = Object.fromEntries(PV.TEST_CONFIGURATIONS.map((c) => [c.id, c.items]));
const SETUPS = [
  { id: 'C', label: 'Reference home kit', setup: 'home', items: CONFIG.C },
  { id: 'D', label: 'Fully equipped home', setup: 'home', items: CONFIG.D },
  { id: 'A', label: 'Dumbbells only', setup: 'home', items: CONFIG.A },
  { id: 'BW', label: 'No equipment', setup: 'bodyweight', items: [] }
];
// Which setups each Program is expected to support or evaluate (owner direction
// 2026-12-06). The gym setup is each gym Program's own and is not surveyed here.
// Never force a Program to support an equipment combination that compromises its
// training purpose: where a setup is not viable, recommend a more suitable Program.
const EXPECTED = {
  muscle_gain: ['C', 'D', 'A'],                 // gym + equipped home, dumbbells-only where viable
  advanced_muscle: ['C', 'D', 'A'],             // same
  fat_loss_blueprint: ['C', 'D', 'A', 'BW'],    // evaluate gym, home and equipment-free
  glute_builder: ['C', 'D', 'A', 'BW'],         // same
  advanced_fat_loss: ['C', 'D'],                // gym + equipped home
  home_strength: ['C', 'D', 'A'],               // equipped home incl. dumbbells-only; no equipment-free version
  advanced_home_strength: ['C', 'D', 'A'],      // same
  bodyweight_fat_loss: ['BW'],                  // genuinely equipment-free: every exercise must pass BW
  bodyweight_foundations: ['BW']                // same
};
const RANK = { direct: 0, close: 1, related: 2, not_replacement: 3 };
const NON_STRENGTH = new Set(['mobility', 'gait', 'breathing', 'stretch']);

function allowed(id, s) {
  const inv = PV.normalizeInventory(s.items);
  return PV.allowedInSetup(id, s.setup, inv);
}

function standIn(src, s) {
  let best = null;
  for (const cand of EXERCISE_CATALOG) {
    if (cand.id === src.id || cand.is_active === false || !allowed(cand.id, s)) continue;
    const c = EX.classifySuitability(src, cand).class;
    if (c === 'not_replacement') continue;
    if (!best || RANK[c] < RANK[best.class] || (RANK[c] === RANK[best.class] && best.names.length < 3)) {
      if (!best || RANK[c] < RANK[best.class]) best = { class: c, names: [] };
      best.names.push(cand.name);
    }
  }
  return best || { class: 'none', names: [] };
}

function survey() {
  const programs = Object.keys(PROGRAMS).filter((k) => k[0] !== '_');
  const rows = [];            // per program × exercise × setup
  const gaps = new Map();     // exercise id → { name, setups:Set, programs:Set, related:[] }
  for (const slug of programs) {
    for (const id of PROGRAMS[slug]) {
      const ex = BY_ID.get(id);
      if (!ex) throw new Error('unknown exercise ' + id + ' in ' + slug);
      for (const s of SETUPS) {
        if (allowed(id, s)) { rows.push({ slug, id, setup: s.id, result: 'as written' }); continue; }
        const b = standIn(ex, s);
        rows.push({ slug, id, setup: s.id, result: b.class, names: b.names });
        const expected = (EXPECTED[slug] || []).includes(s.id);
        if (expected && (b.class === 'related' || b.class === 'none')) {
          const g = gaps.get(id) || { name: ex.name, pattern: ex.movement_pattern, muscle: ex.primary_muscle,
            equipment: ex.equipment, setups: new Set(), programs: new Set(), related: new Set() };
          g.setups.add(s.id); g.programs.add(slug);
          if (b.class === 'related') b.names.forEach((n) => g.related.add(n));
          gaps.set(id, g);
        }
      }
    }
  }
  return { programs, rows, gaps };
}

function report() {
  const { programs, rows, gaps } = survey();
  const lines = [];
  const p = (s = '') => lines.push(s);
  p('# All-Program exercise requirements survey (automated first pass)');
  p();
  p('> **Generated** by `node benchmarks/program-requirements-survey.js --write` from the Programs\' current');
  p('> Routines (`benchmarks/program-exercises-2026-12-06.json`, read from production 2026-12-06) and the');
  p('> live 177-exercise catalog, using only the shared rules (`program-variants.js` equipment requirements,');
  p('> `exercise-core.js` suitability). **For trainer review; nothing is decided by it.** Owner direction');
  p('> (2026-12-06): finish the requirements early so the Gym Visual bulk order can be finalised without');
  p('> waiting for every adaptive Program to be built and without duplicate purchases.');
  p();
  p('## 1. How to read it');
  p();
  p('Setups: **C** reference home kit (dumbbells, adjustable bench, bands, door anchor, sliders) · **D** fully');
  p('equipped home (C + pull-up bar + step) · **A** dumbbells only · **BW** no equipment (the reviewed');
  p('equipment-free list). For each prescribed exercise that can\'t be done in a setup, the best stand-in');
  p('already in the catalog is classified **direct / close** (a genuine substitute), **related** (a');
  p('restructure the author must approve) or **none**. A **gap** is an exercise with no direct or close');
  p('stand-in in a setup the Program is expected to support (§4). Gaps are where catalog additions, and');
  p('so demo videos, may be needed; some are honest equipment limits with no home equivalent.');
  p();
  p('## 2. Summary by Program');
  p();
  p('| Program | Exercises | Setups expected | Not possible as written (per setup) | Gaps (no direct/close stand-in) |');
  p('|---|---|---|---|---|');
  for (const slug of programs) {
    const exp = EXPECTED[slug] || [];
    const per = SETUPS.map((s) => s.id + ' ' + rows.filter((r) => r.slug === slug && r.setup === s.id && r.result !== 'as written').length).join(' · ');
    const g = rows.filter((r) => r.slug === slug && exp.includes(r.setup) && (r.result === 'related' || r.result === 'none'));
    p('| `' + slug + '` | ' + PROGRAMS[slug].length + ' | ' + (exp.join(', ') || '— (already equipment-free)') + ' | ' + per + ' | ' + g.length + ' |');
  }
  p('| `home_fat_loss` | — | C, D, A, BW (evaluate) | not authored yet (4.3.9-L) | requirements set at document level: `docs/home-fat-loss-exercise-requirements.md` |');
  p();
  p('## 3. Gap list — candidate catalog work (deduplicated across Programs)');
  p();
  p('Sorted by how many Programs need it. "Related now" lists what the catalog can already offer as a');
  p('restructure. Each row needs a trainer decision: add an exercise (catalog release 3 + a demo video),');
  p('accept the related restructure, or accept an honest equipment limit.');
  p();
  p('| Exercise as written | Pattern | Programs | Setups | Related now |');
  p('|---|---|---|---|---|');
  const sorted = Array.from(gaps.values()).sort((a, b) => b.programs.size - a.programs.size || a.name.localeCompare(b.name));
  for (const g of sorted) {
    const strength = !NON_STRENGTH.has(g.pattern);
    if (!strength) continue;
    p('| ' + g.name + ' (' + g.equipment + ') | ' + g.pattern + ' | ' + g.programs.size + ': ' + Array.from(g.programs).sort().join(', ') +
      ' | ' + Array.from(g.setups).sort().join(', ') + ' | ' + (Array.from(g.related).slice(0, 3).join(', ') || '—') + ' |');
  }
  p();
  p('**' + sorted.length + ' distinct gap exercises** across ' + programs.length + ' Programs. Muscle Gain\'s have authored');
  p('answers already (the reviewed Phase 4 options, fallbacks and approved restructures); they are listed so');
  p('the same answers can be reused by the other Programs.');
  p();
  p('### 3a. First-pass candidates (for the comprehensive catalog audit — not decisions)');
  p();
  p('| Gap | Proposal | Why |');
  p('|---|---|---|');
  p('| Face Pull (4 Programs, every home setup) | **Candidate:** band face pull (door anchor high) | Only related answers today (Rear Delt Fly, Band Pull-Apart); a band version keeps the movement for C and D |');
  p('| Cable Kickback (Glute Builder, every home setup) | **Candidates:** band glute kickback (ankle loop or anchor low); bodyweight donkey kick | No home answer at all today |');
  p('| Standing / Seated Hip Abduction (A, BW) | **Candidate:** side-lying hip abduction (bodyweight) | Abduction is central to Glute Builder; nothing equipment-free covers it |');
  p('| Cable Fly / Pec Deck (A) | **Candidate:** floor dumbbell fly | Dumbbell Fly needs a bench; the floor version suits dumbbells-only |');
  p('| Romanian Deadlift, Cable Pull-Through, Kettlebell Swing, Trap Bar Deadlift (BW) | **Candidates:** bodyweight good morning; bodyweight single-leg RDL | No equipment-free hinge; low load, so mainly for fat-loss and glute versions |');
  p('| Lat Pulldown, Chin-Up, Pull-Up (A, BW) | **Accept the limit**; reuse Muscle Gain\'s authored answer (rows) | No safe equipment-free vertical pull; door and towel rows are a safety risk |');
  p('| Rows, curls, raises, triceps work (BW) | **Accept the limit**; where it defeats the Program\'s purpose, recommend a more suitable Program instead | Equipment-free isolation for these muscles is weak. No equipment-free version is planned for the muscle, Advanced Fat Loss or Home Strength Programs |');
  p('| Leg Extension (A) | **Accept the limit** (Muscle Gain already restructures it) | A sissy squat is advanced and knee-demanding |');
  p();
  p('Owner direction 2026-12-06: all seven candidates go into the comprehensive catalog audit, which judges');
  p('movement quality, equipment needs, progression potential and overlap with what the catalog has, before');
  p('any is approved. Genuine equipment limits are accepted rather than covered by false substitutes. Approved');
  p('additions go to catalog release 3 and the Gym Visual list, so each is bought once.');
  p();
  p('## 4. Expected setups per Program (owner direction 2026-12-06)');
  p();
  p('| Program | Setups | Direction |');
  p('|---|---|---|');
  p('| `muscle_gain`, `advanced_muscle` | Gym; C, D; A where viable | Gym and equipped home, including dumbbells-only where it keeps the Program\'s purpose. No equipment-free version |');
  p('| `fat_loss_blueprint`, `glute_builder` | Gym; C, D, A, BW evaluated | Evaluate gym, home and equipment-free versions |');
  p('| `advanced_fat_loss` | Gym; C, D | Gym and equipped home |');
  p('| `home_strength`, `advanced_home_strength` | C, D, A | Equipped home, including dumbbells-only. Equipment-free versions are not forced |');
  p('| `home_fat_loss` | C, D, A, BW evaluated | Evaluate equipped and equipment-free (not authored yet) |');
  p('| `bodyweight_foundations`, `bodyweight_fat_loss` | BW | Genuinely equipment-free: every prescribed exercise must pass the BW check |');
  p();
  p('**Principle (owner, 2026-12-06):** never force a Program to support an equipment combination that');
  p('compromises its fundamental training purpose. Where a setup is not viable, the right answer is to');
  p('recommend a more suitable Program for that person, not to fill the session with weak substitutes. A gap');
  p('in a setup marked "where viable" or "evaluated" can therefore be resolved by declaring that setup not');
  p('offered for the Program.');
  p();
  p('If the owner changes these expectations, rerun the survey: the gap list follows.');
  p();
  p('## 5. Catalog coverage today (177 exercises)');
  p();
  const eqs = Array.from(new Set(EXERCISE_CATALOG.map((e) => e.equipment))).sort();
  const pats = Array.from(new Set(EXERCISE_CATALOG.map((e) => e.movement_pattern || '—'))).sort();
  p('| Pattern | ' + eqs.join(' | ') + ' | Total |');
  p('|---|' + eqs.map(() => '---').join('|') + '|---|');
  for (const pt of pats) {
    const n = (eq) => EXERCISE_CATALOG.filter((e) => (e.movement_pattern || '—') === pt && e.equipment === eq).length;
    p('| ' + pt + ' | ' + eqs.map((eq) => n(eq) || '·').join(' | ') + ' | ' + EXERCISE_CATALOG.filter((e) => (e.movement_pattern || '—') === pt).length + ' |');
  }
  p();
  p('This is the baseline for the comprehensive catalog audit (QA-09), which also covers custom routines');
  p('and Quick Sessions, not only Program needs.');
  p();
  p('## 6. Full matrix');
  p();
  for (const slug of programs) {
    p('### `' + slug + '`');
    p();
    p('| Exercise | ' + SETUPS.map((s) => s.id).join(' | ') + ' |');
    p('|---|' + SETUPS.map(() => '---').join('|') + '|');
    for (const id of PROGRAMS[slug].slice().sort((a, b) => BY_ID.get(a).name.localeCompare(BY_ID.get(b).name))) {
      const cells = SETUPS.map((s) => {
        const r = rows.find((x) => x.slug === slug && x.id === id && x.setup === s.id);
        return r.result === 'as written' ? '✓' : r.result + (r.names && r.names.length ? ': ' + r.names.slice(0, 2).join(', ') : '');
      });
      p('| ' + BY_ID.get(id).name + ' | ' + cells.join(' | ') + ' |');
    }
    p();
  }
  return lines.join('\n') + '\n';
}

module.exports = { survey, report, SETUPS, EXPECTED };

if (require.main === module) {
  const out = report();
  if (process.argv.includes('--write')) {
    const f = path.join(__dirname, '..', 'docs', 'program-exercise-requirements-survey.md');
    fs.writeFileSync(f, out);
    console.log('wrote ' + path.relative(process.cwd(), f));
  } else process.stdout.write(out);
}
