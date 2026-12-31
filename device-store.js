/* device-store.js — small records kept on this device, written all-or-nothing.
 * Extracted from workout-outbox.js (roadmap §10.19), which still uses it; set-recovery.js is the first live user.
 *
 * Contract: store.tx(mode, fn) runs fn(api), where api.get/put/del/list(prefix) return promises resolved inside the
 * transaction. It commits after fn's promise resolves and only if nothing threw. fn may await only api calls
 * (IndexedDB rule). memoryStore() follows the same rules for tests, with failure injection. */
(function (root) {
  'use strict';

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

  /* ── IndexedDB (real Chromium and WebKit: benchmarks/offline-idb-browser.js, benchmarks/set-recovery-browser.js) ──
   * Opened on first use. iOS can drop the connection while the app is in the background, so a lost one is opened
   * again once. Every failure rejects: the caller must then not claim anything was kept. */
  function idbStore(indexedDB, name) {
    var opened = null;
    function open() {
      if (opened) return opened;
      opened = new Promise(function (resolve, reject) {
        var req = indexedDB.open(name || 'mm-workout-outbox', 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
        req.onsuccess = function () {
          var db = req.result;
          db.onclose = function () { opened = null; };
          db.onversionchange = function () { opened = null; db.close(); };
          resolve(db);
        };
        req.onerror = function () { reject(req.error); };
      });
      opened.catch(function () { opened = null; });
      return opened;
    }
    function wrap(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
    function begin(mode, again) {
      return open().then(function (db) {
        try {
          // strict: on disk before "kept" is said, so a phone restart does not lose it. Older browsers ignore it.
          return mode === 'readwrite' ? db.transaction('kv', mode, { durability: 'strict' }) : db.transaction('kv', mode);
        } catch (e) {
          if (again || !e || e.name !== 'InvalidStateError') throw e;
          opened = null;
          return begin(mode, true);
        }
      });
    }
    function tx(mode, fn) {
      return begin(mode).then(function (t) {
        return new Promise(function (resolve, reject) {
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

  var api = { memoryStore: memoryStore, idbStore: idbStore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DeviceStore = api;
})(typeof window !== 'undefined' ? window : this);
