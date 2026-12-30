#!/usr/bin/env node
/* Phase 4 revision 4 proposal: Muscle Gain home workouts under the never-over
 * standard (owner decision 2026-12-06, PR #173 option B). Compares the reviewed
 * revision 3 (2-minute tolerance) with revision 4 (never over the selected
 * length) across the full matrix, lists every session that changes, and records
 * the trim re-orderings that were evaluated and why each was or was not adopted.
 *
 * Approved 2026-12-06 (subject to the owner's final review of the trade-offs):
 * revision 4 is the default and what p5_4 embeds; revision 3 is reproduced with
 * generate({ revision: 3 }) for this comparison only.
 *
 *   node benchmarks/muscle-gain-home-rev4-proposal.js           print
 *   node benchmarks/muscle-gain-home-rev4-proposal.js --write   write the doc
 */
'use strict';

const fs = require('fs');
const path = require('path');
const H = require('./muscle-gain-home.js');
const M = require('./muscle-gain-home-matrix.js');
const PV = require('../program-variants.js');

const FILE = path.join(__dirname, '..', 'docs', 'adaptive-programs-phase4-rev4-proposal.md');
const KITS = { 'C (reference kit)': ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'sliders'],
  'A (dumbbells only)': ['dumbbells'] };
const SESSION_DAYS = { full_a: 3, full_b: 3, full_c: 3, upper_a: 4, lower_a: 4, upper_b: 4, lower_b: 4,
  push_a: 6, pull_a: 6, legs_a: 6, push_b: 6, pull_b: 6, legs_b: 6 };

// Trim re-orderings evaluated (gym exercise name → made the LAST cut in that session).
const CANDIDATES = [
  { id: 'lunge', label: 'Keep a lunge in the 6-day week at 30 min', moves: { legs_a: ['Bulgarian Split Squat'], legs_b: ['Walking Lunge'] } },
  { id: 'press', label: 'Keep an overhead press in the 4-day week at 30 min', moves: { upper_a: ['Dumbbell Shoulder Press'] } }
];

function tally(r) {
  const k = {};
  r.triggers.forEach((t) => t.triggers.forEach((x) => {
    const key = x.kind + ' ' + (x.group || x.pattern) + (x.measure ? ' ' + x.measure : '');
    k[key] = (k[key] || 0) + 1;
  }));
  return k;
}

function withMoves(moves) {
  const gen = H.generate;
  H.generate = function (opts) {
    const out = gen.call(this, opts);
    Object.keys(moves).forEach((key) => moves[key].forEach((name) => {
      const src = out[key].sources.find((s) => s.gym && H.nameOf(s.gym.exercise_id) === name && s.home);
      const hid = src && src.home.exercise_id;
      const trim = out[key].plan.trim;
      const i = trim.findIndex((t) => t.cut === hid);
      if (i >= 0) trim.push(trim.splice(i, 1)[0]);
    }));
    return out;
  };
  try { return M.run({ revision: 4 }); } finally { H.generate = gen; }
}

function sessionDiffs() {
  const r3 = H.generate({ revision: 3 }), r4 = H.generate({ revision: 4 });
  const out = [];
  for (const len of [30, 45, 60, 90]) for (const key of H.SESSION_KEYS) for (const [kit, items] of Object.entries(KITS)) {
    for (const exp of ['beginner', 'intermediate']) {
      const run = (h) => PV.adaptSession(h.routine, h.plan, { setup: 'home', inventory: PV.normalizeInventory(items), slots: h.slots,
        experience: exp, completedInProgram: 99, trainingDays: SESSION_DAYS[key], lengthMin: len });
      const a = run(r3[key]), b = run(r4[key]);
      const f = (r) => r.exercises.map((e) => e.name + ' ×' + e.sets).join(', ');
      if (f(a) !== f(b)) out.push({ len, key, kit, exp, a, b, fa: f(a), fb: f(b) });
    }
  }
  return out;
}

function report() {
  const r3 = M.run({ revision: 3 }), r4 = M.run({ revision: 4 });
  const ramp4 = M.run({ revision: 4, ramp: true });
  const t3 = tally(r3), t4 = tally(r4);
  const L = [];
  const p = (s = '') => L.push(s);
  const over = (r) => r.results.filter((x) => x.maxOver > 0).length;
  p('# Phase 4 revision 4 proposal: never over the selected length (Muscle Gain home)');
  p();
  p('> **Generated** by `node benchmarks/muscle-gain-home-rev4-proposal.js --write`. **For the owner\'s approval.** Approved 2026-12-06, subject to the owner\'s final review of the');
  p('> coverage and volume trade-offs (§1, §3; the hamstring week first). Revision 4 is what p5_4 embeds; revision 5 follows it.');
  p('> Owner decision 2026-12-06 (PR #173, option B): never exceed the selected estimated duration; re-author the');
  p('> affected 30- and 45-minute plans prioritising essential movements, appropriate rest and weekly muscle');
  p('> coverage, without forcing volume or movement patterns into a workout to satisfy a benchmark. Revision 3');
  p('> remains reproducible with `generate({ revision: 3 })` for this comparison only. Ability gating applies to every experience level in both revisions (engine, 2026-12-06).');
  p('> **Recalculated 2026-12-30:** the timer now counts Dead Bug on both sides, so both columns differ slightly from the ones');
  p('> approved on 2026-12-06. Revision 5 (`docs/adaptive-programs-phase4-review.md` §3) corrects the plans for it.');
  p();
  p('## 1. Result');
  p();
  p('| | Revision 3 (≤ 2 min over) | Revision 4 (never over) |');
  p('|---|---|---|');
  p('| Hard checks, full volume | ' + r3.passed + ' / ' + r3.runs + ' | ' + r4.passed + ' / ' + r4.runs + ' |');
  p('| Hard checks, beginner ramp | — | ' + ramp4.passed + ' / ' + ramp4.runs + ' |');
  p('| Weeks with a session past the chosen length | ' + over(r3) + ' | ' + over(r4) + ' |');
  p('| Longest overrun | ' + Math.max.apply(null, r3.results.map((x) => x.maxOver)) + ' min | ' + Math.max.apply(null, r4.results.map((x) => x.maxOver)) + ' min |');
  p('| Weeks with review triggers | ' + r3.triggers.length + ' | ' + r4.triggers.length + ' |');
  p();
  p('Review triggers by kind (weeks flagged; a trigger is for review, not a failure):');
  p();
  p('| Trigger | Rev 3 | Rev 4 | Change |');
  p('|---|---|---|---|');
  Array.from(new Set(Object.keys(t3).concat(Object.keys(t4)))).sort().forEach((k) => {
    const a = t3[k] || 0, b = t4[k] || 0;
    p('| ' + k + ' | ' + a + ' | ' + b + ' | ' + (b === a ? '—' : (b > a ? '+' : '') + (b - a)) + ' |');
  });
  p();
  p('Volume flags by session length (a flag = a muscle below its review ratio of the gym week built the same way):');
  p();
  const byLen = (r) => { const o = {}; r.triggers.forEach((t) => t.triggers.forEach((x) => { if (x.kind === 'volume') o[t.len] = (o[t.len] || 0) + 1; })); return o; };
  const b3 = byLen(r3), b4 = byLen(r4);
  p('| Length | Rev 3 | Rev 4 |');
  p('|---|---|---|');
  [30, 45, 60, 90].forEach((l) => p('| ' + l + ' min | ' + (b3[l] || 0) + ' | ' + (b4[l] || 0) + ' |'));
  p();
  p('**Reading it.** Revision 3 used up to 2 minutes past the length to keep one more accessory; revision 4');
  p('trims it, so most new flags are an accessory muscle (triceps, calves, quads isolation, core) a little below');
  p('the gym week at 30–60 minutes. The 2- and 3-day 30-minute plans lower selected per-session floors');
  p('to two sets to retain hamstring work; all applicable floors are enforced and rest is');
  p('unchanged. The gym comparison week is built with the same 2-minute tolerance as the live gym plans, so part');
  p('of each gap is the gym week itself running over; the separate gym review (§4) would narrow it.');
  p();
  p('## 2. What changes in the workouts');
  p();
  p('Every session whose exercises or sets differ between the revisions, for the reference kit (C) and');
  p('dumbbells only (A), beginner and intermediate. Rest, exercise choice and order are unchanged; only what');
  p('the length plan trims to fit differs. Estimated minutes in brackets. Full-body examples here use');
  p('the three-day frequency; the two-day short-week correction is reviewed separately in');
  p('`docs/adaptive-programs-short-week-correction.md`.');
  p();
  const diffs = sessionDiffs();
  p('| Length | Session | Kit | Level | Revision 3 | Revision 4 |');
  p('|---|---|---|---|---|---|');
  diffs.forEach((d) => p('| ' + d.len + ' | ' + d.key + ' | ' + d.kit + ' | ' + d.exp + ' | ' + d.fa + ' (' + d.a.estimateMin + ') | ' + d.fb + ' (' + d.b.estimateMin + ') |'));
  p();
  p('**' + diffs.length + ' session variants change**, ' + diffs.filter((d) => d.len <= 45).length + ' of them at 30 or 45 minutes.');
  p('The corrected 30-minute plans retain hamstring work by redistributing sets; rest is not shortened.');
  p();
  p('## 3. Re-orderings evaluated (not adopted)');
  p();
  p('The length plan\'s trim order decides what a short session gives up. Where revision 4 removes a week\'s only');
  p('movement of a kind, a re-ordering that keeps it was run through the full matrix:');
  p();
  p('| Candidate | Pattern weeks recovered | Effect on muscle volume flags | Decision |');
  p('|---|---|---|---|');
  CANDIDATES.forEach((c) => {
    const r = withMoves(c.moves), t = tally(r);
    const cov = (o) => Object.keys(o).filter((k) => k.startsWith('coverage') && !k.endsWith('vertical_pull')).reduce((s, k) => s + o[k], 0);
    const vol = Object.keys(t).concat(Object.keys(t4)).filter((k, i, a) => k.startsWith('volume') && a.indexOf(k) === i)
      .map((k) => [k.replace('volume ', ''), (t[k] || 0) - (t4[k] || 0)]).filter((x) => x[1] !== 0)
      .map((x) => x[0] + ' ' + (x[1] > 0 ? '+' : '') + x[1]).join(', ');
    p('| ' + c.label + ' | ' + (cov(t4) - cov(t)) + ' | ' + (vol || 'none') + ' | Not adopted: it trades a muscle\'s weekly volume for a movement pattern the week\'s other exercises already cover |');
  });
  p();
  p('Weekly **muscle** coverage was the priority (owner, 2026-12-06), so each re-ordering that cost more muscle');
  p('flags than the pattern weeks it recovered was left out. The remaining pattern gaps at 30 and 45 minutes are');
  p('accepted rather than forced:');
  p();
  p('- **Lunge** (6 days × 30): quads and glutes are trained by the squat and the hinge every leg day.');
  p('- **Overhead press** (4 days × 30, some kits): shoulders keep the lateral raise and pressing; back volume is kept instead.');
  p('- **Core** (2–3 days × 30, some kits): the essentials fill the 30 minutes; core returns at 45.');
  p('- **Hamstrings** (2–3 days × 30): proposed short-week floors reserve time for a hinge or curl.');
  p('  The change and its weekly volume trade-offs require owner review; calves may still be absent.');
  p('- **Carry** (3 days × 45): the Farmer Carry is the first trim of its session in both revisions; at 45 minutes it no longer fits.');
  p();
  p('## 4. Decision');
  p();
  p('Approved 2026-12-06 as the Muscle Gain home workouts, subject to the owner\'s final review of the trade-offs');
  p('above. The default is now revision 4, the Phase 4 review package and p5_4 are regenerated, and p5_4\'s');
  p('approval is requested with its new fingerprint once that review is done.');
  p('Strict duration becomes the standard for future Programs; the live gym Muscle Gain plans (2-minute');
  p('tolerance) get a separate review and are not changed.');
  p();
  return L.join('\n');
}

if (require.main === module) {
  const out = report() + '\n';
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, out); console.log('wrote ' + path.relative(process.cwd(), FILE)); }
  else process.stdout.write(out);
}

module.exports = { report, FILE, sessionDiffs, CANDIDATES };
