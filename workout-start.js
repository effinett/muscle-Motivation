/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Atomic workout Start (roadmap 4.3.9H phase 6, p6_3)
 *
 * The client half of public.start_workout (supabase/pending/
 * phase_439h_p6_3_atomic_workout_start.sql, NOT applied). That RPC creates the
 * workout, every exercise row and every set row in ONE transaction, so an
 * interrupted Start leaves either the whole workout or nothing. This module is
 * pure: it builds the request, keeps the idempotency key, and reads the answer.
 * workout.html does the I/O, and only on the flag-on adaptive path
 * (ADAPTIVE_EQUIPMENT_GATE); a flags-off Start never calls it.
 *
 *   startKey(storage, slug, session, newId) — one key per attempted Start of
 *     one session in this tab (sessionStorage). A retry after a lost response
 *     reuses it, so the database returns the workout it already created instead
 *     of a second one. Cleared once the Start is settled (clearKey).
 *   buildPayload({ startKey, workout, exercises }) — the exact request shape the
 *     RPC accepts, or null when it cannot be sent whole (never a partial list).
 *   classify({ data, error }) — one of:
 *     created        { workoutId, exercises: [{ id, setIds }] }
 *     existing       { workoutId, completed }  this key already made a workout
 *     active_exists  { workoutId }             another unfinished workout: resume it
 *     unavailable    the RPC is not deployed: nothing was written, use the old path
 *     transient      the answer was lost or the network failed: it may or may not
 *                    have committed, so retry with the SAME key
 *     refused        the database refused it: nothing was written
 *   attachIds(created, planned) — the planned exercises with their saved row
 *     ids, or null when the answer does not match the request exactly.
 *
 * Trust: start_key is client-generated identity, never authorization. The
 * owner always comes from the token (auth.uid()) and RLS decides every row.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  var MAX_EXERCISES = 40;
  var MAX_SETS = 20;
  var KEY_PREFIX = 'wkt_startkey_';
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var WORKOUT_KEYS = ['name', 'date', 'program_slug', 'session_key', 'mode', 'template_id', 'prescription'];

  function keyName(slug, session) { return KEY_PREFIX + String(slug) + '_' + String(session); }

  function startKey(storage, slug, session, newId) {
    var name = keyName(slug, session), k = null;
    try { k = storage ? storage.getItem(name) : null; } catch (e) { k = null; }
    if (typeof k === 'string' && UUID.test(k)) return k;
    k = String(newId()).toLowerCase();
    if (!UUID.test(k)) return null;
    try { if (storage) storage.setItem(name, k); } catch (e) { /* the key still works for this attempt */ }
    return k;
  }

  function clearKey(storage, slug, session) {
    try { if (storage) storage.removeItem(keyName(slug, session)); } catch (e) { /* nothing to clear */ }
  }

  function isInt(n) { return typeof n === 'number' && Number.isInteger(n); }
  function idOrNull(v) { return (typeof v === 'string' && v !== '') ? v : null; }

  function buildPayload(input) {
    if (!input || typeof input.startKey !== 'string' || !UUID.test(input.startKey)) return null;
    var w = input.workout || {}, ex = input.exercises;
    if (!Array.isArray(ex) || ex.length < 1 || ex.length > MAX_EXERCISES) return null;
    var workout = {};
    for (var i = 0; i < WORKOUT_KEYS.length; i++) {
      var k = WORKOUT_KEYS[i];
      if (w[k] !== undefined && w[k] !== null) workout[k] = w[k];
    }
    var out = [];
    for (var j = 0; j < ex.length; j++) {
      var e = ex[j];
      if (!e || typeof e.name !== 'string' || e.name === '') return null;
      var weights = Array.isArray(e.weights) ? e.weights : [];
      if (weights.length > MAX_SETS) return null;
      var row = { exercise_name: e.name, sets: [] };
      var cid = idOrNull(e.exercise_id), uid = idOrNull(e.user_exercise_id);
      if (cid && uid) return null;
      if (cid) row.exercise_id = cid;
      if (uid) row.user_exercise_id = uid;
      if (isInt(e.reps_low) && isInt(e.reps_high)) { row.reps_low = e.reps_low; row.reps_high = e.reps_high; }
      if (isInt(e.target_sets) && e.target_sets >= 1) row.target_sets = e.target_sets;
      for (var s = 0; s < weights.length; s++) {
        var wt = weights[s];
        row.sets.push({ set_number: s + 1, weight_lbs: (typeof wt === 'number' && isFinite(wt)) ? wt : null });
      }
      out.push(row);
    }
    return { start_key: input.startKey, workout: workout, exercises: out };
  }

  function rpcMissing(error) {
    var text = [error.message, error.details, error.hint].join(' ');
    return (error.code === 'PGRST202' || error.code === '42883') && /start_workout/.test(text);
  }

  // A refusal the database decided (nothing committed) has a SQLSTATE or a
  // PostgREST code; anything else (fetch failure, timeout, 5xx gateway, an
  // unreadable answer) is unknown and must be retried with the same key.
  function transientError(error) {
    if (!error) return false;
    var code = error.code == null ? '' : String(error.code);
    if (code === '' || code === 'PGRST000' || code === 'PGRST001' || code === 'PGRST003') return true;
    if (/^(08|53|57P|40001|40P01)/.test(code)) return true;        // connection, resources, shutdown, serialization, deadlock
    var status = Number(error.status);
    return status === 0 || status >= 500 && !/^[0-9A-Z]{5}$/.test(code);
  }

  function classify(res) {
    var error = res && res.error, data = res && res.data;
    if (error) {
      if (rpcMissing(error)) return { kind: 'unavailable' };
      if (transientError(error)) return { kind: 'transient' };
      return { kind: 'refused', error: error };
    }
    if (!data || typeof data !== 'object' || typeof data.workout_id !== 'string' || data.workout_id === '') {
      return { kind: 'transient' };
    }
    if (data.status === 'existing') return { kind: 'existing', workoutId: data.workout_id, completed: data.completed === true };
    if (data.status === 'active_exists') return { kind: 'active_exists', workoutId: data.workout_id };
    if (data.status === 'created' && Array.isArray(data.exercises)) {
      var list = [];
      for (var i = 0; i < data.exercises.length; i++) {
        var e = data.exercises[i];
        if (!e || typeof e.id !== 'string' || !Array.isArray(e.set_ids)) return { kind: 'transient' };
        list.push({ id: e.id, setIds: e.set_ids.slice() });
      }
      return { kind: 'created', workoutId: data.workout_id, exercises: list };
    }
    return { kind: 'transient' };
  }

  // planned: [{ ...exercise, weights: [w...] }] in request order.
  function attachIds(created, planned) {
    if (!created || created.kind !== 'created' || !Array.isArray(planned)) return null;
    if (created.exercises.length !== planned.length) return null;
    var out = [];
    for (var i = 0; i < planned.length; i++) {
      var p = planned[i], c = created.exercises[i], weights = Array.isArray(p.weights) ? p.weights : [];
      if (c.setIds.length !== weights.length) return null;
      out.push({ index: i, id: c.id, sets: c.setIds.map(function (sid, s) {
        return { id: sid, set_number: s + 1, weight_lbs: (typeof weights[s] === 'number' && isFinite(weights[s])) ? weights[s] : null, reps: null, completed: false };
      }) });
    }
    return out;
  }

  var api = { MAX_EXERCISES: MAX_EXERCISES, MAX_SETS: MAX_SETS, keyName: keyName, startKey: startKey, clearKey: clearKey,
    buildPayload: buildPayload, classify: classify, attachIds: attachIds };
  root.WorkoutStart = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
