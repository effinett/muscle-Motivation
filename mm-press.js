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
 *   • It never sticks. A phone can take a touch over (link preview, drag, edge
 *     swipe) and never report its end, so every press also has a time limit, a
 *     new press replaces an old one, and leaving or returning clears them all.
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
  var MAX_HOLD_MS = 1000;   // a press with no reported end lets go by itself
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
    var active = null;               // { el, to, anim, timer }
    var held = [];                   // every press still shrinking an element

    function drop(p) {
      var i = held.indexOf(p);
      if (i < 0) return;
      held.splice(i, 1);
      win.clearTimeout(p.timer);
      p.anim.cancel();
    }

    function release(cancelled) {
      var p = active;
      if (!p) return;
      active = null;
      // Let the press finish first, so a very fast tap is still visible.
      p.anim.finished.then(function () {
        if (held.indexOf(p) < 0) return;               // already cleared
        p.el.animate([{ scale: p.to }, { scale: 1 }], {
          duration: cancelled ? 160 : RELEASE_MS,
          easing: cancelled ? 'ease-out' : RELEASE_EASE,
        });
        drop(p);
      }, function () { /* cleared before it finished */ });
    }

    // Back to rest at once, without an animation.
    function reset() {
      active = null;
      held.slice().forEach(drop);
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
      held.filter(function (p) { return p.el === el; }).forEach(drop);
      if (to >= 1) return;
      var press = {
        el: el, to: to,
        anim: el.animate([{ scale: to }],
          { duration: PRESS_MS, easing: PRESS_EASE, fill: 'forwards' }),
        timer: win.setTimeout(function () {
          if (active === press) release(true); else drop(press);
        }, MAX_HOLD_MS),
      };
      press.anim.finished.catch(function () { /* cleared before it finished */ });
      held.push(press);
      active = press;
    }, { passive: true, capture: true });

    function on(type, cancelled) {
      doc.addEventListener(type, function () { release(cancelled); }, { passive: true, capture: true });
    }
    on('pointerup', false);
    on('touchend', false);
    // A touch that became a scroll, a drag or a long-press menu: settle quietly.
    ['pointercancel', 'touchcancel', 'dragstart', 'contextmenu'].forEach(function (t) { on(t, true); });
    win.addEventListener('blur', function () { release(true); });
    // The phone may keep this page as it is and bring it back later. It must be
    // put away at rest, and checked again on return.
    win.addEventListener('pagehide', reset);
    win.addEventListener('pageshow', reset);
    return true;
  }

  var MMPress = { pressScale: pressScale, pressTarget: pressTarget, init: init, PRESSABLE: PRESSABLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = MMPress;
  else {
    global.MMPress = MMPress;
    init(global.document, global);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
