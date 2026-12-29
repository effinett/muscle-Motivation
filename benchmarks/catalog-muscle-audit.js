#!/usr/bin/env node
/* Muscle labels of the exercise catalog: proposed corrections and what each would
 * change. Nothing here is applied. It reads the offline snapshot, never a
 * database. Reasons and decisions: docs/exercise-muscle-audit.md.
 *
 *   node benchmarks/catalog-muscle-audit.js
 *
 * Every proposal only adds helpers. No main muscle changes, so no direct set moves.
 * A: the catalog already labels a sibling this way, so the row is an omission.
 * B: sound anatomy, but a wider change; decide separately. */
'use strict';
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');
const G = require('../muscle-groups.js');
const PV = require('../program-variants.js');
const ES = require('../exercise-substitution.js');

const PROPOSALS = [
  { set: 'A1', tier: 'A', why: 'Same movement as Glute Bridge and the other hip thrusts, which list hamstrings.',
    add: { 'Hip Thrust': ['Hamstrings'], 'Single-Leg Hip Thrust': ['Hamstrings', 'Core'] } },
  { set: 'A2', tier: 'A', why: 'A neutral grip loads the forearm flexor that Reverse Curl already lists.',
    add: { 'Hammer Curl': ['Forearms'] } },
  { set: 'A3', tier: 'A', why: 'Assisted Dip and Close-Grip Push-Up already list shoulders for the same press.',
    add: { Dips: ['Shoulders'], 'Bench Dip': ['Shoulders'], 'Close-Grip Bench Press': ['Shoulders'] } },
  { set: 'A4', tier: 'A', why: 'The lifter holds the same hinge as Stiff-Leg Deadlift and Good Morning, which list the back.',
    add: { 'Romanian Deadlift': ['Back'], 'Dumbbell Romanian Deadlift': ['Back'] } },
  { set: 'B1', tier: 'B', why: 'The front of the shoulder works in every chest press. Two rows say so and twelve do not.',
    add: Object.fromEntries(['Bench Press', 'Dumbbell Press', 'Push-Up', 'Smith Machine Bench Press', 'Decline Bench Press', 'Incline Push-Up', 'Knee Push-Up',
      'Band Chest Press', 'Wall Push-Up', 'Dumbbell Floor Press', 'Incline Bench Press', 'Incline Dumbbell Press'].map((n) => [n, ['Shoulders']])) },
  { set: 'B2', tier: 'B', why: 'Bent-knee, upright-torso pull with a real quad share; Sumo Deadlift already lists quads.',
    add: { 'Trap Bar Deadlift': ['Quads'] } },
  { set: 'B3', tier: 'B', why: 'Rows pull the upper arm back, which the rear shoulder does with the back.',
    add: Object.fromEntries(EXERCISE_CATALOG.filter((e) => e.movement_pattern === 'horizontal_pull' && e.primary_muscle === 'Back').map((e) => [e.name, ['Rear Delts']])) },
  { set: 'B4', tier: 'B', why: 'Raising the legs is hip flexion. Hip flexors are outside the twelve groups, so no total changes.',
    add: { 'Hanging Knee Raise': ['Hip Flexors'], 'Hanging Leg Raise': ['Hip Flexors'], 'Lying Leg Raise': ['Hip Flexors'], 'Sit-Up': ['Hip Flexors'] } },
];

const byName = new Map(EXERCISE_CATALOG.map((e) => [e.name, e]));
function applied(sets) {
  const add = {};
  PROPOSALS.filter((p) => sets.includes(p.set)).forEach((p) => Object.entries(p.add).forEach(([n, m]) => { add[n] = (add[n] || []).concat(m); }));
  return EXERCISE_CATALOG.map((e) => (add[e.name] ? { ...e, secondary_muscles: [...(e.secondary_muscles || []), ...add[e.name]] } : e));
}

// Which muscle group has a direct or assisting exercise at all.
function coverage(rows) {
  const out = Object.fromEntries(G.GROUPS.map((g) => [g.key, { direct: 0, assisting: 0 }]));
  const outside = {};
  rows.forEach((e) => {
    const meta = G.fromCatalog(e);
    G.GROUPS.forEach((g) => { const r = meta && G.role(meta, g.key); if (r) out[g.key][r]++; });
    if (G.groupOf(e.primary_muscle) == null) outside[e.primary_muscle] = (outside[e.primary_muscle] || 0) + 1;
  });
  return { groups: out, outside };
}

const metaOf = (rows) => Object.fromEntries(rows.map((e) => [e.id, { primary: e.primary_muscle, secondary: e.secondary_muscles || [], pattern: e.movement_pattern, difficulty: e.difficulty }]));

// Effective weekly volume in the Muscle Gain gym plan (the review baseline).
function programEffect(rows, cells) {
  const before = metaOf(EXERCISE_CATALOG), after = metaOf(rows), changes = {};
  Object.entries(cells).forEach(([cell, c]) => {
    const week = c.sessions.map((s) => ({ key: s.key, exercises: s.exercises }));
    const a = PV.evaluateWeek(week, before).muscles, b = PV.evaluateWeek(week, after).muscles;
    PV.GROUPS.forEach((g) => {
      if (a[g].direct !== b[g].direct) throw new Error('direct volume moved: ' + cell + ' ' + g);
      if (a[g].effective !== b[g].effective) (changes[g] = changes[g] || []).push([cell, a[g].effective, b[g].effective]);
    });
  });
  return changes;
}

// Swap suggestions: whose offered list, or order, would differ.
function swapEffect(rows) {
  const list = (cat, e) => { const r = ES.findSubstitutions({ exerciseId: e.id, name: e.name }, cat); return [r.best, r.other].map((x) => (x || []).map((c) => c.name)); };
  let order = 0, members = 0, first = 0;
  EXERCISE_CATALOG.forEach((e) => {
    const a = list(EXERCISE_CATALOG, e), b = list(rows, e);
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    order++;
    if (a[0][0] !== b[0][0]) first++;
    if (JSON.stringify(a.flat().sort()) !== JSON.stringify(b.flat().sort())) members++;
  });
  return { changed: order, membersChanged: members, firstChanged: first };
}

module.exports = { PROPOSALS, byName, applied, coverage, programEffect, swapEffect };

if (require.main === module) {
  const cells = JSON.parse(require('fs').readFileSync(require('./muscle-gain-baseline.js').FILE, 'utf8')).cells;
  const c = coverage(EXERCISE_CATALOG);
  console.log(EXERCISE_CATALOG.length + ' exercises');
  G.GROUPS.forEach((g) => console.log('  ' + g.label.padEnd(12) + String(c.groups[g.key].direct).padStart(3) + ' direct ' + String(c.groups[g.key].assisting).padStart(3) + ' assisting'));
  console.log('  outside the twelve groups:', JSON.stringify(c.outside));
  PROPOSALS.map((p) => [p.set, [p.set], Object.keys(p.add).length]).concat([['all A', PROPOSALS.filter((p) => p.tier === 'A').map((p) => p.set)], ['all', PROPOSALS.map((p) => p.set)]]).forEach(([label, sets, n]) => {
    const rows = applied(sets), prog = programEffect(rows, cells), s = swapEffect(rows);
    console.log(`\n${label}${n ? ' (' + n + ' rows)' : ''}: swaps ${s.changed} lists change, ${s.membersChanged} offer different exercises, ${s.firstChanged} first pick`);
    Object.entries(prog).forEach(([g, list]) => { const d = list.map(([, a, b]) => b - a); console.log(`  ${g}: effective sets +${Math.min(...d)} to +${Math.max(...d)} in ${list.length} of ${Object.keys(cells).length} weeks`); });
  });
}
