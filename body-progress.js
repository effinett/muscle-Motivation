/* ──────────────────────────────────────────────────────────────────────────
 * Body progress: the Progress page's body map, panel, logging and sheets.
 *
 *   var bp = BodyProgress.mount({ store, today, toast, onLogs });
 *   bp.refresh();
 *
 * Measurements mode reads the tape, Training mode counts the workout log. The
 * two share one figure and nothing else. This file holds state and markup; the
 * numbers come from body-measures.js and training-stats.js, meaning from
 * body-regions.js and muscle-groups.js, and data from the `store`
 * (body-store.js in the app, invented data in the preview).
 *
 * Page elements: #bpMode #bpView #bpUnits #bpPeriod #bpStage #bpCaption #bpTurn
 * #bpPanel #bpStatus and the #bpSheet overlay with a .modal-box inside.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var R = global.BodyRegions, M = global.BodyMeasures, T = global.TrainingStats, G = global.MuscleGroups, C = global.BodyChart;
  var RANGES = [[30, '30D', '30 days'], [90, '90D', '90 days'], [365, '1Y', '12 months'], [0, 'All', 'all time']];
  // What the figure and the facts cover in Training mode. The graph has its own range.
  var PERIODS = [['week', 'This week', 'this week so far'], [7, 'Last 7 days', 'in the last 7 days'], [30, 'Last 30 days', 'in the last 30 days'], [90, 'Last 90 days', 'in the last 90 days']];
  var $ = function (id) { return document.getElementById(id); };

  function keep(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* private window: not remembered */ } }
  function kept(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  /* ── small helpers ─────────────────────────────────────────────────── */
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var ICON = {
    down: 'm6 9 6 6 6-6', next: 'm9 18 6-6-6-6',
    edit: 'M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6L7 20.7a2 2 0 0 0 .8-.5ZM15 5l4 4',
    trash: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6',
    turn: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5',
    close: 'M18 6 6 18M6 6l12 12',
  };
  function icon(n, size) {
    return '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON[n] + '"/></svg>';
  }
  function num(v) { return Math.round(v).toLocaleString('en-US'); }
  function plural(n, w) { return num(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function lower(c) { return c.label.toLowerCase(); }
  function one(c) { return c.one || lower(c); }
  function sideName(side) { return side === 'single' ? '' : ', ' + side; }

  // A day's entry in words, for the list of everything logged.
  function describe(row, u) {
    return R.ordered('measurements').map(function (c) {
      var parts = (c.sides ? M.SIDES : ['single']).filter(function (s) { return row[M.columnFor(c, s)] != null; })
        .map(function (s) { return (s === 'single' ? '' : s + '\u00a0') + M.show(+row[M.columnFor(c, s)], u).toFixed(1); });
      return parts.length ? c.label + '\u00a0' + parts.join(', ') : '';
    }).filter(Boolean).join('\u00a0· ') + '\u00a0' + M.unit(u).key;
  }

  function mount(opts) {
    var store = opts.store, toast = opts.toast, panel = $('bpPanel'), sheet = $('bpSheet');
    var s = {
      mode: kept('mm-progress-mode') === 'training' ? 'training' : 'measurements', unit: kept('mm-length-unit') === 'cm' ? 'cm' : 'in', view: 'front',
      range: { measurements: 90, training: 90 }, period: 'week', selected: { measurements: 'waist', training: null }, side: {}, metric: 'sets', lift: {}, open: {},
    };
    // state: loading, ready or error
    var tape = { state: 'loading', rows: [], extended: true };
    var log = { state: 'idle', history: null, canClassify: false }, cache = {};

    function today() { return opts.today(); }
    function on(date) { return C.dateText(M.dayNumber(date), date.slice(0, 4) !== today().slice(0, 4)); }
    function ago(date) {
      var d = M.dayNumber(today()) - M.dayNumber(date);
      return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d + ' days ago';
    }
    function len(v) { return v.toFixed(1) + ' ' + s.unit; }
    function change(c) {
      if (!c) return '<dd>—<small>Needs a second entry</small></dd>';
      return '<dd>' + (c.change === 0 ? 'No change' : (c.change > 0 ? '+' : '−') + len(Math.abs(c.change))) + '<small>from ' + on(c.date) + '</small></dd>';
    }
    function key() { return s.selected[s.mode]; }
    function cat() { return key() && R.get(s.mode, key()); }
    function days() { return s.range[s.mode]; }
    function rangeWords() { return RANGES.filter(function (r) { return r[0] === days(); })[0][2]; }
    function period() { return PERIODS.filter(function (p) { return p[0] === s.period; })[0]; }
    function periodDates() {
      var end = M.dayNumber(today());
      return C.dateText(s.period === 'week' ? T.weekStart(end) : end - s.period + 1) + ' to today';
    }
    function title(c) { return R.labelIn(c, s.view); }
    function sideOf(c) { return !c.sides || !tape.extended ? 'single' : s.side[c.key] || M.defaultSide(tape.rows, c); }
    // Forearms, calves and sides need columns this database may not have yet.
    function canLog(c) { return tape.extended || M.BASE_COLUMNS.indexOf(c.column) >= 0; }
    function stats(group, range) {
      var day = today(), id = group + range + day;                  // the day: a page left open overnight starts a new one
      return cache[id] || (cache[id] = T.analyze(log.history, group, range, day));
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
      return '<div class="bp-head"><h2 class="bp-title' + (cat() && title(cat()).length > 14 ? ' is-long' : '') + '"><span aria-hidden="true">' + (cat() ? esc(title(cat())) : 'All regions') + icon('down', 22) + '</span>' +
        '<select id="bpRegion" aria-label="Choose a region"><option value="">All regions</option>' +
        R.ordered(s.mode).map(function (c) { return '<option value="' + c.key + '"' + (c.key === key() ? ' selected' : '') + '>' + c.label + '</option>'; }).join('') +
        '</select></h2>' + action + '</div>';
    }

    /* ── numbers on the avatar ───────────────────────────────────────── */
    function values() {
      var out = {};
      R.list(s.mode).forEach(function (c) {
        if (s.mode === 'training') {
          if (log.state !== 'ready') { out[c.key] = { spoken: log.state === 'error' ? 'not loaded' : 'loading' }; return; }
          var a = stats(c.key, s.period);
          out[c.key] = { big: String(a.direct), small: a.direct === 1 ? 'set' : 'sets', spoken: plural(a.direct, 'direct set') + ' ' + period()[2] };
          return;
        }
        if (tape.state !== 'ready') { out[c.key] = { spoken: tape.state === 'error' ? 'not loaded' : 'loading' }; return; }
        var side = sideOf(c), sum = M.summary(M.series(tape.rows, M.columnFor(c, side), s.unit));
        out[c.key] = sum.count ? {
          big: sum.current.toFixed(1), small: s.unit, side: side === 'single' ? '' : side[0].toUpperCase(),
          spoken: sum.current.toFixed(1) + ' ' + M.unit(s.unit).name + (side === 'single' ? '' : ', ' + side + ' side'),
        } : { spoken: 'not measured yet' };
      });
      return out;
    }

    /* ── panels ──────────────────────────────────────────────────────── */
    function overview() {
      var v = values(), none = s.mode === 'training' ? !log.history.sessions.length : !tape.rows.length;
      return head('') + '<p class="bp-muted">' + (none
        ? (s.mode === 'training' ? 'Finish a workout and the sets for each muscle group show here.' : 'Log your first measurement and it shows here.')
        : s.mode === 'training' ? 'Direct sets ' + period()[2] + '. Tap the figure or choose a region.' : 'Tap the figure or choose a region.') + '</p><ul class="bp-rows bp-rows--all">' +
        R.ordered(s.mode).map(function (c) {
          return '<li><button type="button" class="bp-row" data-go="' + c.key + '"><span>' + c.label + '</span><span class="num bp-muted">' +
            (v[c.key].big ? esc(v[c.key].big + ' ' + v[c.key].small + (v[c.key].side ? ', ' + sideOf(c) : '')) : '—') + '</span>' + icon('next') + '</button></li>';
        }).join('') + '</ul>' + (s.mode === 'training' ? uncounted() : '');
    }

    function waiting(part, what) {
      return part.state === 'error'
        ? '<div class="bp-empty" role="alert"><strong>Couldn’t load ' + what + '</strong>Check your connection. Nothing you logged is lost.<br><button type="button" class="bp-btn" data-retry>Try again</button></div>'
        : '<div class="bp-empty" role="status">Loading ' + what + '…</div>';
    }

    function measurePanel() {
      var c = cat(), side = sideOf(c), all = M.series(tape.rows, M.columnFor(c, side), s.unit), sum = M.summary(all);
      var h = head(canLog(c) ? '<button type="button" class="mm-pill" id="bpLog" aria-label="Log ' + lower(c) + '">Log</button>' : '');
      if (c.sides && tape.extended) {
        h += '<div class="bp-sides">' + segment('bpSide', 'Which side', [['single', 'No side'], ['left', 'Left'], ['right', 'Right']], side) + '</div>';
      }
      if (!canLog(c)) {
        h += '<div class="bp-empty"><strong>Not available yet</strong>Saving ' + lower(c) + ' needs an update that is not live. Everything else works.</div>';
      } else if (!sum.count) {
        h += '<div class="bp-empty"><strong>' + (side === 'single' ? 'Not measured yet' : 'No ' + side + ' entries yet') + '</strong>' +
          (side !== 'single' && M.series(tape.rows, c.column, s.unit).length
            ? 'Your earlier entries have no side on record, so they stay under No side.'
            : 'One entry is enough to start.') + '</div>';
      } else {
        h += '<div class="bp-now"><b>' + sum.current.toFixed(1) + ' <small>' + s.unit + '</small></b><span class="bp-muted">' + ago(sum.date) + ', ' + on(sum.date) + '</span></div>' +
          '<dl class="bp-facts"><div><dt>Since last entry</dt>' + change(sum.sincePrevious) + '</div><div><dt>Since you started</dt>' + change(sum.sinceStart) + '</div></dl>' +
          '<div class="bp-graph"><div class="bp-tools">' + segment('bpRange', 'Time range', RANGES, days()) + '</div><div id="bpChart"></div></div>';
      }
      h += '<div class="bp-more">' + more('how', 'How to measure', '<p>' + esc(c.how) + '</p><p>Use the same tape at the same time of day, before training, so entries compare fairly.</p>');
      if (sum.count) {
        h += more('history', 'History (' + sum.count + ')', '<ul class="bp-rows">' + all.slice().reverse().map(function (p) {
          var what = one(c) + sideName(side) + ' entry from ' + on(p.date);
          return '<li><span class="num"><strong>' + len(p.value) + '</strong><small>' + C.dateText(p.day, true) + '</small></span><span class="acts">' +
            '<button type="button" class="bp-ico" data-edit="' + esc(p.id) + '" aria-label="Edit ' + what + '">' + icon('edit') + '</button>' +
            '<button type="button" class="bp-ico" data-del="' + esc(p.id) + '" aria-label="Delete ' + what + '">' + icon('trash') + '</button></span></li>';
        }).join('') + '</ul>');
      }
      return {
        html: h + '</div>',
        chart: sum.count && canLog(c) && function (el) {
          var pts = M.within(all, days(), today());
          if (!pts.length) return quiet(el, 'No entries in the last ' + rangeWords() + '.');
          C.draw(el, { points: pts, minSpan: s.unit === 'cm' ? 5 : 2, label: c.label + sideName(side) + ', in ' + M.unit(s.unit).name, format: len, tick: function (v) { return String(+v.toFixed(1)); } });
          if (pts.length === 1) el.insertAdjacentHTML('beforeend', '<p class="bp-note">One entry in this range. A line appears with the second.</p>');
        },
      };
    }

    function quiet(el, text) {
      el.innerHTML = '<div class="bp-empty">' + esc(text) + (days() ? '<br><button type="button" class="bp-btn" data-all>Show all time</button>' : '') + '</div>';
    }

    function trainingPanel() {
      var c = cat(), h = head(opts.workoutsHref ? '<a class="mm-pill is-plain" href="' + opts.workoutsHref + '">Workouts</a>' : '');
      var a = stats(c.key, s.period), ever = stats(c.key, 0), name = lower(c);
      if (!ever.direct) {
        h += '<div class="bp-empty"><strong>No direct ' + one(c) + ' sets yet</strong>' + (ever.assisting
          ? plural(ever.assisting, 'set') + ' of other lifts also ' + (ever.assisting === 1 ? 'works' : 'work') + ' your ' + name + '. They are listed below and never counted as ' + one(c) + ' sets.'
          : log.history.sessions.length ? 'Nothing you have logged is a direct ' + one(c) + ' exercise.' : 'Finish a workout with a direct ' + one(c) + ' exercise and it shows here.') + '</div>';
        return { html: h + '<div class="bp-more">' + helpers(ever, 'so far') + counting() + '</div>' + uncounted() };
      }
      h += '<p class="bp-muted">Last trained ' + ago(ever.lastTrained).toLowerCase() + ', ' + on(ever.lastTrained) + '</p>' +
        '<h3 class="bp-when">' + period()[1] + '<small>' + periodDates() + '</small></h3><dl class="bp-facts">' +
        '<div><dt>Direct sets</dt><dd>' + num(a.direct) + '</dd></div>' +
        '<div><dt>Assisting sets</dt><dd>' + num(a.assisting) + '<small>from other lifts</small></dd></div>' +
        '<div><dt>Training days</dt><dd>' + a.days + (a.perWeek ? '<small>about ' + a.perWeek + ' a week</small>' : '') + '</dd></div>' +
        '<div><dt>Volume</dt><dd>' + (a.volume ? num(a.volume) + ' lb' : '—') + '<small>' +
        (a.setsWithoutLoad ? plural(a.setsWithoutLoad, 'set') + ' not included: bodyweight, assisted or no weight' : 'weight × reps') + '</small></dd></div></dl>';
      var lifts = ever.exercises, lift = lifts.filter(function (e) { return e.key === s.lift[c.key]; })[0] ||
        lifts.filter(function (e) { return T.strengthKind(log.history.metas[e.key]); })[0] || lifts[0];
      h += '<div class="bp-graph"><div class="bp-tools">' + segment('bpMetric', 'Graph', [['sets', 'Weekly sets'], ['volume', 'Volume'], ['strength', 'Strength']], s.metric) +
        segment('bpRange', 'Time range', RANGES, days()) + '</div>' +
        (s.metric === 'strength' ? '<div class="bp-pick"><select id="bpLift" aria-label="Exercise">' + lifts.map(function (e) {
          return '<option value="' + esc(e.key) + '"' + (e.key === lift.key ? ' selected' : '') + '>' + esc(e.name) + '</option>';
        }).join('') + '</select>' + icon('down') + '</div>' : '') + '<div id="bpChart"></div></div>';
      h += '<div class="bp-more">' + more('records', 'Best sets', '<ul class="bp-rows">' + lifts.map(function (e) {
        var r = T.record(log.history, e.key, today());
        return '<li><span>' + esc(e.name) + '<small>' + (r ? on(r.date) : T.strengthKind(log.history.metas[e.key]) ? 'No weight logged' : 'No clear unit to rank') + '</small></span><strong class="num">' + (r ? r.text : '—') + '</strong></li>';
      }).join('') + '</ul>') +
        (a.exercises.length ? more('exercises', 'Direct exercises ' + period()[1].toLowerCase() + ' (' + a.exercises.length + ')', '<ul class="bp-rows">' + a.exercises.map(function (e) {
          return '<li><button type="button" class="bp-row" data-lift="' + esc(e.key) + '"><span>' + esc(e.name) + '<small>Last on ' + on(e.last) + '</small></span><span class="num">' + plural(e.sets, 'set') + '</span>' + icon('next') + '</button></li>';
        }).join('') + '</ul>') : '') +
        more('recent', 'Recent workouts', '<ul class="bp-rows">' + ever.recent.slice(0, 5).map(function (w) {
          return '<li><span>' + esc(w.name) + '<small>' + on(w.date) + '</small></span><span class="num">' + plural(w.sets, 'set') + '</span></li>';
        }).join('') + '</ul>') + helpers(a, period()[1].toLowerCase()) + counting() + '</div>' + uncounted();
      return { html: h, chart: function (el) { trainingChart(el, c, lift); } };
    }

    function helpers(a, when) {
      if (!a.assisting) return '';
      return more('assist', 'Assisting lifts ' + when + ' (' + plural(a.assisting, 'set') + ')', '<ul class="bp-rows">' + a.assistingExercises.map(function (e) {
        return '<li><span>' + esc(e.name) + '</span><span class="num">' + plural(e.sets, 'set') + '</span></li>';
      }).join('') + '</ul>');
    }

    function counting() {
      return more('counting', 'How sets are counted', '<p>A direct set is a finished working set of an exercise whose main muscle is in this group. An assisting set comes from a lift that works it as well. The two are never added together, and no set counts twice for one muscle.</p>' +
        '<p>Warm-ups, stretching, cardio and unfinished workouts are left out.</p>');
    }

    // Sets that reach no group because nothing says what the exercise trains.
    function uncounted() {
      var preview = '';
      if (log.data && global.ExerciseMuscleMatch && global.ExerciseIntelligence && T.matched) {
        var active = !!log.data.match;
        var matches = active ? T.matched(log.history, 0, today()) : [];
        if (active || T.unmapped(log.history, 0, today()).length) {
          preview = '<div class="bp-more"><button type="button" class="bp-btn" id="bpPreviewMatches" aria-pressed="' + active + '">' +
            (active ? 'End match preview' : 'Preview exercise matches') + '</button>';
          if (active) {
            var count = matches.reduce(function (sum, e) { return sum + e.sets; }, 0);
            preview += '<p role="status">Preview includes ' + plural(count, 'matched set') + ' across all dates. Your log is unchanged.</p>';
            if (count) preview += more('matches', 'Matched exercises', '<ul class="bp-rows">' + matches.map(function (e) {
              return '<li><span>' + esc(e.name) + '<small>' + esc(e.matched.like) + ' · ' + plural(e.sets, 'set') + '</small></span></li>';
            }).join('') + '</ul>');
          }
          preview += '</div>';
        }
      }
      var list = T.unmapped(log.history, 0, today());
      if (!list.length) return preview;
      var sets = list.reduce(function (n, e) { return n + e.sets; }, 0);
      return preview + '<div class="bp-more bp-more--last">' + more('uncounted', 'Not counted yet (' + plural(sets, 'set') + ')',
        '<p>These exercises have no muscle on record, so their sets are in no total and no graph.</p><ul class="bp-rows">' + list.map(function (e) {
          return '<li><span>' + esc(e.name) + '<small>' + plural(e.sets, 'set') + ', last on ' + on(e.last) + '</small></span>' +
            (e.customId && log.canClassify ? '<button type="button" class="bp-btn is-small" data-classify="' + esc(e.customId) + '" aria-label="Choose muscles for ' + esc(e.name) + '">Choose</button>'
              : '<span class="bp-muted">' + (e.customId ? '' : 'Name only') + '</span>') + '</li>';
        }).join('') + '</ul>' + (list.some(function (e) { return !e.customId; })
          ? '<p>“Name only” sets were logged before exercises had an identity. They count as soon as an exercise with exactly that name exists.</p>' : '')) + '</div>';
    }

    function trainingChart(el, c, lift) {
      if (s.metric === 'strength') {
        var st = T.strength(log.history, lift.key, days(), today());
        if (!st.kind) { el.innerHTML = '<div class="bp-empty">' + esc(lift.name) + ' is logged without a clear unit, so there is no strength trend to draw.</div>'; return; }
        if (!st.points.length) {
          if (!T.strength(log.history, lift.key, 0, today()).points.length) { el.innerHTML = '<div class="bp-empty">' + esc(lift.name) + ' was logged without a weight, so there is no strength trend to draw.</div>'; return; }
          return quiet(el, 'No ' + lift.name + ' sets in the last ' + rangeWords() + '.');
        }
        C.draw(el, { points: st.points, minSpan: st.kind.unit === 'lb' ? 20 : 4, label: lift.name + ', ' + st.kind.label, format: function (v) { return num(v) + ' ' + st.kind.unit; }, tick: num });
        el.insertAdjacentHTML('beforeend', '<p class="bp-note">' + st.kind.label + ', from your best set each day.' + (st.kind.kind === 'e1rm' ? ' An estimate, not a tested max.' : st.kind.kind === 'assist' ? ' A lower line means less help.' : '') + '</p>');
        return;
      }
      var w = T.weekly(log.history, c.key, s.metric, days(), today()), vol = s.metric === 'volume';
      if (vol && !stats(c.key, 0).volume) { el.innerHTML = '<div class="bp-empty">These sets are bodyweight, assisted or have no weight, so there is no weight × reps to add up.</div>'; return; }
      function amount(v) { return vol ? num(v) + ' lb' : plural(v, 'direct set'); }
      // Finished weeks only. The week in progress is a figure of its own below.
      if (!w.weeks.length) el.innerHTML = '<div class="bp-empty">The graph shows finished weeks. Your first one appears after Saturday.</div>';
      // Nothing in the whole range is a sentence, not a flat line. One empty week among others stays a zero.
      else if (!w.current.value && !w.weeks.some(function (p) { return p.value; })) return quiet(el, 'No ' + (vol ? one(c) + ' volume' : 'direct ' + one(c) + ' sets') + ' since ' + C.dateText(w.weeks[0].day) + '.');
      else C.draw(el, { points: w.weeks, zero: true, weekly: true, label: c.label + ', weekly ' + (vol ? 'volume in pounds' : 'direct sets'),
        format: amount,
        tick: function (v) { return vol && v >= 1000 ? +(v / 1000).toFixed(1) + 'K' : String(v); } });
      el.insertAdjacentHTML('beforeend', '<p class="bp-sofar">This week so far<b>' + amount(w.current.value) + '</b></p>');
    }

    /* ── render ──────────────────────────────────────────────────────── */
    var avatar = global.BodyAvatar.mount($('bpStage'), {
      onSelect: function (k) { select(k); },
    });

    // still: the panel's subject did not change, so it does not fade again.
    function render(still) {
      var c = cat(), training = s.mode === 'training', part = training ? log : tape;
      mark($('bpMode'), s.mode); mark($('bpView'), s.view); mark($('bpUnits'), s.unit);
      $('bpUnits').hidden = training; $('bpPeriod').hidden = !training;
      $('bpPeriod').querySelector('b').innerHTML = period()[1] + icon('down', 16);
      $('bpPeriod').querySelector('select').value = s.period;
      var away = c && !c.at[s.view], turn = $('bpTurn');
      turn.hidden = !away; $('bpCaption').hidden = !!away;
      $('bpCaption').textContent = training ? (log.data && log.data.match ? 'Match preview · ' : '') + 'Finished working sets, ' + periodDates() : 'Your latest entry for each region';
      if (away) turn.innerHTML = icon('turn', 16) + 'Show ' + lower(c) + (c.home === 'back' ? ' from behind' : ' from the front');
      avatar.set({ mode: s.mode, view: s.view, selected: key(), side: c && c.sides && !training && tape.extended ? sideOf(c) : null, values: values() });
      var active = document.activeElement, focus = active && panel.contains(active) ? focusPath(active) : null;
      var p = part.state !== 'ready' ? { html: head('') + waiting(part, training ? 'your workouts' : 'your measurements') }
        : !c ? { html: overview() } : training ? trainingPanel() : measurePanel();
      panel.classList.toggle('is-still', !!still);
      panel.innerHTML = p.html;
      if (p.chart) p.chart($('bpChart'));
      if (focus) { var f = panel.querySelector(focus) || $('bpRegion'); if (f) f.focus({ preventScroll: true }); }
    }
    // The panel is redrawn whole, so keyboard focus is put back on the same control.
    function focusPath(el) {
      if (el.id) return '#' + el.id;
      var seg = el.closest('.mm-segment'), box = el.closest('details');
      return seg ? '#' + seg.id + ' [data-value="' + el.dataset.value + '"]' : box ? 'details[data-id="' + box.dataset.id + '"] summary' : '#bpRegion';
    }

    function announce() {
      var c = cat(), v = c && values()[c.key];
      $('bpStatus').textContent = c ? title(c) + ', ' + v.spoken : 'All regions';
    }

    function select(k, turnTo) {
      if (s.selected[s.mode] === (k || null) && !turnTo) return;
      s.selected[s.mode] = k || null;
      if (turnTo && k && !R.get(s.mode, k).at[s.view]) s.view = R.get(s.mode, k).home;
      render(); announce();
    }

    function pickSegment(id, fn) {
      document.addEventListener('click', function (e) {
        var b = e.target.closest('#' + id + ' button');
        if (b && b.getAttribute('aria-pressed') !== 'true') fn(b.dataset.value);
      });
    }
    pickSegment('bpMode', function (m) {
      s.selected[m] = R.carry(s.mode, key(), s.selected[m]);
      s.mode = m; keep('mm-progress-mode', m);
      if (m === 'training' && log.state === 'idle') loadTraining(); else render();
      announce();
      if (opts.onMode) opts.onMode(m);
    });
    var periodMenu = $('bpPeriod').querySelector('select');
    periodMenu.innerHTML = PERIODS.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('');
    periodMenu.addEventListener('change', function () { s.period = periodMenu.value === 'week' ? 'week' : +periodMenu.value; render(true); announce(); });
    $('bpTurn').addEventListener('click', function () { s.view = cat().home; render(true); $('bpView').querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); });
    pickSegment('bpView', function (v) { s.view = v; render(true); });
    pickSegment('bpUnits', function (u) { s.unit = u; keep('mm-length-unit', u); render(true); tellLogs(); });
    pickSegment('bpRange', function (r) { s.range[s.mode] = +r; render(true); });
    pickSegment('bpMetric', function (m) { s.metric = m; render(true); });
    pickSegment('bpSide', function (v) { s.side[key()] = v; render(true); announce(); });

    panel.addEventListener('change', function (e) {
      if (e.target.id === 'bpRegion') select(e.target.value, true);
      if (e.target.id === 'bpLift') { s.lift[key()] = e.target.value; render(true); }
    });
    panel.addEventListener('toggle', function (e) { if (e.target.dataset.id) s.open[e.target.dataset.id] = e.target.open; }, true);
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.go) return select(b.dataset.go, true);
      if (b.id === 'bpLog') return openLog({ region: key() });
      if ('all' in b.dataset) { s.range[s.mode] = 0; return render(true); }
      if ('retry' in b.dataset) return s.mode === 'training' ? loadTraining() : loadLogs();
      if (b.dataset.edit) return openLog({ region: key(), row: rowById(b.dataset.edit) });
      if (b.dataset.del) return askClear(rowById(b.dataset.del));
      if (b.id === 'bpPreviewMatches') {
        log.data.match = log.data.match ? null : global.ExerciseMuscleMatch.create(log.data.catalog);
        log.history = T.prepare(log.data);
        cache = {};
        render(true);
        var toggle = $('bpPreviewMatches');
        if (toggle) toggle.focus({ preventScroll: true });
        announce();
        return;
      }
      if (b.dataset.classify) return openMuscles(b.dataset.classify);
      if (b.dataset.lift) {
        s.lift[key()] = b.dataset.lift; s.metric = 'strength'; render(true);
        $('bpMetric').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    });

    function rowById(id) { return tape.rows.filter(function (l) { return String(l.id) === String(id); })[0]; }
    function rowOn(date) { return tape.rows.filter(function (l) { return l.logged_on === date; })[0] || null; }

    /* ── data ────────────────────────────────────────────────────────── */
    function tellLogs() { if (opts.onLogs) opts.onLogs({ state: tape.state, rows: tape.rows, unit: s.unit }); }

    async function loadLogs() {
      if (tape.state === 'error') { tape.state = 'loading'; render(true); }
      try {
        var r = await store.loadLogs();
        tape = { state: 'ready', rows: r.rows, extended: r.extended };
      } catch (e) {
        console.error('body measurements:', e);
        // Keep showing what is already on screen; only a first load has nothing.
        if (tape.state !== 'ready') tape.state = 'error'; else toast('Couldn’t refresh. Check your connection.');
      }
      if (s.mode === 'measurements') render(true);
      tellLogs();
    }

    async function loadTraining() {
      log.state = 'loading'; render(true);
      try {
        var d = await store.loadTraining();
        log = { state: 'ready', data: d, history: T.prepare(d), canClassify: d.canClassify };
        cache = {};
      } catch (e) {
        console.error('training log:', e);
        log = { state: 'error', history: null, canClassify: false };
      }
      if (s.mode === 'training') render(true);
    }

    /* ── sheets ──────────────────────────────────────────────────────── */
    // One sheet element, many forms: `sheetNo` says which one is on screen, so a
    // slow save never closes or writes in a form opened after it.
    var sheetNo = 0;
    function openSheet(title, body, focus) {
      sheetNo++;
      sheet.querySelector('.modal-box').innerHTML = '<div class="modal-header"><h2 class="modal-title" id="bpSheetTitle">' + esc(title) + '</h2>' +
        '<button type="button" class="modal-close" data-close aria-label="Close">' + icon('close', 20) + '</button></div>' + body;
      var from = document.activeElement, back = from && panel.contains(from) ? focusPath(from) : null;
      global.MMSheet.open(sheet, { initialFocus: focus, onClose: function () {
        // The button that opened it may have been redrawn since.
        if (back && !from.isConnected) setTimeout(function () { var el = panel.querySelector(back); if (el) el.focus({ preventScroll: true }); }, 0);
      } });
    }
    function closeSheet() { global.MMSheet.close(sheet); }
    sheet.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeSheet(); });
    function sheetError(text, at) {
      var el = sheet.querySelector('.bp-err');
      el.textContent = text;
      if (at) at.focus();
    }
    // Run a save once; a failed one keeps the sheet and everything typed in it.
    // `again` takes over when the entry is no longer what the form showed.
    // A second tap meant for the first question must not answer the next one.
    function hold(button, ms) { button.disabled = true; setTimeout(function () { button.disabled = false; }, ms); }
    async function saving(button, work, done, failed, again) {
      if (button.disabled) return;
      var mine = sheetNo, text, asked = false;
      function shown() { return mine === sheetNo && sheet.classList.contains('open'); }
      button.disabled = true;
      try {
        await work();
        if (shown()) closeSheet();
        toast(typeof done === 'function' ? done() : done);
      } catch (e) {
        console.error('save:', e);
        if (e && e.changed) await loadLogs();              // so the next question shows the numbers as they are
        text = e && e.says || failed || 'Couldn’t save. Check your connection and try again.';
        if (!shown()) toast(text); else if (e && e.changed && again) { asked = true; again(text); } else sheetError(text);
      } finally { hold(button, asked ? 800 : 0); }
    }

    /* Log or edit. o.region: only that region; otherwise every one. o.row: the
     * entry being edited. A field that was not touched is not written, so an
     * entry made in the other unit keeps its exact value. */
    function openLog(o) {
      o = o || {};
      if (tape.state !== 'ready') return toast(tape.state === 'error' ? 'Your measurements haven’t loaded. Try again first.' : 'Your measurements are still loading.');
      // One region, or all of them: the torso first, then the limbs with their sides.
      var every = R.ordered('measurements').filter(canLog);
      var regions = o.region ? [R.get('measurements', o.region)] : every.filter(function (c) { return !c.sides; }).concat(every.filter(function (c) { return c.sides; }));
      var u = s.unit, row = o.row || rowOn(today()), side = o.region ? sideOf(regions[0]) : null;
      var fields = [];
      function text(column) { return row && row[column] != null ? M.show(+row[column], u).toFixed(1) : ''; }
      function input(c, sd, label) {
        var column = M.columnFor(c, sd), id = 'ms_' + column;
        fields.push({ id: id, column: column, name: c.label + sideName(sd) });
        return '<div><label for="' + id + '">' + label + '</label><input id="' + id + '" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="—" aria-label="' + c.label + sideName(sd) + '"></div>';
      }
      var body = '<form novalidate><div class="bp-form-top">' + (o.region ? '<p class="bp-muted">' + esc(regions[0].how) + '</p>' : '<p class="bp-muted">Fill in what you measured. The rest stays as it is.</p>') +
        segment('bpFormUnit', 'Units', [['in', 'in', 'Inches'], ['cm', 'cm', 'Centimeters']], u) + '</div>' +
        '<div class="bp-fields' + (o.region ? ' is-one' : '') + '">' + regions.map(function (c) {
          return c.sides && tape.extended
            ? '<fieldset class="bp-three"><legend>' + c.label + '</legend>' + input(c, 'single', 'No side') + input(c, 'left', 'Left') + input(c, 'right', 'Right') + '</fieldset>'
            : '<div class="bp-single">' + input(c, 'single', c.label) + '</div>';
        }).join('') + '</div>' +
        '<label class="bp-field">Date<input id="msDate" type="date" max="' + today() + '"' + (o.row ? ' disabled' : '') + '></label>' +
        '<label class="bp-field">Note (optional)<input id="msNote" maxlength="120" autocomplete="off" placeholder="e.g. morning, relaxed"></label>' +
        '<p class="bp-err" role="alert"></p><button class="btn-calc" id="msSave">Save</button></form>';
      openSheet((o.row ? 'Edit ' : 'Log ') + (o.region ? lower(regions[0]) : 'measurements'), body, '#ms_' + M.columnFor(regions[0], side || 'single'));
      var form = sheet.querySelector('form'), date = $('msDate'), note = $('msNote');
      date.value = row && o.row ? o.row.logged_on : today();

      // Show the entry in `row`. Something typed moves to the new day with it; a
      // field that was only emptied does not, or it would erase that day's value.
      // sameDay: only the numbers behind the form changed, so an emptied field stays empty.
      function fill(all, sameDay) {
        function put(el, was, now) { if (all || el.value === was || (!sameDay && !el.value.trim())) el.value = now; return now; }
        fields.forEach(function (f) { f.shown = put($(f.id), f.shown, text(f.column)); });
        note.shown = put(note, note.shown, (row && row.note) || '');
      }
      fill(true);
      date.onchange = function () { row = rowOn(date.value); fill(false); };
      form.addEventListener('click', function (e) {
        var b = e.target.closest('#bpFormUnit button');
        if (!b || b.dataset.value === u) return;
        var from = u, bad = false;
        // Typed numbers are converted, never relabelled.
        var typed = fields.map(function (f) { var el = $(f.id); return el.value !== f.shown ? M.read(el.value, from) : null; });
        bad = typed.some(function (t) { return t && t.error; });
        if (bad) return sheetError('Finish the number you are typing, then change units.');
        u = b.dataset.value; mark($('bpFormUnit'), u); sheetError('');
        fields.forEach(function (f, i) {
          $(f.id).value = f.shown = text(f.column);
          if (typed[i]) $(f.id).value = typed[i].blank ? '' : M.show(typed[i].inches, u).toFixed(1);
        });
      });
      form.onsubmit = function (e) {
        e.preventDefault();
        var patch = {}, wrong = null, day = date.value, noteChanged = note.value !== note.shown;
        fields.forEach(function (f) {
          var el = $(f.id);
          el.removeAttribute('aria-invalid');
          if (el.value === f.shown) return;
          var v = M.read(el.value, u);
          if (v.error) { el.setAttribute('aria-invalid', 'true'); wrong = wrong || { el: el, text: f.name + ': ' + v.error }; return; }
          if (v.blank && !(row && row[f.column] != null)) return;
          patch[f.column] = v.blank ? null : v.inches;
        });
        if (wrong) return sheetError(wrong.text, wrong.el);
        if (!day || day > today()) return sheetError('Choose today or an earlier date.', date);
        var after = Object.assign({}, row, patch);
        if (!M.hasValue(after)) return sheetError(row ? 'That would empty this entry. Use Delete to remove it.' : 'Fill in at least one measurement.', $(fields[0].id));
        if (!Object.keys(patch).length && !noteChanged) { if (row) return closeSheet(); }
        saving($('msSave'), async function () {
          await store.saveLog(day, patch, noteChanged ? note.value.trim() : undefined, row);
          s.unit = u; keep('mm-length-unit', u);
          // Show the side that was just written.
          if (o.region && regions[0].sides) {
            var wrote = M.SIDES.filter(function (sd) { return patch[M.columnFor(regions[0], sd)] != null; });
            if (wrote.length && wrote.indexOf(sideOf(regions[0])) < 0) s.side[o.region] = wrote[0];
          }
          await loadLogs();
        }, 'Measurements saved.', null, function (says) {
          // What was typed or emptied stays. The rest shows the entry as it is now.
          row = rowOn(date.value);
          fill(false, date.value === day);
          var now = fields.filter(function (f) { return $(f.id).value !== f.shown; }).map(function (f) { return f.name + ' ' + (f.shown ? f.shown + ' ' + M.unit(u).key : 'empty'); });
          if (note.value !== note.shown) now.push('the note ' + (note.shown ? '“' + note.shown + '”' : 'empty'));
          sheetError(says + (now.length ? ' It now has ' + now.join(', ') + '. Save again to use what is in this form instead.' : ' The form now shows what is there. Check it, then save again.'));
        });
      };
    }

    // notice: why it is being asked again. The numbers are then the fresh ones.
    function confirm(title, text, label, work, done, again, notice) {
      openSheet(title, '<p class="bp-muted">' + esc(text) + '</p><p class="bp-err" role="alert"></p><div class="bp-acts"><button type="button" class="bp-btn" data-close>Keep it</button>' +
        '<button type="button" class="bp-btn is-main" id="bpYes">' + label + '</button></div>', '.bp-acts [data-close]');
      $('bpYes').onclick = function () {
        saving($('bpYes'), async function () { await work(); await loadLogs(); }, done, 'Couldn’t delete. Check your connection and try again.', again);
      };
      if (!notice) return;
      sheetError(notice, sheet.querySelector('.bp-acts [data-close]'));
      hold($('bpYes'), 800);
    }

    // side stays the one that was asked about, also when the fresh numbers would open on the other.
    function askClear(row, side, notice) {
      var c = cat(), column, left = Object.assign({}, row);
      side = side || sideOf(c); column = M.columnFor(c, side);
      if (!row || row[column] == null) return notice && sheetError(notice);
      left[column] = null;
      confirm('Delete entry?', c.label + sideName(side) + ', ' + len(M.show(+row[column], s.unit)) + ', ' + on(row.logged_on) + '. ' +
        (M.hasValue(left) ? 'Your other measurements from that day stay.' : 'It is the only measurement from that day' + (row.note ? ', so the note goes too: ' + row.note : '') + '.') + ' This cannot be undone.',
      'Delete', function () { return store.clearColumn(row, column); }, 'Entry deleted.', function (text) { askClear(rowById(row.id), side, text); }, notice);
    }
    function askDelete(id, notice) {
      var row = rowById(id);
      if (!row) return notice && sheetError(notice);
      confirm('Delete this day?', on(row.logged_on) + ': ' + describe(row, s.unit) + '.' + (row.note ? ' Note: ' + row.note + '.' : '') + ' This cannot be undone.', 'Delete all',
        function () { return store.deleteLog(row); }, 'Measurement entry deleted.', function (text) { askDelete(id, text); }, notice);
    }

    // What an exercise someone added trains. Applies to its whole history.
    function openMuscles(id) {
      var row = log.data.customs.filter(function (r) { return String(r.id) === String(id); })[0];
      if (!row) return;
      openSheet(row.name, '<div id="bpMuscles"></div><p class="bp-muted bp-gap">This also applies to the ' + plural(T.setsOf(log.history, row.id), 'set') + ' you already logged. Your log itself does not change, and you can choose again later in My Exercises.</p>' +
        '<p class="bp-err" role="alert"></p><button type="button" class="btn-calc" id="bpMusclesSave">Save</button>', '#bpMuscles select');
      var picker = global.MusclePicker.mount($('bpMuscles'), { value: row });
      $('bpMusclesSave').onclick = function () {
        var v = picker.value();
        if (!v.muscle_kind) return sheetError('Choose a main muscle, or one of the kinds without one.', sheet.querySelector('select'));
        saving($('bpMusclesSave'), async function () {
          await store.saveMuscles(row.id, v);
          Object.assign(row, v);
          log.history = T.prepare(log.data); cache = {};
          render(true);
        }, function () { return 'Saved. ' + G.describe(row) + '.'; });
      };
    }

    render(true);
    return {
      state: s, select: select, describe: describe, openLog: openLog, askDelete: askDelete, rowById: rowById,
      setView: function (v) { s.view = v; render(true); },
      refresh: function () { return Promise.all([loadLogs(), s.mode === 'training' || log.state !== 'idle' ? loadTraining() : null]); },
    };
  }

  global.BodyProgress = { mount: mount, describe: describe };
})(window);
