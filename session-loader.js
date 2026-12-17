/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Session loader (roadmap 4.3.9H, phase 6)
 *
 * Decides WHICH workout a person gets for a Program session, from what is already loaded:
 * the session's identity, the Program's variant rows (the shape of `program_routine_variants`),
 * the person's profile (frequency, usual length, equipment, experience) and today's setup choice.
 * It does not fetch, write or render. With the gate enabled, the page loads entitled rows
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

  // Demonstrated movement abilities (owner round 3, 2026-12-17). Kept apart from equipment,
  // experience and Program eligibility: owning a pull-up bar proves nothing about a pull-up,
  // and no level implies an ability. The only source is an explicit record on the profile,
  //   profiles.movement_abilities = { v: 1, items: [{ code, can: true | false }] }
  // (proposal p6_2, NOT applied; no app writes it yet). Until it exists, every profile has none
  // and every ability-gated movement keeps its slot's options or fallback (fail closed).
  // Codes are the engine's ABILITY_REQUIREMENTS codes; anything else is ignored. A code recorded
  // both ways is unknown. A malformed record is none at all.
  var ABILITY_CODES = (function () {
    var out = [];
    var req = PV && PV.ABILITY_REQUIREMENTS ? PV.ABILITY_REQUIREMENTS : {};
    Object.keys(req).forEach(function (k) { var c = req[k] && req[k].ability; if (c && out.indexOf(c) === -1) out.push(c); });
    return Object.freeze(out.sort());
  })();
  var MAX_ABILITY_ITEMS = 50;
  function abilitiesOf(profile) {
    var m = profile && profile.movement_abilities;
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.v !== 1 || !Array.isArray(m.items) ||
        m.items.length > MAX_ABILITY_ITEMS) return Object.freeze([]);
    var yes = {}, no = {};
    m.items.forEach(function (it) {
      if (!it || typeof it !== 'object' || typeof it.code !== 'string' || typeof it.can !== 'boolean') return;
      if (ABILITY_CODES.indexOf(it.code) === -1) return;
      (it.can ? yes : no)[it.code] = true;
    });
    return Object.freeze(ABILITY_CODES.filter(function (c) { return yes[c] && !no[c]; }));
  }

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
        trainingDays: daysOf(i.profile), completedInProgram: i.completedInProgram,
        lengthMin: lengthMin, slots: variant.slot_spec, abilities: abilitiesOf(i.profile) });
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
    // A known pilot session with an empty RLS result must never switch a home user to the gym.
    if (i.managed !== true && (!programAdaptive || mine.length === 0)) {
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

  // Only the 13 scheduled Muscle Gain sessions have a reviewed home version.
  // Legacy push/pull/legs and other Programs retain their original launch path.
  function isPilot(slug, key) {
    return slug === 'muscle_gain' && /^(full_[abc]|(upper|lower|push|pull|legs)_[ab])$/.test(key);
  }

  // Accept only the one published platform Routine joined to the authorized parent.
  // A missing row may be a private Routine or a revoked entitlement. Neither is a fallback.
  function publishedHome(rows, parentId) {
    if (!parentId || !Array.isArray(rows) || rows.length !== 1) return null;
    var v = rows[0], t = v && v.workout_templates;
    return v && v.id && v.program_routine_id === parentId && v.setup === 'home' &&
      v.routine_id && t && t.id === v.routine_id && t.is_platform === true &&
      t.visibility === 'published' ? v : null;
  }

  function validRows(rows) {
    return Array.isArray(rows) && rows.length > 0 && rows.every(function (e) {
      return e && typeof e.name === 'string' && e.name.trim() && typeof e.exercise_id === 'string' &&
        e.exercise_id && Number.isInteger(e.sets) && e.sets > 0 && Number.isInteger(e.reps_low) &&
        e.reps_low > 0 && Number.isInteger(e.reps_high) && e.reps_high >= e.reps_low &&
        Number.isInteger(e.rest_sec) && e.rest_sec > 0;
    });
  }

  // Preview and Start use exactly the same validation, order of operations and prescription.
  // Keep the raw JSON (including beginner options) until after the engine has built the workout.
  // Is this session's prescription personalized, and on what evidence?
  // 'personalized' when the session is in the person's weekly plan
  // (`scheduleKeys`, the page's schedules.js answer for their training days:
  // its Routine and length plan are authored for that week), or when the build
  // used an authored prescription chosen for this person: an experience plan
  // for their experience (and, where it is bound to one, their training days)
  // or a session plan for their training days and length. The same selection
  // adaptSession builds from (program-variants selectAuthored), so the label
  // can only describe what was built. Anything else is 'standard': the
  // Routine's base plan, still adjusted for equipment, ability and length and
  // checked for safety and entitlement exactly like a scheduled one. With no
  // schedule to check against and no authored match it is 'standard' — never
  // a claim that cannot be shown.
  function fitOf(i, plan, adaptContext) {
    var keys = Array.isArray(i.scheduleKeys) ? i.scheduleKeys : null;
    if (keys && keys.indexOf(i.sessionKey) !== -1) return 'personalized';
    return fitBasis(plan, adaptContext).length ? 'personalized' : 'standard';
  }
  function fitBasis(plan, adaptContext) {
    if (!PV || !PV.selectAuthored || !plan || !adaptContext) return [];
    try {
      var sel = PV.selectAuthored([], plan, adaptContext);
      return (sel.experiencePlan ? ['experience_plan'] : []).concat(sel.sessionPlan ? ['session_plan'] : []);
    } catch (e) { return []; }
  }

  // Gym is offered as an alternative only when it is confirmed and validated:
  // the profile itself says the person trains at a full gym (never inferred
  // from an unanswered or home answer), and the page's own check says the gym
  // version of this session builds and fits the length. Anything unknown is
  // not offered. (Today's Setup still lists Gym as a today-only choice the
  // person makes for themselves; this is about what the app recommends.)
  // The person's own setup, by the one equipment rule (no today-only override).
  function gymConfirmed(profile) {
    if (!SE) return false;
    var c = SE.resolveContext({ enabled: true, adaptive: true, entitled: true, equipmentFreeProgram: false, profile: profile || {} });
    return !!c && c.kind === 'gym';
  }

  function preparePilot(input) {
    var first = preparePilotAt(input);
    if (first.status !== 'blocked' || first.reason !== 'no_fit' || input.noAlternatives === true) return first;
    // Fail safely, then offer only lengths that pass the same checks.
    var asked = validLength(input.lengthMin) || validLength(input.profile && input.profile.workout_minutes) || 60;
    var lengths = LENGTHS.filter(function (m) {
      return m !== asked &&
        preparePilotAt(Object.assign({}, input, { lengthMin: m })).status === 'variant';
    });
    var gym = false;
    try { gym = gymConfirmed(input.profile) && typeof input.gymFits === 'function' && input.gymFits(asked) === true; }
    catch (e) { gym = false; }
    var msg = 'This home workout can’t be built for ' + asked + ' min with your equipment. ' +
      (lengths.length ? 'Try ' + lengths.join(' or ') + ' min' + (gym ? ', or choose Gym.' : '.')
        : gym ? 'Choose Gym for today.' : 'Check your equipment in Profile.');
    return freeze(Object.assign({}, first, { message: msg, alternatives: freeze({ lengths: lengths, gym: gym }) }));
  }

  function preparePilotAt(input) {
    var i = Object.assign({}, input, { managed: true });
    var loaded = loadSession(i);
    if (loaded.status !== 'variant') return loaded;
    var c = loaded.adaptContext;
    var fail = function () { return blocked(i, loaded.context, 'invalid_plan', MESSAGES.variants_unavailable); };
    var v = publishedHome(i.variants, i.programRoutineId);
    if (!v || !isPilot(i.programSlug, i.sessionKey)) return fail();
    if (!SE.supportsHomePlan(loaded.context)) {
      return blocked(i, loaded.context, 'home_minimum', 'This home workout needs dumbbells. Check your equipment in Profile or choose Gym.');
    }
    if (!c.trainingDays || Number(i.profile.training_days) !== c.trainingDays ||
        (c.experience !== 'beginner' && c.experience !== 'intermediate')) {
      return blocked(i, loaded.context, 'profile', 'Check your training days and experience in Profile. This home plan is for beginners and intermediates.');
    }
    if (c.experience === 'beginner' && (!Number.isInteger(c.completedInProgram) || c.completedInProgram < 0)) return fail();
    var t = v.workout_templates, plan = v.length_plan;
    if (!validLength(i.lengthMin) || typeof t.name !== 'string' || !t.name.trim() || !validRows(t.exercises) ||
        !plan || plan.overToleranceSec !== 0 || !Array.isArray(plan.essential) || !plan.essential.length ||
        !v.slot_spec || typeof v.slot_spec !== 'object' || Array.isArray(v.slot_spec)) return fail();
    var result;
    try { result = build(loaded, t.exercises); } catch (e) { return fail(); }
    if (!result || !Number.isFinite(result.estimateMin) || result.lengthMin !== c.lengthMin ||
        !Array.isArray(result.unresolved) || !validRows(result.exercises) ||
        !result.exercises.every(function (e) { return SE.canUseRow(loaded.context, { id: e.exercise_id }); })) return fail();
    // A valid build that runs over the length, or leaves a slot this equipment
    // cannot fill, is never launched: it is blocked as `no_fit`, and
    // preparePilot names the lengths that do work.
    if (!result.fits || result.unresolved.length) {
      return blocked(i, loaded.context, 'no_fit', MESSAGES.variants_unavailable);
    }
    return freeze(Object.assign({}, loaded, { result: result, name: t.name, fit: fitOf(i, plan, c),
      fitBasis: freeze(fitBasis(plan, c)) }));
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

  var api = { MESSAGES: MESSAGES, LENGTHS: LENGTHS, resolveToday: resolveToday, loadSession: loadSession, build: build,
    setupOptions: setupOptions, isPilot: isPilot, publishedHome: publishedHome, preparePilot: preparePilot, fitOf: fitOf,
    fitBasis: fitBasis, gymConfirmed: gymConfirmed, abilitiesOf: abilitiesOf, ABILITY_CODES: ABILITY_CODES };
  root.SessionLoader = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
