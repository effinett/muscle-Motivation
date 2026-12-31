/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Unfinished-workout lifecycle (workout auto-close)
 *
 * The client half of public.workout_session (supabase/pending/workout_session_inactivity.sql, NOT applied).
 * The database owns every rule and both thresholds, on its own clock: 3 idle hours → offer Resume / Save /
 * Discard; 12 idle hours → the workout is parked (kept as incomplete, resumable). A parked workout keeps
 * completed = false, so nothing that gives credit ever reads it.
 *
 *   settle(client)              → { state: 'ok', active, parked } · { state: 'absent' } the RPC is not deployed ·
 *                                 { state: 'failed' } anything else: offline, sign-in, server or unreadable answer.
 *   findOpen(client, userId)    → settle, then the open workout row. { state, row, active, parked }:
 *                                 'ok' (a parked workout is never the row, even when settle failed) · 'legacy' only
 *                                 when the database itself says parked_at does not exist: the earlier behavior ·
 *                                 'error' = unknown: open nothing, start nothing, say so.
 *   act(client, action, id, rev) → rev = the session_rev the person was shown; status: 'resumed' | 'saved' | 'discarded' | 'changed' | 'finished' |
 *                                 'not_found' | 'active_exists' | 'failed'. 'failed' = nothing is known to have
 *                                 changed: tell the person, never assume.
 *   timerStart(active, now)     → the start time that makes the page's timer show training time without idle gaps.
 *   onReturn(document, fn)      → runs fn each time the page is shown again.
 *   onLeave(document, window, fn) → runs fn each time the page is hidden or left.
 *   sameSession(active, want)   → is the open workout the one being started? Then it is simply resumed.
 *   isRetryable(error)          → no answer, or a temporary failure (send it again), not a refusal.
 *
 * Pure apart from the injected client. Browser: WorkoutSession. Node: module.exports.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  var STATUSES = ['resumed', 'saved', 'discarded', 'changed', 'finished', 'not_found', 'active_exists'];

  async function call(client, args) {
    try { return await client.rpc('workout_session', args); }
    catch (e) { return { data: null, error: { message: String(e && e.message || e), code: '' } }; }
  }

  async function settle(client) {
    var res = await call(client, { p_action: 'settle' });
    var error = res && res.error;
    if (error) {
      var absent = (error.code === 'PGRST202' || error.code === '42883') && /workout_session/.test(String(error.message));
      return { state: absent ? 'absent' : 'failed' };
    }
    var d = res && res.data, a = d && d.active;
    if (!d || d.status !== 'ok' || !Array.isArray(d.parked) ||
        !(a === null || a && typeof a.id === 'string' && Number.isInteger(a.rev))) return { state: 'failed' };
    return { state: 'ok', active: a, parked: d.parked };
  }

  // What the page can show about an open workout from its row alone, when settle did not answer. The database
  // still decides every action, so the device clock is only used to ask, never to close anything.
  function fromRow(row, now) {
    if (!Number.isInteger(row.session_rev)) return null;
    var last = Date.parse(row.last_activity_at || row.created_at);
    var idle = Math.max(0, Math.round((now - last) / 1000)) || 0;
    return { id: row.id, name: row.name, rev: row.session_rev, tracked: row.last_activity_at != null, offer: idle >= 3 * 3600,
      idle_seconds: idle, active_seconds: row.active_seconds, program_slug: row.program_slug, session_key: row.session_key,
      template_id: row.template_id, sets_done: null, sets_total: null };
  }

  async function findOpen(client, userId) {
    var st = await settle(client);
    function read(all) {
      var q = client.from('workouts').select('*').eq('user_id', userId).eq('completed', false);
      if (!all) q = q.is('parked_at', null);
      return q.order('created_at', { ascending: false }).limit(1).maybeSingle();
    }
    async function attempt(all) { try { return await read(all); } catch (e) { return { data: null, error: { message: String(e), code: '' } }; } }
    var parked = st.state === 'ok' ? st.parked : [];
    var res = await attempt(false);
    // The missing column, not a failed call, is what proves the migration is not there.
    if (res.error && /^(42703|PGRST204)$/.test(String(res.error.code)) && /parked_at/.test(String(res.error.message))) {
      res = await attempt(true);
      return res.error ? { state: 'error', row: null, active: null, parked: [] } : { state: 'legacy', row: res.data || null, active: null, parked: [] };
    }
    if (res.error) return { state: 'error', row: null, active: null, parked: parked };
    var row = res.data || null;
    var active = !row ? null : st.state === 'ok' && st.active && st.active.id === row.id ? st.active : fromRow(row, Date.now());
    return { state: 'ok', row: row, active: active, parked: parked };
  }

  async function act(client, action, id, rev) {
    if (!id) return 'failed';
    var res = await call(client, { p_action: action, p_workout: id, p_rev: Number.isInteger(rev) ? rev : null });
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

  // Calls fn when the person leaves the app or the page; a phone may close it any time after that.
  function onLeave(doc, win, fn) {
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') fn(); });
    win.addEventListener('pagehide', fn);
  }

  function sameSession(active, want) {
    if (!active || !want) return false;
    if (want.template) return active.template_id === want.template;
    return !!want.program && active.program_slug === want.program && active.session_key === want.session;
  }

  function setsText(done, total) {
    if (done == null) return '';
    if (!done) return 'No sets logged yet';
    return total ? done + ' of ' + total + ' sets logged' : done + (done === 1 ? ' set logged' : ' sets logged');
  }

  function parkedToast(parked) {
    if (!parked || !parked.length) return null;
    if (parked.length > 1) return parked.length + ' unfinished workouts saved as incomplete. Find them in Train.';
    return (parked[0].name || 'Your workout') + ' saved as incomplete. Resume it any time in Train.';
  }

  // The answer to Finish on a workout another device saved as incomplete.
  function isParkedError(error) { return !!error && error.code === '55000' && /resume it before finishing/.test(String(error.message)); }

  var api = { settle: settle, findOpen: findOpen, act: act, isParkedError: isParkedError, isRetryable: isRetryable, timerStart: timerStart,
    onReturn: onReturn, onLeave: onLeave, sameSession: sameSession, setsText: setsText, parkedToast: parkedToast };
  root.WorkoutSession = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
