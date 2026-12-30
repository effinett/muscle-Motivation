/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — The open-workout bar
 *
 * One bar, wherever the person can look around during a workout: its name, the time so far and Resume.
 *
 *   show({ id, name, created_at }, onResume)   Train, while browsing inside the open page
 *   hide()
 *   watch(client)                              Program pages and Workout History: finds the open workout itself
 *
 * It only reads. It never starts, changes, finishes or closes a workout, and resuming is a link to workout.html,
 * which always opens the workout in progress. The time is the workout page's own: `wkt_start_<id>`, else when it
 * was created. When it is not known whether a workout is open, no bar is shown; every Start still checks.
 * Browser global `WorkoutBar`; Node gets the pure parts.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  function startOf(workout, saved) {
    var s = parseInt(saved, 10);
    return s > 0 ? s : new Date(workout.created_at).getTime();
  }
  // Written like the workout page's timer: minutes and seconds, never below zero.
  function elapsed(startMs, now) {
    var sec = Math.max(0, Math.floor((now - startMs) / 1000)) || 0;
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  var api = { startOf: startOf, elapsed: elapsed, show: show, hide: hide, watch: watch };
  root.WorkoutBar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  var doc = root.document, ID = 'mmWorkoutBar', ticking = null, sizes = null;

  function hide() {
    clearInterval(ticking);
    if (sizes) { sizes.disconnect(); sizes = null; }
    var el = doc.getElementById(ID);
    if (el) el.remove();
    doc.body.classList.remove('mm-has-workout-bar');
  }

  function show(workout, onResume) {
    hide();
    var el = doc.createElement('a');
    el.id = ID; el.className = 'mm-workout-bar'; el.href = 'workout.html';
    el.innerHTML = '<span class="mm-wb-text"><span class="mm-wb-label">Workout in progress</span><span class="mm-wb-name"></span></span>' +
      '<span class="mm-wb-time" aria-hidden="true"></span><span class="mm-wb-go">Resume</span>';
    el.querySelector('.mm-wb-name').textContent = workout.name || 'Workout';
    el.setAttribute('aria-label', 'Resume workout in progress: ' + (workout.name || 'Workout'));
    if (onResume) el.addEventListener('click', function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
      ev.preventDefault(); onResume();
    });
    var time = el.querySelector('.mm-wb-time');
    function tick() {
      var saved = null;
      try { saved = root.localStorage.getItem('wkt_start_' + workout.id); } catch (e) { /* no storage */ }
      time.textContent = elapsed(startOf(workout, saved), Date.now());
    }
    tick(); ticking = setInterval(tick, 1000);
    doc.body.appendChild(el);
    doc.body.classList.add('mm-has-workout-bar');
    // A Program page keeps its Start bar at the bottom: sit on top of it, whatever its height.
    var cta = doc.querySelector('.sticky-cta');
    if (cta && root.ResizeObserver) {
      sizes = new root.ResizeObserver(function () { el.style.bottom = cta.offsetHeight ? cta.offsetHeight + 'px' : ''; });
      sizes.observe(cta);
    }
  }

  // → the open workout, or null when there is none or it is not known.
  async function find(client) {
    var auth = await client.auth.getSession();
    var user = auth && auth.data && auth.data.session && auth.data.session.user;
    if (!user) return null;
    if (root.WorkoutSession) return (await root.WorkoutSession.findOpen(client, user.id)).row || null;   // knows parked workouts (#243)
    var res = await client.from('workouts').select('id, name, created_at').eq('user_id', user.id).eq('completed', false)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    return res.error ? null : res.data;
  }
  function watch(client) {
    var turn = 0;
    async function look() {
      var mine = ++turn, open = null;
      try { open = await find(client); } catch (e) { /* unknown: no bar */ }
      if (mine !== turn) return;
      if (open) show(open); else hide();
    }
    // Finished or started since: when this page is shown again it looks again.
    root.addEventListener('pageshow', function (ev) { if (ev.persisted) look(); });
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') look(); });
    return look();
  }
})(typeof window !== 'undefined' ? window : globalThis);
