/* ability-loading.test.js — demonstrated movement abilities in adaptive session loading
 * (roadmap 4.3.9H phase 6, owner round 3, 2026-12-17).
 *
 * Abilities are independent of equipment, experience and Program eligibility. The only source is an
 * explicit, versioned profile record (proposal p6_2, not applied); nothing is inferred. Today no
 * profile has one, so every ability-gated movement keeps its slot's options or fallback.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const PV = require('./program-variants.js');
const SL = require('./session-loader.js');
const APPLIED = require('./benchmarks/muscle-gain-home-applied-p5_4.json');
const { EXERCISE_CATALOG } = require('./benchmarks/exercise-fixtures.js');

const schedCtx = {};
vm.runInNewContext(fs.readFileSync('./schedules.js', 'utf8') + '\nthis.getScheduleForDays = getScheduleForDays;', schedCtx);
const GATED = PV.ABILITY_REQUIREMENTS;
const patternOf = (id) => { const e = EXERCISE_CATALOG.find((x) => x.id === id); return e ? e.movement_pattern : null; };
const PRIMARY = new Set(['squat', 'hinge', 'lunge', 'horizontal_push', 'horizontal_pull', 'vertical_push', 'vertical_pull']);
const record = (items) => ({ v: 1, items });

test('the ability codes are exactly the engine\'s gates', () => {
  assert.deepStrictEqual([...SL.ABILITY_CODES], [...new Set(Object.values(GATED).map((g) => g.ability))].sort());
});

test('abilitiesOf: explicit positive, negative, missing, malformed and conflicting values', () => {
  const p = (m) => [...SL.abilitiesOf({ movement_abilities: m })];
  // Missing: every current profile (no column yet) and every legacy profile.
  assert.deepStrictEqual([...SL.abilitiesOf({})], []);
  assert.deepStrictEqual([...SL.abilitiesOf(null)], []);
  assert.deepStrictEqual([...SL.abilitiesOf({ movement_abilities: null })], []);
  // Explicit positive and negative.
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: true }])), ['chin_up']);
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: false }])), []);
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: true }, { code: 'pull_up', can: false }, { code: 'dip', can: true }])), ['chin_up', 'dip']);
  // Conflicting: recorded both ways is unknown, in either order.
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: true }, { code: 'chin_up', can: false }])), []);
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: false }, { code: 'chin_up', can: true }])), []);
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: true }, { code: 'chin_up', can: true }])), ['chin_up'], 'a repeat is not a conflict');
  // Malformed records are none at all; malformed or unknown items grant nothing.
  for (const bad of ['chin_up', ['chin_up'], { items: [{ code: 'chin_up', can: true }] }, { v: 2, items: [{ code: 'chin_up', can: true }] },
    { v: 1, items: 'chin_up' }, { v: 1, items: Array.from({ length: 51 }, () => ({ code: 'chin_up', can: true })) }]) {
    assert.deepStrictEqual(p(bad), [], JSON.stringify(bad));
  }
  assert.deepStrictEqual(p(record([{ code: 'chin_up', can: 'yes' }, { code: 'chin_up' }, { code: 'CHIN_UP', can: true }, { code: 'muscle_up', can: true },
    null, 'chin_up', { code: 7, can: true }, { code: 'pull_up', can: true }])), ['pull_up']);
});

test('nothing is inferred: no ability from equipment, experience or Program eligibility', () => {
  for (const profile of [{ equipment: ['pull_up_bar', 'step'], training_experience: 'advanced' },
    { equipment: ['full_gym'], gym_access: 'full_gym', training_experience: 'intermediate' }, { training_days: 6 }]) {
    assert.deepStrictEqual([...SL.abilitiesOf(profile)], [], JSON.stringify(profile));
  }
});

test('approved Phase 5 rows × days × experience × length × kit × abilities: gates hold, length and coverage too', () => {
  const variants = APPLIED.rows.map((r) => ({ id: r.variantId, program_routine_id: r.programRoutineId, setup: 'home', routine_id: r.routineId,
    length_plan: r.lengthPlan, slot_spec: r.slotSpec,
    workout_templates: { id: r.routineId, name: r.name, exercises: r.exercises, is_platform: true, visibility: 'published' } }));
  const kits = [['dumbbells'], ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor'],
    ['dumbbells', 'resistance_bands', 'pull_up_bar'], ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'pull_up_bar', 'step'],
    ['dumbbells', 'adjustable_bench', 'resistance_bands', 'door_anchor', 'sliders', 'pull_up_bar', 'step', 'loop_band']];
  const sets = [[], SL.ABILITY_CODES.slice()].concat(SL.ABILITY_CODES.map((c) => [c]));
  const tally = { builds: 0, changed: 0, gatedChosen: {}, blockedBoth: 0 };
  for (const r of APPLIED.rows) {
    const v = variants.find((x) => x.program_routine_id === r.programRoutineId);
    for (const days of [2, 3, 4, 5, 6]) {
      const schedule = Array.from(schedCtx.getScheduleForDays('muscle_gain', days));
      for (const experience of ['beginner', 'intermediate']) {
        for (const minutes of SL.LENGTHS) {
          for (const kit of kits) {
            const run = (codes) => SL.preparePilot({ enabled: true, entitled: true, programSlug: 'muscle_gain', sessionKey: r.key,
              programRoutineId: r.programRoutineId, variants: [v], completedInProgram: 0, lengthMin: minutes, scheduleKeys: schedule,
              gymFits: () => true, profile: { equipment: kit, gym_access: 'home_basic', workout_minutes: minutes, training_days: days,
                training_experience: experience, ...(codes ? { movement_abilities: record(codes.map((code) => ({ code, can: true }))) } : {}) } });
            const none = run(null);
            // An empty record is exactly today's behaviour (no column).
            assert.strictEqual(JSON.stringify(run([])), JSON.stringify(none));
            for (const codes of sets.slice(1)) {
              const out = run(codes);
              const where = [r.key, days, experience, minutes, kit.join('+'), codes.join('+')].join(' ');
              if (none.status === 'blocked') { assert.strictEqual(out.status, 'blocked', where); tally.blockedBoth++; continue; }
              assert.strictEqual(out.status, 'variant', where);
              tally.builds++;
              const ex = out.result.exercises;
              // 1. Every ability-gated exercise chosen has its ability on record AND its equipment.
              for (const e of ex) {
                const g = GATED[e.exercise_id];
                if (!g) continue;
                assert.ok(codes.includes(g.ability), where + ' ' + e.name);
                assert.ok(PV.canPerform(e.exercise_id, out.adaptContext.inventory), where + ' needs equipment: ' + e.name);
                tally.gatedChosen[e.name] = (tally.gatedChosen[e.name] || 0) + 1;
              }
              // 2. Never over the selected length, exactly like the build without abilities.
              assert.strictEqual(out.result.fits, none.result.fits, where);
              if (out.result.fits) assert.ok(out.result.estimateMin <= minutes, where);
              // 3. Primary movement coverage is kept.
              const prim = (list) => new Set(list.map((e) => patternOf(e.exercise_id)).filter((p) => PRIMARY.has(p)));
              //    A pattern may go only when it was a fallback stand-in: the written session does not contain it,
              //    and the ability build restores a written pattern the fallback build lacked (e.g. full_b's written
              //    Chin-Up returns, and the row that its move_sets fallback supplied is no longer needed).
              const written = prim(r.exercises), got = prim(ex), had = prim(none.result.exercises);
              const restored = [...got].filter((p) => written.has(p) && !had.has(p));
              //    Or it was cut by the authored trim order: every written slot that supplied it is cut earlier in
              //    lengthPlan.trim than a gated written slot the ability restored (upper_a: the author cuts the
              //    Shoulder Press before the Chin-Up, so at 30 minutes the Chin-Up stays and the press goes).
              const cutAt = (slot) => { const i = (r.lengthPlan.trim || []).findIndex((t) => t.cut === slot); return i < 0 ? Infinity : i; };
              const outFor = out.result.standsFor || {}, noneFor = none.result.standsFor || {};
              const present = new Set(ex.map((e) => e.exercise_id)), presentNone = new Set(none.result.exercises.map((e) => e.exercise_id));
              const restoredGated = Object.keys(outFor).filter((w) => GATED[outFor[w]] && present.has(outFor[w]) && !presentNone.has(outFor[w]));
              for (const p of had) {
                if (got.has(p)) continue;
                if (!written.has(p) && restored.length > 0) { tally.fallbackReplaced = (tally.fallbackReplaced || 0) + 1; continue; }
                const sources = Object.keys(noneFor).filter((w) => presentNone.has(noneFor[w]) && patternOf(noneFor[w]) === p);
                assert.ok(sources.length > 0 && restoredGated.length > 0 &&
                  sources.every((w) => restoredGated.some((g) => cutAt(w) < cutAt(g))), where + ' lost ' + p);
                tally.trimOrderCut = (tally.trimOrderCut || 0) + 1;
              }
              // 4. A gated exercise stands in only for a written exercise of the same movement pattern.
              for (const [written, standIn] of Object.entries(out.result.standsFor || {})) {
                if (GATED[standIn] && standIn !== written) assert.strictEqual(patternOf(standIn), patternOf(written), where);
              }
              if (JSON.stringify(ex) !== JSON.stringify(none.result.exercises)) tally.changed++;
            }
          }
        }
      }
    }
  }
  assert.ok(tally.builds > 0 && tally.changed > 0, JSON.stringify(tally));
  console.log('# ability matrix', JSON.stringify(tally));
});

test('p6_2 proposal: the database check lists exactly the loader\'s codes, and nothing reads the column yet', () => {
  const sql = fs.readFileSync('./supabase/pending/phase_439h_p6_2_profiles_movement_abilities.sql', 'utf8');
  const m = sql.match(/c <> ALL \(ARRAY\[([^\]]*)\]\)/);
  assert.ok(m, 'code list present');
  assert.deepStrictEqual(m[1].split(',').map((s) => s.trim().replace(/'/g, '')), [...SL.ABILITY_CODES]);
  // Pending only: no page selects or writes the column (PostgREST would fail on a missing column).
  for (const f of fs.readdirSync('.').filter((n) => n.endsWith('.html'))) {
    assert.ok(!fs.readFileSync(f, 'utf8').includes('movement_abilities'), f);
  }
});
