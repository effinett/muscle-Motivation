/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Shared Press Feedback
 *
 * One tactile response for every button in the authenticated app: a slight,
 * immediate press and a soft spring back. Linked by each shell page; no page
 * wires its own buttons.
 *
 * Why a script and not only `:active`:
 *   • Pages already declare their own `transition` on many button classes, so
 *     a shared CSS transition would be overridden and the release would snap.
 *   • A quick tap ends before an `:active` style is visible. The press here
 *     always completes, so a fast tap still feels acknowledged.
 *
 * Guarantees:
 *   • It only watches. Listeners are passive, nothing is prevented or delayed,
 *     so logging, saving and timers run exactly as they did.
 *   • It never costs a tap. The shrink is limited so the point under the finger
 *     stays inside the button (see pressScale).
 *   • It animates the individual `scale` property, so an element's own
 *     `transform` is untouched.
 *   • Reduced motion: no movement. app-shell.css dims the pressed button instead.
 *
 * Browser: global `MMPress`.  Node: guarded module.exports (pure parts).
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var PRESS_MS = 90;
  var RELEASE_MS = 340;
  var PRESS_EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  var RELEASE_EASE = 'cubic-bezier(0.34, 1.5, 0.64, 1)';   // small overshoot

  var TRAVEL_PX = 8;        // how much the longest side shrinks, in total
  var MIN_SCALE = 0.93;     // floor, so a small icon button never looks squashed
  var EDGE_MARGIN_PX = 2;   // the finger stays at least this far inside

  // `.mm-card-link` is the stretched link of a card: the CARD presses with it.
  // Bottom-nav items are absent on purpose; they own their press in app-shell.css.
  var PRESSABLE = 'button, [role="button"], input[type="submit"], a[class*="btn"], ' +
    '.mm-hero-cta, .mm-pill, .mm-card-link, [data-mm-press]';

  /* Pure. box: { width, height } laid out size. point: offset from its centre.
   * Travel is constant in pixels, so a wide button and a small one feel alike. */
  function pressScale(box, point) {
    var w = +(box && box.width) || 0, h = +(box && box.height) || 0;
    if (w <= 0 || h <= 0) return 1;
    var s = Math.max(MIN_SCALE, 1 - TRAVEL_PX / Math.max(w, h));
    if (point) {
      s = Math.max(s,
        (Math.abs(+point.x || 0) + EDGE_MARGIN_PX) / (w / 2),
        (Math.abs(+point.y || 0) + EDGE_MARGIN_PX) / (h / 2));
    }
    return Math.min(1, s);
  }

  // The element that should move for a tap on `target`, or null.
  function pressTarget(target) {
    var el = target && target.closest ? target.closest(PRESSABLE) : null;
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
    if (el.closest('[data-mm-no-press]')) return null;
    if (el.classList.contains('mm-card-link')) return el.closest('.mm-card') || el;
    return el;
  }

  function init(doc, win) {
    if (!doc || !win || !win.Element || !win.Element.prototype.animate) return false;
    var reduce = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var active = null;               // { el, anim, id }

    function release(cancelled) {
      var p = active;
      if (!p) return;
      active = null;
      // Let the press finish first, so a very fast tap is still visible.
      p.anim.finished.then(function () {
        if (active && active.el === p.el) return;      // pressed again already
        p.el.animate([{ scale: p.to }, { scale: 1 }], {
          duration: cancelled ? 160 : RELEASE_MS,
          easing: cancelled ? 'ease-out' : RELEASE_EASE,
        });
        p.anim.cancel();
      }, function () { /* superseded by a newer press */ });
    }

    doc.addEventListener('pointerdown', function (e) {
      if (e.isPrimary === false || e.button > 0) return;
      if (reduce && reduce.matches) return;
      var el = pressTarget(e.target);
      if (!el) return;
      if (active) release(true);
      var r = el.getBoundingClientRect();
      var to = pressScale({ width: r.width, height: r.height },
        { x: e.clientX - (r.left + r.width / 2), y: e.clientY - (r.top + r.height / 2) });
      if (to >= 1) return;
      active = {
        el: el, to: to,
        anim: el.animate([{ scale: to }],
          { duration: PRESS_MS, easing: PRESS_EASE, fill: 'forwards' }),
      };
    }, { passive: true, capture: true });

    doc.addEventListener('pointerup', function () { release(false); },
      { passive: true, capture: true });
    // Fires when a touch turns into a scroll: settle quietly, no bounce.
    doc.addEventListener('pointercancel', function () { release(true); },
      { passive: true, capture: true });
    win.addEventListener('blur', function () { release(true); });
    // Returning through the back/forward cache must not show a held button.
    win.addEventListener('pagehide', function () { release(true); });
    return true;
  }

  var MMPress = { pressScale: pressScale, pressTarget: pressTarget, init: init, PRESSABLE: PRESSABLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = MMPress;
  else {
    global.MMPress = MMPress;
    init(global.document, global);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
