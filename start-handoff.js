/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — A Start confirmed on another page
 *
 * workout.html is the only page that starts workouts. When the pre-workout sheet is shown on Home or a Program
 * page (session-open.js), tapping Start leaves the confirmed choice on this device under a one-time code and
 * puts only the code in the link. workout.html takes it once and runs its own guarded Start.
 *
 *   give(storage, start, now)       → the code for the link, or null when it could not be kept
 *   take(storage, want, now)        → the confirmed choice, or null: the link then only opens the sheet
 *
 * It is removed before it is used, so a reload, a saved or shared link, or a link without the code never starts
 * a workout. It counts only for the same person, workout and mode, for two minutes.
 * Pure apart from the storage handed in. Browser: global `StartHandoff`. Node: module.exports.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  var KEY = 'mm_confirmed_start', FOR_MS = 2 * 60 * 1000;

  function give(storage, start, now) {
    try {
      var code = Math.random().toString(36).slice(2) + now.toString(36);
      storage.setItem(KEY, JSON.stringify(Object.assign({}, start, { code: code, at: now })));
      return code;
    } catch (e) { return null; }
  }

  function take(storage, want, now) {
    var got = null;
    try {
      got = JSON.parse(storage.getItem(KEY));
      storage.removeItem(KEY);
      if (storage.getItem(KEY)) return null;                 // could not be removed: never usable twice
    } catch (e) { return null; }
    if (!got || !want.code || got.code !== want.code || typeof got.signature !== 'string') return null;
    if (got.user !== want.user || got.program !== want.program || got.session !== want.session || got.mode !== want.mode) return null;
    var age = now - got.at;
    return age >= 0 && age <= FOR_MS ? got : null;
  }

  var api = { KEY: KEY, FOR_MS: FOR_MS, give: give, take: take };
  root.StartHandoff = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
