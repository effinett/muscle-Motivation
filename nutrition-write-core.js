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
 * Browser global + guarded module.exports.
 */
'use strict';

var NW_EDIT_PROTOCOL = 1;
var NW_REVISION_RE = /^[1-9][0-9]{0,18}$/;
var NW_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var NW_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var NW_MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
var NW_MACROS = ['calories', 'protein', 'carbs', 'fat'];
var NW_REQUEST_KEYS = ['protocol', 'log_id', 'revision', 'name', 'date', 'meal', 'servings', 'per_serving',
  'food_revision', 'save_as'];
// Mirrors the database bounds in nutrition_write_boundary_v1.sql (the database stays authoritative).
var NW_MAX_NAME = 200, NW_MAX_NUMBER = 1000000, NW_MAX_SERVINGS = 10000;
var NW_INVALID_SERVINGS_MESSAGE = 'This entry has an invalid serving count. Search for it again or delete and re-log it.';

function nwRefuse(status, field) {
  var out = { ok: false, status: status };
  if (field) out.field = field;
  return out;
}

function nwFinite(v) { return typeof v === 'number' && isFinite(v); }

function nwNonBlank(v) { return typeof v === 'string' && /\S/.test(v) && v.length <= NW_MAX_NAME; }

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

// → { ok: true, rpc: { p_log_id, p_expected_revision, p_log, p_food } } | { ok: false, status, field? }
function nwPlanEdit(current, request, deps) {
  var core = deps && deps.core, quarantine = deps && deps.quarantine;
  if (!core || typeof core.nuScaleMacros !== 'function' || typeof core.nuRescaleServingTotals !== 'function' ||
      !quarantine || typeof quarantine.nqIsQuarantined !== 'function') {
    // Missing shared rules must never mean "no rules": fail closed.
    return nwRefuse('unavailable');
  }
  if (!request || typeof request !== 'object' || Array.isArray(request)) return nwRefuse('invalid_input', 'request');
  var keys = Object.keys(request);
  for (var i = 0; i < keys.length; i++) {
    if (NW_REQUEST_KEYS.indexOf(keys[i]) < 0) return nwRefuse('invalid_input', 'request');
  }
  if (request.protocol !== NW_EDIT_PROTOCOL) return nwRefuse('refresh_required');
  if (typeof request.log_id !== 'string' || !NW_UUID_RE.test(request.log_id)) return nwRefuse('invalid_input', 'log_id');
  if (typeof request.revision !== 'string' || !NW_REVISION_RE.test(request.revision) ||
      !Number.isSafeInteger(Number(request.revision))) return nwRefuse('invalid_input', 'revision');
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
  for (var m = 0; m < NW_MACROS.length; m++) {
    if (!nwBounded(per[NW_MACROS[m]])) return nwRefuse('invalid_input', NW_MACROS[m]);
  }
  var saveAs = request.save_as == null ? null : request.save_as;
  if (saveAs !== null) {
    if (typeof saveAs !== 'object' || Array.isArray(saveAs) || Object.keys(saveAs).sort().join(',') !== 'food_revision,name' ||
        !nwNonBlank(saveAs.name) || nwFoodRevision(saveAs.food_revision) === undefined) {
      return nwRefuse('invalid_input', 'save_as');
    }
  }

  // Current row: missing, deleted or another member's row all look the same.
  if (!current || typeof current !== 'object') return nwRefuse('not_found');
  if (String(current.edit_revision) !== request.revision) return { ok: false, status: 'conflict', kind: 'log' };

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
    pFood = { name: saveAs.name, expected_revision: nwFoodRevision(saveAs.food_revision) };
  } else if (!provider && !quarantine.nqIsQuarantined(current)) {
    // Manual logs keep today's behaviour: the same-named manual definition, now version-aware.
    var fr = nwFoodRevision(request.food_revision);
    if (fr === undefined) return nwRefuse('invalid_input', 'food_revision');
    pLog.food_link = 'reusable';
    pFood = { name: request.name, expected_revision: fr };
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
    rpc: { p_log_id: request.log_id, p_expected_revision: Number(request.revision), p_log: pLog, p_food: pFood },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NW_EDIT_PROTOCOL: NW_EDIT_PROTOCOL, nwPlanEdit: nwPlanEdit };
}
