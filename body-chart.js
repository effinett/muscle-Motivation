/* ──────────────────────────────────────────────────────────────────────────
 * Body chart: the interactive graph on the Progress body map.
 *
 *   BodyChart.draw(el, { points: [{ day, value, partial }], format, label, zero })
 *
 * One green line, straight between real entries: nothing is smoothed or filled
 * in, and x is calendar time. Touch, drag or arrow keys choose a point and the
 * readout above the line names it. `zero` starts the scale at zero (counts and
 * totals); otherwise the scale fits the entries but never closer than
 * `minSpan`, so a quarter inch does not look like a cliff.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  function ticks(lo, hi) {
    var raw = (hi - lo) / 3 || 1, mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), n = raw / mag;
    var step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag, out = [];
    for (var v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(+v.toFixed(6));
    if (out[out.length - 1] < hi) out.push(+(out[out.length - 1] + step).toFixed(6));
    return out;
  }

  function scale(values, opts) {
    var lo = Math.min.apply(null, values), hi = Math.max.apply(null, values), span = opts.minSpan || 0;
    if (opts.zero) { lo = 0; hi = Math.max(hi, 1); }
    else if (hi - lo < span) { var mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
    var t = ticks(lo, hi);
    return { ticks: t, lo: t[0], hi: t[t.length - 1] };
  }

  function dateText(day, year) {
    return new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: year ? 'numeric' : undefined, timeZone: 'UTC' });
  }

  function draw(el, o) {
    var pts = o.points, H = 176, padT = 10, padB = 24, last = pts.length - 1;
    // Opens on the last finished week: the current one is not over yet.
    var start = last > 0 && pts[last].partial ? last - 1 : last, chosen = start;
    el.innerHTML = '<div class="bp-read" aria-hidden="true"><b></b><span></span></div>' +
      '<div class="bp-plot" tabindex="0" role="slider" aria-orientation="horizontal" aria-valuemin="1"></div>';
    var plot = el.querySelector('.bp-plot'), read = el.querySelector('.bp-read');
    plot.setAttribute('aria-label', o.label + '. Use the arrow keys to move between entries.');
    plot.setAttribute('aria-valuemax', pts.length);
    var sc = scale(pts.map(function (p) { return p.value; }), o), X, Y, W;

    function paint() {
      W = plot.clientWidth || 320;
      var gutter = 10 + 7 * Math.max.apply(null, sc.ticks.map(function (t) { return o.tick(t).length; }));
      var L = 8, right = W - gutter, d0 = pts[0].day, d1 = pts[last].day;
      X = function (d) { return last === 0 ? (L + right) / 2 : L + (d - d0) / (d1 - d0) * (right - L - 6); };
      Y = function (v) { return padT + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - padT - padB); };
      var path = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.day).toFixed(1) + ' ' + Y(p.value).toFixed(1); }).join('');
      var open = last > 0 && pts[last].partial;                 // the week still going is dashed
      var solid = open ? path.slice(0, path.lastIndexOf('L')) : path;
      var base = H - padB;
      plot.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true" focusable="false">' +
        '<defs><linearGradient id="bpArea" x1="0" y1="0" x2="0" y2="1"><stop class="bp-area" offset="0" stop-opacity=".2"/><stop class="bp-area" offset="1" stop-opacity="0"/></linearGradient></defs>' +
        sc.ticks.map(function (t) {
          return '<line class="bp-grid" x1="' + L + '" x2="' + right + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '"/>' +
            '<text class="bp-tick" x="' + W + '" y="' + (Y(t) + 4).toFixed(1) + '" text-anchor="end">' + o.tick(t) + '</text>';
        }).join('') +
        (last ? '<g class="bp-draw"><path d="' + path + 'L' + X(d1).toFixed(1) + ' ' + base + 'L' + X(d0).toFixed(1) + ' ' + base + 'Z" fill="url(#bpArea)"/>' +
          '<path class="bp-curve" d="' + solid + '"/>' +
          (open ? '<path class="bp-curve is-open" d="M' + [last - 1, last].map(function (i) { return X(pts[i].day).toFixed(1) + ' ' + Y(pts[i].value).toFixed(1); }).join('L') + '"/>' : '') + '</g>' : '') +
        (pts.length <= 26 ? pts.map(function (p) { return '<circle class="bp-pt" cx="' + X(p.day).toFixed(1) + '" cy="' + Y(p.value).toFixed(1) + '" r="2.6"/>'; }).join('') : '') +
        '<line class="bp-cross" y1="' + padT + '" y2="' + base + '"/><circle class="bp-sel" r="5.5"/>' +
        (last ? '<text class="bp-tick" x="' + L + '" y="' + (H - 5) + '">' + dateText(d0) + '</text><text class="bp-tick" x="' + (right - 6) + '" y="' + (H - 5) + '" text-anchor="end">' + dateText(d1) + '</text>'
          : '<text class="bp-tick" x="' + X(d0) + '" y="' + (H - 5) + '" text-anchor="middle">' + dateText(d0) + '</text>') + '</svg>';
      choose(chosen);
    }

    function choose(i) {
      chosen = Math.max(0, Math.min(last, i));
      var p = pts[chosen], x = X(p.day).toFixed(1), y = Y(p.value).toFixed(1), c = plot.querySelector('.bp-cross'), s = plot.querySelector('.bp-sel');
      c.setAttribute('x1', x); c.setAttribute('x2', x); s.setAttribute('cx', x); s.setAttribute('cy', y);
      var when = (o.weekly ? 'Week of ' : '') + dateText(p.day, true) + (p.partial ? ', so far' : '');
      read.firstChild.textContent = o.format(p.value);
      read.lastChild.textContent = when;
      plot.setAttribute('aria-valuenow', chosen + 1);
      plot.setAttribute('aria-valuetext', o.format(p.value) + ', ' + when);
    }

    function nearest(e) {
      var x = e.clientX - plot.getBoundingClientRect().left, best = 0;
      pts.forEach(function (p, i) { if (Math.abs(X(p.day) - x) < Math.abs(X(pts[best].day) - x)) best = i; });
      choose(best);
    }
    // touch-action: pan-y in the CSS leaves vertical scrolling to the page.
    var down = false;
    plot.onpointerdown = function (e) { down = true; nearest(e); };
    plot.onpointermove = function (e) { if (down || e.pointerType === 'mouse') nearest(e); };
    plot.onpointerup = plot.onpointercancel = function () { down = false; };
    plot.onpointerleave = function (e) { down = false; if (e.pointerType === 'mouse') choose(start); };
    plot.onkeydown = function (e) {
      var to = { ArrowLeft: chosen - 1, ArrowDown: chosen - 1, ArrowRight: chosen + 1, ArrowUp: chosen + 1, Home: 0, End: last }[e.key];
      if (to == null) return;
      e.preventDefault();
      choose(to);
    };
    paint();
    if (el._ro) el._ro.disconnect();
    if (global.ResizeObserver) {
      el._ro = new ResizeObserver(function () { if (plot.isConnected && plot.clientWidth !== W) paint(); });
      el._ro.observe(plot);
    }
  }

  var api = { draw: draw, scale: scale, ticks: ticks, dateText: dateText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.BodyChart = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
