/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Program Guide loader  ·  security remediation PR B
 *
 * The full guide for a paid Program is no longer part of the page's HTML. A
 * page that has already decided (client-side, for display only) that the user
 * may see the Program asks /api/program-guide for it; the SERVER re-checks the
 * session and the purchase with the shared entitlement rule and returns the
 * guide only on success. The client verdict is a convenience, never the
 * authority — a non-owner who flips the page's state still gets a 403.
 *
 * One loader for the three standalone Program pages (shared, not per page).
 * Browser: <script src="program-guide.js"> exposes `ProgramGuide`.
 * Node: module.exports (fetch, token and elements are injected for tests).
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  var MESSAGES = {
    not_entitled: 'This guide is available to owners of this program and to members whose plan includes it.',
    no_session: 'Your session ended. Sign in again to see your program guide.',
    retry: 'Couldn\'t load your program guide. Check your connection and try again.',
  };

  // Map an HTTP status to a reason. Only 200 with a well-formed body is success.
  function reasonForStatus(status) {
    if (status === 401) return 'no_session';
    if (status === 403) return 'not_entitled';
    return 'retry';
  }

  function isGuideBody(body, slug) {
    return !!body && typeof body === 'object' && body.slug === slug &&
      typeof body.intro === 'string' && typeof body.main === 'string';
  }

  /**
   * Fetch the guide and place it. opts:
   *   slug, getToken() → Promise<string|null>, fetch, introEl, mainEl, onRetry()
   * Resolves { ok: true } or { ok: false, reason }. Never throws.
   */
  async function load(opts) {
    var token = null;
    try { token = await opts.getToken(); } catch (e) { token = null; }
    if (!token) return fail(opts, 'no_session');
    var res;
    try {
      res = await opts.fetch('/api/program-guide?slug=' + encodeURIComponent(opts.slug), {
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store',
      });
    } catch (e) {
      return fail(opts, 'retry');
    }
    if (!res || res.status !== 200) return fail(opts, reasonForStatus(res && res.status));
    var body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    if (!isGuideBody(body, opts.slug)) return fail(opts, 'retry');
    // Trusted: static guide content from our own server function, never user input.
    opts.introEl.innerHTML = body.intro;
    opts.mainEl.innerHTML = body.main;
    return { ok: true };
  }

  function fail(opts, reason) {
    var el = opts.mainEl;
    if (el) {
      el.textContent = '';
      var doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
      if (doc) {
        var p = doc.createElement('p');
        p.className = 'guide-error';
        p.textContent = MESSAGES[reason] || MESSAGES.retry;
        el.appendChild(p);
        if (reason === 'retry' && typeof opts.onRetry === 'function') {
          var b = doc.createElement('button');
          b.type = 'button';
          b.className = 'btn-primary sched-retry';
          b.textContent = 'Try again';
          b.addEventListener('click', opts.onRetry);
          el.appendChild(b);
        }
        if (reason === 'no_session') {
          var a = doc.createElement('a');
          a.href = 'auth.html';
          a.className = 'btn-primary';
          a.textContent = 'Sign in';
          el.appendChild(a);
        }
      }
    }
    return { ok: false, reason: reason };
  }

  var ProgramGuide = { load: load, reasonForStatus: reasonForStatus, isGuideBody: isGuideBody, MESSAGES: MESSAGES };
  root.ProgramGuide = ProgramGuide;
  if (typeof module !== 'undefined' && module.exports) module.exports = ProgramGuide;
})(typeof window !== 'undefined' ? window : globalThis);
