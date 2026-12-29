/* Body map prototype: state, panels and controls. Demonstration data only. */
(function () {
  'use strict';
  var R = BodyRegions, M = BodyMeasurements, T = BodyTraining, C = BodyChart;
  var $ = function (id) { return document.getElementById(id); };
  var now = new Date();
  var today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  var RANGES = [[30, '30D', '30 days'], [90, '90D', '90 days'], [365, '1Y', '12 months'], [0, 'All', 'all time']];
  var STORE = 'mm-proto-bodymap-mode';

  function remembered() { try { return localStorage.getItem(STORE) === 'training' ? 'training' : 'measurements'; } catch (e) { return 'measurements'; } }
  function remember(mode) { try { localStorage.setItem(STORE, mode); } catch (e) { /* private window: just not remembered */ } }

  var s = {
    mode: remembered(), view: 'front', demo: 'full', range: { measurements: 90, training: 90 },
    selected: { measurements: 'waist', training: null }, side: {}, metric: 'sets', lift: {}, open: {},
  };
  var data = BodyDemo.set('full', today);

  /* ── small helpers ─────────────────────────────────────────────────── */
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var ICON = {
    down: 'm6 9 6 6 6-6', next: 'm9 18 6-6-6-6',
    edit: 'M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6L7 20.7a2 2 0 0 0 .8-.5ZM15 5l4 4',
    trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6',
  };
  function icon(n, size) {
    return '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON[n] + '"/></svg>';
  }
  function inches(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function num(v) { return Math.round(v).toLocaleString('en-US'); }
  function plural(n, w) { return num(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function on(date) { return C.dateText(M.dayNumber(date), date.slice(0, 4) !== today.slice(0, 4)); }
  function ago(date) {
    var d = M.dayNumber(today) - M.dayNumber(date);
    return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d + ' days ago';
  }
  function change(c) {
    if (!c) return '<dd>—<small>Needs a second entry</small></dd>';
    var text = c.change === 0 ? 'No change' : (c.change > 0 ? '+' : '−') + inches(Math.abs(c.change)) + ' in';
    return '<dd>' + text + '<small>from ' + on(c.date) + '</small></dd>';
  }
  function key() { return s.selected[s.mode]; }
  function cat() { return key() && R.get(s.mode, key()); }
  function days() { return s.range[s.mode]; }
  function rangeWords() { return RANGES.filter(function (r) { return r[0] === days(); })[0][2]; }
  function sideOf(c) {
    if (!c.sides) return 'single';
    return s.side[c.key] || M.defaultSide(data.logs, c);
  }
  function segment(id, label, items, value) {
    var i = items.map(function (x) { return x[0]; }).indexOf(value);
    return '<div class="mm-segment" id="' + id + '" role="group" aria-label="' + label + '" style="--mm-seg-n:' + items.length + ';--mm-seg-i:' + i + '">' +
      items.map(function (x) {
        return '<button type="button" data-value="' + x[0] + '" aria-pressed="' + (x[0] === value) + '"' + (x[2] ? ' aria-label="' + x[2] + '"' : '') + '>' + x[1] + '</button>';
      }).join('') + '</div>';
  }
  function mark(el, value) {
    Array.prototype.forEach.call(el.children, function (b, i) {
      var hit = b.dataset.value === value;
      b.setAttribute('aria-pressed', String(hit));
      if (hit) el.style.setProperty('--mm-seg-i', i);
    });
  }
  function more(id, title, body) {
    return '<details data-id="' + id + '"' + (s.open[id] ? ' open' : '') + '><summary>' + title + icon('down') + '</summary>' + body + '</details>';
  }
  function head(action) {
    return '<div class="bp-head"><label class="bp-title"><span>' + (cat() ? esc(cat().label) : 'All regions') + '</span>' + icon('down', 22) +
      '<select id="region" aria-label="Choose a region"><option value="">All regions</option>' +
      R.list(s.mode).map(function (c) { return '<option value="' + c.key + '"' + (c.key === key() ? ' selected' : '') + '>' + c.label + '</option>'; }).join('') +
      '</select></label>' + action + '</div>';
  }

  /* ── numbers on the avatar ─────────────────────────────────────────── */
  function values() {
    var out = {};
    R.list(s.mode).forEach(function (c) {
      if (s.mode === 'training') {
        var a = T.analyze(data.workouts, data.catalog, c.key, days(), today);
        out[c.key] = { big: String(a.direct), small: a.direct === 1 ? 'set' : 'sets', spoken: plural(a.direct, 'direct set') + (days() ? ' in the last ' : ', ') + rangeWords() };
        return;
      }
      var side = sideOf(c), sum = M.summary(M.series(data.logs, M.columnFor(c, side)));
      out[c.key] = sum.count ? {
        big: inches(sum.current), small: 'in' + (side === 'single' ? '' : ' ' + side[0].toUpperCase()),
        spoken: inches(sum.current) + ' inches' + (side === 'single' ? '' : ', ' + side + ' side'),
      } : { spoken: 'not measured yet' };
    });
    return out;
  }

  /* ── panels ────────────────────────────────────────────────────────── */
  function overview() {
    var v = values();
    var none = s.mode === 'training' ? !data.workouts.length : !data.logs.length;
    return head('') + '<p class="bp-muted">' + (none
      ? (s.mode === 'training' ? 'Finish a workout and the sets for each muscle group show here.' : 'Log your first measurement and it shows here.')
      : 'Tap the figure or choose a region.') + '</p><ul class="bp-rows" style="margin-top:8px">' +
      R.list(s.mode).map(function (c) {
        return '<li><button type="button" class="bp-row" data-go="' + c.key + '"><span>' + c.label + '</span><span class="num bp-muted">' +
          (v[c.key].big ? esc(v[c.key].big + ' ' + v[c.key].small) : '—') + '</span>' + icon('next') + '</button></li>';
      }).join('') + '</ul>';
  }

  function measurePanel() {
    var c = cat(), side = sideOf(c), col = M.columnFor(c, side), all = M.series(data.logs, col), sum = M.summary(all);
    var one = c.one || c.label.toLowerCase();
    var h = head('<button type="button" class="mm-pill" id="log">Log</button>');
    if (c.sides) {
      h += '<div class="bp-sides">' + segment('side', 'Which side', [['single', 'No side'], ['left', 'Left'], ['right', 'Right']], side) + '</div>';
    }
    if (!sum.count) {
      h += '<div class="bp-empty"><strong>' + (side === 'single' ? 'Not measured yet' : 'No ' + side + ' entries yet') + '</strong>' +
        (c.sides && side !== 'single' && M.series(data.logs, c.column).length
          ? 'Your earlier entries have no side on record, so they stay under No side.'
          : 'One entry is enough to start.') + '</div>';
    } else {
      h += '<div class="bp-now"><b>' + inches(sum.current) + ' <small>in</small></b><span class="bp-muted">' + ago(sum.date) + ', ' + on(sum.date) + '</span></div>' +
        '<dl class="bp-facts"><div><dt>Since last entry</dt>' + change(sum.sincePrevious) + '</div><div><dt>Since you started</dt>' + change(sum.sinceStart) + '</div></dl>' +
        '<div class="bp-graph"><div class="bp-tools">' + segment('range', 'Time range', RANGES, days()) + '</div><div id="chart"></div></div>';
    }
    h += '<div class="bp-more">' + more('how', 'How to measure', '<p>' + esc(c.how) + '</p>');
    if (sum.count) {
      h += more('history', 'History (' + sum.count + ')', '<ul class="bp-rows">' + all.slice().reverse().map(function (p) {
        return '<li><span class="num"><strong>' + inches(p.value) + ' in</strong><small>' + C.dateText(p.day, true) + '</small></span><span class="acts">' +
          '<button type="button" class="bp-ico" data-edit="' + p.id + '" aria-label="Edit ' + one + ' entry from ' + on(p.date) + '">' + icon('edit') + '</button>' +
          '<button type="button" class="bp-ico" data-del="' + p.id + '" aria-label="Delete ' + one + ' entry from ' + on(p.date) + '">' + icon('trash') + '</button></span></li>';
      }).join('') + '</ul>');
    }
    return {
      html: h + '</div>',
      chart: sum.count && function (el) {
        var pts = M.within(all, days(), today);
        if (!pts.length) return quiet(el, 'No entries in the last ' + rangeWords() + '.');
        C.draw(el, { points: pts, minSpan: 2, label: c.label + ' in inches', format: function (v) { return inches(v) + ' in'; }, tick: function (v) { return String(+v.toFixed(1)); } });
        if (pts.length === 1) el.insertAdjacentHTML('beforeend', '<p class="bp-note">One entry in this range. A line appears with the second.</p>');
      },
    };
  }

  function quiet(el, text) {
    el.innerHTML = '<div class="bp-empty">' + esc(text) + (days() ? '<br><button type="button" class="bp-btn" data-all>Show all time</button>' : '') + '</div>';
  }

  function trainingPanel() {
    var c = cat(), a = T.analyze(data.workouts, data.catalog, c.key, days(), today), ever = days() ? T.analyze(data.workouts, data.catalog, c.key, 0, today) : a;
    var name = c.label.toLowerCase(), one = c.one || name;
    var h = head('<button type="button" class="mm-pill is-plain" id="workouts">Workouts</button>');
    var custom = a.unmapped ? '<p class="bp-note">' + plural(a.unmapped, 'exercise') + ' you added ' + (a.unmapped === 1 ? 'has' : 'have') + ' no muscle on record, so ' + (a.unmapped === 1 ? 'its' : 'their') + ' sets are not counted for any group.</p>' : '';
    if (!ever.direct) {
      h += '<div class="bp-empty"><strong>No direct ' + one + ' sets yet</strong>' + (ever.assisting
        ? plural(ever.assisting, 'set') + ' of other lifts also ' + (ever.assisting === 1 ? 'works' : 'work') + ' your ' + name + '. They are listed below and never counted as ' + one + ' sets.'
        : data.workouts.length ? 'Nothing you have logged is a direct ' + one + ' exercise.' : 'Finish a workout with a direct ' + one + ' exercise and it shows here.') + '</div>';
      return { html: h + helpers(ever, name) + custom };
    }
    h += '<dl class="bp-facts">' +
      '<div><dt>Last trained</dt><dd>' + ago(ever.lastTrained) + '<small>' + on(ever.lastTrained) + '</small></dd></div>' +
      '<div><dt>Training days</dt><dd>' + a.days + '<small>' + (a.perWeek ? 'about ' + a.perWeek + ' a week' : days() ? 'in ' + rangeWords() : 'all time') + '</small></dd></div>' +
      '<div><dt>Working sets</dt><dd>' + num(a.direct) + '<small>' + (a.assisting ? 'plus ' + num(a.assisting) + ' assisting' : 'warm-ups left out') + '</small></dd></div>' +
      '<div><dt>Volume</dt><dd>' + (a.volume ? num(a.volume) + ' lb' : '—') + '<small>' + (a.setsWithoutLoad ? plural(a.setsWithoutLoad, 'set') + ' without weight left out' : 'weight × reps') + '</small></dd></div></dl>';
    var lifts = ever.exercises, lift = lifts.filter(function (e) { return e.id === s.lift[c.key]; })[0] ||
      lifts.filter(function (e) { return T.strengthKind(data.catalog[e.id]); })[0] || lifts[0];
    s.lift[c.key] = lift.id;
    h += '<div class="bp-graph"><div class="bp-tools">' + segment('metric', 'Graph', [['sets', 'Weekly sets'], ['volume', 'Volume'], ['strength', 'Strength']], s.metric) +
      segment('range', 'Time range', RANGES, days()) + '</div>' +
      (s.metric === 'strength' ? '<div class="bp-pick"><select id="lift" aria-label="Exercise">' + lifts.map(function (e) {
        return '<option value="' + esc(e.id) + '"' + (e.id === lift.id ? ' selected' : '') + '>' + esc(e.name) + '</option>';
      }).join('') + '</select>' + icon('down') + '</div>' : '') + '<div id="chart"></div></div>';

    h += '<div class="bp-more">' + more('records', 'Best sets', '<ul class="bp-rows">' + lifts.map(function (e) {
      var r = T.record(data.workouts, data.catalog, e.id, today);
      return '<li><span>' + esc(e.name) + '<small>' + (r ? on(r.date) : 'No clear unit to rank') + '</small></span><strong class="num">' + (r ? r.text : '—') + '</strong></li>';
    }).join('') + '</ul>') +
      more('exercises', 'Exercises (' + a.exercises.length + ')', '<ul class="bp-rows">' + a.exercises.map(function (e) {
        return '<li><button type="button" class="bp-row" data-lift="' + esc(e.id) + '"><span>' + esc(e.name) + '<small>Last on ' + on(e.last) + '</small></span><span class="num">' + plural(e.sets, 'set') + '</span>' + icon('next') + '</button></li>';
      }).join('') + '</ul>') +
      more('recent', 'Recent workouts', '<ul class="bp-rows">' + a.recent.slice(0, 5).map(function (w) {
        return '<li><span>' + esc(w.name) + '<small>' + on(w.date) + '</small></span><span class="num">' + plural(w.sets, 'set') + '</span></li>';
      }).join('') + '</ul>') + '</div>' + helpers(a, name) + custom;

    return { html: h, chart: function (el) { trainingChart(el, c, lift); } };
  }

  function helpers(a, name) {
    if (!a.assisting) return '';
    return more('assist', 'Lifts that assist (' + plural(a.assisting, 'set') + ')', '<ul class="bp-rows">' + a.assistingExercises.map(function (e) {
      return '<li><span>' + esc(e.name) + '</span><span class="num">' + plural(e.sets, 'set') + '</span></li>';
    }).join('') + '</ul>');
  }

  function trainingChart(el, c, lift) {
    if (s.metric === 'strength') {
      var st = T.strength(data.workouts, data.catalog, lift.id, days(), today);
      if (!st.kind) { el.innerHTML = '<div class="bp-empty">' + esc(lift.name) + ' is logged without a clear unit, so there is no strength trend to draw.</div>'; return; }
      if (!st.points.length) return quiet(el, 'No ' + lift.name + ' sets in the last ' + rangeWords() + '.');
      C.draw(el, { points: st.points, minSpan: st.kind.unit === 'lb' ? 20 : 4, label: lift.name + ', ' + st.kind.label, format: function (v) { return num(v) + ' ' + st.kind.unit; }, tick: num });
      el.insertAdjacentHTML('beforeend', '<p class="bp-note">' + st.kind.label + ', from your best set each session.' + (st.kind.kind === 'e1rm' ? ' An estimate, not a tested max.' : '') + '</p>');
      return;
    }
    var pts = T.weekly(data.workouts, data.catalog, c.key, s.metric, days(), today), vol = s.metric === 'volume';
    if (!pts.length) return quiet(el, 'No direct ' + (c.one || c.label.toLowerCase()) + ' sets in the last ' + rangeWords() + '.');
    if (vol && !pts.some(function (p) { return p.value; })) { el.innerHTML = '<div class="bp-empty">These sets were logged without a weight, so there is no volume to add up.</div>'; return; }
    C.draw(el, { points: pts, zero: true, weekly: true, label: c.label + ', weekly ' + (vol ? 'volume in pounds' : 'working sets'),
      format: function (v) { return vol ? num(v) + ' lb' : plural(v, 'set'); },
      tick: function (v) { return vol && v >= 1000 ? +(v / 1000).toFixed(1) + 'K' : String(v); } });
  }

  /* ── render ────────────────────────────────────────────────────────── */
  var avatar = BodyAvatar.mount($('stage'), {
    onSelect: function (k) { select(k); },
    onView: function (v) { s.view = v; render(true); },
  });

  // still: the panel's subject did not change, so it does not fade again.
  function render(still) {
    var c = cat();
    mark($('mode'), s.mode); mark($('view'), s.view); mark($('demo'), s.demo);
    $('caption').textContent = s.mode === 'training' ? 'Direct sets, ' + (days() ? 'last ' : '') + rangeWords() : 'Latest entries, in inches';
    avatar.set({ mode: s.mode, view: s.view, selected: key(), side: c && c.sides ? s.side[c.key] : null, values: values() });
    var focus = document.activeElement && $('panel').contains(document.activeElement) ? focusPath(document.activeElement) : null;
    var p = !c ? { html: overview() } : s.mode === 'training' ? trainingPanel() : measurePanel();
    $('panel').classList.toggle('is-still', !!still);
    $('panel').innerHTML = p.html;
    if (p.chart) p.chart($('chart'));
    if (focus) { var f = $('panel').querySelector(focus); if (f) f.focus({ preventScroll: true }); }
  }
  // The panel is redrawn whole, so keyboard focus is put back on the same control.
  function focusPath(el) {
    if (el.id) return '#' + el.id;
    var seg = el.closest('.mm-segment');
    return seg ? '#' + seg.id + ' [data-value="' + el.dataset.value + '"]' : null;
  }

  function select(k, turnTo) {
    if (s.selected[s.mode] === (k || null) && !turnTo) return;
    s.selected[s.mode] = k || null;
    if (turnTo && k && !R.get(s.mode, k).at[s.view]) s.view = R.get(s.mode, k).home;
    render();
  }

  function pickSegment(id, fn) {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('#' + id + ' button');
      if (b && b.getAttribute('aria-pressed') !== 'true') fn(b.dataset.value);
    });
  }
  pickSegment('mode', function (m) {
    s.selected[m] = R.carry(s.mode, key(), s.selected[m]);
    s.mode = m; remember(m); render();
  });
  pickSegment('view', function (v) { s.view = v; render(true); });
  pickSegment('demo', function (d) { s.demo = d; data = BodyDemo.set(d, today); s.side = {}; s.lift = {}; render(); });
  pickSegment('range', function (r) { s.range[s.mode] = +r; render(true); });
  pickSegment('metric', function (m) { s.metric = m; render(true); });
  pickSegment('side', function (v) { s.side[key()] = v; render(true); });

  $('panel').addEventListener('change', function (e) {
    if (e.target.id === 'region') select(e.target.value, true);
    if (e.target.id === 'lift') { s.lift[key()] = e.target.value; render(true); }
  });
  $('panel').addEventListener('toggle', function (e) { if (e.target.dataset.id) s.open[e.target.dataset.id] = e.target.open; }, true);
  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.go) return select(b.dataset.go, true);
    if (b.id === 'log') return openSheet(null);
    if (b.id === 'workouts') return toast('In the app this opens your workout history.');
    if ('all' in b.dataset) { s.range[s.mode] = 0; return render(true); }
    if (b.dataset.edit) return openSheet(b.dataset.edit);
    if (b.dataset.del) return remove(b.dataset.del);
    if (b.dataset.lift) {
      s.lift[key()] = b.dataset.lift; s.metric = 'strength'; render(true);
      $('metric').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  });

  /* ── logging, on this page only ────────────────────────────────────── */
  var toastTimer;
  function toast(t) { $('toast').textContent = t; $('toast').classList.add('is-on'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').classList.remove('is-on'); }, 2600); }

  function remove(id) {
    var col = M.columnFor(cat(), sideOf(cat()));
    data.logs = data.logs.map(function (l) { return l.id === id ? Object.assign({}, l, { [col]: null }) : l; });
    render(true);
    toast('Entry removed from this page.');
  }

  function openSheet(id) {
    var c = cat(), side = sideOf(c), col = M.columnFor(c, side), row = data.logs.filter(function (l) { return l.id === id; })[0];
    var sheet = $('sheet');
    sheet.innerHTML = '<h2 id="sheetTitle">' + (row ? 'Edit ' : 'Log ') + c.label + (side === 'single' ? '' : ', ' + side) + '</h2><form novalidate>' +
      '<p class="bp-muted">' + esc(c.how) + '</p>' +
      '<label>Inches<input id="val" inputmode="decimal" autocomplete="off" value="' + (row ? inches(row[col]) : '') + '"></label>' +
      '<label>Date<input id="date" type="date" max="' + today + '" value="' + (row ? row.logged_on : today) + '"' + (row ? ' disabled' : '') + '></label>' +
      '<p class="bp-err" id="err" role="alert"></p><div class="acts"><button type="button" class="bp-btn" data-close>Cancel</button><button class="bp-btn is-main">Save on this page</button></div></form>';
    sheet.showModal();
    sheet.querySelector('[data-close]').onclick = function () { sheet.close(); };
    sheet.onclick = function (e) { if (e.target === sheet) sheet.close(); };
    sheet.querySelector('form').onsubmit = function (e) {
      e.preventDefault();
      var v = parseFloat($('val').value), date = $('date').value;
      if (!(v >= 5 && v <= 100)) { $('err').textContent = 'Enter a number between 5 and 100 inches.'; return $('val').focus(); }
      if (!date || date > today) { $('err').textContent = 'Choose today or an earlier date.'; return $('date').focus(); }
      var same = row || data.logs.filter(function (l) { return l.logged_on === date; })[0], entry = {};   // one entry per day, as in the app
      entry[col] = Math.round(v * 10) / 10;
      if (same) data.logs = data.logs.map(function (l) { return l === same ? Object.assign({}, l, entry) : l; });
      else data.logs = data.logs.concat(Object.assign({ id: 'n' + Date.now(), logged_on: date }, entry));
      sheet.close(); render(true); toast('Saved on this page only.');
    };
  }

  render();
  // For the checks in body-map-prototype.test.js and the screenshots.
  window.bodyMapPrototype = { state: s, select: select, setView: function (v) { s.view = v; render(true); } };
})();
