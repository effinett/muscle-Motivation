/* Roadmap 4.3.9H catalog release 3 — DRAFT (not applied; owner approved guarded draft preparation
 * 2026-12-10). Proves the reviewed rows, the pending migration and its recovery, the fixture, the
 * equipment-free list and the engine agree; that the rows follow the catalog's classification rules;
 * how resolution behaves before and after the alias drop; and that the Band Chest Press text covers
 * both approved setups safely. Applying the SQL needs a separate owner approval. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const crypto = require('node:crypto');
const R = require('./benchmarks/home-catalog-additions-3.js');
const G = require('./benchmarks/build-home-catalog-migration-3.js');
const EF = require('./exercise-filters.js');
const EX = require('./exercise-core.js');
const PV = require('./program-variants.js');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const SQL = fs.readFileSync(G.FILE, 'utf8');
const REC = fs.readFileSync(G.RECOVERY_FILE, 'utf8');
const LIVE = R.withoutRelease3(EXERCISE_CATALOG);
const norm = (x) => EX.normalizeExerciseName(x);
const byId = (cat, id) => cat.find((e) => e.id === id);

test('the applied migration and its pending recovery are exactly what the generator builds', () => {
  assert.strictEqual(SQL, G.build());
  assert.strictEqual(REC, G.buildRecovery());
  // Applied 2026-12-10 as 20261210183917; the production statement was verified equal to this file
  // (read-only, 2026-12-17). The migration sits under its version; only the unapplied recovery is pending.
  assert.ok(G.FILE.endsWith('supabase/migrations/20261210183917_phase_439h_home_catalog_additions_3.sql'));
  assert.ok(G.RECOVERY_FILE.endsWith('supabase/pending/phase_439h_home_catalog_additions_3_recovery.sql'));
  assert.deepStrictEqual(fs.readdirSync('supabase/migrations').filter((f) => /additions_3/.test(f)),
    ['20261210183917_phase_439h_home_catalog_additions_3.sql']);
  assert.deepStrictEqual(fs.readdirSync('supabase/pending').filter((f) => /additions_3/.test(f)),
    ['phase_439h_home_catalog_additions_3_recovery.sql']);
  assert.strictEqual(crypto.createHash('sha256').update(SQL).digest('hex'),
    '8a87219bf8cd01fc10f2fdd3fba1829378553844c5b0a57d0a9f694f754f66c3');
});

test('the migration inserts ten and updates only two existing rows; no delete, DDL or other table', () => {
  // Code only: comments, string literals (messages, the reviewed text) and the temp-table clause are removed.
  const body = SQL.replace(/^\s*--.*$/gm, '').replace(/'(?:[^']|'')*'/g, "''").replace(/CREATE TEMP TABLE _h5_\w+ ON COMMIT DROP AS/g, '');
  assert.strictEqual((SQL.match(/CREATE TEMP TABLE/g) || []).length, 2);
  assert.doesNotMatch(body, /\b(DELETE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|CREATE (POLICY|TABLE public|INDEX|FUNCTION))\b/i);
  assert.deepStrictEqual(body.match(/INSERT INTO [a-z_.]+/gi), ['INSERT INTO public.exercises']);
  assert.deepStrictEqual(body.match(/UPDATE [a-z_.]+ SET [a-z_]+/gi),
    ['UPDATE public.exercises SET aliases', 'UPDATE public.exercises SET instructions']);
  // Each existing-row change is proven to touch only the columns it is allowed to change.
  assert.match(SQL, /the change to % touched another column/);
  assert.match(SQL, /an existing exercise row changed/);
});

test('the preflight pins the live 177-row state: count, Bodyweight count, id md5 and every full row', () => {
  assert.strictEqual(LIVE.length, 177);
  assert.strictEqual(G.md5Ids(LIVE.map((e) => e.id)), G.BEFORE.md5);
  assert.strictEqual(LIVE.filter((e) => e.equipment === 'Bodyweight').length, G.BEFORE.bodyweight);
  assert.match(SQL, /k_before +CONSTANT int +:= 177;/);
  assert.match(SQL, /k_after +CONSTANT int +:= 187;/);
  assert.match(SQL, /k_bw_after +CONSTANT int +:= 64;/);
  assert.ok(SQL.includes("k_md5_after  CONSTANT text := '" + G.md5Ids(EXERCISE_CATALOG.map((e) => e.id)) + "'"));
  assert.ok(SQL.includes("k_fp_before  CONSTANT text := '" + G.BEFORE.fullFp + "'"));
  assert.match(SQL, /IF v_fp IS DISTINCT FROM k_fp_before THEN\s+RAISE EXCEPTION/);
  // Production read 2026-12-10: the 177 rows, 59 Bodyweight, latest version 20261205231336.
  assert.strictEqual(G.BEFORE.total, 177);
});

test('ten rows, unique ids and names, lowercase aliases, no live collision, no token repeated', () => {
  assert.strictEqual(R.ROWS.length, 10);
  assert.strictEqual(new Set(R.ROWS.map((r) => r.id)).size, 10);
  assert.strictEqual(new Set(R.ROWS.map((r) => r.name)).size, 10);
  const live = new Map();
  LIVE.forEach((e) => [e.name].concat(e.aliases || []).forEach((t) => live.set(norm(t), e.id)));
  const mine = R.ROWS.flatMap((r) => [r.name].concat(r.aliases)).map(norm);
  assert.strictEqual(new Set(mine).size, mine.length, 'a proposed token repeats');
  assert.deepStrictEqual(mine.filter((t) => live.has(t)), [], 'no new token exists in the live catalog');
  // The dropped alias is owned by no new row and by no other live row.
  const drop = R.ALIAS_DROPS[0];
  assert.ok(!mine.includes(norm(drop.alias)));
  assert.deepStrictEqual(LIVE.filter((e) => (e.aliases || []).map(norm).includes(norm(drop.alias))).map((e) => e.id), [drop.id]);
  R.ROWS.forEach((r) => r.aliases.forEach((a) => assert.strictEqual(a, a.toLowerCase(), r.name)));
});

test('the alias drop: exactly "step up" leaves Dumbbell Step-Up; every other field stays', () => {
  const live = byId(LIVE, R.ALIAS_DROPS[0].id);
  const now = byId(EXERCISE_CATALOG, R.ALIAS_DROPS[0].id);
  assert.strictEqual(live.name, 'Dumbbell Step-Up');
  assert.deepStrictEqual(live.aliases, ['db step up', 'step up']);
  assert.deepStrictEqual(now.aliases, ['db step up']);
  assert.deepStrictEqual(Object.assign({}, now, { aliases: null }), Object.assign({}, live, { aliases: null }));
});

test('resolver before and after: the bare "step up" becomes ambiguous (ask, never guess); new names resolve', () => {
  const before = EX.createExerciseIndex(LIVE);
  const after = EX.createExerciseIndex(EXERCISE_CATALOG);
  const name = (idx, q) => idx.resolve(q).canonicalName || null;
  assert.strictEqual(name(before, 'step up'), 'Dumbbell Step-Up');
  const amb = after.resolve('step up');
  assert.strictEqual(amb.canonicalExerciseId, null, 'no silent guess between a weighted and an unweighted step-up');
  assert.ok(amb.candidates.length >= 2);
  const cases = {
    'db step up': ['Dumbbell Step-Up', 'Dumbbell Step-Up'],
    'dumbbell step up': ['Dumbbell Step-Up', 'Dumbbell Step-Up'],
    'bodyweight step up': [null, 'Bodyweight Step-Up'],
    'suitcase carry': [null, 'Suitcase Carry'],
    'farmer carry': ['Farmer Carry', 'Farmer Carry'],
    'standing band hip adduction': [null, 'Standing Band Hip Adduction'],
    'bent knee calf raise': [null, 'Standing Bent-Knee Calf Raise'],
    'band face pull': [null, 'Band Face Pull'],
    'face pull': ['Face Pull', 'Face Pull'],
    'band glute kickback': [null, 'Band Glute Kickback'],
    'donkey kick': [null, 'Bodyweight Donkey Kick'],
    'side lying hip abduction': [null, 'Side-Lying Hip Abduction'],
    'floor dumbbell fly': [null, 'Floor Dumbbell Fly'],
    'dumbbell fly': ['Dumbbell Fly', 'Dumbbell Fly'],
    'bodyweight good morning': [null, 'Bodyweight Good Morning'],
    'good morning': ['Good Morning', 'Good Morning'],
    'band chest press': ['Band Chest Press', 'Band Chest Press']
  };
  Object.entries(cases).forEach(([q, [b, a]]) => {
    assert.strictEqual(name(before, q), b, 'before: ' + q);
    assert.strictEqual(name(after, q), a, 'after: ' + q);
  });
});

test('classification: tags describe resistance; every row is strength and follows the catalog rules', () => {
  R.ROWS.forEach((r) => {
    assert.strictEqual(r.equipment === 'Bodyweight', r.is_bodyweight, r.name);
    assert.ok(['Dumbbell', 'Band', 'Bodyweight'].includes(r.equipment), r.name);
    assert.ok(EX.MOVEMENT_PATTERNS.includes(r.movement_pattern), r.name);
    assert.strictEqual(r.is_active, true);
    assert.strictEqual(r.is_assisted, false, r.name);
    assert.ok(r.instructions.length > 60 && r.tips.length > 60, r.name);
    assert.strictEqual(EX.getTrainingIntent(r), 'strength', r.name);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(r.instructions + r.tips), 'no emoji in product text');
  });
  const v = EX.validateExerciseCatalog(EXERCISE_CATALOG);
  assert.strictEqual(v.ok, true);
  assert.deepStrictEqual(v.warnings.filter((w) => R.ROWS.some((r) => r.id === w.id)), []);
});

test('equipment-free: four join (47 in all); Bodyweight Step-Up needs a step and is an exclusion', () => {
  const bw = R.ROWS.filter((r) => r.equipment === 'Bodyweight').map((r) => r.id).sort();
  assert.deepStrictEqual(R.EQUIPMENT_FREE_IDS.concat(R.BODYWEIGHT_NOT_FREE_IDS).sort(), bw);
  assert.deepStrictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.slice(-4), R.EQUIPMENT_FREE_IDS);
  assert.strictEqual(EF.EQUIPMENT_FREE_EXERCISE_IDS.length, 47);
  R.EQUIPMENT_FREE_IDS.forEach((id) => assert.ok(EF.isEquipmentFreeExercise(byId(EXERCISE_CATALOG, id))));
  R.ROWS.filter((r) => !R.EQUIPMENT_FREE_IDS.includes(r.id))
    .forEach((r) => assert.strictEqual(EF.isEquipmentFreeExercise(byId(EXERCISE_CATALOG, r.id)), false, r.name));
});

test('engine requirements: each row is equipment-free or has a requirement; Step-Up needs a step', () => {
  R.ROWS.forEach((r) => {
    const free = R.EQUIPMENT_FREE_IDS.includes(r.id);
    assert.strictEqual(!!PV.REQUIREMENTS[r.id], !free, r.name);
    assert.strictEqual(PV.canPerform(r.id, []), free, r.name + ' with nothing owned');
  });
  const can = (name, items) => PV.canPerform(R.ROWS.find((r) => r.name === name).id, PV.normalizeInventory(items));
  assert.strictEqual(can('Bodyweight Step-Up', ['step']), true);
  assert.strictEqual(can('Bodyweight Step-Up', ['dumbbells']), false);
  assert.strictEqual(can('Suitcase Carry', ['dumbbells']), true);
  assert.strictEqual(can('Floor Dumbbell Fly', ['dumbbells']), true);
  assert.strictEqual(can('Floor Dumbbell Fly', ['resistance_bands']), false);
  assert.strictEqual(can('Band Face Pull', ['resistance_bands']), false, 'Face Pull needs the door anchor');
  assert.strictEqual(can('Band Face Pull', ['resistance_bands', 'door_anchor']), true);
  // The two standing band hip exercises also need a safe ankle attachment (trainer 2026-12-10): bands plus
  // an anchor alone never establish one, and the pull-up assistance loop band never stands in for it.
  ['Band Glute Kickback', 'Standing Band Hip Adduction'].forEach((n) => {
    assert.strictEqual(can(n, ['resistance_bands', 'door_anchor']), false, n + ' needs the ankle strap');
    assert.strictEqual(can(n, ['resistance_bands', 'ankle_strap']), false, n + ' needs the anchor');
    assert.strictEqual(can(n, ['loop_band', 'door_anchor', 'ankle_strap']), false, n + ' needs a resistance band');
    assert.strictEqual(can(n, ['resistance_bands', 'door_anchor', 'ankle_strap']), true, n);
    assert.strictEqual(can(n, ['full_gym']), true, n);
    const row = R.ROWS.find((r) => r.name === n);
    assert.match(row.instructions, /ankle strap/);
    assert.match(row.tips, /ankle strap/);
  });
});

test('trainer copy decisions: calf support and donkey-kick padding are optional; step-up names its stable elevated surface', () => {
  const row = (n) => R.ROWS.find((r) => r.name === n);
  assert.match(row('Standing Bent-Knee Calf Raise').instructions, /if you want balance support/i);
  assert.match(row('Standing Bent-Knee Calf Raise').tips, /optional/i);
  assert.match(row('Bodyweight Donkey Kick').tips, /padding is optional/i);
  // Optional means neither is an equipment requirement: both stay equipment-free.
  assert.ok(R.EQUIPMENT_FREE_IDS.includes(row('Standing Bent-Knee Calf Raise').id));
  assert.ok(R.EQUIPMENT_FREE_IDS.includes(row('Bodyweight Donkey Kick').id));
  assert.match(row('Bodyweight Step-Up').instructions, /stable elevated surface/);
  assert.deepStrictEqual(PV.REQUIREMENTS[row('Bodyweight Step-Up').id], [['step']]);
});

test('Band Chest Press: the copy for both setups is live (release 3 applied 2026-12-10), so the gate allows bands alone or bands + anchor (#178)', () => {
  // The wrapped setup was never eligible ahead of its safe instructions: data first, then this gate.
  assert.deepStrictEqual(PV.REQUIREMENTS['6d7b582c-02cd-4a69-9c4d-490c15a6abc2'], [['resistance_bands', 'door_anchor'], ['resistance_bands']]);
  const t = R.TEXT_UPDATES[0];
  assert.match(t.instructions, /Wrapped: loop the band across your shoulder blades, below your neck and under your arms/);
  assert.match(t.instructions, /firm grip/);
  assert.match(t.tips, /never on your neck/);
  assert.match(t.tips, /nicks/);
});

test('suitability: trainer decisions hold (carry, hinge drill, calf bent-knee, step-up)', () => {
  const g = (n) => EXERCISE_CATALOG.find((e) => e.name === n);
  const cls = (a, b) => EX.classifySuitability(g(a), g(b)).class;
  // Suitcase vs Farmer: related, never Best, symmetric.
  assert.strictEqual(cls('Farmer Carry', 'Suitcase Carry'), 'related');
  assert.strictEqual(cls('Suitcase Carry', 'Farmer Carry'), 'related');
  // A hinge drill is never a Best replacement for a loaded hinge, floor pull or single-leg hinge (either way).
  ['Romanian Deadlift', 'Dumbbell Romanian Deadlift', 'Conventional Deadlift', 'Single-Leg Romanian Deadlift', 'Kettlebell Swing']
    .forEach((n) => {
      assert.ok(['related', 'not_replacement'].includes(cls('Bodyweight Good Morning', n)), n);
      assert.ok(['related', 'not_replacement'].includes(cls(n, 'Bodyweight Good Morning')), n);
    });
  // The standing bent-knee raise is never a Best swap for any other calf raise.
  EXERCISE_CATALOG.filter((e) => /calf raise/i.test(e.name) && e.name !== 'Standing Bent-Knee Calf Raise')
    .forEach((e) => assert.ok(['related', 'not_replacement'].includes(cls('Standing Bent-Knee Calf Raise', e.name)), e.name));
  // Weighted and unweighted step-ups are the same movement.
  assert.ok(['direct', 'close'].includes(cls('Bodyweight Step-Up', 'Dumbbell Step-Up')));
  // Box Jump -> Bodyweight Step-Up is the ONE reviewed one-way Related pair (trainer decision 2026-12-10);
  // the reverse stays unavailable and the rest of the classifier stays symmetric.
  assert.strictEqual(cls('Box Jump', 'Bodyweight Step-Up'), 'related');
  assert.strictEqual(cls('Bodyweight Step-Up', 'Box Jump'), 'not_replacement');
  assert.strictEqual(cls('Box Jump', 'Dumbbell Step-Up'), 'not_replacement', 'only the one reviewed pair, not the family');
});

test('Box Jump -> Bodyweight Step-Up: Related with the note, listed apart, never Best, never reverse, never a plan swap', () => {
  const g = (n) => EXERCISE_CATALOG.find((e) => e.name === n);
  const s = EX.classifySuitability(g('Box Jump'), g('Bodyweight Step-Up'));
  assert.deepStrictEqual([s.class, s.basis, s.note], ['related', 'reviewed_one_way', 'No jump; changes power intent.']);
  const swap = (n) => require('./exercise-substitution.js').findSubstitutions({ name: n, exerciseId: g(n).id }, EXERCISE_CATALOG);
  const jump = swap('Box Jump');
  assert.deepStrictEqual(jump.best.map((c) => c.name), [], 'never Best');
  const c = jump.other.find((x) => x.name === 'Bodyweight Step-Up');
  assert.ok(c && c.suitability === 'related' && c.note === 'No jump; changes power intent.');
  const back = swap('Bodyweight Step-Up');
  [].concat(back.best, back.other).forEach((x) => assert.notStrictEqual(x.name, 'Box Jump'));
  // The plan engine sees it as related too: an authored swap needs owner review, it is not taken automatically.
  assert.notStrictEqual(s.class, 'direct');
  assert.notStrictEqual(s.class, 'close');
});

test('hinge drill and loaded kickbacks: Related both ways, with a reason; the loaded cap is unchanged', () => {
  const g = (n) => EXERCISE_CATALOG.find((e) => e.name === n);
  const c = (a, b) => EX.classifySuitability(g(a), g(b));
  [['Back Extension', 'Bodyweight Good Morning'], ['Good Morning', 'Bodyweight Good Morning']].forEach(([a, b]) => {
    [[a, b], [b, a]].forEach(([x, y]) => {
      const r = c(x, y);
      assert.strictEqual(r.class, 'related', x + ' -> ' + y);
      assert.match(r.note, /Technique drill/);
    });
  });
  ['Cable Kickback', 'Band Glute Kickback'].forEach((loaded) => {
    [[loaded, 'Bodyweight Donkey Kick'], ['Bodyweight Donkey Kick', loaded]].forEach(([x, y]) => {
      const r = c(x, y);
      assert.strictEqual(r.class, 'related', x + ' -> ' + y);
      assert.match(r.note, /lighter than a loaded kickback/);
    });
  });
  // Loaded kickbacks stay close to each other; the loaded hinge cap is untouched.
  assert.ok(['direct', 'close'].includes(c('Cable Kickback', 'Band Glute Kickback').class));
  ['Romanian Deadlift', 'Conventional Deadlift', 'Kettlebell Swing'].forEach((n) => {
    assert.ok(['related', 'not_replacement'].includes(c('Bodyweight Good Morning', n).class), n);
  });
});

test('Band Chest Press text: only instructions and tips change, both approved setups, with safety notes', () => {
  const t = R.TEXT_UPDATES[0];
  // The fixture catalog carries no text columns: the SQL is where the before and after text are pinned.
  assert.strictEqual(byId(LIVE, t.id).name, 'Band Chest Press');
  assert.notStrictEqual(t.instructions, t.beforeInstructions);
  const q = (x) => "'" + x.replace(/'/g, "''") + "'";
  [t.beforeInstructions, t.beforeTips, t.instructions, t.tips].forEach((x) => { assert.ok(SQL.includes(q(x))); assert.ok(REC.includes(q(x))); });
  assert.match(SQL, /UPDATE public\.exercises SET instructions = k_t0_i_after, tips = k_t0_t_after/);
  const text = (t.instructions + ' ' + t.tips).toLowerCase();
  assert.match(text, /anchor/, 'anchored setup');
  assert.match(text, /shoulder blades/, 'wrapped across the shoulder blades below the neck');
  assert.match(text, /(secure|check|inspect|tug|pull test)/, 'safety check before pressing');
  assert.match(text, /(snap|release|let go|control)/, 'safe release / control note');
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(text));
});

test('recovery safeguards: variant table locked before it is read, edited additions refused, timestamp consequence documented', () => {
  const lock = REC.indexOf("EXECUTE 'LOCK TABLE public.program_routine_variants IN SHARE MODE'");
  const read = REC.indexOf("FROM public.program_routine_variants x WHERE EXISTS");
  const del = REC.indexOf('DELETE FROM public.exercises WHERE id = ANY (k_ids)');
  assert.ok(lock > -1 && read > lock && del > read, 'lock, then the reference check, then the delete');
  assert.match(REC, /to_regclass\('public\.program_routine_variants'\) IS NOT NULL THEN\s+EXECUTE 'LOCK TABLE/);
  // Materially edited additions: every one must still equal its approved row, column for column.
  const edited = REC.indexOf('were edited since release');
  assert.ok(edited > -1 && edited < read && edited < del, 'checked before the references and the delete');
  R.ROWS.forEach((r) => assert.ok(REC.includes(r.instructions.replace(/'/g, "''")), r.name + ' approved text is pinned in the recovery'));
  // updated_at: the trigger advances it on the two touched rows, on apply and on recovery.
  [SQL, REC].forEach((x) => assert.match(x, /updated_at/));
  assert.match(REC, /re-applying needs a newly verified baseline/);
  assert.match(REC, /applying the release again aborts until a new baseline/);
});

test('recovery: generated from the same rows, deletes only the ten, restores alias and text, checks every id column', () => {
  assert.strictEqual(REC, G.buildRecovery());
  R.ROWS.forEach((r) => assert.ok(REC.includes(r.id), r.name));
  assert.strictEqual((REC.match(/DELETE FROM/g) || []).length, 1);
  assert.match(REC, /DELETE FROM public\.exercises WHERE id = ANY \(k_ids\);/);
  assert.deepStrictEqual((REC.replace(/^--.*$/gm, '').match(/UPDATE [a-z_.]+ SET [a-z_]+/gi)),
    ['UPDATE public.exercises SET aliases', 'UPDATE public.exercises SET instructions']);
  G.REF_COLUMNS.forEach(([t, c]) => assert.ok(REC.includes(t + '.' + c), t + '.' + c));
  G.REF_JSON.forEach(([t, c]) => assert.ok(REC.includes(t + '.' + c), t + '.' + c));
  assert.match(REC, /to_regclass\('public\.program_routine_variants'\)/);
  assert.match(REC, /the additions are in use/);
});
