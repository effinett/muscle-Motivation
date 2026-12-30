/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Where the person was on this page
 *
 * Going back to a page can rebuild it from its address (iOS does this often). The address says which page and
 * which Train tab; this keeps the rest for that one visit: how far down they were, and what they had selected.
 *
 * Each history entry gets a key in history.state. Its record sits in sessionStorage under that key, so Back,
 * Forward and reload find it, and opening the same page again starts fresh. Nothing about training is stored.
 *
 *   PageState.returning          true when this load is Back, Forward or a reload
 *   PageState.remember(name, v)  keep a value for this visit;  PageState.recall(name) reads it back
 *   PageState.restoreScroll()    call once the content is drawn. Does nothing on a first visit, or once the
 *                                person has started scrolling themselves
 *   PageState.setAddress(url)    change the address without losing the visit
 *
 * A link with data-back that points to exactly the page the person came from goes back to that page instead of
 * opening another copy of it at the top.
 *
 * Browser: global `PageState`. Node: guarded module.exports of the pure part.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  // Do two addresses show the same screen? /workout and /workout.html are one page; the hash does not count.
  function samePage(a, b) {
    try {
      var x = new URL(a), y = new URL(b);
      var path = function (u) { return u.pathname.replace(/\.html$/, ''); };
      return x.origin === y.origin && path(x) === path(y) && x.search === y.search;
    } catch (e) { return false; }
  }

  var doc = root.document || null;
  var PREFIX = 'mm_page_';
  var key = null, record = {}, touched = false;
  var api = { samePage: samePage, returning: false, remember: remember, recall: recall, restoreScroll: restoreScroll, setAddress: setAddress };

  function store() {
    if (!key) return;
    try { root.sessionStorage.setItem(PREFIX + key, JSON.stringify(record)); } catch (e) { /* the page still works, it just opens at the top */ }
  }
  function remember(name, value) { record[name] = value; store(); }
  function recall(name) { return record[name] === undefined ? null : record[name]; }

  // An open sheet holds the page still with a negative top, so the window itself reads 0.
  function scrollY() {
    var held = doc.body && doc.body.classList.contains('mm-sheet-lock') ? -parseFloat(doc.body.style.top) : NaN;
    return Math.round(held >= 0 ? held : root.pageYOffset || 0);
  }
  function saveScroll() { remember('y', scrollY()); }
  function restoreScroll() {
    var y = recall('y');
    if (!api.returning || touched || y == null || Math.abs(scrollY() - y) < 2) return;
    try { root.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { root.scrollTo(0, y); }
  }
  function setAddress(url) { try { root.history.replaceState(root.history.state, '', url); } catch (e) { /* address unchanged */ } }

  function init() {
    var state = root.history.state;
    if (state && state.mmKey) {
      key = state.mmKey;
      api.returning = true;
      try { record = JSON.parse(root.sessionStorage.getItem(PREFIX + key)) || {}; } catch (e) { record = {}; }
    } else {
      key = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      try { root.history.replaceState(Object.assign({}, state, { mmKey: key }), ''); } catch (e) { key = null; }
    }
    ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function (type) {
      root.addEventListener(type, function () { touched = true; }, { passive: true, once: true, capture: true });
    });
    root.addEventListener('pagehide', saveScroll);
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') saveScroll(); });
    doc.addEventListener('click', function (ev) {
      var a = ev.target.closest ? ev.target.closest('a[data-back]') : null;
      if (!a || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      if (root.history.length < 2 || !samePage(a.href, doc.referrer)) return;
      ev.preventDefault();
      root.history.back();
    });
  }
  if (doc && root.history) init();

  root.PageState = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
