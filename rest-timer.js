/* rest-timer.js — rest-period persistence for the live workout (roadmap §10.18, QA-11).
 *
 * The rest timer counts up from the moment a set is completed. Before this
 * module its start lived only in page memory, so leaving the workout (Home,
 * reload, closing the app) lost an active rest period. Now the start is saved
 * per workout and restored when that workout resumes.
 *
 * Rules:
 *   • One saved rest per workout, keyed by the workout id. A different workout
 *     never reads another workout's rest, so a stale timer cannot appear there.
 *   • A rest period expires EXPIRE_SEC after it started (15 minutes — far
 *     beyond any prescribed rest, so a real rest is never cut short; rest
 *     stays a default, never a limit). An expired rest disappears: the live
 *     strip hides, and a saved one is never restored or restarted.
 *   • A saved start in the future (clock change) or unreadable is discarded.
 *   • Clearing happens on Done Resting, un-ticking the set, finishing and
 *     discarding the workout — the same moments the strip already hides.
 *   • Leftover saved rests of other workouts are removed only once they have
 *     expired, so another workout's active rest is never cancelled early.
 *
 * Only the START is stored, never a target or a remaining time. A future
 * prescribed-rest countdown (roadmap 4.8.3) derives its target from the
 * exercise's rest_sec and shows `target − elapsed`, then keeps counting up
 * past the target from the same start — so it needs no change to what is
 * saved here, and a resumed countdown can never restart.
 *
 * Storage is device-local (localStorage), the same mechanism as the workout
 * timer (`wkt_start_<id>`), so it works offline; the offline architecture
 * audit (§10.19) may later move both into one local workout-state store.
 *
 * Pure: storage and the clock are passed in. Runs in the browser as the global
 * `RestTimer` and in Node via module.exports.
 */
(function (root) {
  'use strict';

  var KEY_PREFIX = 'wkt_rest_';
  var EXPIRE_SEC = 15 * 60;
  var FUTURE_SKEW_MS = 60 * 1000;   // tolerate a small clock adjustment

  function key(workoutId) { return KEY_PREFIX + String(workoutId); }

  function safeGet(storage, k) {
    try { return storage ? storage.getItem(k) : null; } catch (e) { return null; }
  }
  function safeSet(storage, k, v) {
    try { if (storage) storage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function safeRemove(storage, k) {
    try { if (storage) storage.removeItem(k); } catch (e) { /* ignore */ }
  }

  // The state of a saved start relative to now: 'active' | 'expired' | 'invalid'.
  function classify(startMs, nowMs) {
    var start = Number(startMs);
    if (!isFinite(start) || start <= 0 || String(startMs).trim() === '') return 'invalid';
    if (start - nowMs > FUTURE_SKEW_MS) return 'invalid';
    if (nowMs - start >= EXPIRE_SEC * 1000) return 'expired';
    return 'active';
  }

  // Seconds of rest so far (never negative), for display.
  function elapsedSec(startMs, nowMs) {
    return Math.max(0, Math.floor((nowMs - Number(startMs)) / 1000));
  }

  function isExpired(startMs, nowMs) { return classify(startMs, nowMs) !== 'active'; }

  function save(storage, workoutId, startMs) {
    if (workoutId == null) return false;
    return safeSet(storage, key(workoutId), String(Math.round(Number(startMs))));
  }

  function clear(storage, workoutId) {
    if (workoutId == null) return;
    safeRemove(storage, key(workoutId));
  }

  // The start of this workout's active rest, or null. Anything not active is
  // removed so it can never come back.
  function restore(storage, workoutId, nowMs) {
    if (workoutId == null) return null;
    var raw = safeGet(storage, key(workoutId));
    if (raw == null) return null;
    if (classify(raw, nowMs) !== 'active') { clear(storage, workoutId); return null; }
    return Number(raw);
  }

  // Remove saved rests of OTHER workouts once they are no longer active.
  // Returns the number removed. Never touches an active rest.
  function sweep(storage, currentWorkoutId, nowMs) {
    if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') return 0;
    var keys = [];
    try {
      for (var i = 0; i < storage.length; i++) {
        var k = storage.key(i);
        if (k && k.indexOf(KEY_PREFIX) === 0) keys.push(k);
      }
    } catch (e) { return 0; }
    var removed = 0;
    keys.forEach(function (k) {
      if (currentWorkoutId != null && k === key(currentWorkoutId)) return;
      if (classify(safeGet(storage, k), nowMs) !== 'active') { safeRemove(storage, k); removed++; }
    });
    return removed;
  }

  var api = {
    KEY_PREFIX: KEY_PREFIX,
    EXPIRE_SEC: EXPIRE_SEC,
    key: key,
    classify: classify,
    elapsedSec: elapsedSec,
    isExpired: isExpired,
    save: save,
    clear: clear,
    restore: restore,
    sweep: sweep
  };

  root.RestTimer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
