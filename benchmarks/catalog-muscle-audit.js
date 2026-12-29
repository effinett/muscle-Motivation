#!/usr/bin/env node
/* Muscle labels of the exercise catalog: proposed corrections and what each would
 * change. Nothing here is applied. It reads the offline snapshot, never a
 * database. Reasons and decisions: docs/exercise-muscle-audit.md.
 *
 *   node benchmarks/catalog-muscle-audit.js          the sets, together
 *   node benchmarks/catalog-muscle-audit.js --each   the 33 undecided rows, one at a time, and every table in the doc
 *   node benchmarks/catalog-muscle-audit.js --adaptive      the adaptive home plan reviewed with the new labels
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
  { set: 'A2', tier: 'A', why: 'The brachioradialis helps, but in the one study that measured it, a neutral grip did not load it more than a normal curl. See EACH.',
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

/* ── one row at a time ─────────────────────────────────────────────────────
 * The five verified rows of sets A1 and A3 have their own pending SQL
 * (supabase/pending/catalog_secondary_muscles.sql). The other 33
 * each get a recommendation: `yes`, `review` (sound, but it raises a volume the
 * Program reviews compare against) or `leave`. */
const READY = PROPOSALS.filter((p) => ['A1', 'A3'].includes(p.set)).flatMap((p) => Object.keys(p.add));
const EACH = {
  'Hammer Curl': ['leave', 'Every curl uses this forearm muscle. Measured side by side, a neutral grip did not load it more than a normal curl, so the label would single out one curl without a reason.'],
  'Romanian Deadlift': ['review', 'The spinal erectors hold the trunk against a heavy bar for the whole set. Stiff-Leg Deadlift and Good Morning already say so.'],
  'Dumbbell Romanian Deadlift': ['review', 'The same hinge and the same hold, with less weight. It should match the barbell version.'],
  'Incline Bench Press': ['review', 'The clearest case of the twelve: on an incline the arm rises in front of the body, which is the front shoulder’s own job.'],
  'Incline Dumbbell Press': ['review', 'As the incline barbell press, with a longer range at the bottom.'],
  'Bench Press': ['review', 'The front shoulder brings the arm across and forward together with the chest.'],
  'Dumbbell Press': ['review', 'As the bench press, with a longer range at the bottom.'],
  'Smith Machine Bench Press': ['review', 'The same press on a fixed path. It needs less balance, not less front shoulder.'],
  'Push-Up': ['review', 'The same press against the floor, with the arm at the same angle to the body.'],
  'Knee Push-Up': ['review', 'The same movement as Push-Up with less body weight. The two should agree.'],
  'Band Chest Press': ['review', 'The same press. The band is hardest at the end, where the front shoulder still works.'],
  'Dumbbell Floor Press': ['review', 'The floor removes the deepest part, so the triceps lead more, but the front shoulder still presses. The weakest of the ones to add.'],
  'Decline Bench Press': ['leave', 'Pressing toward the hips takes the front shoulder out more than any other press here. Chest and triceps describe it.'],
  'Incline Push-Up': ['review', 'Raised hands take load off, but it is still Push-Up’s press. Labelled apart from it, Knee Push-Up would first suggest the harder Push-Up.'],
  'Wall Push-Up': ['leave', 'Too light for a set to mean shoulder work. A label would only inflate the count for beginners.'],
  'Trap Bar Deadlift': ['yes', 'Standing inside the bar allows a more upright trunk and more knee bend, so the quads share the lift. Sumo Deadlift already lists them.'],
  'Barbell Row': ['review', 'Bent over with the elbows out, the rear shoulder pulls the upper arm back together with the back.'],
  'Pendlay Row': ['review', 'As the barbell row, from the floor each time, usually with the elbows wider.'],
  'Smith Machine Row': ['review', 'As the barbell row on a fixed path.'],
  'T-Bar Row': ['review', 'The same pull. A narrow handle keeps the elbows in and lowers the rear shoulder’s share.'],
  'Dumbbell Bent-Over Row': ['review', 'Two dumbbells leave the elbows free to travel out, which brings the rear shoulder in.'],
  'Chest-Supported Row': ['review', 'The pad takes the legs and lower back out, so the upper back and rear shoulder do the work.'],
  'Chest-Supported Dumbbell Row': ['review', 'As the machine version, with free elbows.'],
  'Machine Row': ['review', 'The same pull with support. The handle decides how much rear shoulder.'],
  'Inverted Row': ['review', 'Pulling the chest to a bar with the elbows out works the rear shoulder with the upper back.'],
  'Band Row': ['review', 'The band is hardest at the end of the pull, where the rear shoulder contributes most.'],
  'Seated Cable Row': ['leave', 'Usually done with a close handle and the elbows at the sides: a lat and mid-back pull.'],
  'Dumbbell Row': ['leave', 'One arm, elbow close to the side: a lat pull first. The rear shoulder’s part is small.'],
  'Single-Arm Cable Row': ['leave', 'As the one-arm dumbbell row.'],
  'Hanging Leg Raise': ['yes', 'Lifting straight legs is hip flexion. The abs take over only when the pelvis curls up.'],
  'Hanging Knee Raise': ['yes', 'Bent knees shorten the lever, but the hip flexors still lift the legs.'],
  'Lying Leg Raise': ['yes', 'The hip flexors lift the legs while the abs keep the back down.'],
  'Sit-Up': ['yes', 'After the first curl, the hip flexors bring the trunk the rest of the way up.'],
};

/* The effect of one row alone, on the catalog as Release 4 leaves it, over every
 * different week of the nine Programs that have sessions (program-weeks.js). */
const weeksOf = () => Object.fromEntries(Object.entries(require('./program-weeks.js').load().weeks).map(([p, list]) => [p, list.map((w) => w.sessions)]));
const LATER = PROPOSALS.flatMap((p) => Object.entries(p.add).map(([name, add]) => ({ set: p.set, name, add }))).filter((r) => !READY.includes(r.name));
const adds = (names) => Object.fromEntries(PROPOSALS.flatMap((p) => Object.entries(p.add)).filter(([n]) => names.includes(n)));
let base = null;
function start() {
  const rows = EXERCISE_CATALOG.concat(require('./home-catalog-additions-4.js').ROWS);
  return { rows, meta: metaOf(rows), weeks: weeksOf(), swaps: rows.map((e) => swapsFor(rows, e)) };
}
function swapsFor(cat, e) {
  const r = ES.findSubstitutions({ exerciseId: e.id, name: e.name }, cat);
  return [r.best, r.other].map((x) => (x || []).map((c) => c.name));
}
// What changes if exactly these rows gain their proposed helpers. Volume is by muscle group.
function effectOf(names) {
  base = base || start();
  const add = adds(names), rows = base.rows.map((e) => (add[e.name] ? { ...e, secondary_muscles: [...(e.secondary_muscles || []), ...add[e.name]] } : e)), after = metaOf(rows);
  const out = { volume: {}, reordered: [], first: [], offered: [] };
  Object.entries(base.weeks).forEach(([prog, list]) => PV.GROUPS.forEach((g) => {
    const d = list.map((w) => PV.evaluateWeek(w, after).muscles[g].effective - PV.evaluateWeek(w, base.meta).muscles[g].effective).filter((x) => x > 0);
    if (d.length) (out.volume[g] = out.volume[g] || {})[prog] = { weeks: d.length, of: list.length, min: Math.min(...d), max: Math.max(...d) };
  }));
  base.rows.forEach((e, i) => {
    const a = base.swaps[i], b = swapsFor(rows, e);
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    out.reordered.push(e.name);
    if (a[0][0] !== b[0][0]) out.first.push(`${e.name}: ${a[0][0]} → ${b[0][0]}`);
    const A = a.flat(), B = b.flat(), gone = A.filter((n) => !B.includes(n)), came = B.filter((n) => !A.includes(n));
    if (gone.length || came.length) out.offered.push(`${e.name}: ${gone.join(', ') || 'nothing'} → ${came.join(', ') || 'nothing'}`);
  });
  return out;
}
function eachRow() {
  const used = require('./program-exercises-2026-12-06.json');
  return LATER.map(({ set, name, add }) => ({ set, name, add, advice: EACH[name][0], why: EACH[name][1],
    programs: Object.keys(used).filter((k) => Array.isArray(used[k]) && used[k].includes(byName.get(name).id)), ...effectOf([name]) }));
}
const SAY = { yes: 'Add', review: 'Add, with the Program review', leave: 'Leave as is' };
const range = (v) => (v.min === v.max ? '+' + v.min : `+${v.min} to +${v.max}`);
function sayVolume(volume) {
  return Object.entries(volume).map(([g, by]) => { const v = Object.values(by); return `${g} ${range({ min: Math.min(...v.map((x) => x.min)), max: Math.max(...v.map((x) => x.max)) })}: ${Object.keys(by).join(', ')}`; }).join('; ') || 'No change';
}
function saySwaps(r) {
  return r.reordered.length ? 'New order for ' + r.reordered.join(', ') + (r.first.length ? '. New first suggestion, ' + r.first.join('; ') : '') + (r.offered.length ? '. Different exercise offered, ' + r.offered.join('; ') : '') : 'No change';
}
function eachTable() {
  return ['| Exercise | Would add | Recommendation | Why | Programs using it | Review volume a week | Swap suggestions |', '|---|---|---|---|---|---|---|']
    .concat(eachRow().map((r) => '| ' + [r.name, r.add.join(', '), '**' + SAY[r.advice] + '**', r.why, r.programs.length || 'None', sayVolume(r.volume), saySwaps(r)].join(' | ') + ' |')).join('\n');
}
// The combinations someone could actually release.
function groupsTable() {
  const by = (a) => LATER.filter((r) => EACH[r.name][0] === a).map((r) => r.name);
  return ['| Release | Rows | Review volume a week | Swap suggestions |', '|---|---|---|---|'].concat([['The five (pending SQL)', READY], ['The five and every “Add”', READY.concat(by('yes'))],
    ['Those and every “with the Program review”', READY.concat(by('yes'), by('review'))], ['All 38', READY.concat(LATER.map((r) => r.name))]]
    .map(([label, names]) => { const r = effectOf(names); return `| ${label} | ${names.length} | ${sayVolume(r.volume)} | ${saySwaps(r)} |`; })).join('\n');
}

/* What the five do in every Program's week: half-weighted review volume, and the
 * plain assisting sets a person sees on the Progress page (Forearms included). */
function readyTable() {
  effectOf([]);
  const add = adds(READY), after = Object.fromEntries(base.rows.map((e) => [e.id, G.fromCatalog(add[e.name] ? { ...e, secondary_muscles: [...(e.secondary_muscles || []), ...add[e.name]] } : e)]));
  const before = Object.fromEntries(base.rows.map((e) => [e.id, G.fromCatalog(e)])), eff = effectOf(READY).volume;
  const sets = (week, meta, key) => week.reduce((n, d) => n + d.exercises.reduce((m, e) => m + (meta[e.exercise_id] && G.role(meta[e.exercise_id], key) === 'assisting' ? e.sets : 0), 0), 0);
  return ['| Program | Different weeks | Review volume a week | Assisting sets a week on Progress |', '|---|---|---|---|'].concat(Object.entries(base.weeks).map(([p, list]) => {
    const vol = Object.entries(eff).filter(([, by]) => by[p]).map(([g, by]) => `${g} ${range(by[p])} (${by[p].weeks} of ${list.length} weeks)`);
    const seen = G.GROUPS.map((g) => { const d = list.map((w) => sets(w, after, g.key) - sets(w, before, g.key)).filter(Boolean); return d.length ? `${g.label} ${range({ min: Math.min(...d), max: Math.max(...d) })}` : null; }).filter(Boolean);
    return `| ${p} | ${list.length} | ${vol.join('; ') || 'No change'} | ${seen.join('; ') || 'No change'} |`;
  })).join('\n');
}

/* The adaptive home plan (Muscle Gain, 5,120 weeks) reviewed with and without
 * these labels. Labels must never change a prescription or a hard check. */
function adaptiveReview(names) {
  const add = adds(names), M = require.resolve('./muscle-gain-home-matrix.js');
  const go = (change) => {
    const was = EXERCISE_CATALOG.map((e) => e.secondary_muscles);
    try {
      if (change) EXERCISE_CATALOG.forEach((e) => { if (add[e.name]) e.secondary_muscles = [...(e.secondary_muscles || []), ...add[e.name]]; });
      delete require.cache[M];
      const r = require('./muscle-gain-home-matrix.js').run({ keep: true });
      const kinds = {};
      r.triggers.forEach((t) => t.triggers.forEach((x) => { const k = [x.kind, x.group || x.pattern].join(' '); kinds[k] = (kinds[k] || 0) + 1; }));
      return { runs: r.runs, passed: r.passed, flagged: r.triggers.length, kinds, plan: JSON.stringify([...r.sessions].map(([k, v]) => [k, v.exercises])) };
    } finally { EXERCISE_CATALOG.forEach((e, i) => { e.secondary_muscles = was[i]; }); delete require.cache[M]; }
  };
  const a = go(false), b = go(true), moved = {};
  new Set([...Object.keys(a.kinds), ...Object.keys(b.kinds)]).forEach((k) => { if (a.kinds[k] !== b.kinds[k]) moved[k] = [a.kinds[k] || 0, b.kinds[k] || 0]; });
  return { runs: a.runs, passed: [a.passed, b.passed], flagged: [a.flagged, b.flagged], samePlan: a.plan === b.plan, moved };
}

/* Direct and half-weighted sets of every muscle group in every Program's weeks. */
function programCoverage() {
  effectOf([]);
  const groups = PV.GROUPS.concat('Forearms', 'Neck'), key = { Forearms: 'forearms', Neck: 'neck' };
  const meta = Object.fromEntries(base.rows.map((e) => [e.id, G.fromCatalog(e)]));
  return Object.fromEntries(Object.entries(base.weeks).map(([p, list]) => {
    const evals = list.map((w) => PV.evaluateWeek(w, base.meta).muscles);
    return [p, Object.fromEntries(groups.map((g) => {
      const per = list.map((w, i) => { if (evals[i][g]) return [evals[i][g].direct, evals[i][g].effective];
        let d = 0, n = 0; w.forEach((s) => s.exercises.forEach((e) => { const r = G.role(meta[e.exercise_id], key[g]); if (r === 'direct') d += e.sets; else if (r) n += e.sets; })); return [d, d + n / 2]; });
      const col = (i) => [Math.min(...per.map((x) => x[i])), Math.max(...per.map((x) => x[i]))];
      return [g, { direct: col(0), total: col(1), none: per.filter((x) => !x[0]).length, of: per.length }];
    }))];
  }));
}
function coverageTable() {
  const c = programCoverage(), names = Object.keys(Object.values(c)[0]), say = ([a, b]) => (a === b ? '' + a : a + '–' + b);
  return ['| Program | ' + names.join(' | ') + ' |', '|---|' + names.map(() => '---').join('|') + '|']
    .concat(Object.entries(c).map(([p, by]) => `| ${p} | ` + names.map((g) => (by[g].none ? `**${say(by[g].direct)}**` : say(by[g].direct)) + (by[g].total[1] ? ` (${say(by[g].total)})` : '')).join(' | ') + ' |')).join('\n');
}

module.exports = { PROPOSALS, READY, EACH, byName, applied, coverage, programEffect, swapEffect, effectOf, LATER, eachRow, eachTable, groupsTable, readyTable, adaptiveReview, programCoverage, coverageTable };

if (require.main === module && process.argv.includes('--each')) console.log([eachTable(), groupsTable(), readyTable(), coverageTable()].join('\n\n'));
else if (require.main === module && process.argv.includes('--adaptive')) console.log(JSON.stringify({ five: adaptiveReview(READY), all38: adaptiveReview(READY.concat(LATER.map((r) => r.name))) }, null, 1));
else if (require.main === module) {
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
