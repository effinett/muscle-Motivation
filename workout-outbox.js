/* workout-outbox.js — SYNTHETIC PROTOTYPE of offline persistence for an already-started workout
 * (roadmap §10.19 / QA-12, owner round 3 WP7, 2026-12-17). NOT loaded by any page and not wired into
 * workout.html or any live path. It exists to prove the protocol #180 proposes, against injected
 * storage and a fake server, before any schema, service-worker or UI decision is taken.
 *
 * Model (the #180 narrow scope: start online, then resume / edit / finish offline):
 *   - One versioned snapshot per (account, workoutId): identity, immutable Start prescription, the
 *     exercise rows with their target_sets, entered sets, rest-timer end, and sync state.
 *   - An ordered outbox per (account, workoutId): operations with a client opId (stable across
 *     retries), a per-workout seq, and the base revision the device last confirmed.
 *   - apply(): the snapshot change and its outbox entry commit in ONE store transaction, or neither does.
 *     The caller may say "saved on this device" only after apply() resolves.
 *   - sync(): single-flight per workout across tabs AND within a tab (a fenced lease per run, in the same store:
 *     run id + rising epoch, renewed before each send, checked before every write and before release), sends in seq order, stops
 *     at the first failure, and removes an entry only after the server acknowledges it. The server dedupes
 *     by opId, so a retry after a lost response is acknowledged, never applied twice.
 *   - A remote change by another device since the confirmed revision is a conflict: sync stops, keeps
 *     every local entry and reports needs_attention. Nothing overwrites newer remote data.
 *
 * Store contract (memoryStore() here; idbStore() for IndexedDB): store.tx(mode, fn) runs fn(api) where
 * api.get/put/del/list(prefix) return promises resolved inside the transaction; the transaction commits
 * after fn's promise resolves and only if nothing threw. fn must await only api calls (IndexedDB rule).
 */
(function (root) {
  'use strict';

  var SCHEMA = 1;
  var LEASE_MS = 15000;
  var OP_TYPES = ['set.put', 'set.delete', 'exercise.swap', 'exercise.remove', 'workout.finish'];
  var IMMUTABLE_FIELDS = ['prescription', 'target_sets'];

  function snapKey(account, workoutId) { return 's|' + account + '|' + workoutId; }
  function opPrefix(account, workoutId) { return 'o|' + account + '|' + workoutId + '|'; }
  function opKey(account, workoutId, seq) { return opPrefix(account, workoutId) + String(seq).padStart(10, '0'); }
  function leaseKey(account, workoutId) { return 'l|' + account + '|' + workoutId; }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  /* ── memory store: IndexedDB-like all-or-nothing transactions, with failure injection ── */
  function memoryStore() {
    var data = new Map();
    var queue = Promise.resolve();
    var failNext = null;    // 'before_commit' | 'quota'
    function tx(mode, fn) {
      var run = queue.then(function () {
        var work = new Map(data);   // copy-on-write: a thrown transaction leaves `data` untouched
        var api = {
          get: function (k) { return Promise.resolve(clone(work.get(k))); },
          put: function (k, v) {
            if (mode !== 'readwrite') return Promise.reject(new Error('read-only transaction'));
            if (failNext === 'quota') { failNext = null; return Promise.reject(Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' })); }
            work.set(k, clone(v)); return Promise.resolve();
          },
          del: function (k) { if (mode !== 'readwrite') return Promise.reject(new Error('read-only transaction')); work.delete(k); return Promise.resolve(); },
          list: function (prefix) {
            var out = []; work.forEach(function (v, k) { if (k.indexOf(prefix) === 0) out.push([k, clone(v)]); });
            out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
            return Promise.resolve(out);
          }
        };
        return Promise.resolve(fn(api)).then(function (result) {
          if (failNext === 'before_commit') { failNext = null; throw new Error('transaction aborted before commit'); }
          data = work;
          return result;
        });
      });
      queue = run.catch(function () {});
      return run;
    }
    return {
      tx: tx,
      failNext: function (kind) { failNext = kind; },
      evict: function () { data = new Map(); },          // the browser may clear site data (iOS, storage pressure)
      dump: function () { var o = {}; data.forEach(function (v, k) { o[k] = clone(v); }); return o; }
    };
  }

  /* ── IndexedDB adapter (exercised in real Chromium by benchmarks/offline-idb-browser.js) ── */
  function idbStore(indexedDB, name) {
    var opened = new Promise(function (resolve, reject) {
      var req = indexedDB.open(name || 'mm-workout-outbox', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    function wrap(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
    function tx(mode, fn) {
      return opened.then(function (db) {
        return new Promise(function (resolve, reject) {
          var t = db.transaction('kv', mode);
          var s = t.objectStore('kv');
          var result;
          var api = {
            get: function (k) { return wrap(s.get(k)); },
            put: function (k, v) { return wrap(s.put(clone(v), k)); },
            del: function (k) { return wrap(s.delete(k)); },
            list: function (prefix) {
              var range = IDBKeyRange.bound(prefix, prefix + '\uffff');
              return Promise.all([wrap(s.getAllKeys(range)), wrap(s.getAll(range))]).then(function (kv) {
                return kv[0].map(function (k, i) { return [k, kv[1][i]]; });
              });
            }
          };
          t.oncomplete = function () { resolve(result); };
          t.onabort = function () { reject(t.error || new Error('transaction aborted')); };
          Promise.resolve().then(function () { return fn(api); }).then(function (r) { result = r; }, function (e) {
            try { t.abort(); } catch (x) { /* already finished */ }
            reject(e);
          });
        });
      });
    }
    return { tx: tx };
  }

  /* ── reducer: what an operation does to the local snapshot ── */
  // Same ownership rule as the workout page. A swap cannot rewrite the
  // movement that earned a completed set, even after local recovery.
  function invalidAttribution(sets, type, p) {
    if (type === 'exercise.swap' && Object.keys(sets).some(function (id) {
      return sets[id].rowId === p.rowId && sets[id].done;
    })) return 'cannot swap an exercise with completed sets';
    if (type === 'set.put' && Object.prototype.hasOwnProperty.call(sets, p.setId) &&
        sets[p.setId].rowId !== p.rowId) return 'set belongs to another exercise';
    return null;
  }
  function reduce(snap, op) {
    var s = clone(snap);
    var p = op.payload || {};
    IMMUTABLE_FIELDS.forEach(function (f) { if (Object.prototype.hasOwnProperty.call(p, f)) throw new Error('an operation can never change ' + f); });
    if (s.completed && op.type !== 'workout.finish') throw new Error('workout already finished on this device');
    var row = function (id) { var r = s.exercises.filter(function (e) { return e.rowId === id; })[0]; if (!r) throw new Error('unknown exercise row ' + id); return r; };
    var invalid = invalidAttribution(s.sets, op.type, p);
    if (invalid) throw new Error(invalid);
    switch (op.type) {
      case 'set.put':
        row(p.rowId);
        if (!(typeof p.setId === 'string' && p.setId)) throw new Error('set.put needs a client setId');
        s.sets[p.setId] = { rowId: p.rowId, set_number: p.set_number, reps: p.reps, weight: p.weight, done: !!p.done };
        break;
      case 'set.delete': delete s.sets[p.setId]; break;
      case 'exercise.swap': { var r = row(p.rowId); r.exercise_id = p.exercise_id; r.name = p.name; break; }  // target_sets kept
      case 'exercise.remove':
        row(p.rowId);
        s.exercises = s.exercises.filter(function (e) { return e.rowId !== p.rowId; });
        Object.keys(s.sets).forEach(function (k) { if (s.sets[k].rowId === p.rowId) delete s.sets[k]; });
        break;
      case 'workout.finish': s.completed = true; s.restEndsAt = null; s.finishedAt = p.finishedAt; break;
      default: throw new Error('unknown operation ' + op.type);
    }
    return s;
  }

  /* ── the outbox for one signed-in account on one device ── */
  function createOutbox(o) {
    var store = o.store, account = o.account, deviceId = o.deviceId, remote = o.remote;
    var now = o.clock || function () { return Date.now(); };
    var newId = o.newId;
    if (!account || !deviceId || typeof newId !== 'function') throw new Error('account, deviceId and newId are required');

    function readSnap(api, workoutId) {
      return api.get(snapKey(account, workoutId)).then(function (s) {
        if (!s) return null;
        if (s.account !== account) throw new Error('snapshot belongs to another account');
        if (s.schema > SCHEMA) { var e = new Error('snapshot written by a newer app version'); e.code = 'newer_schema'; throw e; }
        return s;
      });
    }

    // Called once, online, after the server Start succeeded (server ids, server prescription).
    function begin(w) {
      return store.tx('readwrite', function (api) {
        return readSnap(api, w.workoutId).then(function (existing) {
          if (existing) return existing;      // a reload of the same Start never resets local work
          var snap = { schema: SCHEMA, account: account, workoutId: w.workoutId, startedAt: w.startedAt,
            prescription: clone(w.prescription || null),
            exercises: w.exercises.map(function (e, i) { return { rowId: e.rowId, exercise_id: e.exercise_id, name: e.name, target_sets: e.target_sets, order: i }; }),
            sets: {}, restEndsAt: null, completed: false, seq: 0, confirmedRevision: w.revision || 0, attention: null };
          return api.put(snapKey(account, w.workoutId), snap).then(function () { return snap; });
        });
      });
    }

    // One local change: snapshot + outbox entry, atomically.
    function apply(workoutId, type, payload) {
      if (OP_TYPES.indexOf(type) === -1) return Promise.reject(new Error('unknown operation ' + type));
      return store.tx('readwrite', function (api) {
        return readSnap(api, workoutId).then(function (snap) {
          if (!snap) throw new Error('no local workout ' + workoutId);
          var seq = snap.seq + 1;
          var op = { opId: newId(), account: account, deviceId: deviceId, workoutId: workoutId, seq: seq, type: type,
            payload: clone(payload), createdAt: now(), attempts: 0 };
          var next = reduce(snap, op);
          next.seq = seq;
          return api.put(snapKey(account, workoutId), next)
            .then(function () { return api.put(opKey(account, workoutId, seq), op); })
            .then(function () { return { saved: 'device', opId: op.opId, seq: seq }; });
        });
      });
    }

    function setRest(workoutId, seconds) {
      return store.tx('readwrite', function (api) {
        return readSnap(api, workoutId).then(function (snap) {
          if (!snap) throw new Error('no local workout ' + workoutId);
          if (snap.completed) throw new Error('workout already finished on this device');
          snap.restEndsAt = seconds ? now() + seconds * 1000 : null;
          return api.put(snapKey(account, workoutId), snap).then(function () { return snap.restEndsAt; });
        });
      });
    }
    // Remaining rest after a reload. Wall clock only (no monotonic clock survives a reload); a clock moved
    // back can lengthen it, so it is capped at the originally set duration's upper bound (15 min, rest-timer.js).
    function restRemaining(snap) {
      if (!snap || snap.completed || !snap.restEndsAt) return 0;
      var left = Math.ceil((snap.restEndsAt - now()) / 1000);
      return Math.max(0, Math.min(left, 15 * 60));
    }

    function state(workoutId) {
      return store.tx('readonly', function (api) {
        return Promise.all([readSnap(api, workoutId), api.list(opPrefix(account, workoutId))]).then(function (r) {
          var snap = r[0], ops = r[1];
          if (!snap) return { status: 'none', pending: 0, snapshot: null };
          var status = snap.attention ? 'needs_attention' : ops.length ? 'saved_on_device' : 'synced';
          return { status: status, pending: ops.length, snapshot: snap, attention: snap.attention, restRemaining: restRemaining(snap) };
        });
      });
    }

    // Lease with fencing: one sync RUN holds a workout at a time. Every run has its own id (newId(), so two
    // sync() calls in one tab are distinct holders) and a fencing epoch one above the last epoch seen for the
    // workout. The lease record is never deleted on release (holder cleared, epoch kept), so epochs only rise.
    // Expiry exists only so a crashed tab cannot block forever; SAFETY never depends on time: every write a
    // run makes after a network round-trip first checks, in the same transaction, that it still holds the
    // lease (same run id and epoch). A run that lost it discards the late response; the server's opId dedupe
    // makes the next holder's resend harmless.
    function leaseOk(l, run) { return !!l && l.holder === run.id && l.epoch === run.epoch; }
    function takeLease(workoutId, label) {
      var run = { id: newId(), epoch: 0, label: label || deviceId };
      return store.tx('readwrite', function (api) {
        var k = leaseKey(account, workoutId);
        return api.get(k).then(function (l) {
          var t = now();
          // A lease further ahead than LEASE_MS can only come from a clock moved back: treat it as expired.
          var live = l && l.holder && l.until > t && l.until - t <= LEASE_MS;
          if (live) return null;
          run.epoch = (l && typeof l.epoch === 'number' ? l.epoch : 0) + 1;
          return api.put(k, { holder: run.id, epoch: run.epoch, label: run.label, until: t + LEASE_MS }).then(function () { return run; });
        });
      });
    }
    function holds(api, workoutId, run) { return api.get(leaseKey(account, workoutId)).then(function (l) { return leaseOk(l, run); }); }
    // Renewed before every send, so a healthy run never looks expired to another tab.
    function renewLease(workoutId, run) {
      return store.tx('readwrite', function (api) {
        var k = leaseKey(account, workoutId);
        return api.get(k).then(function (l) {
          if (!leaseOk(l, run)) return false;
          l.until = now() + LEASE_MS;
          return api.put(k, l).then(function () { return true; });
        });
      });
    }
    function dropLease(workoutId, run) {
      return store.tx('readwrite', function (api) {
        var k = leaseKey(account, workoutId);
        return api.get(k).then(function (l) {
          if (!leaseOk(l, run)) return null;            // never release another run's lease
          return api.put(k, { holder: null, epoch: l.epoch, until: 0 });
        });
      });
    }

    function sync(workoutId, label) {
      var report = { sent: 0, acked: 0, duplicates: 0, status: null, error: null, epoch: null };
      return takeLease(workoutId, label).then(function (run) {
        if (!run) { report.status = 'busy'; return report; }
        report.epoch = run.epoch;
        function lost() { report.status = 'lease_lost'; return report; }
        function next() {
          return renewLease(workoutId, run).then(function (ok) {
            if (!ok) return lost();
            return store.tx('readonly', function (api) {
              return Promise.all([readSnap(api, workoutId), api.list(opPrefix(account, workoutId))]);
            }).then(function (r) { return send(r[0], r[1]); });
          });
        }
        function send(snap, ops) {
          if (!snap) { report.status = 'none'; return report; }
          if (snap.attention) { report.status = 'needs_attention'; return report; }
          if (!ops.length) { report.status = 'synced'; return report; }
          var op = ops[0][1];
          var key = opKey(account, workoutId, op.seq);
          var sent = clone(op);
          sent.baseRevision = snap.confirmedRevision;
          report.sent++;
          // Every write after the round-trip: still our lease, and the entry still there with the same opId.
          function fenced(api) {
            return Promise.all([holds(api, workoutId, run), api.get(key), readSnap(api, workoutId)]).then(function (r) {
              return { ok: r[0] && !!r[1] && r[1].opId === op.opId && !!r[2], lease: r[0], snap: r[2] };
            });
          }
          return Promise.resolve().then(function () { return remote.applyOp(sent); }).then(function (res) {
            res = res || {};
            if (res.status === 'conflict') {
              var stale = false;
              return store.tx('readwrite', function (api) {
                return fenced(api).then(function (f) {
                  if (!f.ok) { stale = true; return null; }   // a late conflict for a run that lost the lease is ignored
                  f.snap.attention = { reason: res.reason || 'remote_changed', opId: op.opId, remoteRevision: res.revision };
                  return api.put(snapKey(account, workoutId), f.snap);
                });
              }).then(function () { if (stale) return lost(); report.status = 'needs_attention'; return report; });
            }
            if (res.status !== 'applied' && res.status !== 'duplicate') throw new Error('unexpected response ' + res.status);
            // Strict ack matching: the acknowledgement must name this opId and carry a revision.
            if (res.opId !== op.opId || typeof res.revision !== 'number' || !isFinite(res.revision)) {
              report.status = 'retry'; report.error = 'acknowledgement does not match the operation sent'; return report;
            }
            var stale2 = false;
            // Acknowledged: drop the entry and record the confirmed revision (never lower), together.
            return store.tx('readwrite', function (api) {
              return fenced(api).then(function (f) {
                if (!f.ok) { stale2 = true; return null; }
                f.snap.confirmedRevision = Math.max(f.snap.confirmedRevision, res.revision);
                return api.put(snapKey(account, workoutId), f.snap).then(function () { return api.del(key); });
              });
            }).then(function () {
              if (stale2) return lost();
              if (res.status === 'duplicate') report.duplicates++;
              report.acked++;
              return next();
            });
          }, function (err) {
            // Network failure or lost response: keep the entry (same opId next time) and stop here.
            var msg = String(err && err.message || err);
            return store.tx('readwrite', function (api) {
              return fenced(api).then(function (f) {
                if (!f.ok) return null;
                return api.get(key).then(function (cur) { cur.attempts++; cur.lastError = msg; return api.put(key, cur); });
              });
            }).then(function () { report.status = 'retry'; report.error = msg; return report; });
          });
        }
        return next().then(function (r) { return dropLease(workoutId, run).then(function () { return r; }); },
          function (e) { return dropLease(workoutId, run).then(function () { throw e; }); });
      });
    }

    // Remove a finished, fully synced workout from this device.
    function cleanup(workoutId) {
      return store.tx('readwrite', function (api) {
        return Promise.all([readSnap(api, workoutId), api.list(opPrefix(account, workoutId))]).then(function (r) {
          if (!r[0]) return 'none';
          if (r[1].length || !r[0].completed || r[0].attention) return 'kept';
          return api.del(snapKey(account, workoutId)).then(function () { return api.del(leaseKey(account, workoutId)); }).then(function () { return 'removed'; });
        });
      });
    }

    // Sign-out / account switch: never silently drops unsent work.
    function signOut(opts) {
      var discard = !!(opts && opts.discardUnsent);
      return store.tx('readwrite', function (api) {
        var mine = '|' + account + '|';
        return Promise.all([api.list('s' + mine), api.list('o' + mine), api.list('l' + mine)]).then(function (r) {
          if (r[1].length && !discard) return { signedOut: false, pending: r[1].length };
          var all = r[0].concat(r[1], r[2]);
          return all.reduce(function (p, kv) { return p.then(function () { return api.del(kv[0]); }); }, Promise.resolve())
            .then(function () { return { signedOut: true, removed: all.length, discarded: r[1].length }; });
        });
      });
    }

    // Resolve a conflict the person chose: keep the remote (drop local entries) or retry after a reload.
    function resolveConflict(workoutId, choice, remoteRevision) {
      return store.tx('readwrite', function (api) {
        return Promise.all([readSnap(api, workoutId), api.list(opPrefix(account, workoutId))]).then(function (r) {
          var s = r[0];
          if (!s || !s.attention) return 'nothing';
          if (choice === 'keep_remote') {
            return r[1].reduce(function (p, kv) { return p.then(function () { return api.del(kv[0]); }); }, Promise.resolve())
              .then(function () { s.attention = null; s.confirmedRevision = remoteRevision; s.stale = true; return api.put(snapKey(account, workoutId), s); })
              .then(function () { return 'kept_remote'; });
          }
          if (choice === 'rebase') { s.attention = null; s.confirmedRevision = remoteRevision; return api.put(snapKey(account, workoutId), s).then(function () { return 'rebased'; }); }
          throw new Error('unknown choice');
        });
      });
    }

    return { begin: begin, apply: apply, setRest: setRest, state: state, sync: sync, cleanup: cleanup, signOut: signOut,
      resolveConflict: resolveConflict, restRemaining: restRemaining };
  }

  /* ── fake server: idempotent by opId, revisioned, completion side effects exactly once ── */
  function fakeRemote() {
    var w = {};          // workoutId -> { owner, revision, lastDevice, rows, sets, completed, effects }
    var seen = {};       // opId -> response (dedupe table, the proposed workout_ops)
    var mode = null;     // 'offline' | 'fail_before_commit' | 'lose_response'
    var calls = 0;
    function start(workoutId, owner, rows) {
      w[workoutId] = { owner: owner, revision: 1, lastDevice: null, rows: clone(rows), sets: {}, completed: false, effects: 0 };
      return w[workoutId].revision;
    }
    function applyOp(op) {
      calls++;
      if (mode === 'offline') return Promise.reject(new Error('offline'));
      if (mode === 'fail_before_commit') { mode = null; return Promise.reject(new Error('server error before commit')); }
      var ww = w[op.workoutId];
      if (!ww || ww.owner !== op.account) return Promise.resolve({ status: 'conflict', reason: 'not_owner' });  // RLS
      if (seen[op.opId]) return Promise.resolve(Object.assign({}, seen[op.opId], { status: 'duplicate' }));
      if (ww.revision !== op.baseRevision && ww.lastDevice !== op.deviceId) {
        return Promise.resolve({ status: 'conflict', reason: ww.completed ? 'finished_elsewhere' : 'remote_changed', revision: ww.revision, opId: op.opId });
      }
      if (ww.completed && op.type !== 'workout.finish') return Promise.resolve({ status: 'conflict', reason: 'finished_elsewhere', revision: ww.revision });
      var p = op.payload;
      if (invalidAttribution(ww.sets, op.type, p)) {
        return Promise.resolve({ status: 'conflict', reason: 'exercise_changed', revision: ww.revision, opId: op.opId });
      }
      var row = ww.rows.filter(function (r) { return r.rowId === p.rowId; })[0];
      if (op.type === 'set.put') ww.sets[p.setId] = { rowId: p.rowId, reps: p.reps, weight: p.weight, done: !!p.done, set_number: p.set_number };
      if (op.type === 'set.delete') delete ww.sets[p.setId];
      if (op.type === 'exercise.swap' && row) { row.exercise_id = p.exercise_id; row.name = p.name; }
      if (op.type === 'exercise.remove') {
        ww.rows = ww.rows.filter(function (r) { return r.rowId !== p.rowId; });
        Object.keys(ww.sets).forEach(function (k) { if (ww.sets[k].rowId === p.rowId) delete ww.sets[k]; });
      }
      if (op.type === 'workout.finish' && !ww.completed) { ww.completed = true; ww.effects++; }   // PR + Program advance, once
      ww.revision++; ww.lastDevice = op.deviceId;
      var res = { status: 'applied', revision: ww.revision, opId: op.opId };
      seen[op.opId] = res;
      if (mode === 'lose_response') { mode = null; return Promise.reject(new Error('response lost after commit')); }
      return Promise.resolve(res);
    }
    // Another device writes directly (e.g. edits on a laptop): bumps the revision.
    function remoteEdit(workoutId, deviceId, fn) { var ww = w[workoutId]; fn(ww); ww.revision++; ww.lastDevice = deviceId; return ww.revision; }
    return { start: start, applyOp: applyOp, remoteEdit: remoteEdit, setMode: function (m) { mode = m; },
      workout: function (id) { return clone(w[id]); }, calls: function () { return calls; } };
  }

  var api = { SCHEMA: SCHEMA, OP_TYPES: OP_TYPES, IMMUTABLE_FIELDS: IMMUTABLE_FIELDS, memoryStore: memoryStore, idbStore: idbStore,
    createOutbox: createOutbox, reduce: reduce, fakeRemote: fakeRemote, keys: { snapKey: snapKey, opKey: opKey, opPrefix: opPrefix } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WorkoutOutbox = api;
})(typeof window !== 'undefined' ? window : this);
