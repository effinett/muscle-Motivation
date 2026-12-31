/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Unsent set changes, kept on this phone (roadmap §10.19, Stage 1)
 *
 * Every set edit is written to this phone's storage (device-store.js) before it is sent, and leaves it only when the
 * server holds that value or the person removes it. So an edit survives a closed app, a reload, a restart and a lost
 * connection. No database change: opening the app without a signal, adding sets and finishing offline are Stage 2.
 *
 * One entry per set, stored under its account. Only the signed-in account's entries are ever read, listed or sent:
 *   { v, account, workoutId, workoutName, setId, weId, exercise, name, number, rev, at,
 *     base   the server's values this phone last saw,
 *     want   the changed fields,
 *     tried  earlier values of this same change, which may already have arrived }
 *
 * Sending: update … where the row still equals `base`. The database compares, so a stale value can never overwrite a
 * newer one, and sending twice changes nothing. When nothing matched, or the entry waited (closed app, failed send),
 * the server row is read first:
 *   holds the wanted values → saved.   holds `base` or an earlier value of ours → send again from there.
 *   anything else → a problem for the person: 'conflict' (another device changed the set; `theirs`), 'missing' (set
 *   removed), 'gone' (exercise or workout removed), 'swapped' (another exercise now), 'refused' (the server said no).
 * Problems are never sent, retried or dropped by themselves. Nothing here creates, opens or finishes a workout; a late
 * set may still land in a finished or parked one, which stays as it is.
 *
 *   var q = SetRecovery.open(client, account, onChange)      the browser's storage; create({ store, … }) for tests
 *   q.edit(set, base, change)   → Promise<bool>  kept on this phone? The queue itself is updated at once.
 *   q.load()                    → Promise        reads what this phone kept
 *   q.sync({ hold, first })     → Promise<bool>  nothing left that could be sent? hold: a workout to leave alone
 *   q.entries(workoutId) · q.state(workoutId) · q.values(entry) · q.overlay(workoutId, exercises)
 *   q.retry(setId) · q.keepMine(setId) · q.forget(ids) · q.forgetWorkout(id) · q.restore(entries)
 *   SetRecovery.beforeSignOut(client, ask) → Promise<bool>   may the sign-out go on?
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  var node = typeof module !== 'undefined' && module.exports;
  var DS = node ? require('./device-store.js') : root.DeviceStore;
  var WS = node ? require('./workout-session.js') : root.WorkoutSession;

  var VERSION = 1, DB_NAME = 'mm-set-recovery';
  var FIELDS = ['weight_lbs', 'reps', 'completed'];
  var startTimer = setTimeout;  // this module's own, whatever a page or test later puts in its place
  var MARK = 'in-use';          // gone with everything else when the phone clears its storage
  var STORE_MS = 3000, SEND_MS = 10000, SIGN_IN_MS = 6000, MAX_TRIED = 30;
  var READ = 'id, exercise_name, exercise_id, user_exercise_id, workouts(id, user_id), workout_sets(id, weight_lbs, reps, completed)';

  function prefix(account) { return 'set|' + account + '|'; }
  function keyOf(e) { return prefix(e.account) + e.workoutId + '|' + e.setId; }
  function newRev() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }
  function norm(f, v) { return f === 'completed' ? !!v : v == null ? null : Number(v); }
  function valuesOf(row) { var o = {}; FIELDS.forEach(function (f) { o[f] = norm(f, row && row[f]); }); return o; }
  function same(a, b) { return FIELDS.every(function (f) { return norm(f, a[f]) === norm(f, b[f]); }); }
  function target(e) { return valuesOf(Object.assign({}, e.base, e.want)); }
  function identity(ex) { return String(ex.exercise_id || ex.customId || ex.user_exercise_id || ex.name || ex.exercise_name || ''); }
  function readable(e) { return !!e && e.v === VERSION && !!e.setId && !!e.weId && !!e.base && !!e.want; }
  function limit(promise, ms) {
    return new Promise(function (ok, no) {
      var t = startTimer(function () { no(new Error('no answer')); }, ms);
      promise.then(function (r) { clearTimeout(t); ok(r); }, function (e) { clearTimeout(t); no(e); });
    });
  }

  // The latest intended value of every field wins; `base` stays what the server was last seen to hold.
  function merge(prev, set, base, change, rev, at) {
    var e = Object.assign({ v: VERSION, at: at }, set, { rev: rev, want: Object.assign({}, change), base: valuesOf(base), tried: [] });
    // Another exercise in this slot now: values typed for the old one never carry over.
    if (!prev || prev.exercise !== set.exercise) return e;
    e.at = prev.at; e.base = prev.base;
    e.want = Object.assign({}, prev.want, change);
    e.tried = prev.tried.concat([target(prev)]).slice(-MAX_TRIED);
    return e;
  }

  function create(o) {
    var store = o.store, account = o.account, getClient = o.client;
    var changed = o.onChange || function () {};
    var mem = {};               // setId → { e: entry, kept, waited, status, theirs }
    var chain = Promise.resolve();
    var running = null, queued = null;

    var hung = false;
    function kv(mode, fn) {     // storage work runs in order; storage that hangs is waited for once, not every time
      var p = chain.then(function () { return limit(store.tx(mode, fn), hung ? 200 : o.storeMs || STORE_MS); });
      chain = p.then(function () { hung = false; }, function (e) { if (e && e.message === 'no answer') hung = true; });
      return p;
    }
    function ask(request, ms) {
      return limit(Promise.resolve().then(request), ms || o.sendMs || SEND_MS)
        .catch(function (e) { return { data: null, error: { message: String(e && e.message || e), code: '' } }; });
    }
    // Requests carry whatever sign-in this browser holds now. Another account, or none, sees no rows, which must
    // never be read as "removed".
    // An expired sign-in is renewed over the network for up to 30 seconds; nobody waits at a button for that.
    async function signedIn() {
      var offline = root.navigator && root.navigator.onLine === false;
      var r = await ask(function () { return getClient().auth.getSession(); }, offline ? 1000 : SIGN_IN_MS);
      var s = r && r.data && r.data.session;
      return !!s && !!s.user && s.user.id === account;
    }

    function edit(set, base, change) {
      base = valuesOf(base); change = Object.assign({}, change);       // the page goes on editing its own objects
      var had = mem[set.setId], rev = newRev(), at = Date.now(), before = had && had.e;
      if (!before && same(valuesOf(base), valuesOf(Object.assign({}, base, change)))) return Promise.resolve(true);
      set = Object.assign({ account: account }, set);
      var m = mem[set.setId] = { e: merge(before, set, base, change, rev, at), kept: false, storing: true,
        waited: !!had && had.waited, theirs: had && had.theirs,
        status: had && had.status !== 'refused' && before.exercise === set.exercise ? had.status : null };
      changed();
      return kv('readwrite', function (tx) {
        return tx.get(keyOf(set)).then(function (stored) {
          if (stored && !readable(stored)) throw new Error('written by a newer version');
          var next = merge(stored || before, set, base, change, rev, at);
          return Promise.all([tx.put(keyOf(set), next), tx.put(MARK, 1)]).then(function () { return next; });
        });
      }).then(function (next) {
        var cur = mem[set.setId];
        if (cur && cur.e.rev === rev) { cur.e = before ? Object.assign({}, next, { base: cur.e.base }) : next; cur.kept = true; }
        return true;
      }, function () { return false; }).then(function (ok) { m.storing = false; changed(); return ok; });
    }

    // This phone's storage is shared by every open tab: what another tab saved or removed is gone here too.
    function load() {
      return kv('readonly', function (tx) { return Promise.all([tx.list(prefix(account)), tx.get(MARK)]); }).then(function (got) {
        var list = got[0], seen = {};
        list.forEach(function (kvp) {
          var e = kvp[1];
          if (!readable(e) || e.account !== account) return;
          seen[e.setId] = true;
          var m = mem[e.setId];
          if (m && (m.e.rev === e.rev || m.storing)) return;
          mem[e.setId] = { e: e, kept: true, waited: true, status: null, theirs: null };
        });
        Object.keys(mem).forEach(function (id) {
          if (!mem[id].kept || mem[id].storing || seen[id]) return;
          if (got[1]) delete mem[id];
          else { mem[id].kept = false; mem[id].waited = true; }     // the phone cleared its storage: only this page has it
        });
        changed();
        return true;
      }, function () { return false; });
    }

    // `got` is on the server. The entry ends there unless it was edited meanwhile; then the rest continues from `got`.
    function confirmed(e, got) {
      function next(cur) { return cur.rev === e.rev ? null : Object.assign({}, cur, { base: valuesOf(got) }); }
      var m = mem[e.setId];
      if (m) { var left = next(m.e); if (left) { m.e = left; m.status = null; } else delete mem[e.setId]; }
      changed();
      return kv('readwrite', function (tx) {
        return tx.get(keyOf(e)).then(function (cur) {
          if (!cur || !readable(cur)) return null;
          var l = next(cur);
          return l ? tx.put(keyOf(e), l) : tx.del(keyOf(e));
        });
      }).catch(function () { /* still stored: the next start finds the server already holds it */ });
    }

    // → 'saved' | 'send' | 'stop' (unknown for now) | a problem
    async function look(m) {
      var e = m.e;
      var res = await ask(function () {
        var q = getClient().from('workout_exercises').select(READ).eq('id', e.weId).maybeSingle();
        return q.retry ? q.retry(false) : q;     // supabase-js repeats a failed read for 7 seconds; sync() does its own retrying
      });
      if (!res || res.error || res.data === undefined || !(await signedIn())) return 'stop';
      var ex = res.data;
      if (!ex || !ex.workouts) return 'gone';
      if (ex.workouts.user_id !== account || !Array.isArray(ex.workout_sets)) return 'stop';
      if (identity(ex) !== e.exercise) return 'swapped';
      var row = ex.workout_sets.filter(function (s) { return s.id === e.setId; })[0];
      if (!row) return 'missing';
      var now = valuesOf(row), want = target(e);
      if (Object.keys(e.want).every(function (f) { return now[f] === want[f]; })) { await confirmed(e, now); return 'saved'; }
      var ours = e.tried.some(function (t) { return same(t, now); }) ||
        FIELDS.every(function (f) { return now[f] === norm(f, e.base[f]) || now[f] === want[f]; });
      if (ours) { if (mem[e.setId]) mem[e.setId].e = Object.assign({}, mem[e.setId].e, { base: now }); return 'send'; }
      if (mem[e.setId]) mem[e.setId].theirs = now;
      return 'conflict';
    }

    async function sendOne(id) {
      for (var i = 0; i < 4; i++) {
        var m = mem[id];                      // an edit made meanwhile replaces it: always the latest
        if (!m) return 'saved';
        if (m.waited) {
          var v = await look(m);
          if (v === 'saved' || v === 'stop') return v;
          m = mem[id];
          if (!m) return 'saved';
          if (v !== 'send') { m.status = v; return 'problem'; }
          m.waited = false;
        }
        var e = m.e, want = target(e);
        var res = await ask(function () {
          var q = getClient().from('workout_sets').update(Object.assign({}, e.want)).eq('id', id);
          FIELDS.forEach(function (f) { q = e.base[f] == null ? q.is(f, null) : q.eq(f, e.base[f]); });
          return q.select('id');
        });
        var rows = res && !res.error && Array.isArray(res.data) ? res.data : null;
        if (rows && rows.length === 1 && rows[0].id === id) { await confirmed(e, want); return 'saved'; }
        var after = mem[id];
        if (!after) return 'saved';
        after.waited = true;
        // A value changed since then was not the one refused: it gets its own try.
        if (res && res.error && !WS.isRetryable(res.error)) { if (after.e.rev === e.rev) after.status = 'refused'; return 'problem'; }
        if (!rows || rows.length) return 'stop';
      }
      return 'stop';
    }

    // Whatever could not go now is read back before it goes later: the workout may have changed by then.
    function later() { Object.keys(mem).forEach(function (k) { mem[k].waited = true; }); changed(); return false; }
    async function run(opts) {
      await load();
      var done = {};
      for (;;) {
        var id = Object.keys(mem).filter(function (k) {
          return !mem[k].status && !done[k + mem[k].e.rev] && mem[k].e.workoutId !== opts.hold;
        }).sort(function (a, b) {
          return (mem[b].e.workoutId === opts.first) - (mem[a].e.workoutId === opts.first) || mem[a].e.at - mem[b].e.at;
        })[0];
        if (!id) break;
        done[id + mem[id].e.rev] = true;
        if (!(await signedIn())) return later();
        if (!mem[id]) continue;
        var r = await sendOne(id);
        if (r === 'stop') return later();
        changed();
      }
      return !Object.keys(mem).some(function (k) { return !mem[k].status; });
    }
    // One sender at a time in this page, and at most one waiting behind it: that one will send everything there is.
    // Between tabs and devices the comparison above does the protecting.
    function sync(opts) {
      opts = opts || {};
      if (queued && queued.hold === (opts.hold || null)) return queued.done;
      var mine = queued = { hold: opts.hold || null };
      var go = function () { if (queued === mine) queued = null; return run(opts); };
      mine.done = running = (running || Promise.resolve()).then(go, go);
      return mine.done;
    }

    function entries(workoutId) {
      return Object.keys(mem).filter(function (k) { return !workoutId || mem[k].e.workoutId === workoutId; })
        .sort(function (a, b) { return mem[a].e.at - mem[b].e.at; })
        .map(function (k) { var m = mem[k]; return Object.assign({}, m.e, { kept: m.kept, status: m.status, theirs: m.theirs, label: label(m) }); });
    }
    function label(m) { return m.status ? 'failed' : m.kept ? (m.waited ? 'pending' : 'saving') : m.storing || !m.waited ? 'saving' : 'failed'; }
    // What may be said: 'saved' only when the server holds everything; 'pending' only for what this phone really kept.
    function state(workoutId) {
      var list = entries(workoutId), n = { saving: 0, pending: 0, failed: 0 };
      list.forEach(function (e) { n[e.label]++; });
      return { state: n.failed ? 'failed' : n.pending ? 'pending' : n.saving ? 'saving' : 'saved', count: list.length,
        problems: list.filter(function (e) { return e.status; }).length, unkept: list.filter(function (e) { return e.label === 'failed' && !e.kept; }).length };
    }

    // After the page read a workout from the server: show the person's own unsent values on top.
    function overlay(workoutId, exercises) {
      entries(workoutId).forEach(function (e) {
        exercises.forEach(function (ex) {
          if (ex.id !== e.weId || identity(ex) !== e.exercise) return;
          ex.sets.forEach(function (s) { if (s.id === e.setId) Object.assign(s, target(e)); });
        });
      });
    }

    // Try Again. A set removed elsewhere is added back under its own id, so twice can never make two.
    async function retry(id) {
      var m = mem[id];
      if (!m || m.status === 'conflict' || m.status === 'gone' || m.status === 'swapped') return;
      if (m.status !== 'missing') { m.status = null; m.waited = true; return; }
      if (!(await signedIn())) return;
      var e = m.e, v = target(e);
      var res = await ask(function () { return getClient().from('workout_sets').insert({ id: id, workout_exercise_id: e.weId, set_number: e.number,
        weight_lbs: v.weight_lbs, reps: v.reps, completed: v.completed }).select('id'); });
      if (res && !res.error && Array.isArray(res.data) && res.data.length === 1 && res.data[0].id === id) return confirmed(e, v);
      if (res && res.error && (res.error.code === '23505' || WS.isRetryable(res.error))) { m.status = null; m.waited = true; }
      changed();
    }
    // The person chose this phone's values over the ones they were shown. If the set moved on again, they are asked again.
    function keepMine(id) {
      var m = mem[id];
      if (!m || m.status !== 'conflict') return;
      m.e = Object.assign({}, m.e, { base: m.theirs }); m.status = null; m.theirs = null; m.waited = false;
      changed();
    }
    function forget(ids) {
      var gone = ids.map(function (id) { return mem[id]; }).filter(Boolean);
      gone.forEach(function (m) { delete mem[m.e.setId]; });
      changed();
      return kv('readwrite', function (tx) { return Promise.all(gone.map(function (m) { return tx.del(keyOf(m.e)); })); })
        .then(function () { return true; }, function () { return false; });
    }
    // Discarded on this phone, on purpose.
    async function forgetWorkout(workoutId) {
      await load();
      return forget(entries(workoutId).map(function (e) { return e.setId; }));
    }
    function restore(list) {
      return Promise.all(list.map(function (e) {
        if (mem[e.setId]) return null;
        var clean = Object.assign({}, e); ['kept', 'status', 'theirs', 'label'].forEach(function (k) { delete clean[k]; });
        mem[e.setId] = { e: clean, kept: false, waited: true, status: e.status, theirs: e.theirs };
        return kv('readwrite', function (tx) { return tx.put(keyOf(clean), clean); })
          .then(function () { if (mem[e.setId]) mem[e.setId].kept = true; }, function () {});
      })).then(changed);
    }

    return { account: account, edit: edit, load: load, sync: sync, entries: entries, state: state, values: target, overlay: overlay,
      retry: retry, keepMine: keepMine, forget: forget, forgetWorkout: forgetWorkout, restore: restore };
  }

  function open(client, account, onChange) {
    var idb = null;
    try { idb = root.indexedDB; } catch (e) { /* storage switched off: every write then reports "not kept" */ }
    return create({ store: DS.idbStore(idb, DB_NAME), account: account, onChange: onChange,
      client: typeof client === 'function' ? client : function () { return client; } });
  }

  // Signing out hands this phone to someone else, so nothing private stays behind, and nothing is dropped unasked.
  async function beforeSignOut(client, ask, opened) {
    var user = null;
    try { var r = await client.auth.getSession(); user = r.data.session.user.id; } catch (e) { return true; }
    var q = opened || open(client, user);
    if (!(await q.load())) return true;
    if (!q.entries().length) return true;
    await limit(q.sync(), 8000).catch(function () { /* a slow connection: ask */ });
    var left = q.entries();
    if (!left.length) return true;
    if (!ask(left.length === 1
      ? '1 set change hasn’t been saved to your account yet. Signing out removes it from this phone. Sign out anyway?'
      : left.length + ' set changes haven’t been saved to your account yet. Signing out removes them from this phone. Sign out anyway?')) return false;
    await q.forget(left.map(function (e) { return e.setId; }));
    return true;
  }

  var api = { create: create, open: open, beforeSignOut: beforeSignOut, identity: identity, valuesOf: valuesOf, same: same, DB_NAME: DB_NAME, VERSION: VERSION };
  root.SetRecovery = api;
  if (node) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
