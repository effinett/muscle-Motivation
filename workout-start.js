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
 *   pending / remember / forget(storage, account, …) — the durable retry
 *     record: ONE per signed-in account (localStorage key wkt_startpending_<uid>),
 *     holding the key AND the exact request it was sent with. A retry after a
 *     lost response, a reload or a closed app resends those exact bytes, so the
 *     database answers "existing" for the workout it already created instead of
 *     a second one (and a changed request under the same key is a key_conflict,
 *     never a silent stand-in). It matches only the same Program, session and
 *     local date, and lapses after 24 hours; another account never reads it.
 *     The record is written BEFORE the request: remember() is true only when it
 *     reads back, and a Start whose record cannot be stored is never sent.
 *   buildPayload({ startKey, workout, exercises }) — the exact request shape the
 *     RPC accepts, or null when it cannot be sent whole (never a partial list).
 *   classify({ data, error }) — one of:
 *     created        { workoutId, exercises: [{ id, setIds }] }
 *     existing       { workoutId, completed, parked }  this key already made a workout (parked: saved as
 *                                             incomplete, so it is treated like a finished one; completed: it
 *                                             was finished since; a new Start needs the person's
 *                                             explicit choice, never an automatic fresh key)
 *     key_conflict   { workoutId }             this key made a DIFFERENT request: nothing written
 *     active_exists  { workoutId }             another unfinished workout: resume it
 *     unavailable    the RPC is not deployed: nothing was written. On the flag-on
 *                    path the Start fails closed (never the old multi-request path)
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
  var PENDING_PREFIX = 'wkt_startpending_';
  var MAX_TARGET = 3600;   // the same limit as start_workout (p6_3)
  var PENDING_TTL_MS = 24 * 60 * 60 * 1000;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var WORKOUT_KEYS = ['name', 'date', 'program_slug', 'session_key', 'mode', 'template_id', 'prescription'];

  function pendingName(account) { return PENDING_PREFIX + String(account); }

  // The stored retry for this account, only if it is for the same Start (Program, session, local date),
  // younger than 24 hours and well formed. Anything else is removed and null is returned.
  function pending(storage, account, slug, session, date, now) {
    if (!storage || typeof account !== 'string' || !UUID.test(account)) return null;
    var raw = null, rec = null;
    try { raw = storage.getItem(pendingName(account)); } catch (e) { return null; }
    if (raw == null) return null;
    try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    var ok = rec && rec.v === 1 && rec.slug === slug && rec.session === session && rec.date === date
      && typeof rec.at === 'number' && now - rec.at >= 0 && now - rec.at < PENDING_TTL_MS
      && typeof rec.key === 'string' && UUID.test(rec.key)
      && rec.payload && typeof rec.payload === 'object' && rec.payload.start_key === rec.key;
    if (!ok) { forget(storage, account); return null; }
    return { key: rec.key, payload: rec.payload };
  }

  // Saves the retry record BEFORE the request is sent. true only when it is durably stored; on
  // false the Start must not be sent (it fails closed: an unrecorded attempt could not be retried
  // with its key after a lost answer, so a second click could make a second workout).
  function remember(storage, account, slug, session, date, payload, now) {
    if (!storage || typeof account !== 'string' || !UUID.test(account) || !payload || !UUID.test(payload.start_key)) return false;
    var text = JSON.stringify({ v: 1, slug: slug, session: session, date: date,
      key: payload.start_key, payload: payload, at: now });
    try {
      storage.setItem(pendingName(account), text);
      // Durable only if it reads back byte for byte: a write that was refused (storage disabled,
      // quota full) or silently dropped is a failure, and the caller must not send the request.
      return storage.getItem(pendingName(account)) === text;
    } catch (e) { return false; }
  }

  function forget(storage, account) {
    try { if (storage) storage.removeItem(pendingName(account)); } catch (e) { /* nothing to clear */ }
  }

  // A fresh key from newId(), lower-case, or null when it is not a uuid.
  function freshKey(newId) {
    var k = String(newId()).toLowerCase();
    return UUID.test(k) ? k : null;
  }

  function isInt(n) { return typeof n === 'number' && Number.isInteger(n); }
  function idOrNull(v) { return (typeof v === 'string' && v !== '') ? v : null; }

  function intIn(n, lo, hi) { return isInt(n) && n >= lo && n <= hi; }
  function uuidOrNull(v) {
    if (v == null || v === '') return null;
    var t = String(v).toLowerCase();
    return UUID.test(t) ? t : undefined;           // undefined = present but not an id: refuse
  }

  // The same rules public.start_workout enforces, so a request the database would refuse is never
  // built: exact keys, bounded integers, lower-case uuids, 1–20 sets numbered 1..n, a weight that is
  // empty or 0–2000, and a prescription whose items match the exercises one to one.
  function buildPayload(input) {
    if (!input || typeof input.startKey !== 'string' || !UUID.test(input.startKey)) return null;
    var w = input.workout || {}, ex = input.exercises;
    if (!Array.isArray(ex) || ex.length < 1 || ex.length > MAX_EXERCISES) return null;
    var workout = {};
    for (var i = 0; i < WORKOUT_KEYS.length; i++) {
      var k = WORKOUT_KEYS[i];
      if (w[k] !== undefined && w[k] !== null) workout[k] = w[k];
    }
    if (typeof workout.name !== 'string' || workout.name.length < 1 || workout.name.length > 200) return null;
    var strs = ['program_slug', 'session_key', 'mode'];
    for (var q = 0; q < strs.length; q++) {
      var sv = workout[strs[q]];
      if (typeof sv !== 'string' || sv.length < 1 || sv.length > 64) return null;
    }
    if (typeof workout.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(workout.date)) return null;
    if (workout.template_id !== undefined) {
      var tid = uuidOrNull(workout.template_id);
      if (tid === undefined) return null;
      if (tid === null) delete workout.template_id; else workout.template_id = tid;
    }
    var pres = workout.prescription;
    if (!pres || pres.v !== 1 || !Array.isArray(pres.items) || pres.items.length !== ex.length) return null;
    var out = [];
    for (var j = 0; j < ex.length; j++) {
      var e = ex[j], it = pres.items[j];
      if (!e || typeof e.name !== 'string' || e.name === '' || e.name.length > 200 || !it) return null;
      var weights = Array.isArray(e.weights) ? e.weights : [];
      if (weights.length < 1 || weights.length > MAX_SETS) return null;
      var row = { exercise_name: e.name, sets: [] };
      var cid = uuidOrNull(e.exercise_id), uid = uuidOrNull(e.user_exercise_id);
      if (cid === undefined || uid === undefined || (cid && uid)) return null;
      if (cid) row.exercise_id = cid;
      if (uid) row.user_exercise_id = uid;
      var hasLow = e.reps_low != null, hasHigh = e.reps_high != null;
      if (hasLow !== hasHigh) return null;
      if (hasLow) {
        // Reps, or seconds for timed work: the optional walk is stored as 600-900.
        if (!intIn(e.reps_low, 1, MAX_TARGET) || !intIn(e.reps_high, 1, MAX_TARGET) || e.reps_low > e.reps_high) return null;
        row.reps_low = e.reps_low; row.reps_high = e.reps_high;
      }
      // Set-count invariant: target_sets and the snapshot's `sets` are the ORIGINAL prescribed target
      // (they must be equal); the set rows are the validated resolved plan (today's recommendation
      // may add or drop sets), so their count is bounded 1–20 on its own and never compared with it.
      if (!intIn(e.target_sets, 1, MAX_SETS)) return null;
      row.target_sets = e.target_sets;
      // Snapshot ↔ exercise: same catalog identity, name and target set count, in the same position.
      if ((it.exercise_id == null ? null : String(it.exercise_id)) !== (cid || null)) return null;
      if (typeof it.name === 'string' && it.name !== e.name) return null;
      if (it.sets !== e.target_sets) return null;
      for (var s = 0; s < weights.length; s++) {
        var wt = weights[s];
        if (wt == null) { row.sets.push({ set_number: s + 1, weight_lbs: null }); continue; }
        if (typeof wt !== 'number' || !isFinite(wt) || wt < 0 || wt > 2000) return null;
        row.sets.push({ set_number: s + 1, weight_lbs: wt });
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
    if (data.status === 'existing') return { kind: 'existing', workoutId: data.workout_id, completed: data.completed === true, parked: data.parked === true };
    if (data.status === 'key_conflict') return { kind: 'key_conflict', workoutId: data.workout_id };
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

  var api = { MAX_EXERCISES: MAX_EXERCISES, MAX_SETS: MAX_SETS, PENDING_TTL_MS: PENDING_TTL_MS, pendingName: pendingName,
    pending: pending, remember: remember, forget: forget, freshKey: freshKey,
    buildPayload: buildPayload, classify: classify, attachIds: attachIds };
  root.WorkoutStart = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
