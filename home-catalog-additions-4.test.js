'use strict';
// Catalog release 4 (4.3.9H, DRAFT, NOT APPLIED): the Front Raise and Upright Row families.
// Validates the guarded package against a SYNTHETIC 193-row catalog (the 187-row fixture plus the
// six reviewed rows). The fixture itself stays at production's 187 rows until the release is applied.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ES = require('./exercise-core.js');
const SUB = require('./exercise-substitution.js');
const PV = require('./program-variants.js');
const EF = require('./exercise-filters.js');
const ER = require('./exercise-requirements.js');
const R4 = require('./benchmarks/home-catalog-additions-4.js');
const B4 = require('./benchmarks/build-home-catalog-migration-4.js');
const { EXERCISE_CATALOG: C } = require('./benchmarks/exercise-fixtures.js');

const NEW = C.concat(R4.ROWS);
const by = (n, cat = NEW) => { const e = cat.find((x) => x.name === n); assert.ok(e, n); return e; };
const norm = (s) => ES.normalizeExerciseName(s);
const IDS = R4.ROWS.map((r) => r.id);

// The engine as it was before this release: the same file with the release 4 entries taken out.
function engineWithoutRelease4() {
  let core = fs.readFileSync(path.join(__dirname, 'exercise-core.js'), 'utf8');
  const lines = core.split('\n');
  const out = lines.filter((l) => !/catalog release 4|Release 4 \(DRAFT\)|one movement difference from the bar version|'cable upright row'|'cable front raise'|'plate front raise': \{/.test(l));
  assert.equal(lines.length - out.length, 6, 'exactly the release 4 lines are removed');
  const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(out.join('\n'), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'exercise-substitution.js'), 'utf8'), ctx);
  return { ES: ctx.ExerciseIntelligence, SUB: ctx.ExerciseSubstitution };
}

test('the pending SQL and recovery are generated from the reviewed rows, and stay guarded', () => {
  assert.equal(fs.readFileSync(B4.FILE, 'utf8'), B4.build());
  assert.equal(fs.readFileSync(B4.RECOVERY_FILE, 'utf8'), B4.buildRecovery());
  const sql = fs.readFileSync(B4.FILE, 'utf8');
  // The guard carries the fingerprint of the 2026-12-17 read-only production read, and re-computes it with
  // exactly the algorithm that read used (row_to_json text, '|' delimiter, id::text COLLATE "C").
  assert.equal(B4.BEFORE.fullFp, 'ae39e8d34880b94dda2c34c6d9843113');
  assert.match(sql, /k_fp_before  CONSTANT text := 'ae39e8d34880b94dda2c34c6d9843113';/);
  assert.match(sql, /SELECT md5\(string_agg\(row_to_json\(e\)::text, '\|' ORDER BY e\.id::text COLLATE "C"\)\) INTO v_fp FROM public\.exercises e;\s+IF v_fp IS DISTINCT FROM k_fp_before THEN\s+RAISE EXCEPTION/);
  assert.doesNotMatch(sql, /jsonb|to_jsonb|row_to_json\(e\)::jsonb/, 'never a JSONB or differently delimited hash');
  // The fingerprint is checked before the collision check and before any write.
  assert.ok(sql.indexOf('IF v_fp IS DISTINCT FROM k_fp_before') < sql.indexOf('INSERT INTO public.exercises'));
  // Without a recorded fingerprint the generator still fails closed.
  assert.match(B4.build({ fullFp: B4.UNREAD }), /IF k_fp_before = 'UNREAD' THEN\s+RAISE EXCEPTION/);
  assert.equal(B4.BEFORE.md5, B4.md5Ids(C.map((e) => e.id)), 'the recorded 187-row md5 is the fixture');
  assert.equal(B4.BEFORE.total, C.length);
  assert.equal(B4.BEFORE.bodyweight, C.filter((e) => e.equipment === 'Bodyweight').length);
  assert.doesNotMatch(sql, /\b(UPDATE|DELETE|ALTER|GRANT|TRUNCATE)\b|\bDROP (TABLE|COLUMN|INDEX|POLICY|FUNCTION)\b/, 'inserts only (ON COMMIT DROP only removes the temp tables)');
  IDS.forEach((id) => assert.ok(sql.includes(id)));
  // Not applied: only the pending folder knows these ids.
  for (const f of fs.readdirSync(path.join(__dirname, 'supabase', 'migrations'))) {
    const s = fs.readFileSync(path.join(__dirname, 'supabase', 'migrations', f), 'utf8');
    IDS.forEach((id) => assert.ok(!s.includes(id), f));
  }
});

test('REPLAY and the recovery verify the original 187 rows by their full-row fingerprint, not just counts and ids', () => {
  const sql = fs.readFileSync(B4.FILE, 'utf8');
  const replay = sql.slice(sql.indexOf('-- REPLAY'), sql.indexOf("RAISE NOTICE 'h6 REPLAY"));
  // REPLAY: every original row (all ids except the six) must hash to the recorded fingerprint before the no-op.
  assert.match(replay, /IF k_fp_before = 'UNREAD' THEN\s+RAISE EXCEPTION/);
  assert.match(replay, /SELECT md5\(string_agg\(row_to_json\(e\)::text, '\|' ORDER BY e\.id::text COLLATE "C"\)\) INTO v_fp\s+FROM public\.exercises e WHERE e\.id NOT IN \(SELECT id FROM _h6_expected\);\s+IF v_fp IS DISTINCT FROM k_fp_before THEN\s+RAISE EXCEPTION 'h6 aborted \(DIVERGED\)/);
  const rec = fs.readFileSync(B4.RECOVERY_FILE, 'utf8');
  assert.match(rec, /k_fp_before  CONSTANT text := 'ae39e8d34880b94dda2c34c6d9843113';/);
  const fpAt = rec.indexOf('FROM public.exercises e WHERE NOT (e.id = ANY (k_ids));');
  const noop = rec.indexOf("RAISE NOTICE 'h6 recovery: catalog already");
  assert.ok(fpAt > 0 && fpAt < noop, 'the no-op is certified only after the originals are fingerprinted');
  assert.match(rec.slice(fpAt, noop), /IF v_fp IS DISTINCT FROM k_fp_before THEN\s+RAISE EXCEPTION/, 'a baseline with an edited row is not certified');
  const released = rec.indexOf('IF v_fp IS DISTINCT FROM k_fp_before THEN', noop);
  assert.ok(released > noop && released < rec.indexOf('DELETE FROM public.exercises'), 'RELEASED refuses an edited original before any delete');
  assert.match(rec, /IF v_fp_after IS DISTINCT FROM v_fp_before OR v_fp_after IS DISTINCT FROM k_fp_before THEN/);
  assert.ok(rec.indexOf("IF k_fp_before = 'UNREAD' THEN") < rec.indexOf('IF v_total = k_before'), 'no fingerprint: every state aborts');
  // The guards are generated, not hand-edited: the options re-point both files the same way.
  assert.match(B4.buildRecovery({ fullFp: 'feedface' }), /k_fp_before  CONSTANT text := 'feedface';/);
  assert.match(B4.buildRecovery({ fullFp: B4.UNREAD }), /k_fp_before  CONSTANT text := 'UNREAD';/);
  // The dry run proves each refusal on a disposable replica.
  const dry = fs.readFileSync(path.join(__dirname, 'benchmarks', 'dry-run-catalog-release-4.sh'), 'utf8');
  for (const s of ['S10 REPLAY with an ORIGINAL row edited', 'S11 recovery RELEASED with an original row edited',
    'S12 recovery no-op on a baseline whose original row was edited', 'S13 the recovery with no recorded fingerprint', 'run d0 $REC']) {
    assert.ok(dry.includes(s), s);
  }
});

test('193-row synthetic catalog: valid, no duplicate names or aliases, family vocabulary kept', () => {
  assert.equal(C.length, 187);
  assert.equal(NEW.length, 193);
  const v = ES.validateExerciseCatalog(NEW);
  assert.equal(v.ok, true, JSON.stringify(v.errors));
  const owned = new Map();
  C.forEach((e) => [e.name].concat(e.aliases || []).forEach((n) => owned.set(norm(n), e.name)));
  R4.ROWS.forEach((r) => {
    assert.ok(!C.some((e) => e.id === r.id), r.name + ' id is new');
    [r.name].concat(r.aliases).forEach((n) => assert.ok(!owned.has(norm(n)), r.name + ': "' + n + '" is owned by ' + owned.get(norm(n))));
    r.aliases.forEach((a) => assert.equal(a, a.toLowerCase()));
    const base = by(/Front Raise/.test(r.name) ? 'Front Raise' : 'Upright Row');
    for (const k of ['category', 'primary_muscle', 'movement_pattern', 'force_type', 'tracking_type', 'default_unit', 'difficulty', 'is_unilateral']) {
      assert.deepEqual(r[k], base[k], r.name + ' ' + k);
    }
    assert.deepEqual(r.secondary_muscles, base.secondary_muscles, r.name);
    assert.equal(r.is_bodyweight, false);
    assert.equal(r.is_active, true);
    assert.equal(r.is_assisted, false);
    assert.ok(r.instructions.length > 120 && r.tips.length > 120, r.name);
  });
  const all = R4.ROWS.flatMap((r) => [r.name].concat(r.aliases).map(norm));
  assert.equal(new Set(all).size, all.length, 'no duplicates inside the release');
});

test('Upright Row text: controlled and comfortable, never a height to force', () => {
  R4.ROWS.filter((r) => /Upright Row/.test(r.name)).forEach((r) => {
    const text = r.instructions + ' ' + r.tips;
    assert.match(r.instructions, /slowly/, r.name);
    assert.match(r.instructions, /only as high as feels comfortable/, r.name);
    assert.match(r.tips, /There is no height to reach/, r.name);
    assert.doesNotMatch(text, /until your elbows reach|to shoulder height|as high as (you can|possible)|(pull|lift|go|push) (it )?higher|all the way/i, r.name);
  });
});

test('suitability: exactly the owner classification, in both directions (Dumbbell Upright Row close)', () => {
  R4.SUITABILITY.forEach((s) => {
    assert.equal(ES.classifySuitability(by(s.from), by(s.to)).class, s.class, s.from + ' → ' + s.to);
    assert.equal(ES.classifySuitability(by(s.to), by(s.from)).class, s.class, s.to + ' → ' + s.from);
  });
  assert.equal(R4.SUITABILITY.find((s) => s.to === 'Dumbbell Upright Row').class, 'close');
  assert.deepEqual(ES.classifySuitability(by('Upright Row'), by('Dumbbell Upright Row')).differences, ['grip']);
  // Without the engine entries the new rows join no family: the release must ship them.
  const E0 = engineWithoutRelease4();
  ['Cable Front Raise', 'Band Front Raise', 'Plate Front Raise'].forEach((n) =>
    assert.equal(E0.ES.classifySuitability(by('Front Raise'), by(n)).class, 'not_replacement', n));
});

test('the engine entries are inert on the 187-row catalog: every pair classifies as before', () => {
  const E0 = engineWithoutRelease4();
  for (const a of C) for (const b of C) {
    if (a === b) continue;
    const x = ES.classifySuitability(a, b), y = E0.ES.classifySuitability(a, b);
    if (x.class !== y.class || JSON.stringify(x.differences) !== JSON.stringify(y.differences)) {
      assert.fail(a.name + ' → ' + b.name + ': ' + y.class + ' became ' + x.class);
    }
  }
});

test('Swap on 193 rows: existing lists keep their members, order, tiers and classes; only two refs gain', () => {
  const strip = (list) => list.filter((c) => !IDS.includes(c.id)).map((c) => [c.id, c.tier, c.suitability].join(':'));
  const gained = [];
  let compared = 0;
  for (const e of C) {
    const ref = { exerciseId: e.id, name: e.name };
    const before = SUB.findSubstitutions(ref, C, { bestLimit: 50, otherLimit: 50 });
    const after = SUB.findSubstitutions(ref, NEW, { bestLimit: 50, otherLimit: 50 });
    assert.equal(after.kind, 'canonical', e.name);
    compared += before.best.length + before.other.length;
    assert.deepEqual(strip(after.best), strip(before.best), ref.name + ' best');
    assert.deepEqual(strip(after.other), strip(before.other), ref.name + ' other');
    const added = after.best.concat(after.other).filter((c) => IDS.includes(c.id)).map((c) => c.name);
    if (added.length) gained.push(e.name + ': ' + added.sort().join(', '));
  }
  assert.ok(compared > 1000, compared + ' existing candidates compared');
  assert.deepEqual(gained, [
    'Front Raise: Band Front Raise, Cable Front Raise, Plate Front Raise',
    'Upright Row: Band Upright Row, Cable Upright Row, Dumbbell Upright Row'
  ]);
  // Front Raise had no replacement before; now Best is the direct cable version first.
  const fr = SUB.findSubstitutions({ exerciseId: by('Front Raise').id, name: 'Front Raise' }, NEW);
  assert.equal(fr.best[0].name, 'Cable Front Raise');
  assert.equal(fr.best[0].suitability, 'direct');
  const ur = SUB.findSubstitutions({ exerciseId: by('Upright Row').id, name: 'Upright Row' }, NEW);
  assert.equal(ur.best[0].name, 'Cable Upright Row');
  assert.equal(ur.best.find((c) => c.name === 'Dumbbell Upright Row').suitability, 'close');
});

test('no new Program eligibility: nothing equipment-free, no Program, physical requirements fail closed', () => {
  const ROW = Object.fromEntries(R4.ROWS.map((r) => [r.name, r]));
  for (const r of R4.ROWS) {
    assert.ok(!ER.EQUIPMENT_FREE_EXERCISE_IDS.includes(r.id), r.name);
    assert.ok(!ER.NO_EQUIPMENT_OUTSIDE_POOL[r.id], r.name);
    assert.equal(EF.isEquipmentFreeExercise(r), false, r.name);
    assert.equal(EF.needsNoEquipment(r), false, r.name);
    assert.equal(PV.allowedInSetup(r.id, 'bodyweight', []), false, r.name);
    assert.equal(PV.canPerform(r.id, []), false, r.name);
    assert.equal(ER.noteFor(r.id, r.equipment), null, r.name + ': the tag already says what it needs');
  }
  assert.deepEqual(ER.physicalRequirement(ROW['Cable Front Raise'].id).kind, 'unknown');
  assert.deepEqual(ER.physicalRequirement(ROW['Plate Front Raise'].id).kind, 'unknown');
  // 'Plate' (owner review item 4) is a display string only: it normalizes exactly like the proposal's 'Other',
  // gets no filter chip, and no home kit item can satisfy it (gym only, fail closed).
  assert.equal(ES.normalizeEquipment('Plate'), ES.normalizeEquipment('Other'));
  assert.ok(!EF.EQUIPMENT.some((o) => o.key === ES.normalizeEquipment('Plate')));
  assert.equal(PV.canPerform(ROW['Plate Front Raise'].id, Object.keys(PV.ITEMS || {})), false);
  assert.deepEqual(ER.physicalRequirement(ROW['Cable Upright Row'].id).kind, 'unknown');
  assert.equal(PV.canPerform(ROW['Band Front Raise'].id, ['resistance_bands']), true);
  assert.equal(PV.canPerform(ROW['Band Upright Row'].id, ['resistance_bands']), true);
  assert.equal(PV.canPerform(ROW['Dumbbell Upright Row'].id, ['dumbbells']), true);
  assert.equal(PV.canPerform(ROW['Cable Upright Row'].id, ['dumbbells', 'resistance_bands', 'door_anchor']), false);
  assert.equal(PV.canPerform(ROW['Cable Upright Row'].id, 'full_gym'), true);
  assert.deepEqual(R4.EQUIPMENT_FREE_IDS, []);
  // No Routine, Program or variant anywhere in the repository prescribes them.
  const skip = new Set(['home-catalog-additions-4.js', 'build-home-catalog-migration-4.js', 'dry-run-catalog-release-4.sh',
    'home-catalog-additions-4.test.js', 'exercise-requirements.js', 'program-variants.test.js', 'catalog-proposal-4.js']);
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (f.name === 'node_modules' || f.name === '.git' || f.name === 'pending') continue;
      const p = path.join(d, f.name);
      if (f.isDirectory()) { walk(p); continue; }
      if (skip.has(f.name) || !/\.(js|json|jsonl|html|sql)$/.test(f.name)) continue;
      const s = fs.readFileSync(p, 'utf8');
      IDS.forEach((id) => assert.ok(!s.includes(id), path.relative(__dirname, p) + ' references a release 4 row'));
    }
  })(__dirname);
});

test('resolver: every new name and alias resolves to its row; existing benchmark queries do not move', () => {
  const i187 = ES.createExerciseIndex(C), i193 = ES.createExerciseIndex(NEW);
  R4.ROWS.forEach((r) => [r.name].concat(r.aliases).forEach((q) => {
    const x = i193.resolve(q);
    assert.equal(x.canonicalExerciseId, r.id, q);
  }));
  const cases = fs.readFileSync(path.join(__dirname, 'benchmarks', 'exercise-cases.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  let compared = 0;
  const gained = [];
  for (const c of cases) {
    if (!c.input || typeof c.input.query !== 'string') continue;
    const a = i187.resolve(c.input.query), b = i193.resolve(c.input.query);
    const head = (r) => JSON.stringify([r.canonicalExerciseId, r.matchType, r.confidence]);
    const cands = (r, keepNew) => (r.candidates || []).map((x) => x.canonicalExerciseId || x.id).filter((id) => keepNew || !IDS.includes(id));
    assert.equal(head(b), head(a), c.id + ' "' + c.input.query + '"');
    assert.deepEqual(cands(b, false), cands(a, false), c.id + ': existing candidates keep their order');
    if (cands(b, true).length !== cands(a, true).length) gained.push(c.id);
    compared++;
  }
  // Only the bare word "raise" (already an ambiguous chooser) gains a choice, appended last: Plate Front Raise.
  assert.deepEqual(gained, ['ambiguous-raise', 'disc-raise-core']);
  assert.ok(compared > 200, compared + ' cases compared');
});

test('the fixture md5 is the production record for 187 rows; the 193-row md5 is the generated target', () => {
  const sql = fs.readFileSync(B4.FILE, 'utf8');
  const after = B4.md5Ids(NEW.map((e) => e.id));
  assert.ok(sql.includes("k_md5_after  CONSTANT text := '" + after + "'"));
  assert.equal(crypto.createHash('md5').update(C.map((e) => e.id).sort().join(',')).digest('hex'), '77ff364e3477aeb2761242c3a23a7c15');
});
