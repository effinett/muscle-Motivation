/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Session equipment context (roadmap 4.3.9H, phase 6 DRAFT)
 *
 * ONE answer to "what may this person pick in this workout?", shared by every place a pick can
 * happen: Swap ranking, the picker (search rows), Favorites/Recent shortcuts, the fallback list,
 * and the final Add / Swap commit. Each takes the SAME context object, so none re-derives
 * equipment, and a hole in one cannot be a back door around another.
 *
 * Pure: no DOM, fetch, DB, env or clock. Loaded after exercise-filters.js and program-variants.js.
 * Activation is OFF: `enabled` must be exactly true AND the session must be adaptive for any
 * inventory rule to apply. Without them the only restriction is today's live one — an
 * equipment-free Program (Bodyweight Foundations / Fat Loss) — decided exactly as before.
 *
 * Inputs (resolveContext):
 *   enabled              — the adaptive flag; only === true counts.
 *   adaptive             — the session was built from an adaptive Program variant.
 *   equipmentFreeProgram — the Program is equipment-free (ExerciseFilters.isEquipmentFreeProgram).
 *   entitled             — member / trial / purchase access to the variant; only === true counts.
 *   setup                — a TODAY-ONLY override ('gym' | 'home' | 'bodyweight'); never written anywhere.
 *   profile              — { equipment, gym_access }. `equipment` NULL/undefined = never answered
 *                          (derive from gym_access, as today); [] = "I own nothing" (an answer).
 *
 * Kinds: 'off' (no restriction) · 'gym' (adaptive, unrestricted) · 'equipment_free' (today's
 * Program rule) · 'bodyweight' · 'home' (restricted to what the person owns) · 'blocked' (fail
 * closed, with a reason). Anything unprovable is denied, never guessed.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  function dep(name, file) {
    if (root && root[name]) return root[name];
    if (typeof require === 'function') { try { return require(file); } catch (e) { return null; } }
    return null;
  }
  var EF = dep('ExerciseFilters', './exercise-filters.js');
  var PV = dep('ProgramVariants', './program-variants.js');

  var SETUPS = Object.freeze(['gym', 'home', 'bodyweight']);
  var GYM_ACCESS = Object.freeze({ full_gym: 'gym', bodyweight: 'bodyweight' });   // home_basic has no inventory

  var MESSAGES = Object.freeze({
    equipment_free: 'This is an equipment-free workout — choose an exercise from the list.',
    bodyweight: 'This is a bodyweight session — choose an exercise from the list.',
    home: 'That one needs equipment you haven’t listed — choose an exercise from the list.',
    not_entitled: 'This workout isn’t available on your plan.',
    invalid_setup: 'We couldn’t read your setup for today — pick it again to continue.',
    invalid_equipment: 'We couldn’t read your equipment list — update it in your profile.',
    equipment_not_set: 'Tell us what equipment you have to choose exercises for this workout.',
    engine_unavailable: 'Exercise choices aren’t available right now — try again in a moment.'
  });

  function freeze(o) { return Object.freeze(o); }
  function ctx(kind, setup, inventory, source, reason) {
    var restricted = kind !== 'off' && kind !== 'gym';
    return freeze({ kind: kind, setup: setup || null, inventory: inventory || null, source: source || null,
      reason: reason || null, restricted: restricted,
      message: restricted ? (MESSAGES[reason] || MESSAGES[kind] || MESSAGES.home) : null });
  }
  function blocked(reason, source) { return ctx('blocked', null, null, source || null, reason); }

  function validSetup(s) { return typeof s === 'string' && SETUPS.indexOf(s) !== -1; }

  // Setup from an explicit equipment answer. Choosing WHICH Program variant to build (the dumbbell
  // minimum, hasHomeMinimum) is a different question from what one exercise needs, so it is not asked
  // here: a person who owns anything keeps every exercise their own kit can perform (canPerform), a
  // bands-only home included. An explicit empty answer means "I own nothing" and stays equipment-free.
  function fromInventory(list) {
    var inv = PV.normalizeInventory(list);
    if (inv.fullGym) return { setup: 'gym', inventory: inv };
    if (inv.items.length > 0) return { setup: 'home', inventory: inv };
    return { setup: 'bodyweight', inventory: inv };
  }

  function resolveContext(input) {
    var i = input || {};
    // Today's live rule, flag-independent: an equipment-free Program restricts to the reviewed list.
    if (i.equipmentFreeProgram === true) return ctx('equipment_free', 'bodyweight', null, 'program');
    // Not adaptive, or activation off: nothing new applies.
    if (i.enabled !== true || i.adaptive !== true) return ctx('off');
    // From here on the session is adaptive and the flag is on: every doubt fails closed.
    if (i.entitled !== true) return blocked('not_entitled');
    if (!PV || !EF) return blocked('engine_unavailable');
    var override = i.setup;
    var hasOverride = override !== undefined && override !== null;
    if (hasOverride && !validSetup(override)) return blocked('invalid_setup', 'today_override');   // validated before the helper
    var p = i.profile || {};
    var equipment = p.equipment;
    var base;
    if (equipment === undefined || equipment === null) {
      // Never answered: derive from gym_access exactly as today. Home with no list is unknown.
      var legacy = GYM_ACCESS[p.gym_access];
      base = legacy ? { setup: legacy, inventory: null, source: 'legacy_gym_access' } : null;
    } else if (Array.isArray(equipment)) {
      var d = fromInventory(equipment);   // [] is an answer: nothing owned
      base = { setup: d.setup, inventory: d.inventory, source: 'profile_equipment' };
    } else {
      return blocked('invalid_equipment', 'profile_equipment');
    }
    if (!hasOverride) {
      if (!base) return blocked('equipment_not_set', 'legacy_gym_access');
      return build(base.setup, base.inventory, base.source);
    }
    // Today-only switch: gym and bodyweight need no inventory; home needs the person's own explicit list
    // (a gym answer or no list cannot stand in for it). Nothing owned stays equipment-free.
    if (override === 'home') {
      var inv = base && base.inventory;
      if (!inv || inv.fullGym) return blocked('equipment_not_set', 'today_override');
      return build(inv.items.length > 0 ? 'home' : 'bodyweight', inv, 'today_override');
    }
    return build(override, base && base.inventory, 'today_override');
  }

  function build(setup, inventory, source) {
    if (setup === 'gym') return ctx('gym', 'gym', inventory, source);
    if (setup === 'bodyweight') return ctx('bodyweight', 'bodyweight', inventory, source);
    return ctx('home', 'home', inventory, source);
  }

  /* ── Predicates: one rule, five call sites ─────────────────────────────── */

  function isCustom(row) { return !row || row.isCustom === true || row.user_created === true; }
  // The catalog row a Swap candidate, a picker row ({exercise}) or a library entry stands for.
  function catalogRow(row) { return row && row.exercise ? row.exercise : row; }

  // A canonical row the person may pick. A custom or unknown row has no equipment metadata to prove,
  // so it is never allowed in a restricted session.
  function canUseRow(c, row) {
    if (!c || c.kind === 'blocked') return false;
    if (!c.restricted) return true;
    var r = catalogRow(row);
    if (isCustom(row) || isCustom(r) || r.id == null || r.id === '') return false;
    if (c.kind === 'equipment_free' || c.kind === 'bodyweight') {
      return !!EF && typeof EF.isEquipmentFreeExercise === 'function' && EF.isEquipmentFreeExercise(r);
    }
    return !!PV && PV.equipmentCandidateFilter('home', c.inventory)(r) === true;
  }

  // By canonical id against the loaded catalog (lookup(id) → catalog row, or null).
  function canUseId(c, id, lookup) {
    if (!c || c.kind === 'blocked') return false;
    if (!c.restricted) return true;
    if (id == null || id === '' || typeof lookup !== 'function') return false;
    var row = lookup(id);
    return !!row && !isCustom(row) && canUseRow(c, row);
  }

  // Swap's and the picker's candidateFilter. undefined = unrestricted (the call is unchanged).
  function candidateFilter(c) {
    if (!c || !c.restricted) return undefined;
    return function (row) { return canUseRow(c, row); };
  }

  // runDiscovery options for a session: today's boolean for the equipment-free rule (it also
  // excludes customs), the shared candidateFilter for an inventory rule.
  function discoveryOptions(c) {
    if (!c || !c.restricted) return {};
    if (c.kind === 'equipment_free' || c.kind === 'bodyweight') return { equipmentFree: true };
    return { candidateFilter: candidateFilter(c) };
  }

  // The commit boundary (final Add / Swap). `pick` = { id, isCustom }. Never a back door: a typed name
  // that resolves to a canonical exercise is checked by its id, and anything unresolved is refused.
  function checkSelection(c, pick, lookup) {
    if (!c || !c.restricted) return { ok: true, reason: null, message: null };
    var p = pick || {};
    var ok = c.kind !== 'blocked' && p.isCustom !== true && canUseId(c, p.id, lookup);
    return ok ? { ok: true, reason: null, message: null }
      : { ok: false, reason: c.reason || c.kind, message: c.message };
  }

  // Favorites / Recent: items { exerciseId }. A custom item has no exerciseId and drops.
  function filterShortcuts(c, items, lookup) {
    var list = Array.isArray(items) ? items : [];
    if (!c || !c.restricted) return list.slice();
    return list.filter(function (it) { return !!it && it.isCustom !== true && canUseId(c, it.exerciseId, lookup); });
  }

  // The fallback list (library rows when discovery is unavailable) and any other row list.
  function filterRows(c, rows) {
    var list = Array.isArray(rows) ? rows : [];
    if (!c || !c.restricted) return list.slice();
    return list.filter(function (r) { return canUseRow(c, r); });
  }

  var api = {
    SETUPS: SETUPS,
    MESSAGES: MESSAGES,
    resolveContext: resolveContext,
    supportsHomePlan: function (c) { return !!PV && !!c && c.kind === 'home' && PV.hasHomeMinimum(c.inventory); },
    canUseRow: canUseRow,
    canUseId: canUseId,
    candidateFilter: candidateFilter,
    discoveryOptions: discoveryOptions,
    checkSelection: checkSelection,
    filterShortcuts: filterShortcuts,
    filterRows: filterRows
  };
  root.SessionEquipment = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
