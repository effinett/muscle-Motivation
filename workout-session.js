/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Unfinished-workout lifecycle (workout auto-close)
 *
 * The client half of public.workout_session (supabase/pending/workout_session_inactivity.sql, NOT applied).
 * The database owns every rule and both thresholds, on its own clock: 3 idle hours → offer Resume / Save /
 * Discard; 12 idle hours → the workout is parked (kept as incomplete, resumable). A parked workout keeps
 * completed = false, so nothing that gives credit ever reads it.
 *
 *   settle(client)              → { active, parked } or null. null = the RPC is not deployed, the device is
 *                                 offline or the call failed: the page then behaves exactly as before.
 *   act(client, action, id, seen) → status: 'resumed' | 'saved' | 'discarded' | 'changed' | 'finished' |
 *                                 'not_found' | 'active_exists' | 'failed'. 'failed' = nothing is known to have
 *                                 changed: tell the person, never assume.
 *   timerStart(active, now)     → the start time that makes the page's timer show training time without idle gaps.
 *   onReturn(document, fn)      → runs fn each time the page is shown again.
 *   sameSession(active, want)   → is the open workout the one being started? Then it is simply resumed.
 *   isRetryable(error)          → no answer, or a temporary failure (send it again), not a refusal.
 *
 * Pure apart from the injected client. Browser: WorkoutSession. Node: module.exports.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  // Turns the whole feature off in the app without touching the database.
  var ENABLED = true;
  var STATUSES = ['resumed', 'saved', 'discarded', 'changed', 'finished', 'not_found', 'active_exists'];

  async function call(client, args) {
    try { return await client.rpc('workout_session', args); }
    catch (e) { return { data: null, error: { message: String(e && e.message || e), code: '' } }; }
  }

  async function settle(client) {
    if (!api.ENABLED || !client || typeof client.rpc !== 'function') return null;
    var res = await call(client, { p_action: 'settle' });
    var d = res && !res.error && res.data;
    if (!d || d.status !== 'ok' || !Array.isArray(d.parked)) return null;
    return { active: d.active && typeof d.active.id === 'string' ? d.active : null, parked: d.parked };
  }

  async function act(client, action, id, seen) {
    if (!id) return 'failed';
    var res = await call(client, { p_action: action, p_workout: id, p_seen: seen == null ? null : seen });
    var s = res && !res.error && res.data && res.data.status;
    return STATUSES.indexOf(s) >= 0 ? s : 'failed';
  }

  // No answer, the database or connection was unavailable, or the sign-in needs refreshing: the same write can
  // still succeed. Anything else is a refusal, and repeating it would block Finish forever.
  function isRetryable(error) {
    if (!error) return false;
    var code = error.code == null ? '' : String(error.code);
    return code === '' || /^PGRST(00[0-3]|30[0-3])$/.test(code) || /^(08|53|57P|40001|40P01)/.test(code);
  }

  function timerStart(active, now) {
    if (!active) return null;
    if (typeof active.active_seconds !== 'number') return active.offer ? now : null;   // unknown and stale: from here
    return now - (active.active_seconds + (active.offer ? 0 : active.idle_seconds || 0)) * 1000;
  }

  // Calls fn when the person comes back to a page left open (tab switch, phone unlocked).
  function onReturn(doc, fn) {
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') fn(); });
  }

  function sameSession(active, want) {
    if (!active || !want) return false;
    if (want.template) return active.template_id === want.template;
    return !!want.program && active.program_slug === want.program && active.session_key === want.session;
  }

  function setsText(done, total) {
    if (!done) return 'No sets logged yet';
    return total ? done + ' of ' + total + ' sets logged' : done + (done === 1 ? ' set logged' : ' sets logged');
  }

  function parkedToast(parked) {
    if (!parked || !parked.length) return null;
    if (parked.length > 1) return parked.length + ' unfinished workouts saved as incomplete. Find them in Train.';
    return (parked[0].name || 'Your workout') + ' saved as incomplete. Resume it any time in Train.';
  }

  var api = { ENABLED: ENABLED, settle: settle, act: act, isRetryable: isRetryable, timerStart: timerStart,
    onReturn: onReturn, sameSession: sameSession, setsText: setsText, parkedToast: parkedToast };
  root.WorkoutSession = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
