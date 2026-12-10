/* ── Known-inaccurate external foods (quarantine) ─────────────────────────────
 * Externally sourced foods found to carry materially wrong nutrition AFTER they
 * may already have been saved by members. Procedure (binding): see
 * docs/architecture.md "Inaccurate saved foods". In short:
 *   1. Add the food's identity here (PR-reviewed), with reason, date and — when
 *      a verified equivalent exists — its replacement identity.
 *   2. Every server entry point (search pools, barcode) refuses it, even if the
 *      upstream record changes later.
 *   3. Every REUSE path refuses to re-log it: favorites, recents, "Your foods",
 *      one-tap add, quick-add chips, saved meals, Copy Yesterday. Saved meals and
 *      Copy Yesterday log the rest and tell the member which food to re-pick.
 *   4. Historical food_logs rows are NEVER rewritten here. They keep what was
 *      logged and show a "Data issue" tag, so the member or coach can correct the
 *      entry deliberately (a data correction is a separate, approved step).
 *   5. Stored reusable definitions (the quick-add `foods` row, favorites, saved
 *      meal items) may be corrected to the replacement with owner approval.
 * Pure: no DOM, fetch, DB, env or clock. Browser global + guarded module.exports.
 */
'use strict';

// Rules version. Bump whenever NQ_ENTRIES or the matching rules change; the trusted write
// boundary reports it so a client running older rules is detectable. A test pins the entries'
// fingerprint to this version, so an unbumped change fails.
var NQ_RULES_VERSION = '2026-12-03.1';

var NQ_ENTRIES = [
  {
    key: 'usda:2758986',
    name: 'Mayonnaise, Regular (USDA Foundation)',
    reason: 'USDA record reports no calories, fat or carbs; logged as 0 kcal.',
    since: '2026-12-03',
    replacement: 'usda:171009',   // SR Legacy "Salad dressing, mayonnaise, regular"
  },
];

// GTIN-12/13/14 representations may differ only in leading padding zeros.
// Keep malformed food keys distinct rather than extracting digits from them.
function nqCanonicalKey(key) {
  if (typeof key !== 'string' || !/^gtin:\d+$/.test(key)) return key;
  var digits = key.slice(5).replace(/^0+/, '');
  return digits ? 'gtin:' + digits : null;
}

var NQ_BY_KEY = (function () {
  var m = Object.create(null);
  NQ_ENTRIES.forEach(function (e) { var key = nqCanonicalKey(e.key); if (key) m[key] = e; });
  return m;
})();

// Identity of any food shape the app or the API handles → 'usda:<fdcId>' or
// 'gtin:<digits>' (null when it has neither). Mirrors nuFoodKey for USDA foods.
function nqKey(o) {
  if (!o || typeof o !== 'object') return null;
  if (typeof o.food_key === 'string' && o.food_key.indexOf('usda:') === 0) return o.food_key;
  var raw = o.raw_food || o.raw_source_data || o.raw || null;
  var id = o.usda_fdc_id != null ? o.usda_fdc_id
    : o.fdc_id != null ? o.fdc_id
    : o.fdcId != null ? o.fdcId
    : (raw && raw.fdcId != null ? raw.fdcId : null);
  if (id != null && String(id) !== '') return 'usda:' + String(id);
  var gtin = o.gtin_upc || o.gtinUpc || (raw && raw.gtinUpc) || '';
  gtin = String(gtin).replace(/\D/g, '').replace(/^0+/, '');
  return gtin ? 'gtin:' + gtin : null;
}

// → the quarantine entry for a food (or a key string), or null.
function nqEntry(foodOrKey) {
  if (typeof foodOrKey === 'string') return NQ_BY_KEY[nqCanonicalKey(foodOrKey)] || null;
  if (!foodOrKey || typeof foodOrKey !== 'object') return null;
  // Stored snapshots can disagree. Every supported identity must be checked,
  // rather than letting a preferred but clean identity mask a quarantined one.
  var objects = [foodOrKey, foodOrKey.raw_food, foodOrKey.raw_source_data, foodOrKey.raw];
  var keys = [];
  objects.forEach(function (o) {
    if (!o || typeof o !== 'object') return;
    if (typeof o.food_key === 'string') keys.push(nqCanonicalKey(o.food_key));
    ['usda_fdc_id', 'fdc_id', 'fdcId'].forEach(function (field) {
      if (o[field] != null && String(o[field]) !== '') keys.push('usda:' + String(o[field]));
    });
    ['gtin_upc', 'gtinUpc'].forEach(function (field) {
      var gtin = String(o[field] || '').replace(/\D/g, '').replace(/^0+/, '');
      if (gtin) keys.push('gtin:' + gtin);
    });
  });
  for (var i = 0; i < keys.length; i++) if (NQ_BY_KEY[keys[i]]) return NQ_BY_KEY[keys[i]];
  return null;
}

function nqIsQuarantined(foodOrKey) {
  return !!nqEntry(foodOrKey);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NQ_RULES_VERSION: NQ_RULES_VERSION, NQ_ENTRIES: NQ_ENTRIES, nqKey: nqKey, nqEntry: nqEntry, nqIsQuarantined: nqIsQuarantined };
}
