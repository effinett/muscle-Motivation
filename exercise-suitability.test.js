/* Roadmap §10.16 — shared exercise suitability (exercise-core.js classifySuitability),
 * its use by Swap (exercise-substitution.js) and by the adaptive engine
 * (program-variants.js reviewSlots). Owner decisions 2026-12-03/04:
 *   • the same muscle is not a suitable replacement on its own;
 *   • direct, close, related, not a replacement — related is listed apart;
 *   • a shared family alone is not equivalence when meaningful differences exist;
 *   • range of motion is a late tie-break, never above suitability, equipment or
 *     difficulty; the name is the final tie-break;
 *   • an empty list beats an unsuitable replacement;
 *   • equipment is a hard filter wherever it is known.
 * Runs over the whole fixture catalog (= production's exercise rows). */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const EX = require('./exercise-core.js');
const ES = require('./exercise-substitution.js');
const EF = require('./exercise-filters.js');
const PV = require('./program-variants.js');
const { EXERCISE_CATALOG: C } = require('./benchmarks/exercise-fixtures.js');
// The fixture includes the 4.3.9H phase 3 additions (pending migration). Every
// Swap expectation is checked on BOTH catalogs: today's production rows (160) and
// the catalog once the migration is applied (170).
// Catalog release 2 (live since 2026-12-05) adds seven more and moves one alias: 177. Every
// expectation is also checked on the live 170 and the earlier 160.
const ADDED = new Set(require('./benchmarks/home-catalog-additions.js').ROWS.map((r) => r.id));
// Catalog release 3 (draft, not applied) adds ten more and drops one alias: 187. The live state is 177.
const C177 = require('./benchmarks/home-catalog-additions-3.js').withoutRelease3(C);
const C170 = require('./benchmarks/home-catalog-additions-2.js').withoutRelease2(C177);
const C160 = C170.filter((e) => !ADDED.has(e.id));
const CATALOGS = [['160', C160], ['170', C170], ['177', C177], ['187', C]];
const swapIn = (cat, n, opts) => ES.findSubstitutions({ name: n, exerciseId: byName(n).id }, cat, opts);

const byName = (n) => { const r = C.find((e) => e.name === n); assert.ok(r, 'no fixture row ' + n); return r; };
const cls = (a, b) => EX.classifySuitability(byName(a), byName(b));
const swap = (n, opts) => ES.findSubstitutions({ name: n, exerciseId: byName(n).id }, C, opts);
const names = (list) => list.map((c) => c.name);
const RANK = { beginner: 1, intermediate: 2, advanced: 3 };

/* ── 1. The audit's findings, one regression each ─────────────────────────── */

test('compound ↔ isolation is never a replacement (audit: 251 such suggestions)', () => {
  [['Barbell Back Squat', 'Leg Extension'], ['Leg Press', 'Leg Extension'], ['Romanian Deadlift', 'Leg Curl'],
    ['Bench Press', 'Pec Deck'], ['Push-Up', 'Cable Fly'], ['Tricep Pushdown', 'Dips'], ['Lateral Raise', 'Dumbbell Shoulder Press'],
    ['Lat Pulldown', 'Straight-Arm Pulldown'], ['Cable Kickback', 'Hip Thrust']].forEach(([a, b]) => {
    assert.deepStrictEqual([cls(a, b).class, cls(a, b).basis], ['not_replacement', 'compound_vs_isolation'], a + ' → ' + b);
  });
});

test('a different training intent is never a replacement (power and conditioning vs strength)', () => {
  [['Split Squat', 'Box Jump'], ['Barbell Back Squat', 'Box Jump'], ['Plank', 'Mountain Climber'], ['Side Plank', 'Mountain Climber']]
    .forEach(([a, b]) => assert.deepStrictEqual([cls(a, b).class, cls(a, b).basis], ['not_replacement', 'different_training_intent'], a + ' → ' + b));
  // Conditioning drills still swap among themselves.
  assert.strictEqual(cls('Jumping Jack', 'March in Place').class, 'close');
  assert.ok(!names(swap('Split Squat').other).includes('Box Jump'));
  assert.ok(!names(swap('Plank').best).includes('Mountain Climber'));
});

test('training intent is reviewed for every exercise; cardio and jumps have no default (owner, 2026-12-04)', () => {
  // Every row resolves to one of the four intents. Pinned on purpose: a catalog
  // addition changes these counts, so its intent must be reviewed and recorded here
  // (and, for cardio or jumps, in INTENT_BY_NAME). 4.3.9H phase 3 adds 9 strength
  // rows and Brisk Walk (conditioning, reviewed 2026-12-04). Release 2 adds 7
  // strength rows (reviewed 2026-12-04: all are resistance exercises).
  const want = { 160: { strength: 143, conditioning: 7, power: 1, mobility: 9 }, 170: { strength: 152, conditioning: 8, power: 1, mobility: 9 },
    177: { strength: 159, conditioning: 8, power: 1, mobility: 9 },
    // Release 3 (draft, reviewed 2026-12-10): ten resistance exercises, all strength.
    187: { strength: 169, conditioning: 8, power: 1, mobility: 9 } };
  CATALOGS.forEach(([label, cat]) => {
    const count = {};
    cat.forEach((e) => {
      const i = EX.getTrainingIntent(e);
      assert.ok(EX.TRAINING_INTENTS.includes(i), e.name + ' has no reviewed intent');
      count[i] = (count[i] || 0) + 1;
    });
    assert.deepStrictEqual(count, want[label], label);
  });
  // Every Cardio or Plyometric row, and every gait pattern, is listed explicitly.
  C.filter((e) => /^(cardio|plyometric)$/i.test(e.category) || e.movement_pattern === 'gait').forEach((e) =>
    assert.ok(EX.INTENT_BY_NAME[EX.normalizeExerciseName(e.name)], e.name + ' must be reviewed in INTENT_BY_NAME'));
  Object.values(EX.INTENT_BY_NAME).forEach((v) => assert.ok(EX.TRAINING_INTENTS.includes(v), v));
  // Mobility drills are derived, not defaulted to strength.
  assert.strictEqual(EX.getTrainingIntent(byName('Cat-Cow')), 'mobility');
});

test('an unreviewed cardio or jump exercise fails validation and is never offered as a swap', () => {
  const walk = { id: 'new-walk', name: 'Hill Walk', category: 'Cardio', equipment: 'Bodyweight', primary_muscle: 'Legs',
    movement_pattern: 'gait', force_type: 'push', tracking_type: 'time', difficulty: 'beginner', aliases: [] };
  const jump = { id: 'new-jump', name: 'Broad Jump', category: 'Plyometric', equipment: 'Bodyweight', primary_muscle: 'Quads',
    movement_pattern: 'squat', force_type: 'push', tracking_type: 'bodyweight_reps', difficulty: 'intermediate', aliases: [] };
  const v = EX.validateExerciseCatalog(C.concat([walk, jump]));
  assert.strictEqual(v.ok, false);
  assert.deepStrictEqual(v.errors.map((e) => e.code + ':' + e.name),
    ['training_intent_unreviewed:Hill Walk', 'training_intent_unreviewed:Broad Jump']);
  assert.strictEqual(EX.getTrainingIntent(walk), null);
  assert.strictEqual(EX.classifySuitability(byName('Incline Treadmill Walk'), walk).basis, 'training_intent_unreviewed');
  const cat = C.concat([walk]);
  const r = ES.findSubstitutions({ name: 'Incline Treadmill Walk', exerciseId: byName('Incline Treadmill Walk').id }, cat);
  assert.ok(!names(r.best.concat(r.other)).includes('Hill Walk'), 'fails closed until reviewed');
});

test('two different isolation movements are not "the same movement" (audit: 61 Best matches)', () => {
  [['Lateral Raise', 'Front Raise'], ['Cable Kickback', 'Standing Hip Abduction'], ['Cable Kickback', 'Seated Hip Abduction']]
    .forEach(([a, b]) => assert.strictEqual(cls(a, b).class, 'not_replacement', a + ' → ' + b));
});

test('Swap no longer offers the audit examples', () => {
  const none = { 'Barbell Back Squat': 'Leg Extension', 'Leg Press': 'Leg Extension', 'Romanian Deadlift': 'Leg Curl',
    'Leg Curl': 'Romanian Deadlift', 'Bench Press': 'Pec Deck', 'Push-Up': 'Cable Fly', 'Tricep Pushdown': 'Dips',
    'Lateral Raise': 'Front Raise', 'Cable Kickback': 'Standing Hip Abduction', 'Lat Pulldown': 'Straight-Arm Pulldown' };
  Object.entries(none).forEach(([src, bad]) => {
    const r = swap(src);
    assert.ok(!names(r.best.concat(r.other)).includes(bad), src + ' still offers ' + bad);
  });
});

test('a shared family is not equivalence when a meaningful difference exists', () => {
  const close = {
    'Push-Up|Knee Push-Up': ['leverage'], 'Bench Press|Close-Grip Bench Press': ['target', 'grip'],
    'Bench Press|Incline Bench Press': ['position'], 'Bicep Curl|Hammer Curl': ['grip'],
    'Romanian Deadlift|Trap Bar Deadlift': ['emphasis'], 'Reverse Lunge|Walking Lunge': ['difficulty'],
    'Incline Treadmill Walk|Treadmill Run': ['leverage'],
    'Bodyweight Squat|Wall Sit': ['tracking'], 'Lateral Raise|Cable Lateral Raise': ['laterality']
  };
  Object.entries(close).forEach(([pair, diffs]) => {
    const [a, b] = pair.split('|');
    const r = cls(a, b);
    assert.strictEqual(r.class, 'close', pair);
    diffs.forEach((d) => assert.ok(r.differences.includes(d), pair + ' differs by ' + d + ': ' + r.differences));
  });
  // Equipment alone is not a difference: an equipment substitution keeps the movement.
  [['Bicep Curl', 'Barbell Curl'], ['Lateral Raise', 'Machine Lateral Raise'], ['Barbell Shrug', 'Dumbbell Shrug'],
    ['Barbell Back Squat', 'Front Squat'], ['Stiff-Leg Deadlift', 'Romanian Deadlift']].forEach(([a, b]) =>
    assert.strictEqual(cls(a, b).class, 'direct', a + ' → ' + b));
});

test('related: compatible compound patterns and the reviewed pairs, never Best matches', () => {
  [['Barbell Back Squat', 'Walking Lunge', 'related_pattern'], ['Barbell Row', 'Lat Pulldown', 'related_pattern'],
    ['Pull-Up', 'Barbell Row', 'related_pattern'], ['Face Pull', 'Rear Delt Fly', 'reviewed_related'],
    ['Face Pull', 'Band Pull-Apart', 'reviewed_related'], ['Close-Grip Bench Press', 'Dips', 'reviewed_related']]
    .forEach(([a, b, basis]) => assert.deepStrictEqual([cls(a, b).class, cls(a, b).basis], ['related', basis], a + ' → ' + b));
  const sq = swap('Barbell Back Squat');
  assert.ok(sq.other.length > 0);
  sq.other.forEach((c) => assert.strictEqual(c.suitability, 'related', c.name));
  assert.ok(sq.best.every((c) => c.suitability !== 'related'));
});

test('close: same compound pattern + force + region, same drill pattern, or the reviewed same-action pair', () => {
  assert.strictEqual(cls('Push-Up', 'Dumbbell Press').basis, 'same_pattern_force_region');
  assert.strictEqual(cls('Pull-Up', 'Lat Pulldown').class, 'close');
  assert.strictEqual(cls('Dead Bug', 'Bird Dog').basis, 'same_drill_pattern');
  assert.deepStrictEqual([cls('Straight-Arm Pulldown', 'Cable Pullover').class, cls('Straight-Arm Pulldown', 'Cable Pullover').basis],
    ['close', 'reviewed_same_action']);
  // A different force or region is not close, even on the same compound pattern.
  assert.strictEqual(cls('Bench Press', 'Barbell Row').class, 'not_replacement');
});

/* ── 2. Shape of the shared rule ───────────────────────────────────────────── */

test('the classification is total, symmetric and deterministic over every catalog pair', () => {
  const asymmetric = [];
  for (const a of C) for (const b of C) {
    if (a.id === b.id) continue;
    const x = EX.classifySuitability(a, b), y = EX.classifySuitability(b, a);
    assert.ok(EX.SUITABILITY_CLASSES.includes(x.class), a.name + ' → ' + b.name);
    if (x.class !== y.class) asymmetric.push(a.name + ' → ' + b.name);
    assert.deepStrictEqual(EX.classifySuitability(a, b), x);
  }
  // Symmetric everywhere except the ONE reviewed one-way Related pair (trainer, 2026-12-10).
  assert.deepStrictEqual(asymmetric.slice().sort(), ['Bodyweight Step-Up → Box Jump', 'Box Jump → Bodyweight Step-Up']);   // one pair, seen from each side
  assert.strictEqual(EX.classifySuitability(null, byName('Push-Up')).class, 'not_replacement');
});

test('owner coaching decisions and groups A–F (2026-12-09): reviewed incompatible actions are related at most, both directions', () => {
  const related = [['Crunches', 'Lying Leg Raise'], ['Sit-Up', 'Hanging Leg Raise'], ['Cable Crunch', 'Reverse Crunch'],
    ['Seated Calf Raise', 'Standing Calf Raise'], ['Seated Calf Raise', 'Standing Dumbbell Calf Raise'],
    ['Single-Leg Romanian Deadlift', 'Conventional Deadlift'], ['Single-Leg Romanian Deadlift', 'Trap Bar Deadlift'],
    // Groups A–E (owner, 2026-12-09).
    ['Bicycle Crunch', 'Crunches'], ['Bicycle Crunch', 'Lying Leg Raise'], ['Russian Twist', 'Cable Woodchopper'],
    ['Plank', 'Side Plank'], ['Good Morning', 'Conventional Deadlift'], ['Back Extension', 'Trap Bar Deadlift'],
    ['Lateral Lunge', 'Reverse Lunge'], ['Lateral Lunge', 'Bulgarian Split Squat'],
    ['Cat-Cow', 'Supine Spinal Twist'], ['Wall Slide', 'Quadruped Thoracic Rotation']];
  related.forEach(([a, b]) => [[a, b], [b, a]].forEach(([x, y]) => {
    const r = cls(x, y);
    assert.strictEqual(r.class, 'related', x + ' → ' + y);
    assert.strictEqual(r.basis, 'reviewed_different_action', x + ' → ' + y);
  }));
  // Same action, or an exercise without a reviewed action, keeps its existing class.
  [['Crunches', 'Sit-Up'], ['Lying Leg Raise', 'Reverse Crunch'], ['Standing Calf Raise', 'Donkey Calf Raise'],
    ['Single-Leg Romanian Deadlift', 'Romanian Deadlift'], ['Romanian Deadlift', 'Trap Bar Deadlift'], ['Conventional Deadlift', 'Sumo Deadlift'],
    // Unlisted action combinations are unaffected (only reviewed incompatible pairs count).
    ['Single-Leg Romanian Deadlift', 'Good Morning'], ['Good Morning', 'Romanian Deadlift'], ['Reverse Lunge', 'Bulgarian Split Squat']]
    .forEach(([a, b]) => assert.ok(['direct', 'close'].includes(cls(a, b).class), a + ' → ' + b));
  // A reviewed action never upgrades a pair that was not a replacement.
  assert.strictEqual(cls('Crunches', 'Seated Calf Raise').class, 'not_replacement');
  // Group F: reviewed notes, no class change.
  const reason = (src, cand) => ES.findSubstitutions({ name: src, exerciseId: byName(src).id }, C, { bestLimit: 99, otherLimit: 99 })
    .best.concat(ES.findSubstitutions({ name: src, exerciseId: byName(src).id }, C, { bestLimit: 99, otherLimit: 99 }).other)
    .find((c) => c.name === cand).reason;
  assert.match(reason('Jumping Jack', 'March in Place'), /No-jump option$/);
  assert.match(reason('Kettlebell Swing', 'Cable Pull-Through'), /Controlled, not explosive$/);
  assert.match(reason('Leg Press', 'Band Squat'), /Much lighter load$/);
  assert.strictEqual(cls('Kettlebell Swing', 'Cable Pull-Through').class, 'close');
  // Every reviewed action name exists in the catalog (a renamed row cannot silently drop a rule).
  Object.keys(EX.SUITABILITY_ACTION_BY_NAME).forEach((k) =>
    assert.ok(C.some((e) => EX.normalizeExerciseName(e.name) === k), 'unknown reviewed action name: ' + k));
});

test('it agrees with the relationship graph it builds on', () => {
  C.forEach((ex) => {
    EX.getExerciseRelationships(ex.id, C).forEach((rel) => {
      const other = C.find((e) => e.id === rel.target.id);
      const c = EX.classifySuitability(ex, other).class;
      // The graph is descriptive and knows nothing of training intent; a power or
      // conditioning drill is never a replacement for strength work (§10.16).
      if (EX.classifySuitability(ex, other).basis === 'different_training_intent') return;
      // A reviewed different action (owner, 2026-12-09) deliberately caps a pair at related.
      if (EX.classifySuitability(ex, other).basis === 'reviewed_different_action') return;
      if (rel.type === 'same_pattern_alternative') assert.strictEqual(c, 'close', ex.name + ' → ' + other.name);
      // Curated same-family edges are direct or close; name-derived fallback
      // families never establish sameness (they are guesses, not reviewed).
      if (rel.basis === 'same_family' && !/:/.test(rel.target.family)) {
        assert.ok(c === 'direct' || c === 'close', ex.name + ' → ' + other.name + ' is ' + c);
      }
    });
  });
});

test('reviewed variant details: a family that uses emphasis lists every member; every key is a real exercise', () => {
  const norm = (n) => EX.normalizeExerciseName(n);
  const rows = new Map(C.map((e) => [norm(e.name), e]));
  // Catalog release 4 (DRAFT, not applied) ships its name-keyed details before its rows. Only the
  // reviewed draft rows may be absent from the catalog, and only while they are absent.
  const draft = new Map(require('./benchmarks/home-catalog-additions-4.js').ROWS.map((e) => [norm(e.name), e]));
  draft.forEach((_, k) => assert.ok(!rows.has(k), k + ' is already in the catalog: drop the draft exception'));
  Object.keys(EX.VARIANT_DETAIL_BY_NAME).concat(Object.keys(EX.INTENT_BY_NAME))
    .forEach((k) => assert.ok(rows.has(k) || draft.has(k), k + ' is not in the catalog'));
  const fams = new Set(Object.keys(EX.VARIANT_DETAIL_BY_NAME).filter((k) => EX.VARIANT_DETAIL_BY_NAME[k].emphasis)
    .map((k) => EX.getExerciseFamily(rows.get(k))));
  assert.deepStrictEqual([...fams].sort(), ['deadlift', 'leg-curl', 'lunge', 'pull-up']);
  fams.forEach((f) => C.filter((e) => EX.getExerciseFamily(e) === f).forEach((e) =>
    assert.ok((EX.VARIANT_DETAIL_BY_NAME[norm(e.name)] || {}).emphasis, f + ' member without emphasis: ' + e.name)));
  [EX.SUITABILITY_CLOSE_GROUPS, EX.SUITABILITY_RELATED_GROUPS].forEach((groups) => groups.forEach((g) => g.flat().forEach((key) => {
    const v = key.split(':')[1];
    const hit = key.startsWith('family:') ? C.some((e) => EX.getExerciseFamily(e) === v) : rows.has(v);
    assert.ok(hit, key + ' matches no catalog exercise');
  })));
});

/* ── 3. Swap over the whole catalog ────────────────────────────────────────── */

const ALL = [].concat(...CATALOGS.map(([label, cat]) => cat.map((e) => ({ src: e, r: swapIn(cat, e.name), label }))));

test('every suggestion is direct or close in Best matches, related in Related exercises — never anything else', () => {
  let total = 0;
  ALL.forEach(({ src, r }) => {
    r.best.forEach((c) => { total++; assert.ok(['direct', 'close'].includes(c.suitability), src.name + ' → ' + c.name); });
    r.other.forEach((c) => { total++; assert.strictEqual(c.suitability, 'related', src.name + ' → ' + c.name); });
    r.best.concat(r.other).forEach((c) =>
      assert.strictEqual(EX.classifySuitability(src, byName(c.name)).class, c.suitability, 'Swap and the shared rule agree'));
  });
  assert.ok(total > 1400, 'suggestions over both catalogs: ' + total);
});

test('never two difficulty levels harder than the exercise it replaces (audit: 14 such suggestions)', () => {
  ALL.forEach(({ src, r }) => r.best.concat(r.other).forEach((c) => {
    const d = (RANK[byName(c.name).difficulty] || 0) - (RANK[src.difficulty] || 0);
    assert.ok(d <= ES.MAX_DIFFICULTY_STEP, src.name + ' (' + src.difficulty + ') → ' + c.name);
  }));
  assert.strictEqual(ES.explain(byName('Bodyweight Squat'), byName('Pistol Squat')).rejectedBy, 'too_difficult');
});

test('ranking: suitability, then same-family emphasis match, movement distance and other differences, then score, then full range of motion, then name — deterministic', () => {
  const CR = { direct: 0, close: 1, related: 2 };
  const fam = (c) => /^same_family/.test(c.basis);
  const MOVE = EX.MOVEMENT_DIFFERENCES;
  ALL.forEach(({ src, r }) => [r.best, r.other].forEach((list) => {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      const both = fam(a) && fam(b);
      const emph = (c) => (both && c.differences.includes('emphasis')) ? 1 : 0;
      // Recomputed from the shared model, not read back from the candidate (QA-02, roadmap §10.16c).
      const move = (c) => both ? EX.movementDifferenceCount(c.differences, src, byName(c.name)) : 0;
      const other = (c) => both ? c.differences.filter((d) => !MOVE.includes(d)).length : 0;
      const key = (c) => [CR[c.suitability], emph(c), move(c), other(c), -c.score, c.reducedRange ? 1 : 0, c.name.toLowerCase()];
      const ka = key(a), kb = key(b);
      const cmp = ka.findIndex((v, k) => v !== kb[k]);
      assert.ok(cmp === -1 || ka[cmp] < kb[cmp], src.name + ': ' + a.name + ' before ' + b.name);
    }
  }));
  ALL.filter((x) => x.label === '187').slice(0, 40).forEach(({ src, r }) => assert.deepStrictEqual(swap(src.name), r, src.name));
});

/* ── QA-02 movement-similarity order (roadmap §10.16c) ───────────────────────── */

test('QA-02: the order changes, never who is offered or in which tier (pinned to main 7b2d71e)', () => {
  // Every exercise, unlimited lists: sorted Best ids and sorted Related ids. The §10.16 eligibility and
  // safety rules are untouched, so this fingerprint is the one main produced before the QA-02 change.
  const m = C.map((e) => {
    const r = ES.findSubstitutions({ name: e.name, exerciseId: e.id }, C, { bestLimit: 999, otherLimit: 999 });
    return [e.id, r.best.map((c) => c.id).sort(), r.other.map((c) => c.id).sort()];
  }).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  assert.strictEqual(m.reduce((n, x) => n + x[1].length, 0), 991);
  assert.strictEqual(m.reduce((n, x) => n + x[2].length, 0), 566);
  assert.strictEqual(require('node:crypto').createHash('sha256').update(JSON.stringify(m)).digest('hex'),
    'c8f605d12ced8b37eba10ec28d2d2b9dc6abea4df5b28c9295c7555582daf943');
});

test('QA-02: the same movement variant ranks above the same equipment', () => {
  const best = (n, opts) => names(swap(n, opts).best);
  // The reported defect: flat presses before the decline and incline barbell presses.
  const bench = best('Bench Press', { bestLimit: 99 });
  ['Machine Chest Press', 'Smith Machine Bench Press', 'Band Chest Press'].forEach((n) =>
    assert.ok(bench.indexOf(n) < bench.indexOf('Incline Bench Press'), 'Bench Press: ' + n + ' before the incline press'));
  assert.strictEqual(bench[0], 'Dumbbell Press');
  // A band press is the same movement with elastic resistance: after the machine and Smith presses.
  assert.ok(bench.indexOf('Machine Chest Press') < bench.indexOf('Band Chest Press'), bench.join(', '));
  // Reported defect 2 stays fixed: the dumbbell Romanian deadlift before any floor pull.
  const rdl = best('Romanian Deadlift', { bestLimit: 99 });
  ['Trap Bar Deadlift', 'Conventional Deadlift', 'Sumo Deadlift'].forEach((n) =>
    assert.ok(rdl.indexOf('Dumbbell Romanian Deadlift') < rdl.indexOf(n), rdl.join(', ')));
  assert.strictEqual(best('Overhead Press')[0], 'Dumbbell Shoulder Press');          // not the rotating Arnold press
  assert.deepStrictEqual(best('Barbell Curl').slice(0, 2), ['Bicep Curl', 'Cable Curl']); // preacher curl fixes the arm
  assert.strictEqual(best('Conventional Deadlift')[0], 'Trap Bar Deadlift');          // sumo changes the stance
  assert.strictEqual(best('Overhead Tricep Extension')[0], 'Overhead Cable Triceps Extension');
  assert.strictEqual(best('Assisted Pull-Up')[0], 'Band-Assisted Chin-Up');           // assisted before unassisted
  assert.deepStrictEqual(best('Barbell Row').slice(0, 2), ['T-Bar Row', 'Dumbbell Bent-Over Row']);
  assert.deepStrictEqual(best('Leg Curl'), ['Lying Leg Curl', 'Seated Leg Curl', 'Slider Leg Curl', 'Hamstring Walkout']);
  // At home the person's equipment still filters first; the order then keeps the movement.
  const inv = PV.normalizeInventory(['dumbbells', 'flat_bench', 'resistance_bands', 'door_anchor']);
  assert.strictEqual(best('Bench Press', { candidateFilter: (row) => PV.canPerform(row.id, inv) })[0], 'Dumbbell Press');
});

test('QA-02: recorded variant details are close differences, never a new tier', () => {
  const c = (a, b) => EX.classifySuitability(byName(a), byName(b));
  [['Conventional Deadlift', 'Sumo Deadlift', 'stance'], ['Overhead Press', 'Arnold Press', 'grip'],
    ['Tricep Pushdown', 'Overhead Tricep Extension', 'position'], ['Barbell Curl', 'Preacher Curl', 'position'],
    ['Lat Pulldown', 'Band Lat Pulldown', 'resistance'], ['Barbell Row', 'Chest-Supported Row', 'position'],
    ['Single-Arm Triceps Pushdown', 'Triceps Kickback', 'position'], ['Chin-Up', 'Assisted Pull-Up', 'leverage']]
    .forEach(([a, b, d]) => {
      assert.strictEqual(c(a, b).class, 'close', a + ' → ' + b);
      assert.ok(c(a, b).differences.includes(d), a + ' → ' + b + ' records ' + d);
      assert.strictEqual(c(b, a).class, 'close', 'symmetric: ' + b + ' → ' + a);
    });
  // The generic machine leg curl names no position: still close to the lying curl (as reviewed), but no
  // movement distance when ranking.
  assert.strictEqual(c('Leg Curl', 'Lying Leg Curl').class, 'close');
  assert.strictEqual(EX.movementDifferenceCount(c('Leg Curl', 'Lying Leg Curl').differences, byName('Leg Curl'), byName('Lying Leg Curl')), 0);
  assert.strictEqual(EX.movementDifferenceCount(['difficulty', 'resistance']), 0);
  assert.strictEqual(EX.movementDifferenceCount(['position', 'grip', 'difficulty']), 2);
});

test('ranking stability: within one suitability class the existing metadata order is kept', () => {
  // Scores (SUB_WEIGHTS) are untouched, so two candidates of the same class keep
  // the order the previous engine gave them whenever both are listed.
  assert.deepStrictEqual(names(swapIn(C160, 'Lat Pulldown').best),
    ['Close-Grip Lat Pulldown', 'Neutral-Grip Lat Pulldown', 'Wide-Grip Lat Pulldown', 'Single-Arm Lat Pulldown', 'Assisted Pull-Up']);
  // 170: the direct Band Lat Pulldown leads; the grip variants keep their order.
  assert.deepStrictEqual(names(swapIn(C, 'Lat Pulldown').best),
    ['Band Lat Pulldown', 'Close-Grip Lat Pulldown', 'Neutral-Grip Lat Pulldown', 'Wide-Grip Lat Pulldown', 'Single-Arm Lat Pulldown']);
  // Release 3: Bodyweight Step-Up (same family, metadata order) takes the last related slot from Forward Lunge.
  CATALOGS.forEach(([label, cat]) => assert.deepStrictEqual(names(swapIn(cat, 'Barbell Back Squat').other),
    label === '187' ? ['Bulgarian Split Squat', 'Dumbbell Step-Up', 'Walking Lunge', 'Bodyweight Step-Up']
      : ['Bulgarian Split Squat', 'Dumbbell Step-Up', 'Walking Lunge', 'Forward Lunge'], label));
});

test('golden lists for the audit examples (gym view, 160, 170, 177 and 187 catalogs)', () => {
  // QA-02 movement-similarity model (roadmap §10.16c): within one class the same movement variant ranks
  // above the same equipment, and a band (elastic resistance) or difficulty difference ranks after an
  // equipment-only one. Bench Press leads with the flat dumbbell press instead of the decline and incline
  // presses; band variants no longer win on the alphabetical tie-break.
  const g = {
    'Barbell Back Squat': [['Front Squat', 'Dumbbell Squat', 'Goblet Squat', 'Hack Squat', 'Smith Machine Squat'],
      ['Bulgarian Split Squat', 'Dumbbell Step-Up', 'Walking Lunge', 'Forward Lunge']],
    // Owner, 2026-12-09: same-family hinge variants with the same emphasis rank before floor pulls.
    'Romanian Deadlift': [['Stiff-Leg Deadlift', 'Dumbbell Romanian Deadlift', 'Single-Leg Romanian Deadlift', 'Trap Bar Deadlift', 'Conventional Deadlift'], []],
    'Leg Curl': [['Lying Leg Curl', 'Seated Leg Curl'], []],
    'Lateral Raise': [['Machine Lateral Raise', 'Band Lateral Raise', 'Cable Lateral Raise'], []],
    'Bench Press': [['Dumbbell Press', 'Machine Chest Press', 'Smith Machine Bench Press', 'Band Chest Press', 'Decline Bench Press'], []],
    'Push-Up': [['Knee Push-Up', 'Incline Push-Up', 'Decline Push-Up', 'Wall Push-Up', 'Dumbbell Press'], []],
    // An overhead extension changes the shoulder position, so the arms-at-sides pushdowns come first.
    'Tricep Pushdown': [['Rope Pushdown', 'Band Triceps Extension', 'Single-Arm Triceps Pushdown', 'Overhead Tricep Extension', 'Overhead Cable Triceps Extension'], []],
    // Bent-over rows first; chest-supported rows change the position.
    'Barbell Row': [['T-Bar Row', 'Pendlay Row', 'Smith Machine Row', 'Chest-Supported Dumbbell Row', 'Chest-Supported Row'],
      ['Chin-Up', 'Assisted Pull-Up', 'Close-Grip Lat Pulldown', 'Lat Pulldown']],
    'Dead Bug': [['Bird Dog'], []]
  };
  // After the 4.3.9H additions (170): only additions join, as reviewed.
  const g170 = Object.assign({}, g, {
    'Leg Curl': [['Lying Leg Curl', 'Seated Leg Curl', 'Slider Leg Curl'], []],
    'Barbell Row': [g['Barbell Row'][0], ['Chin-Up', 'Assisted Pull-Up', 'Band Lat Pulldown', 'Close-Grip Lat Pulldown']]
  });
  // Catalog release 2 (177): again only additions join, as reviewed 2026-12-04.
  const g177 = Object.assign({}, g170, {
    // Owner, 2026-12-09: Slider Leg Curl (knee flexion) ranks above Hamstring Walkout.
    'Leg Curl': [['Lying Leg Curl', 'Seated Leg Curl', 'Slider Leg Curl', 'Hamstring Walkout'], []],
    // Release 2 proposal §3.1: Barbell Row → Dumbbell Bent-Over Row is the direct dumbbell version.
    'Barbell Row': [['T-Bar Row', 'Dumbbell Bent-Over Row', 'Pendlay Row', 'Smith Machine Row', 'Chest-Supported Dumbbell Row'],
      ['Chin-Up', 'Negative Chin-Up', 'Assisted Pull-Up', 'Band Lat Pulldown']]
  });
  // Release 3 (187, draft): Bodyweight Step-Up takes the last related squat slot (owner review pending).
  const g187 = Object.assign({}, g177, {
    'Barbell Back Squat': [g['Barbell Back Squat'][0], ['Bulgarian Split Squat', 'Dumbbell Step-Up', 'Walking Lunge', 'Bodyweight Step-Up']],
    // Bodyweight Good Morning is a hinge drill: related at most to a loaded hinge, never Best.
    'Romanian Deadlift': [g['Romanian Deadlift'][0], ['Bodyweight Good Morning']]
  });
  [[C160, g, '160'], [C170, g170, '170'], [C177, g177, '177'], [C, g187, '187']].forEach(([cat, exp, label]) => Object.entries(exp).forEach(([n, [best, rel]]) => {
    const r = swapIn(cat, n);
    assert.deepStrictEqual([names(r.best), names(r.other)], [best, rel], label + ' ' + n);
  }));
});

test('170: squats never get Band Leg Extension, hinges never Slider Leg Curl; Dumbbell Press ranks above Floor Press', () => {
  C.filter((e) => ['squat', 'lunge'].includes(e.movement_pattern)).forEach((e) =>
    assert.ok(!names(swapIn(C, e.name, { bestLimit: 99, otherLimit: 99 }).best.concat(swapIn(C, e.name, { bestLimit: 99, otherLimit: 99 }).other)).includes('Band Leg Extension'), e.name));
  C.filter((e) => e.movement_pattern === 'hinge').forEach((e) => {
    const r = swapIn(C, e.name, { bestLimit: 99, otherLimit: 99 });
    assert.ok(!names(r.best.concat(r.other)).includes('Slider Leg Curl'), e.name);
  });
  ['Push-Up', 'Bench Press'].forEach((n) => {
    const all = names(swapIn(C, n, { bestLimit: 99 }).best);
    assert.ok(all.indexOf('Dumbbell Press') < all.indexOf('Dumbbell Floor Press'), n + ': ' + all);
  });
  // No bench owned: Floor Press is offered, Dumbbell Press is not (equipment beats range of motion).
  const inv = PV.normalizeInventory(['dumbbells', 'resistance_bands', 'door_anchor']);
  const home = names(swapIn(C, 'Push-Up', { candidateFilter: (row) => PV.canPerform(row.id, inv) }).best);
  assert.ok(home.includes('Dumbbell Floor Press') && !home.includes('Dumbbell Press'), home.join(', '));
  // None of the additions' suggestions is "not a replacement".
  C160.forEach((e) => swapIn(C, e.name).best.concat(swapIn(C, e.name).other).filter((c) => ADDED.has(c.id))
    .forEach((c) => assert.notStrictEqual(c.suitability, 'not_replacement')));
});

test('the eight reviewed lists (owner, 2026-12-04)', () => {
  const g = {
    'Straight-Arm Pulldown': [['Cable Pullover'], []],
    'Cable Pullover': [['Straight-Arm Pulldown'], []],
    'Face Pull': [[], ['Band Pull-Apart', 'Reverse Pec Deck', 'Rear Delt Fly']],
    'Close-Grip Bench Press': [[], ['Dips', 'Assisted Dip', 'Bench Dip']],
    'Leg Extension': [[], []],
    'Cable Kickback': [[], []],
    'Front Raise': [[], []],
    'Upright Row': [[], []]
  };
  const g170 = Object.assign({}, g, {
    'Straight-Arm Pulldown': [['Cable Pullover', 'Dumbbell Pullover'], []],
    'Cable Pullover': [['Dumbbell Pullover', 'Straight-Arm Pulldown'], []],
    'Leg Extension': [['Band Leg Extension'], []]
  });
  // Release 2: the floor pullover joins the pullover lists, and the close-grip
  // bench press gets its first genuine home replacement (owner review 2026-12-04:
  // Close-Grip Push-Up over Bench Dip, which stays a related choice).
  const g177 = Object.assign({}, g170, {
    'Straight-Arm Pulldown': [['Cable Pullover', 'Dumbbell Pullover', 'Floor Dumbbell Pullover'], []],
    'Cable Pullover': [['Dumbbell Pullover', 'Floor Dumbbell Pullover', 'Straight-Arm Pulldown'], []],
    'Close-Grip Bench Press': [['Close-Grip Push-Up'], ['Dips', 'Assisted Dip', 'Bench Dip']]
  });
  // Release 3 (draft): the band face pull and the two floor/band kickbacks are the first genuine home replacements.
  const g187 = Object.assign({}, g177, {
    'Face Pull': [['Band Face Pull'], ['Band Pull-Apart', 'Reverse Pec Deck', 'Rear Delt Fly']],
    'Cable Kickback': [['Band Glute Kickback'], ['Bodyweight Donkey Kick']]   // the unloaded donkey kick is Related, never Best (trainer 2026-12-10)
  });
  [[C160, g, '160'], [C170, g170, '170'], [C177, g177, '177'], [C, g187, '187']].forEach(([cat, exp, label]) => Object.entries(exp).forEach(([n, [best, rel]]) => {
    const r = swapIn(cat, n);
    assert.deepStrictEqual([names(r.best), names(r.other)], [best, rel], label + ' ' + n);
    if (!best.length && !rel.length) {
      assert.strictEqual(r.supported, true, n + ' is a library exercise');
      assert.strictEqual(r.note, ES.NOTE.none);
    }
  }));
});

test('an empty list explains itself and the sheet keeps "Choose another exercise"', () => {
  assert.match(ES.NOTE.none, /genuine replacement/);
  assert.match(ES.NOTE.none, /choose another exercise yourself/);
  const page = fs.readFileSync('workout.html', 'utf8');
  const modal = page.slice(page.indexOf('id="exerciseSwapModal"'), page.indexOf('id="exerciseSwapModal"') + 3000);
  assert.match(modal, /Choose another exercise/);
  assert.match(page, /group\('Related exercises', result\.other,/);
  assert.match(page, /A different movement for similar muscles\. It may change the focus of this workout\./);
  assert.doesNotMatch(page, /group\('Other options'/);
});

/* ── 4. Equipment ───────────────────────────────────────────────────────────── */

test('equipment is a hard filter when it is known: the engine\'s canPerform through candidateFilter', () => {
  const inv = PV.normalizeInventory(['dumbbells', 'resistance_bands', 'door_anchor']);
  const filter = (row) => PV.canPerform(row.id, inv);
  ['Push-Up', 'Barbell Back Squat', 'Barbell Row', 'Bench Press', 'Lat Pulldown', 'Romanian Deadlift'].forEach((n) => {
    const r = swap(n, { candidateFilter: filter });
    r.best.concat(r.other).forEach((c) => assert.strictEqual(PV.canPerform(c.id, inv), true, n + ' → ' + c.name));
    // Everything offered is still a genuine replacement.
    r.best.forEach((c) => assert.ok(['direct', 'close'].includes(c.suitability)));
  });
  // No bench owned: Dumbbell Press (needs one) is not offered for Push-Up.
  assert.ok(!names(swap('Push-Up', { candidateFilter: filter }).best).includes('Dumbbell Press'));
  assert.ok(names(swap('Push-Up').best).includes('Dumbbell Press'), 'a gym list (no inventory) keeps it');
});

test('equipment-free sessions keep their restriction under the new rule', () => {
  ALL.forEach(({ src }) => {
    const r = swap(src.name, { candidateFilter: EF.isEquipmentFreeExercise });
    r.best.concat(r.other).forEach((c) => assert.ok(EF.isEquipmentFreeExercise(byName(c.name)), src.name + ' → ' + c.name));
  });
});

/* ── 5. The adaptive engine uses the same rule ─────────────────────────────── */

test('engine slots: direct/close are swaps, related is reported as a restructure, anything else is an error', () => {
  const row = (n) => ({ exercise_id: byName(n).id, name: n });
  const slots = {
    [byName('Bench Press').id]: { options: [row('Dumbbell Press')], fallback: { type: 'option', exercise: row('Push-Up') } },
    [byName('Pull-Up').id]: { options: [row('Dumbbell Row')] },
    [byName('Face Pull').id]: { options: [row('Band Pull-Apart')] },
    [byName('Barbell Back Squat').id]: { options: [row('Leg Extension')] },
    [byName('Lat Pulldown').id]: { options: [{ exercise_id: 'no-such-id', name: 'Ghost' }] }
  };
  const r = PV.reviewSlots(slots, C);
  assert.deepStrictEqual(r.swaps.map((s) => s.slot + ' → ' + s.exercise), ['Bench Press → Dumbbell Press', 'Bench Press → Push-Up']);
  assert.deepStrictEqual(r.restructures.map((s) => s.slot + ' → ' + s.exercise), ['Pull-Up → Dumbbell Row', 'Face Pull → Band Pull-Apart']);
  assert.deepStrictEqual(r.errors.map((e) => e.reason), ['not_a_replacement', 'unknown_exercise']);
  assert.strictEqual(r.errors[0].exercise, 'Leg Extension');
});

test('the engine and Swap give the same class for the same pair', () => {
  const pairs = [['Bench Press', 'Dumbbell Press'], ['Pull-Up', 'Dumbbell Row'], ['Barbell Back Squat', 'Leg Extension'], ['Face Pull', 'Rear Delt Fly']];
  pairs.forEach(([a, b]) => {
    const r = PV.reviewSlots({ [byName(a).id]: { options: [{ exercise_id: byName(b).id, name: b }] } }, C);
    const engine = (r.swaps[0] || r.restructures[0] || r.errors[0]).suitability || 'not_replacement';
    assert.strictEqual(engine, ES.explain(byName(a), byName(b)).suitability, a + ' → ' + b);
  });
});

/* ── 6. Fail closed ────────────────────────────────────────────────────────── */

test('without exercise-core Swap suggests nothing rather than guessing', () => {
  const ctx = { console };
  vm.runInNewContext(fs.readFileSync('exercise-substitution.js', 'utf8'), ctx);
  const r = ctx.ExerciseSubstitution.findSubstitutions({ name: 'Bench Press', exerciseId: byName('Bench Press').id }, C);
  assert.strictEqual(r.supported, true);
  assert.deepStrictEqual([r.best.length, r.other.length], [0, 0]);
  assert.strictEqual(r.note, ES.NOTE.none);
});
