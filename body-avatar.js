/* ──────────────────────────────────────────────────────────────────────────
 * Body avatar: the figure on the Progress page and its callouts.
 *
 *   var a = BodyAvatar.mount(el, { onSelect: function (key) {} });
 *   a.set({ mode, view, selected, side, values: { key: { big, small, side, spoken } } });
 *     side     left, right, single, or null where sides are not in use
 *
 * One drawing (BodyMap.figureSVG) serves both modes. A highlight is a red copy
 * of the category's own muscle paths laid over the silver, so the segments and
 * shading stay and neighbours keep their colour. Which paths, and which slice
 * of them, comes from body-regions.js.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var R = global.BodyRegions, Map = global.BodyMap;
  var S = { width: 358, height: 432, cx: 179, top: 4, scale: 0.585 };
  // Callout lane, measured from the centre line: turn, bend, end.
  var LANE = { turn: 78, bend: 88, end: 95 }, GAP = 60, TALL = 78;
  var NS = 'http://www.w3.org/2000/svg';

  function r1(n) { return Math.round(n * 10) / 10; }
  function px(p) { return { x: S.cx + p[0] * S.scale, y: S.top + p[1] * S.scale }; }

  // Which of the person's own sides a half is. Facing us, their left is on our right.
  function sideOf(view, mirrored) { return (view === 'front') === !mirrored ? 'left' : 'right'; }

  // A callout too wide for its lane takes two lines.
  function isLong(c, view) { return R.labelIn(c, view).length > 14; }

  function layoutFor(mode, view) {
    var out = {};
    [-1, 1].forEach(function (side) {
      var items = R.labelled(mode, view).filter(function (c) { return c.side[view] === side; })
        .map(function (c) { return { key: c.key, y: px(c.at[view]).y, h: isLong(c, view) ? TALL : GAP }; });
      var y = R.layout(items, GAP, 34, S.height - 32);
      Object.keys(y).forEach(function (k) { out[k] = { side: side, y: y[k] }; });
    });
    return out;
  }

  function tapeSVG(cat, view) {
    var t = cat.tape;
    if (!t) return '';
    var rx = t[2], ry = Math.max(3.2, rx * 0.15);
    // The near half of the loop only: the rest is behind the body. Lifted by
    // half its sag, so the visible line is centred on the measured height.
    var d = 'M' + (-rx) + ' 0A' + rx + ' ' + ry + ' 0 0 0 ' + rx + ' 0';
    function line(part, dy) { return '<path class="bp-tape-' + part + '" d="' + d + '"' + (dy ? ' transform="translate(0 ' + dy + ')"' : '') + '/>'; }
    function loop(mirrored) {
      return '<g data-side="' + (cat.sides ? sideOf(view, mirrored) : '') + '"' + (mirrored ? ' transform="scale(-1 1)"' : '') + '>' +
        '<g transform="translate(' + t[0] + ' ' + r1(t[1] - ry / 2) + ') rotate(' + t[3] + ')">' +
        line('edge') + line('body') + line('tick', -1.7) + line('mark', -1.1) + '</g></g>';
    }
    return loop(false) + (cat.sides ? loop(true) : '');
  }

  function mount(el, opts) {
    el.classList.add('bp-stage');
    el.innerHTML = '<svg class="bm-svg" viewBox="0 0 ' + S.width + ' ' + S.height + '" aria-hidden="true" focusable="false">' +
      Map.DEFS + '<ellipse class="bp-floor" cx="' + S.cx + '" cy="' + r1(S.top + 711 * S.scale) + '" rx="66" ry="5"/>' +
      '<g class="bp-body" transform="translate(' + S.cx + ' ' + S.top + ') scale(' + S.scale + ')">' +
      ['front', 'back'].map(function (v) { return Map.figureSVG(v); }).join('') + '</g>' +
      '<g class="bp-sides-mark">' + [-1, 1].map(function (d) { return '<text x="' + (S.cx + d * 60) + '" y="' + (S.height - 8) + '"></text>'; }).join('') + '</g>' +
      '<g class="bp-lines"></g></svg><div class="bp-labels"></div>';
    var svg = el.querySelector('svg'), defs = svg.querySelector('defs');
    // The tape darkens where it turns behind the body.
    defs.insertAdjacentHTML('beforeend', '<linearGradient id="bpTape"><stop class="bp-tape-far" offset="0"/><stop class="bp-tape-near" offset=".22"/><stop class="bp-tape-near" offset=".78"/><stop class="bp-tape-far" offset="1"/></linearGradient>');
    var labels = el.querySelector('.bp-labels'), lines = el.querySelector('.bp-lines'), marks = el.querySelectorAll('.bp-sides-mark text');
    var views = { front: svg.querySelector('[data-view="front"]'), back: svg.querySelector('[data-view="back"]') };
    var built = {}, state = {}, laid = '';

    /* Red copies, made once per category, view and mode. */
    function overlay(mode, key, view) {
      var id = mode + '-' + key + '-' + view;
      if (built[id]) return built[id];
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'bp-hl');
      var halves = views[view].children;
      [0, 1].forEach(function (h) {
        var half = document.createElementNS(NS, 'g');
        half.setAttribute('data-side', sideOf(view, h === 1));
        if (h === 1) half.setAttribute('transform', 'scale(-1 1)');
        R.musclesOf(mode, key, view).forEach(function (m) {
          var src = halves[h].querySelector('[data-muscle="' + m.name + '"]');
          if (!src) return;
          var p = document.createElementNS(NS, 'path');
          p.setAttribute('d', src.getAttribute('d'));
          p.setAttribute('data-lit', m.name);
          if (m.clip) {
            var cid = 'bpc-' + m.clip.join('-');
            if (!defs.querySelector('#' + cid)) {
              defs.insertAdjacentHTML('beforeend', '<clipPath id="' + cid + '"><rect x="-140" y="' + m.clip[0] + '" width="280" height="' + (m.clip[1] - m.clip[0]) + '"/></clipPath>');
            }
            p.setAttribute('clip-path', 'url(#' + cid + ')');
          }
          half.appendChild(p);
        });
        g.appendChild(half);
      });
      if (mode === 'measurements') {
        var tape = document.createElementNS(NS, 'g');
        tape.setAttribute('class', 'bp-tape');
        tape.innerHTML = tapeSVG(R.get(mode, key), view);
        g.appendChild(tape);
      }
      views[view].appendChild(g);
      void g.getBoundingClientRect();          // so the first highlight fades in too
      return (built[id] = g);
    }

    function drawLines() {
      var at = layoutFor(state.mode, state.view), cats = R.labelled(state.mode, state.view);
      lines.innerHTML = cats.slice().sort(function (a, b) { return (a.key === state.selected) - (b.key === state.selected); }).map(function (c) {
        var a = px(c.at[state.view]), p = at[c.key], on = c.key === state.selected, x = function (d) { return S.cx + p.side * d; };
        return '<g class="bp-line' + (on ? ' is-on' : '') + '" data-key="' + c.key + '"><polyline points="' +
          [[a.x, a.y], [x(LANE.turn), a.y], [x(LANE.bend), p.y], [x(LANE.end), p.y]].map(function (q) { return r1(q[0]) + ',' + r1(q[1]); }).join(' ') +
          '"/><circle cx="' + r1(a.x) + '" cy="' + r1(a.y) + '" r="' + (on ? 3.6 : 2.6) + '"/></g>';
      }).join('');
      return at;
    }

    // Each connector runs on to the edge of its own label.
    function reachLabels() {
      var scale = S.width / (el.clientWidth || S.width);
      Array.prototype.forEach.call(lines.children, function (g) {
        var b = labels.querySelector('[data-key="' + g.getAttribute('data-key') + '"]'), left = b.classList.contains('is-left');
        // A plain label has no visible edge: its line stops 4px short of the text.
        var pad = b.getAttribute('aria-pressed') === 'true' ? 0 : parseFloat(getComputedStyle(b).paddingLeft) - 4;
        var edge = S.cx - (b.offsetWidth - pad) * scale;                          // how far out from the middle the line may go
        var line = g.firstChild, pts = line.getAttribute('points').split(' ');
        [LANE.turn, LANE.bend, edge].forEach(function (d, i) {                    // a wide label pulls the bend in with it
          pts[i + 1] = r1(S.cx + (left ? -1 : 1) * Math.min(d, i ? edge : edge - 5)) + ',' + pts[i + 1].split(',')[1];
        });
        line.setAttribute('points', pts.join(' '));
      });
    }

    function drawLabels(at) {
      var id = state.mode + state.view;
      if (laid !== id) {
        laid = id;
        labels.innerHTML = R.labelled(state.mode, state.view).map(function (c) {
          return '<button type="button" class="bp-label ' + (at[c.key].side < 0 ? 'is-left' : 'is-right') + (isLong(c, state.view) ? ' is-long' : '') + '" data-key="' + c.key +
            '" style="top:' + r1(at[c.key].y / S.height * 100) + '%"><span></span><b></b></button>';
        }).join('');
      }
      R.labelled(state.mode, state.view).forEach(function (c) {
        var b = labels.querySelector('[data-key="' + c.key + '"]'), v = (state.values || {})[c.key] || {};
        b.setAttribute('aria-pressed', String(c.key === state.selected));
        b.setAttribute('aria-label', R.labelIn(c, state.view) + ', ' + (v.spoken || 'no data'));
        b.firstChild.textContent = isLong(c, state.view) ? R.labelIn(c, state.view).replace(' ', '\n') : c.label;
        b.lastChild.innerHTML = '';
        b.lastChild.append(v.big || '—');
        if (v.small) { var i = document.createElement('i'); i.textContent = ' ' + v.small; b.lastChild.append(i); }
        if (v.side) { var m = document.createElement('em'); m.textContent = v.side; b.lastChild.append(m); }
        b.classList.toggle('is-empty', !v.big);
      });
    }

    /* A tap on a muscle selects its category. A tap in the thin gaps between
     * muscles, or just off the outline, takes the nearest one within a finger's
     * reach. A tap on a muscle with no category (a knee) does nothing. */
    function pick(x, y) {
      function look(px_, py_) {
        var t = document.elementFromPoint(px_, py_);
        var m = t && t.closest && t.closest('.bp-body [data-muscle]');
        if (!m) return undefined;
        var p = new DOMPoint(px_, py_).matrixTransform(views[state.view].getScreenCTM().inverse());
        return R.categoryAt(state.mode, state.view, m.getAttribute('data-muscle'), p.y);
      }
      var hit = look(x, y);
      for (var r = 4; hit === undefined && r <= 12; r += 4) {
        for (var a = 0; a < 8 && !hit; a++) hit = look(x + r * Math.cos(a * Math.PI / 4), y + r * Math.sin(a * Math.PI / 4)) || undefined;
      }
      return hit || null;
    }

    el.addEventListener('click', function (e) {
      var b = e.target.closest('.bp-label');
      var key = b ? b.getAttribute('data-key') : e.target.closest('svg') ? pick(e.clientX, e.clientY) : null;
      if (key) opts.onSelect(key);
    });

    if (window.ResizeObserver) new ResizeObserver(function () { if (state.mode) reachLabels(); }).observe(el);
    if (document.fonts) document.fonts.ready.then(function () { if (state.mode) reachLabels(); });

    return {
      set: function (next) {
        state = next;
        el.setAttribute('data-view', state.view);
        el.setAttribute('data-mode', state.mode);
        var cat = state.selected && R.get(state.mode, state.selected);
        var on = cat ? overlay(state.mode, state.selected, state.view) : null;
        Object.keys(built).forEach(function (k) { built[k].classList.toggle('is-on', built[k] === on); });
        if (on) {
          Array.prototype.forEach.call(on.querySelectorAll('[data-side]'), function (g) {
            var s = g.getAttribute('data-side');
            g.classList.toggle('is-off', !!(cat.sides && s && state.side && state.side !== 'single' && s !== state.side));
          });
        }
        drawLabels(drawLines());
        reachLabels();
        // Left and right are the person's own, so say which is which while it matters.
        Array.prototype.forEach.call(marks, function (t, i) {
          var side = sideOf(state.view, i === 0);
          t.textContent = cat && cat.sides && state.side ? side[0].toUpperCase() : '';
          t.setAttribute('class', state.side === 'single' || state.side === side ? 'is-on' : '');
        });
      },
    };
  }

  global.BodyAvatar = { mount: mount, STAGE: S, layoutFor: layoutFor, sideOf: sideOf };
})(window);
