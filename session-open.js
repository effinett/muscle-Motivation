/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — The pre-workout sheet, on the page the person is on
 *
 * Home and the Program pages link to workout.html?program=&session=&mode=. This opens the shared pre-workout
 * sheet (session-setup.js) over the page itself when such a link is tapped, so what is behind the sheet, and
 * what is there after closing it, is really that page: same workout selected, same scroll position.
 *
 * It has no Start of its own. The workout is built by session-source.js, exactly as on Train, and a confirmed
 * Start is handed to workout.html, which checks everything again and saves it.
 *
 * It steps aside, and the link simply opens workout.html as before, when a workout is already open, when the
 * person may not open this session, or when anything needed could not be read. workout.html explains or resumes.
 *
 * The sheet's files load on the first press of a Start link, so Home stays light.
 * Browser only, load with `defer`. The page provides `supabaseClient` and getProfile() (supabase.js).
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  // In load order; each is skipped when the page already has it.
  var FILES = [
    ['mm-sheet.css'], ['session-setup.css'],
    ['mm-sheet.js', 'MMSheet'], ['schedules.js', 'getScheduleForDays'], ['program-catalog.js', 'pcLoadCatalog'],
    ['entitlement-core.js', 'resolveProgramAccess'], ['routine-core.js', 'rtNormalizeExercises'],
    ['bodyweight-progression.js', 'BodyweightProgression'], ['workout-duration.js', 'WorkoutDuration'],
    ['exercise-requirements.js', 'ExerciseRequirements'], ['exercise-filters.js', 'ExerciseFilters'],
    ['session-setup.js', 'SessionSetup'], ['start-handoff.js', 'StartHandoff'], ['session-source.js', 'programSessionSettings']
  ];

  // A Start link → what it starts, or null for any other link. Only this app's own workout page counts.
  function wanted(href, base) {
    try {
      var url = new URL(href, base), page = new URL(base), q = url.searchParams;
      if (url.origin !== page.origin || !/(^|\/)workout(\.html)?$/.test(url.pathname)) return null;
      if (!q.get('program') || !q.get('session')) return null;
      return { program: q.get('program'), session: q.get('session'), mode: q.get('mode') === 'progression' ? 'progression' : 'optional' };
    } catch (e) { return null; }
  }
  function linkFor(w, extra) {
    var url = 'workout.html?program=' + encodeURIComponent(w.program) + '&session=' + encodeURIComponent(w.session) + '&mode=' + w.mode;
    Object.keys(extra || {}).forEach(function (k) { if (extra[k]) url += '&' + k + '=' + encodeURIComponent(extra[k]); });
    return url;
  }

  root.SessionOpen = { wanted: wanted, linkFor: linkFor, FILES: FILES };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SessionOpen;
  var doc = root.document;
  if (!doc) return;

  function ready() { return typeof supabaseClient !== 'undefined' && !!supabaseClient; }

  var loading = null;
  function add(file) {
    return new Promise(function (done, fail) {
      var css = /\.css$/.test(file[0]), el = doc.createElement(css ? 'link' : 'script');
      if (css ? doc.querySelector('link[href="' + file[0] + '"]') : typeof root[file[1]] !== 'undefined') { done(); return; }
      if (css) { el.rel = 'stylesheet'; el.href = file[0]; } else { el.src = file[0]; el.async = false; }
      el.onload = function () { done(); };
      el.onerror = function () { el.remove(); fail(new Error(file[0])); };
      doc.head.appendChild(el);
    });
  }
  // async = false keeps the scripts in order while they download together.
  function load() {
    if (!loading) {
      loading = Promise.all(FILES.map(add)).then(function () { root.SessionSetup.onReturn(function (shown) { show(shown, null); }); });
      loading.catch(function () { loading = null; });          // the next press tries again
    }
    return loading;
  }

  // Nothing here opens or changes a workout. "Not sure" counts as open: workout.html finds out and says so.
  async function workoutOpen(userId) {
    if (typeof root.WorkoutSession !== 'undefined') {           // knows workouts saved as incomplete (#243)
      var found = await root.WorkoutSession.findOpen(supabaseClient, userId);
      return found.state === 'error' || !!found.row;
    }
    var res = await supabaseClient.from('workouts').select('id').eq('user_id', userId).eq('completed', false).limit(1);
    return !!res.error || !Array.isArray(res.data) || res.data.length > 0;
  }

  async function settingsFor(w) {
    var auth = await supabaseClient.auth.getSession();
    var user = auth && auth.data && auth.data.session && auth.data.session.user;
    if (!user) return null;
    root.currentUser = user;
    root.trainPurchaseRows = null;                              // this page may have been open for days
    var got = await Promise.all([workoutOpen(user.id), root.authorizeProgramSession(w.program, w.session),
      root.getProfile(user.id), root.readExerciseCatalog()]);
    var access = got[1], profile = got[2], catalog = got[3];
    if (got[0] || !access.allowed || !profile || !catalog.length) return null;
    root.exerciseLibrary = catalog;
    root.useProfileLength(profile);
    var sheet = await root.programSessionSettings(w.program, w.session, w.mode, access.session, {});
    sheet.onStart = function (c) {
      var code = root.StartHandoff.give(root.sessionStorage, { user: user.id, program: w.program, session: w.session, mode: w.mode,
        min: c.min, setup: c.setup, equipment: c.equipment, signature: c.signature }, Date.now());
      root.SessionSetup.leaveFor(linkFor(w, { length: c.min, start: code }));
      return new Promise(function () { /* the page is leaving; the button keeps saying "Starting…" */ });
    };
    return sheet;
  }

  var turn = 0, busy = false;
  var lengths = {};             // the length last looked at here, per workout, for as long as this page is open
  function mark(link, on) {
    if (!link) return;
    if (on) link.setAttribute('aria-busy', 'true'); else link.removeAttribute('aria-busy');
    link.style.opacity = on ? '0.6' : '';
  }

  // `link` is the tapped link, or null when Forward or a reload brings the sheet back.
  async function show(w, link) {
    if (busy) return;
    busy = true;
    var mine = ++turn, name = w.program + ':' + w.session;
    mark(link, true);
    try {
      await load();
      var sheet = await settingsFor(w);
      if (sheet) await root.SessionSetup.settled();
      if (mine !== turn) return;                                // the person has left this page since
      if (!sheet) { stepAside(w, link); return; }
      var min = w.min || lengths[name];
      if (min) sheet.preferred = min;
      sheet.address = { program: w.program, session: w.session, mode: w.mode, min: sheet.preferred };
      sheet.onClose = function () { lengths[name] = sheet.shownLength; };
      if (link) link.focus({ preventScroll: true });            // iOS does not focus a tapped link; closing returns here
      root.SessionSetup.open(sheet);
    } catch (e) {
      if (mine === turn) stepAside(w, link);
    } finally {
      mark(link, false);
      busy = false;
    }
  }
  function stepAside(w, link) {
    if (link) root.location.href = linkFor(w);
    else if (root.SessionSetup) root.SessionSetup.dropAddress();
  }

  doc.addEventListener('pointerdown', function (ev) {           // a head start: the files, nothing personal
    var a = ev.target.closest ? ev.target.closest('a[href]') : null;
    if (a && wanted(a.href, root.location.href)) load().catch(function () { /* the tap tries again */ });
  }, { passive: true });
  doc.addEventListener('click', function (ev) {
    var a = ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || a.target) return;
    var w = wanted(a.href, root.location.href);
    if (!w || !ready()) return;
    ev.preventDefault();
    show(w, a);
  });
  root.addEventListener('pagehide', function () { turn++; });

  // Reloaded with the sheet open: show it again over the page.
  var shown = root.history.state && root.history.state.mmPreview;
  if (shown && ready()) show(shown, null);
})(typeof window !== 'undefined' ? window : globalThis);
