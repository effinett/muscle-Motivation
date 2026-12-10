/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Session loader (roadmap 4.3.9H, phase 6 DRAFT)
 *
 * Decides WHICH workout a person gets for a Program session, from what is already loaded:
 * the session's identity, the Program's variant rows (the shape of `program_routine_variants`),
 * the person's profile (frequency, usual length, equipment, experience) and today's setup choice.
 * It does not fetch, write or render. The page loads the rows (after the owner approves p5_1–p5_4)
 * and hands them in; this module returns one frozen answer.
 *
 *   status 'baseline' — the existing gym session, exactly as today (flag off, an equipment-free
 *                       Program, a gym setup, or a session that has no variants).
 *   status 'variant'  — the home variant row for this session.
 *   status 'blocked'  — fail closed with a message: not entitled, invalid setup, equipment not set,
 *                       a setup with no workout yet, or variants that could not be loaded.
 *
 * Rules it keeps:
 *   - ACTIVATION IS OFF: `enabled` must be exactly true. Anything else is the baseline, unchanged.
 *   - ONE equipment context: the setup and what the person owns come from SessionEquipment, the same
 *     answer every pick uses. This module never re-derives equipment.
 *   - The session keeps its identity across setups: `identity.key` is program:session and does not
 *     contain the setup, so switching setup keeps the same session and day (plan §7).
 *   - Today's setup is today only: it is never written, and a workout already started keeps the setup
 *     it started with (`started` + `storedSetup` win over a new request).
 *   - NULL profile equipment is not [] (SessionEquipment keeps that contract); legacy and unmanaged
 *     sessions are returned as the baseline untouched; inputs are never mutated.
 * Pure: no DOM, fetch, DB, env or clock. Loaded after program-variants.js and session-equipment.js.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  function dep(name, file) {
    if (root && root[name]) return root[name];
    if (typeof require === 'function') { try { return require(file); } catch (e) { return null; } }
    return null;
  }
  var SE = dep('SessionEquipment', './session-equipment.js');
  var PV = dep('ProgramVariants', './program-variants.js');

  var LENGTHS = [30, 45, 60, 90];
  var EXPERIENCE = ['beginner', 'intermediate', 'advanced'];

  var MESSAGES = Object.freeze({
    variants_unavailable: 'We couldn’t load your workout options right now — try again in a moment.',
    engine_unavailable: 'Workout choices aren’t available right now — try again in a moment.',
    no_variant_for_setup: 'There isn’t a version of this workout for that setup yet. Pick another setup for today.',
    variant_missing: 'This workout isn’t available for your setup yet.'
  });

  function freeze(o) { return Object.freeze(o); }
  function validLength(m) { var n = +m; return LENGTHS.indexOf(n) !== -1 ? n : null; }
  function experienceOf(profile) { var e = profile && profile.training_experience; return EXPERIENCE.indexOf(e) !== -1 ? e : null; }
  function daysOf(profile) { var d = parseInt(profile && profile.training_days, 10); return d >= 2 && d <= 6 ? d : null; }

  // Today's setup choice. A started workout never changes: it keeps what it began with (or nothing).
  // A request that is not a known setup is passed through unchanged so SessionEquipment blocks it
  // (it is never silently ignored in favour of the profile).
  function resolveToday(input) {
    var i = input || {};
    var has = function (v) { return v !== undefined && v !== null; };
    if (i.started === true) return freeze({ setup: has(i.storedSetup) ? i.storedSetup : null, locked: true, source: has(i.storedSetup) ? 'stored' : 'none' });
    if (has(i.requested)) return freeze({ setup: i.requested, locked: false, source: 'requested' });
    return freeze({ setup: null, locked: false, source: 'none' });
  }

  function identityOf(i, setup, variant) {
    return freeze({
      key: String(i.programSlug || '') + ':' + String(i.sessionKey || ''),
      programSlug: i.programSlug || null,
      sessionKey: i.sessionKey || null,
      setup: setup,
      programRoutineId: i.programRoutineId == null ? null : i.programRoutineId,
      variantId: variant ? variant.id : null,
      routineId: variant ? variant.routine_id : null
    });
  }

  function answer(status, setup, ctx, variant, i, extra) {
    var lengthMin = validLength(i.lengthMin) || validLength(i.profile && i.profile.workout_minutes) || 60;
    var adaptContext = null;
    if (status === 'variant') {
      adaptContext = freeze({ setup: 'home', inventory: ctx.inventory, experience: experienceOf(i.profile),
        trainingDays: daysOf(i.profile), lengthMin: lengthMin, slots: variant.slot_spec });
    } else if (status === 'baseline') {
      adaptContext = freeze({ setup: 'gym', lengthMin: lengthMin });   // build → adapt, unchanged (baseline lock)
    }
    var e = extra || {};
    return freeze({ status: status, setup: setup, context: ctx, variant: variant || null,
      identity: identityOf(i, setup, variant), adaptContext: adaptContext,
      reason: e.reason || null, message: e.message || null });
  }
  function blocked(i, ctx, reason, message) { return answer('blocked', null, ctx, null, i, { reason: reason, message: message }); }

  /* input: { enabled, entitled, programSlug, sessionKey, programRoutineId, equipmentFreeProgram,
   *          variants (Program's rows, [] when none, null when the load failed),
   *          profile { equipment, gym_access, workout_minutes, training_days, training_experience },
   *          requestedSetup, storedSetup, started, lengthMin } */
  function loadSession(input) {
    var i = input || {};
    if (i.equipmentFreeProgram === true || i.enabled !== true) {
      var off = SE ? SE.resolveContext({ enabled: false, equipmentFreeProgram: i.equipmentFreeProgram === true }) : null;
      return answer('baseline', 'gym', off, null, i, { reason: i.equipmentFreeProgram === true ? 'equipment_free_program' : 'off' });
    }
    if (!SE || !PV) return blocked(i, null, 'engine_unavailable', MESSAGES.engine_unavailable);
    // Activation on from here: every doubt fails closed.
    if (!Array.isArray(i.variants)) return blocked(i, null, 'variants_unavailable', MESSAGES.variants_unavailable);
    var programAdaptive = i.variants.length > 0;
    var mine = i.variants.filter(function (v) { return v && v.program_routine_id === i.programRoutineId; });
    // A Program with no variants, or a session that has none (legacy push/pull/legs): unmanaged, unchanged.
    if (!programAdaptive || mine.length === 0) {
      return answer('baseline', 'gym', SE.resolveContext({ enabled: false }), null, i, { reason: programAdaptive ? 'gym_only_session' : 'no_variants' });
    }
    var today = resolveToday({ requested: i.requestedSetup, storedSetup: i.storedSetup, started: i.started });
    var ctx = SE.resolveContext({ enabled: true, adaptive: true, equipmentFreeProgram: false,
      entitled: i.entitled === true, setup: today.setup, profile: i.profile || {} });
    if (ctx.kind === 'blocked') return blocked(i, ctx, ctx.reason, ctx.message);
    if (ctx.kind === 'gym') return answer('baseline', 'gym', ctx, null, i, { reason: 'gym_setup' });
    var variant = null;
    mine.forEach(function (v) { if (!variant && v.setup === ctx.setup) variant = v; });
    if (!variant) {
      var reason = ctx.kind === 'bodyweight' ? 'no_variant_for_setup' : 'variant_missing';
      return blocked(i, ctx, reason, MESSAGES[reason]);
    }
    return answer('variant', ctx.setup, ctx, variant, i, { reason: 'variant' });
  }

  // The session's exercises for a loaded answer. `rows` are the Routine's exercises the page already holds
  // (the gym Routine for a baseline, the variant's Routine for a variant); `gymPlan` is the gym length plan.
  // Nothing here reads equipment: the context was already decided.
  function build(loaded, rows, gymPlan) {
    if (!loaded || !PV || !loaded.adaptContext) return null;
    if (loaded.status === 'variant') return PV.adaptSession(rows, loaded.variant.length_plan, loaded.adaptContext);
    return PV.adaptSession(rows, gymPlan, loaded.adaptContext);
  }

  // The setups a person can pick for TODAY for one session: the gym baseline plus every setup that has a
  // variant row for it. Empty when there are no variants (nothing to switch between).
  function setupOptions(variants, programRoutineId) {
    if (!Array.isArray(variants)) return [];
    var seen = {}, out = [];
    variants.forEach(function (v) {
      if (v && v.program_routine_id === programRoutineId && typeof v.setup === 'string' && !seen[v.setup]) { seen[v.setup] = true; out.push(v.setup); }
    });
    return out.length ? ['gym'].concat(out) : [];
  }

  var api = { MESSAGES: MESSAGES, LENGTHS: LENGTHS, resolveToday: resolveToday, loadSession: loadSession, build: build, setupOptions: setupOptions };
  root.SessionLoader = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
