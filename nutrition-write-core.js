/* ── Nutrition write boundary: edit planning (pure) ───────────────────────────
 * Turns the food_logs row the trusted route read, plus the member's edit request, into the exact
 * arguments for public.nutrition_apply_log_edit_v1 — or a refusal. All nutrition values come from
 * the SHARED core (nuScaleMacros, nuRescaleServingTotals) and quarantine identity from the SHARED
 * rules (food-quarantine.js), so the server enforces with the same code the browser shows.
 * The database re-checks revisions under lock; this module never writes.
 *
 * Owner decisions 2026-12-09 (docs/nutrition-write-boundary-design.md): provider definitions are
 * never changed by a personal edit; a personal version is saved as a separate manual food;
 * values_modified marks personally modified logs (NULL history is never reinterpreted).
 *
 * Pure: no DOM, fetch, DB, env or clock. Dependencies are injected:
 *   deps.core       — food-core.js exports (nuScaleMacros, nuRescaleServingTotals)
 *   deps.quarantine — food-quarantine.js exports (nqIsQuarantined, NQ_RULES_VERSION)
 *   deps.panel      — api/_panel.js exports (panelSane, energyAgrees, computedEnergyPlausible); required
 *                     for provider picks — the existing plausibility rule is re-applied at write time.
 * Technical ceilings (name, number, servings) are safety limits, not nutritional validity.
 * Browser global + guarded module.exports.
 */
'use strict';

var NW_EDIT_PROTOCOL = 1;
var NW_REVISION_RE = /^[1-9][0-9]{0,18}$/;
var NW_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var NW_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var NW_MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
var NW_MACROS = ['calories', 'protein', 'carbs', 'fat'];
var NW_REQUEST_KEYS = ['protocol', 'action', 'log_id', 'revision', 'name', 'date', 'meal', 'servings', 'per_serving',
  'food_revision', 'save_as', 'source'];
var NW_SOURCE_KEYS = ['source', 'usda_fdc_id', 'gtin_upc', 'brand', 'serving_description', 'serving_amount', 'serving_unit',
  'grams', 'fiber', 'sugar', 'data_type', 'raw'];
// Mirrors the database bounds in nutrition_write_boundary_v1.sql (the database stays authoritative).
var NW_MAX_NAME = 200, NW_MAX_NUMBER = 1000000, NW_MAX_SERVINGS = 10000;
var NW_INVALID_SERVINGS_MESSAGE = 'This entry has an invalid serving count. Search for it again or delete and re-log it.';

function nwRefuse(status, field) {
  var out = { ok: false, status: status };
  if (field) out.field = field;
  return out;
}

function nwFinite(v) { return typeof v === 'number' && isFinite(v); }

// Control characters (incl. NUL, which PostgreSQL text cannot hold) are refused, never passed on.
function nwNonBlank(v) { return typeof v === 'string' && /\S/.test(v) && v.length <= NW_MAX_NAME && !/[\u0000-\u001f\u007f]/.test(v); }

// Finite, 0..1,000,000, at most 6 decimal places (same rule as public.nutrition_number_ok).
function nwBounded(v) {
  return nwFinite(v) && v >= 0 && v <= NW_MAX_NUMBER && Math.round(v * 1e6) / 1e6 === v;
}

// 'absent' (client saw no definition) → null; a revision string → JSON-safe number; else undefined.
function nwFoodRevision(v) {
  if (v === 'absent') return null;
  if (typeof v !== 'string' || !NW_REVISION_RE.test(v)) return undefined;
  var n = Number(v);
  return Number.isSafeInteger(n) ? n : undefined;
}

function nwKnown(v) { return v != null && v !== '' && isFinite(+v); }

function nwOptText(v, max) {
  return v == null || (typeof v === 'string' && v.length >= 1 && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v));
}

// A fresh provider pick (per-serving values) → { ok, pSource, supplemental } | refusal.
// Quarantine identity and the existing plausibility rule are enforced here with the shared modules.
function nwPlanSource(src, per, servings, deps) {
  if (!src || typeof src !== 'object' || Array.isArray(src)) return nwRefuse('invalid_input', 'source');
  var keys = Object.keys(src);
  for (var i = 0; i < keys.length; i++) if (NW_SOURCE_KEYS.indexOf(keys[i]) < 0) return nwRefuse('invalid_input', 'source');
  if (src.source !== 'usda' && src.source !== 'off') return nwRefuse('invalid_input', 'source');
  if (src.source === 'usda' && !(typeof src.usda_fdc_id === 'string' && /^[1-9][0-9]{0,11}$/.test(src.usda_fdc_id))) {
    return nwRefuse('invalid_input', 'source');
  }
  if (src.source === 'off' && !(typeof src.gtin_upc === 'string' && /^[0-9]{8,14}$/.test(src.gtin_upc))) {
    return nwRefuse('invalid_input', 'source');
  }
  if (!nwOptText(src.brand, 200) || !nwOptText(src.serving_description, 200) || !nwOptText(src.serving_unit, 40) ||
      !nwOptText(src.data_type, 40) || (src.gtin_upc != null && !/^[0-9]{8,14}$/.test(String(src.gtin_upc))) ||
      (src.serving_amount != null && (!nwBounded(src.serving_amount) || src.serving_amount <= 0)) ||
      (src.raw != null && (typeof src.raw !== 'object' || Array.isArray(src.raw)))) {
    return nwRefuse('invalid_input', 'source');
  }
  var sup = {};
  for (var k = 0, ks = ['grams', 'fiber', 'sugar']; k < ks.length; k++) {
    var v = src[ks[k]];
    if (v === undefined) return nwRefuse('invalid_input', 'source');       // v2: every value explicit
    if (v !== null && !nwBounded(v)) return nwRefuse('invalid_input', ks[k]);
    sup[ks[k]] = v;
  }
  // Food integrity: quarantined identities are refused at the boundary (shared rules).
  if (deps.quarantine.nqIsQuarantined({ usda_fdc_id: src.usda_fdc_id, gtin_upc: src.gtin_upc, raw: src.raw })) {
    return { ok: false, status: 'quarantined' };
  }
  // Plausibility: the existing panel rule, on per-100 g values, whenever the serving weight is known.
  var panel = deps.panel;
  if (!panel || typeof panel.panelSane !== 'function' || typeof panel.energyAgrees !== 'function' ||
      typeof panel.computedEnergyPlausible !== 'function') return nwRefuse('unavailable');
  if (sup.grams != null && sup.grams > 0) {
    var f = 100 / sup.grams;
    var p = { kcal: per.calories * f, protein: per.protein * f, carbs: per.carbs * f, fat: per.fat * f,
      fiber: sup.fiber == null ? null : sup.fiber * f, sugar: sup.sugar == null ? null : sup.sugar * f, servingGrams: sup.grams };
    var labelDerived = src.source === 'off' || src.data_type === 'Branded';
    if (!panel.panelSane(p) || !(labelDerived ? panel.energyAgrees(p) : panel.computedEnergyPlausible(p))) {
      return { ok: false, status: 'implausible' };
    }
  } else {
    // Serving weight unknown (review 2026-12-09): the per-100 g limits cannot be evaluated, but the
    // weight-free rules still apply to the per-serving values, so no provider panel goes unchecked:
    // a missing or negative value, energy with no macros behind it, and energy that disagrees with
    // the macros. A provider log stored with grams NULL therefore passed these checks only.
    var s1 = { kcal: per.calories, protein: per.protein, carbs: per.carbs, fat: per.fat,
      fiber: sup.fiber, sugar: sup.sugar };
    var neg = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar'].some(function (key) {
      return s1[key] != null && s1[key] < 0;
    });
    var noMacro = s1.kcal > 0 && !(s1.protein > 0 || s1.carbs > 0 || s1.fat > 0);
    var labelOnly = src.source === 'off' || src.data_type === 'Branded';
    if (neg || noMacro || !(labelOnly ? panel.energyAgrees(s1) : panel.computedEnergyPlausible(s1))) {
      return { ok: false, status: 'implausible' };
    }
  }
  var scaled = deps.core.nuScaleSupplementalV2({ fiber: sup.fiber, sugar: sup.sugar }, servings);
  var pSource = { source: src.source };
  ['usda_fdc_id', 'gtin_upc', 'brand', 'serving_description', 'serving_amount', 'serving_unit', 'raw'].forEach(function (key) {
    if (src[key] != null) pSource[key] = src[key];
  });
  return { ok: true, pSource: pSource,
    supplemental: { grams: sup.grams == null ? null : deps.core.nuRound1(sup.grams * servings), fiber: scaled.fiber, sugar: scaled.sugar } };
}

// Shared request checks for edits and inserts → refusal or null.
function nwCheckCommon(request, deps) {
  var core = deps && deps.core, quarantine = deps && deps.quarantine;
  if (!core || typeof core.nuScaleMacros !== 'function' || typeof core.nuRescaleServingTotals !== 'function' ||
      typeof core.nuScaleSupplementalV2 !== 'function' || !quarantine || typeof quarantine.nqIsQuarantined !== 'function') {
    return nwRefuse('unavailable');   // missing shared rules must never mean "no rules"
  }
  if (!request || typeof request !== 'object' || Array.isArray(request)) return nwRefuse('invalid_input', 'request');
  var keys = Object.keys(request);
  for (var i = 0; i < keys.length; i++) if (NW_REQUEST_KEYS.indexOf(keys[i]) < 0) return nwRefuse('invalid_input', 'request');
  if (request.protocol !== NW_EDIT_PROTOCOL) return nwRefuse('refresh_required');
  if (typeof request.log_id !== 'string' || !NW_UUID_RE.test(request.log_id)) return nwRefuse('invalid_input', 'log_id');
  if (!nwNonBlank(request.name)) return nwRefuse('invalid_input', 'name');
  if (typeof request.date !== 'string' || !NW_DATE_RE.test(request.date)) return nwRefuse('invalid_input', 'date');
  if (NW_MEALS.indexOf(request.meal) < 0) return nwRefuse('invalid_input', 'meal');
  if (!nwBounded(request.servings) || request.servings <= 0 || request.servings > NW_MAX_SERVINGS) {
    return nwRefuse('invalid_input', 'servings');
  }
  var per = request.per_serving;
  if (!per || typeof per !== 'object' || Array.isArray(per) || Object.keys(per).length !== NW_MACROS.length) {
    return nwRefuse('invalid_input', 'per_serving');
  }
  for (var m = 0; m < NW_MACROS.length; m++) if (!nwBounded(per[NW_MACROS[m]])) return nwRefuse('invalid_input', NW_MACROS[m]);
  if (request.save_as != null) {
    var sa = request.save_as;
    if (typeof sa !== 'object' || Array.isArray(sa) || Object.keys(sa).sort().join(',') !== 'food_revision,name' ||
        !nwNonBlank(sa.name) || nwFoodRevision(sa.food_revision) === undefined) return nwRefuse('invalid_input', 'save_as');
  }
  return null;
}

function nwPersonalFood(name, mode, revision, per) {
  return { name: name, mode: mode, expected_revision: revision, default_calories: +per.calories,
    default_protein: +per.protein, default_carbs: +per.carbs, default_fat: +per.fat };
}

// New entry → { ok, rpc: { p_log_id, p_log, p_food, p_source } } | refusal. Idempotent on log_id.
function nwPlanInsert(request, deps) {
  var bad = nwCheckCommon(request, deps);
  if (bad) return bad;
  if (request.action !== 'insert' || request.revision != null) return nwRefuse('invalid_input', 'action');
  var per = request.per_serving;
  var totals = deps.core.nuScaleMacros(per, request.servings);
  var pLog = { name: request.name, date: request.date, meal: request.meal, servings: request.servings,
    calories: totals.calories, protein: totals.protein, carbs: totals.carbs, fat: totals.fat };
  var pFood = null, pSource;
  if (request.source == null) {
    pSource = { source: 'manual' };   // typed entry: nothing collected for grams/fiber/sugar → stays unknown
    if (request.save_as) {
      pFood = nwPersonalFood(request.save_as.name, 'save_as', nwFoodRevision(request.save_as.food_revision), per);
    } else {
      var fr = nwFoodRevision(request.food_revision);
      if (fr === undefined) return nwRefuse('invalid_input', 'food_revision');
      pFood = nwPersonalFood(request.name, 'same_name', fr, per);
    }
  } else {
    if (request.food_revision != null) return nwRefuse('invalid_input', 'food_revision');
    var planned = nwPlanSource(request.source, per, request.servings, deps);
    if (!planned.ok) return planned;
    pSource = planned.pSource;
    pLog.grams = planned.supplemental.grams; pLog.fiber = planned.supplemental.fiber; pLog.sugar = planned.supplemental.sugar;
    if (request.save_as) pFood = nwPersonalFood(request.save_as.name, 'save_as', nwFoodRevision(request.save_as.food_revision), per);
  }
  return { ok: true, rules_version: deps.quarantine.NQ_RULES_VERSION || null,
    rpc: { p_log_id: request.log_id, p_log: pLog, p_food: pFood, p_source: pSource } };
}

// → { ok: true, rpc: { p_log_id, p_expected_revision, p_log, p_food, p_source } } | { ok: false, status, field? }
function nwPlanEdit(current, request, deps) {
  var bad = nwCheckCommon(request, deps);
  if (bad) return bad;
  var core = deps.core, quarantine = deps.quarantine;
  if (request.action != null && request.action !== 'edit') return nwRefuse('invalid_input', 'action');
  if (typeof request.revision !== 'string' || !NW_REVISION_RE.test(request.revision) ||
      !Number.isSafeInteger(Number(request.revision))) return nwRefuse('invalid_input', 'revision');
  var per = request.per_serving;
  var saveAs = request.save_as == null ? null : request.save_as;

  // Current row: missing, deleted or another member's row all look the same.
  if (!current || typeof current !== 'object') return nwRefuse('not_found');
  if (String(current.edit_revision) !== request.revision) return { ok: false, status: 'conflict', kind: 'log' };

  if (request.source != null) {
    // Fresh source pick replacing the entry's provenance: provider values, never "modified".
    if (request.food_revision != null) return nwRefuse('invalid_input', 'food_revision');
    var planned = nwPlanSource(request.source, per, request.servings, deps);
    if (!planned.ok) return planned;
    var t = core.nuScaleMacros(per, request.servings);
    var rLog = { name: request.name, date: request.date, meal: request.meal, servings: request.servings,
      calories: t.calories, protein: t.protein, carbs: t.carbs, fat: t.fat,
      grams: planned.supplemental.grams, fiber: planned.supplemental.fiber, sugar: planned.supplemental.sugar,
      food_link: saveAs ? 'reusable' : 'keep' };
    return { ok: true, rules_version: quarantine.NQ_RULES_VERSION || null, rpc: { p_log_id: request.log_id,
      p_expected_revision: Number(request.revision), p_log: rLog,
      p_food: saveAs ? nwPersonalFood(saveAs.name, 'save_as', nwFoodRevision(saveAs.food_revision), per) : null,
      p_source: planned.pSource } };
  }

  var oldQ = +current.servings;
  var hasKnownTotals = ['grams', 'fiber', 'sugar'].some(function (k) { return current[k] != null; });
  if (hasKnownTotals && (!(oldQ > 0) || !isFinite(oldQ))) {
    return { ok: false, status: 'invalid_stored_servings', message: NW_INVALID_SERVINGS_MESSAGE };
  }

  var totals = core.nuScaleMacros(per, request.servings);
  var pLog = {
    name: request.name, date: request.date, meal: request.meal, servings: request.servings,
    calories: totals.calories, protein: totals.protein, carbs: totals.carbs, fat: totals.fat,
  };
  // Known grams/fiber/sugar rescale with servings; unknown stays unknown (key omitted = unchanged).
  var rescaled = core.nuRescaleServingTotals(current, request.servings);
  if (rescaled) Object.keys(rescaled).forEach(function (k) { pLog[k] = rescaled[k]; });

  var source = current.source || 'manual';
  var provider = source !== 'manual';
  if (provider && oldQ > 0 && isFinite(oldQ)) {
    // Personally modified when the per-serving values differ from what the log held, compared at
    // the exact rounding the shared core stores. Once modified, it stays modified.
    var asStored = core.nuScaleMacros(per, oldQ);
    var differs = NW_MACROS.some(function (k) { return !nwKnown(current[k]) || +current[k] !== asStored[k]; });
    if (differs) pLog.values_modified = true;
  }

  var pFood = null;
  if (saveAs) {
    // Explicit "save as your own food": always a separate manual definition (owner decision).
    pLog.food_link = 'reusable';
    pFood = { name: saveAs.name, mode: 'save_as', expected_revision: nwFoodRevision(saveAs.food_revision) };
  } else if (!provider && !quarantine.nqIsQuarantined(current)) {
    // Manual logs keep today's behaviour: the same-named manual definition, now version-aware.
    var fr = nwFoodRevision(request.food_revision);
    if (fr === undefined) return nwRefuse('invalid_input', 'food_revision');
    pLog.food_link = 'reusable';
    pFood = { name: request.name, mode: 'same_name', expected_revision: fr };
  } else {
    // Provider, community and quarantined logs never touch a definition and keep their link.
    if (request.food_revision != null) return nwRefuse('invalid_input', 'food_revision');
    pLog.food_link = 'keep';
  }
  if (pFood) {
    pFood.default_calories = +per.calories;
    pFood.default_protein = +per.protein;
    pFood.default_carbs = +per.carbs;
    pFood.default_fat = +per.fat;
  }

  return {
    ok: true,
    rules_version: quarantine.NQ_RULES_VERSION || null,
    rpc: { p_log_id: request.log_id, p_expected_revision: Number(request.revision), p_log: pLog, p_food: pFood, p_source: null },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NW_EDIT_PROTOCOL: NW_EDIT_PROTOCOL, nwPlanEdit: nwPlanEdit, nwPlanInsert: nwPlanInsert };
}
