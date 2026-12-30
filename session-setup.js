/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Pre-workout sheet (Training Experience 2.0)
 *
 * The ONE place a Program workout is adjusted before it starts: how long, where, what with, and
 * exactly what that means. Every Program Start opens it on the page the person is already on: Home and
 * the Program pages through session-open.js, Train and links through workout.html. No other surface has
 * its own controls, and only workout.html starts a workout.
 *
 * What it owns
 *   • which lengths can honestly be offered, and why one cannot
 *   • the preview: time, exercises, working sets, muscles, equipment, the full list
 *   • the sheet's markup, keyboard behaviour and Start button states
 *   • its place in history: Back closes it, Forward shows it again
 * What it never does
 *   • write anything, read the network or the clock, or build a prescription itself. The page
 *     hands it `resolve(length, setup, equipment)`; what that returns is what is shown, and the
 *     same object is handed back to `onStart`. Preview and workout cannot differ.
 *
 * Pure layer first (Node-testable), then a thin DOM layer on top of MMSheet.
 * Browser: global `SessionSetup`.  Node: guarded module.exports.
 * ──────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  var WD = root.WorkoutDuration || (typeof require === 'function' ? require('./workout-duration.js') : null);
  var LENGTHS = WD ? WD.LENGTHS : [30, 45, 60, 90];

  /* ══ Pure layer ══════════════════════════════════════════════════════════ */

  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function listOf(items, word) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' ' + (word || 'and') + ' ' + items[items.length - 1];
  }

  // What a person will be asked to do, in order. Two prescriptions with the same signature are the
  // same workout; anything else is a different one and is never started from an old preview.
  function signature(exercises) {
    return JSON.stringify((exercises || []).map(function (e) {
      return [e.exercise_id || e.name, e.sets, e.reps_low, e.reps_high, e.rest_sec];
    }));
  }

  /* Which lengths can be offered for this setup.
   *   resolve(min) → { status: 'ready', result } | { status: 'blocked', message }
   * A length is offered only when a workout can be built for it, that workout fits, and it is not
   * the same workout a shorter length already gives. → [{ min, ok, reason }] */
  function lengthOptions(resolve, lengths) {
    var shorter = {};
    return (lengths || LENGTHS).map(function (min) {
      var a = resolve(min) || {};
      if (a.status !== 'ready' || !a.result) return { min: min, ok: false, reason: a.message || 'This workout can’t be built for ' + min + ' min.' };
      var r = a.result;
      if (!r.fits || r.estimateSec > min * 60) {
        return { min: min, ok: false, reason: min + ' min isn’t long enough: the main lifts alone take about ' + r.estimateMin + ' min.' };
      }
      var sig = signature(r.exercises);
      if (shorter[sig]) return { min: min, ok: false, reason: 'This workout is complete at about ' + shorter[sig] + ' min, so there’s no ' + min + ' min version.' };
      shorter[sig] = r.estimateMin;
      return { min: min, ok: true, reason: null };
    });
  }

  /* The length the sheet opens on: the usual one when it can be offered, otherwise the longest
   * shorter one, otherwise the shortest there is. `replaced` tells the sheet to say so. */
  function defaultLength(options, wanted) {
    var ok = options.filter(function (o) { return o.ok; }).map(function (o) { return o.min; });
    if (!ok.length) return { min: null, replaced: false };
    if (ok.indexOf(wanted) >= 0) return { min: wanted, replaced: false };
    var below = ok.filter(function (m) { return m < wanted; });
    return { min: below.length ? below[below.length - 1] : ok[0], replaced: true };
  }

  // The catalog's muscle names, in the words people use for a session.
  var MUSCLES = {
    'Upper Chest': 'Chest', 'Lats': 'Back', 'Upper Back': 'Back', 'Front Delts': 'Shoulders', 'Rear Delts': 'Shoulders',
    'Brachialis': 'Biceps', 'Abs': 'Core', 'Adductors': 'Inner Thighs', 'Legs': 'Full Body', 'Diaphragm': null
  };
  function muscleLabel(primary) {
    if (!primary) return null;
    return Object.prototype.hasOwnProperty.call(MUSCLES, primary) ? MUSCLES[primary] : primary;
  }

  // What the workout trains most, by working sets. Nothing is guessed: an exercise the catalog
  // does not know counts for no muscle.
  function targetMuscles(exercises, primaryOf, max) {
    var sets = {}, order = [];
    (exercises || []).forEach(function (e) {
      if (e.optional) return;
      var m = muscleLabel(primaryOf ? primaryOf(e) : null);
      if (!m) return;
      if (!sets[m]) { sets[m] = 0; order.push(m); }
      sets[m] += e.sets;
    });
    return order.slice().sort(function (a, b) { return sets[b] - sets[a] || order.indexOf(a) - order.indexOf(b); }).slice(0, max || 4);
  }

  function summarize(result, facts) {
    var f = facts || {};
    var main = result.exercises.filter(function (e) { return !e.optional; });
    var extra = result.exercises.filter(function (e) { return e.optional; })[0] || null;
    return {
      minutes: result.estimateMin,
      exercises: main.length,
      sets: main.reduce(function (n, e) { return n + e.sets; }, 0),
      muscles: targetMuscles(result.exercises, f.primaryOf),
      equipment: f.gearOf ? f.gearOf(main) : [],
      optional: extra ? { name: extra.name, minutes: Math.round(extra.reps_high / 60) } : null
    };
  }

  // Today against the usual length, in plain words. '' when nothing differs.
  function compare(today, usual, usualMin) {
    if (!today || !usual) return '';
    var bits = [];
    [['exercises', 'exercise'], ['sets', 'set']].forEach(function (k) {
      var d = today[k[0]] - usual[k[0]];
      if (d) bits.push(plural(Math.abs(d), (d > 0 ? 'more ' : 'fewer ') + k[1]));
    });
    if (today.optional && !usual.optional) bits.push('an optional walk');
    if (!today.optional && usual.optional) bits.push('no walk');
    if (today.optional && usual.optional && today.optional.minutes !== usual.optional.minutes) {
      bits.push('a ' + (today.optional.minutes > usual.optional.minutes ? 'longer' : 'shorter') + ' walk');
    }
    return bits.length ? 'Compared with your usual ' + usualMin + ' min: ' + listOf(bits) + '.' : '';
  }

  // The walk is called what the workout calls it: "Brisk Walk" → "brisk walk". Never an "easy walk" beside it.
  function walkName(name) { return String(name || 'walk').toLowerCase(); }

  function target(e) {
    if (e.optional) return Math.round(e.reps_high / 60) + ' min, optional';
    var lo = e.reps_low, hi = e.reps_high;
    return e.sets + ' × ' + (lo === hi ? lo : lo + '–' + hi) + (e.tracking === 'time' ? ' sec' : '');
  }
  function eachSide(notes) {
    var w = WD ? WD.sideWord(notes) : '';
    return w ? 'each ' + w : '';
  }

  /* ── Markup (strings only; every value is escaped) ───────────────────── */

  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  function choiceHtml(group, options, selected) {
    var on = options.findIndex(function (o) { return o.id === selected; });
    // One tab stop per group: the selected option, or the first available one.
    var stop = on >= 0 ? on : options.findIndex(function (o) { return !o.disabled; });
    return '<div class="ss-seg" role="radiogroup" aria-labelledby="ss-' + group + '-q" data-group="' + group + '" data-count="' + options.length + '"' +
        (on < 0 ? ' data-none="true"' : '') + ' style="--ss-n:' + options.length + ';--ss-i:' + Math.max(0, on) + '">' +
      '<span class="ss-thumb" aria-hidden="true"></span>' +
      options.map(function (o, i) {
        return '<button type="button" class="ss-opt" role="radio" data-id="' + esc(o.id) + '" aria-checked="' + (o.id === selected) + '"' +
          ' tabindex="' + (i === stop ? 0 : -1) + '"' + (o.disabled ? ' aria-disabled="true"' : '') +
          ' aria-label="' + esc(o.aria || o.label) + '"><span class="ss-opt-main">' + esc(o.label) + '</span>' +
          (o.tag ? '<span class="ss-opt-tag">' + esc(o.tag) + '</span>' : '') + '</button>';
      }).join('') + '</div>';
  }

  function lengthHtml(options, selected, usual) {
    return '<h3 class="ss-q" id="ss-length-q">How much time do you have today?</h3>' +
      choiceHtml('length', options.map(function (o) {
        return { id: String(o.min), label: String(o.min), disabled: !o.ok, tag: o.min === usual ? 'Usual' : 'min',
          aria: o.min + ' minutes' + (o.min === usual ? ', your usual length' : '') + (o.ok ? '' : ', not available for this workout') };
      }), selected == null ? null : String(selected));
  }

  function previewHtml(sum, extra) {
    return '<div class="ss-numbers">' +
        '<p class="ss-time"><strong>' + sum.minutes + '</strong><span>min<small>estimated</small></span></p>' +
        '<p class="ss-stat"><strong>' + sum.exercises + '</strong><span>' + (sum.exercises === 1 ? 'exercise' : 'exercises') + '</span></p>' +
        '<p class="ss-stat"><strong>' + sum.sets + '</strong><span>working ' + (sum.sets === 1 ? 'set' : 'sets') + '</span></p>' +
      '</div>' +
      (sum.muscles.length ? '<p class="ss-muscles">' + sum.muscles.map(esc).join(' <i aria-hidden="true">·</i> ') + '</p>' : '') +
      (sum.optional ? '<p class="ss-line">Ends with an optional ' + sum.optional.minutes + ' min ' + esc(walkName(sum.optional.name)) + ', at a pace you can still talk at. Skip it any time.</p>' : '') +
      (extra ? '<p class="ss-line">' + esc(extra) + '</p>' : '');
  }

  function listHtml(exercises) {
    return '<ol class="ss-list">' + exercises.map(function (e) {
      var side = eachSide(e.notes) || (WD && WD.bothSides(e) ? 'each side' : '');
      return '<li><span class="ss-ex">' + esc(e.name) + (e.stepped_from ? '<small>Stepped up from ' + esc(e.stepped_from) + '</small>' : '') + '</span>' +
        '<span class="ss-rx">' + esc(target(e)) + (side ? '<small>' + esc(side) + '</small>' : '') + '</span></li>';
    }).join('') + '</ol>';
  }

  /* ══ DOM layer ═══════════════════════════════════════════════════════════ */

  var doc = typeof document !== 'undefined' ? document : null;
  var OVERLAY_ID = 'sessionSetupModal';
  var S = null;   // the open sheet: { cfg, setup, equipment, min, notice, options, choice, open, starting, started }

  function $(sel) { var o = doc.getElementById(OVERLAY_ID); return o ? o.querySelector(sel) : null; }

  /* open(cfg)
   *   title, program        what the workout and its Program are called
   *   lengths               [30,45,60,90], or null when this workout has one length only
   *   usual, preferred      the saved usual length (null when never set); the length to open on
   *   usualHref             where to set a usual length, when none is saved
   *   setups, setup         [{ id, label }] places that are really available (shown from two), and today's
   *   placeNote             one plain line about where this Program is trained
   *   equipment             optional { groups: [{ label, items: [{ id, label }] }], selected: [ids] }
   *   notes                 plain lines about this Start (an extra workout, for example)
   *   resolve(min, setup, equipment) → { status:'ready', name, result, setup, note } | { status:'blocked', message }
   *   primaryOf(e)          catalog fact
   *   gearOf(list)          the equipment a list uses, in words (ExerciseRequirements.gearFor)
   *   problem               why the Start that was just tried did not happen
   *   shownLength           set by the sheet: the length on screen, for a page that opens it again
   *   address               optional: what Back, Forward and reload need to show this sheet again. Gives the sheet
   *                         its own history entry
   *   onStart({ min, setup, equipment, name, result, signature }) → Promise<{ ok } | { refresh, message }>
   *   onClose(reason)       the person left without starting ('failed', with the message: closed while a Start was failing) */
  function open(cfg) {
    if (!doc || typeof root.MMSheet === 'undefined') return false;
    S = { cfg: cfg, setup: cfg.setup == null ? null : cfg.setup, equipment: cfg.equipment ? cfg.equipment.selected.slice() : null,
      edited: false, min: null, notice: '', details: false, tools: false, starting: false, started: false };
    var el = doc.getElementById(OVERLAY_ID);
    if (!el) {
      el = doc.createElement('div');
      el.id = OVERLAY_ID;
      el.className = 'overlay ss-overlay';
      doc.body.appendChild(el);
      el.addEventListener('click', onClick);
      el.addEventListener('keydown', onKey);
    }
    el.innerHTML = '<div class="ss-sheet" role="dialog" aria-modal="true" aria-labelledby="ss-title" aria-describedby="ss-program">' +
      '<div class="mm-sheet-handle" aria-hidden="true"></div>' +
      '<div class="ss-head"><div><p class="ss-eyebrow">Today’s workout</p>' +
        '<h2 class="ss-title" id="ss-title" tabindex="-1"></h2><p class="ss-program" id="ss-program">' + esc(cfg.program) + '</p></div>' +
        '<button type="button" class="ss-close" data-act="close" aria-label="Close">' + ICON_X + '</button></div>' +
      '<div class="ss-body mm-sheet-scroll">' +
        '<section class="ss-block" data-part="length"></section>' +
        '<section class="ss-block" data-part="place"></section>' +
        '<section class="ss-card" aria-label="Workout preview"><div data-part="preview" aria-live="polite" aria-atomic="true"></div>' +
          '<button type="button" class="ss-toggle" data-act="details" aria-expanded="false" aria-controls="ss-details"><span>See exercises</span>' + ICON_CHEVRON + '</button>' +
          '<div class="ss-fold" id="ss-details" data-part="details"></div></section>' +
      '</div>' +
      '<div class="ss-foot"><p class="ss-today">Today only — your usual settings stay the same.</p>' +
        '<button type="button" class="ss-start" data-act="start"><span>Start Workout</span></button></div></div>';
    settle(cfg.preferred, true);
    if (cfg.problem) showProblem(cfg.problem);
    if (cfg.address) addEntry(cfg.address);
    root.MMSheet.open(el, { panel: '.ss-sheet', variant: 'sheet', initialFocus: '#ss-title', onClose: function (reason) {
      var s = S; S = null;
      if (reason !== 'history') dropEntry();
      if (s && !s.started && !s.starting && typeof s.cfg.onClose === 'function') s.cfg.onClose(reason);
    } });
    return true;
  }

  // null until today's equipment is changed, so the profile keeps deciding.
  function kit() { return S.edited ? S.equipment.slice() : null; }
  function build(min) { return S.cfg.resolve(min, S.setup, kit()); }

  // Work out what can be offered for the current place and equipment, keep the wanted length when
  // it still works, and draw everything.
  function settle(wanted, first) {
    var cfg = S.cfg;
    S.notice = '';
    if (cfg.lengths) {
      S.options = lengthOptions(build, cfg.lengths);
      var pick = defaultLength(S.options, wanted);
      S.min = pick.min;
      if (pick.replaced) {
        S.notice = (first && wanted === cfg.usual ? 'Your usual ' + wanted + ' min isn’t available for this workout. ' : wanted + ' min isn’t available here. ') +
          'We picked ' + pick.min + ' min.';
      }
    } else {
      S.options = null;
      S.min = null;
    }
    S.choice = build(S.min == null ? wanted : S.min);
    // Where today is, kept when nothing can be built, so the choice that caused it can be undone.
    S.place = (S.choice && S.choice.setup) || S.setup || S.place || null;
    if (S.place === 'home' && S.equipment && !S.equipment.length) S.tools = true;   // the next thing they need
    drawLength(); drawPlace(); drawPreview();
  }

  function facts() { return { primaryOf: S.cfg.primaryOf, gearOf: S.cfg.gearOf }; }

  function drawLength() {
    var el = $('[data-part="length"]');
    if (!S.options) {
      el.innerHTML = '<h3 class="ss-q">Workout length</h3><p class="ss-line">This workout has one length for now. Shorter and longer versions aren’t ready yet.</p>';
      return;
    }
    var why = S.options.filter(function (o) { return !o.ok; }).map(function (o) { return o.reason; })
      .filter(function (r, i, all) { return all.indexOf(r) === i; });
    // When nothing can be built, the reason is given once, by the Start button.
    el.innerHTML = lengthHtml(S.options, S.min, S.cfg.usual) +
      (S.notice ? '<p class="ss-line ss-notice" role="status">' + esc(S.notice) + '</p>' : '') +
      (S.cfg.usualHref ? '<p class="ss-line"><a href="' + esc(S.cfg.usualHref) + '">Set your usual length</a> and we’ll open on it next time.</p>' : '') +
      (S.min == null ? '' : why.map(function (r) { return '<p class="ss-line">' + esc(r) + '</p>'; }).join(''));
  }

  function drawPlace() {
    var cfg = S.cfg, el = $('[data-part="place"]'), html = '';
    if (cfg.setups && cfg.setups.length > 1) {
      html = '<h3 class="ss-q" id="ss-place-q">Where are you training today?</h3>' + choiceHtml('place', cfg.setups, S.place);
      if (cfg.equipment && S.place === 'home') {
        html += '<button type="button" class="ss-toggle ss-tools" data-act="tools" aria-expanded="' + S.tools + '" aria-controls="ss-tools"><span>' +
            (S.equipment.length ? plural(S.equipment.length, 'item') + ' of equipment today' : 'No equipment today') + '</span>' + ICON_CHEVRON + '</button>' +
          '<div class="ss-fold' + (S.tools ? ' is-open' : '') + '" id="ss-tools"><div>' + cfg.equipment.groups.map(function (g) {
            return '<div class="ss-tool-group" role="group" aria-label="' + esc(g.label) + '">' + g.items.map(function (i) {
              return '<button type="button" class="ss-tool" data-item="' + esc(i.id) + '" aria-pressed="' + (S.equipment.indexOf(i.id) >= 0) + '">' + esc(i.label) + '</button>';
            }).join('') + '</div>';
          }).join('') + '</div></div>';
      }
    }
    if (cfg.placeNote) html += '<p class="ss-line">' + esc(cfg.placeNote) + '</p>';
    el.innerHTML = html;
    el.hidden = !html;
  }

  function drawPreview() {
    var c = S.choice || {}, ready = c.status === 'ready' && !!c.result;
    var title = $('#ss-title');
    title.textContent = (ready && c.name) || S.cfg.title;
    var box = $('[data-part="preview"]'), toggle = $('[data-act="details"]'), fold = $('[data-part="details"]'), start = $('[data-act="start"]');
    start.disabled = !ready || S.starting;
    S.cfg.shownLength = S.min;
    box.parentNode.hidden = !ready;
    // Why there is no workout sits by the Start button, where it is always on screen.
    if (!ready) { showProblem(c.message || 'We couldn’t build this workout. Please try again.'); return; }
    var old = $('.ss-alert'); if (old) old.remove();
    var sum = summarize(c.result, facts()), lines = [];
    if (S.min != null && S.cfg.usual && S.min !== S.cfg.usual) {
      var u = build(S.cfg.usual);
      if (u && u.status === 'ready' && S.options.some(function (o) { return o.ok && o.min === S.cfg.usual; })) {
        lines.push(compare(sum, summarize(u.result, facts()), S.cfg.usual));
      }
    }
    if (c.note) lines.push(c.note);
    box.innerHTML = previewHtml(sum, '') + lines.concat(S.cfg.notes || []).filter(Boolean).map(function (l) { return '<p class="ss-line">' + esc(l) + '</p>'; }).join('') +
      (sum.equipment.length ? '<p class="ss-line">You’ll use: ' + esc(listOf(sum.equipment)) + '.</p>' : '');
    fold.innerHTML = '<div>' + listHtml(c.result.exercises) + '</div>';
    fold.classList.toggle('is-open', S.details);
    toggle.setAttribute('aria-expanded', String(S.details));
    toggle.firstChild.textContent = S.details ? 'Hide exercises' : 'See exercises';
  }

  function choose(group, id) {
    if (!S || S.starting) return;
    if (group === 'length') {
      var min = parseInt(id, 10);
      if (min === S.min || !S.options.some(function (o) { return o.min === min && o.ok; })) return;
      S.min = min; S.notice = '';
      S.choice = build(min);
      mark('length', id);
      keepLength(min);
      var n = $('.ss-notice'); if (n) n.remove();
      drawPreview();
    } else if (group === 'place') {
      if (id === S.place) return;
      S.setup = id;
      settle(S.min == null ? S.cfg.preferred : S.min);
      focusOption('place', id);
    }
  }
  // Move the selection without redrawing the group, so it slides and focus stays put.
  function mark(group, id) {
    var seg = $('[data-group="' + group + '"]'), opts = seg.querySelectorAll('.ss-opt');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-id') === id;
      opts[i].setAttribute('aria-checked', String(on));
      opts[i].tabIndex = on ? 0 : -1;
      if (on) { seg.style.setProperty('--ss-i', i); seg.removeAttribute('data-none'); }
    }
  }
  function focusOption(group, id) {
    var b = $('[data-group="' + group + '"] [data-id="' + id + '"]');
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
  }

  function onClick(ev) {
    var t = ev.target.closest ? ev.target.closest('button') : null;
    if (!t || !S) return;
    var act = t.getAttribute('data-act');
    if (act === 'close') { if (!S.starting) root.MMSheet.close(doc.getElementById(OVERLAY_ID)); return; }
    if (act === 'start') { start(); return; }
    if (act === 'details' || act === 'tools') {
      S[act] = !S[act];
      t.setAttribute('aria-expanded', String(S[act]));
      doc.getElementById(t.getAttribute('aria-controls')).classList.toggle('is-open', S[act]);
      if (act === 'details') t.firstChild.textContent = S.details ? 'Hide exercises' : 'See exercises';
      return;
    }
    var item = t.getAttribute('data-item');
    if (item) {
      if (S.starting) return;
      var at = S.equipment.indexOf(item);
      S.edited = true;
      S.setup = S.place;      // today's equipment is for this place; it never moves the workout elsewhere
      if (at < 0) S.equipment.push(item); else S.equipment.splice(at, 1);
      settle(S.min == null ? S.cfg.preferred : S.min);
      var again = $('[data-item="' + item + '"]'); if (again) again.focus({ preventScroll: true });
      return;
    }
    if (t.getAttribute('role') === 'radio') choose(t.parentNode.getAttribute('data-group'), t.getAttribute('data-id'));
  }

  // The radio pattern: one tab stop per group, arrows move between the options that can be chosen.
  function onKey(ev) {
    var t = ev.target;
    if (!t || !t.getAttribute || t.getAttribute('role') !== 'radio') return;
    var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    ev.preventDefault();
    var opts = Array.prototype.filter.call(t.parentNode.querySelectorAll('.ss-opt'), function (o) { return o.getAttribute('aria-disabled') !== 'true'; });
    if (!opts.length) return;
    var next = opts[(opts.indexOf(t) + step + opts.length) % opts.length];
    var group = t.parentNode.getAttribute('data-group'), id = next.getAttribute('data-id');
    choose(group, id);
    focusOption(group, id);
  }

  function busy(on) {
    var b = $('[data-act="start"]');
    if (!b) return;
    b.disabled = on;
    b.setAttribute('aria-busy', String(on));
    b.firstChild.textContent = on ? 'Starting…' : 'Start Workout';
  }

  // One Start per sheet: the first tap wins and later ones do nothing until it is settled.
  function start() {
    var s = S;
    if (!s || s.starting || !s.choice || s.choice.status !== 'ready') return;
    s.starting = true;
    busy(true);
    var old = $('.ss-alert'); if (old) old.remove();
    var c = s.choice, today = kit();
    Promise.resolve().then(function () {
      return s.cfg.onStart({ min: s.min, setup: c.setup == null ? s.setup : c.setup, equipment: today, name: c.name || s.cfg.title,
        result: c.result, signature: signature(c.result.exercises) });
    }).catch(function () { return {}; }).then(function (out) {
      s.starting = false;
      if (out && out.ok) {
        s.started = true;
        if (S === s) root.MMSheet.close(doc.getElementById(OVERLAY_ID));
        return;
      }
      if (S !== s) {         // closed meanwhile and nothing was started; the page has said why
        if (typeof s.cfg.onClose === 'function') s.cfg.onClose('failed', out && out.message);
        return;
      }
      busy(false);
      if (out && out.refresh) settle(s.min == null ? s.cfg.preferred : s.min);
      if (out && out.message) showProblem(out.message);
    });
  }
  function showProblem(message) {
    var foot = $('.ss-foot'), p = $('.ss-alert');
    if (!foot) return;
    if (!p) { p = doc.createElement('p'); p.className = 'ss-alert'; p.setAttribute('role', 'alert'); foot.insertBefore(p, foot.firstChild); }
    p.textContent = message;
  }

  /* ── The sheet in history ────────────────────────────────────────────────
   * A sheet with an address gets one history entry on top of the page it opened on. Back (also the iOS edge
   * swipe) removes the sheet and shows that page; closing the sheet any other way takes the entry away again.
   * Forward, or a reload while it is open, shows the same workout at the same length (`onReturn`). */
  var goingBack = null;        // { done, promise } while our own history.back() is on its way
  var onReturn = null;
  function entry() { try { return (root.history.state && root.history.state.mmPreview) || null; } catch (e) { return null; } }
  function setEntry(address, push) {
    var state = Object.assign({}, root.history.state, { mmPreview: address });
    if (!address) delete state.mmPreview;
    try { root.history[push ? 'pushState' : 'replaceState'](state, ''); } catch (e) { /* the sheet works without it */ }
  }
  function addEntry(address) { setEntry(address, !entry()); }     // reopened by Forward or a reload: already there
  function keepLength(min) { var a = entry(); if (a) setEntry(Object.assign({}, a, { min: min }), false); }
  function dropEntry() {
    if (!entry() || goingBack || leaving) return;
    goingBack = {};
    goingBack.promise = new Promise(function (done) { goingBack.done = done; });
    root.history.back();
  }
  // Opening waits for an entry that is still being taken away, so a quick close and reopen keeps one entry.
  function settled() { return goingBack ? goingBack.promise : Promise.resolve(); }
  function closeForHistory() {
    if (!S) return;
    S.starting = false;
    root.MMSheet.close(doc.getElementById(OVERLAY_ID), 'history');
  }
  function onPop() {
    if (goingBack) { var g = goingBack; goingBack = null; g.done(); return; }
    if (S && !entry()) closeForHistory();
    else if (!S && entry() && onReturn) onReturn(entry());
  }
  // Leaves for another page. The sheet's entry is replaced, so Back from there is the page under the sheet.
  var leaving = false;
  function leaveFor(url) {
    leaving = true;
    root.location[entry() ? 'replace' : 'assign'](url);
  }
  if (doc && root.addEventListener) {
    root.addEventListener('popstate', onPop);
    root.addEventListener('pageshow', function (ev) {      // restored whole after a Start left this page
      if (!ev.persisted) return;
      leaving = false;
      if (goingBack) { var g = goingBack; goingBack = null; g.done(); }
      if (S && !entry()) closeForHistory();
    });
  }

  /* The address of a sheet opened by a link (?program=&session=). Once the sheet is over, a reload must
   * not open it again; closing it without starting goes back to the screen the person came from. */
  var PAGE = 'workout.html';
  function clearAddress() { try { root.history.replaceState(root.history.state, '', PAGE); } catch (e) { /* address unchanged */ } }
  function cameFromApp(referrer, origin) {
    try {
      var from = new URL(referrer);
      return from.origin === origin && !/\/workout(\.html)?$/.test(from.pathname);
    } catch (e) { return false; }
  }
  function canLeave() { return cameFromApp(doc.referrer, root.location.origin) && root.history.length > 1; }
  function leave() {
    if (!canLeave()) { clearAddress(); return false; }
    root.history.back();
    return true;
  }

  var api = { LENGTHS: LENGTHS, signature: signature, lengthOptions: lengthOptions, defaultLength: defaultLength,
    muscleLabel: muscleLabel, targetMuscles: targetMuscles, summarize: summarize, compare: compare, walkName: walkName,
    target: target, eachSide: eachSide, lengthHtml: lengthHtml, previewHtml: previewHtml, listHtml: listHtml, choiceHtml: choiceHtml,
    clearAddress: clearAddress, cameFromApp: cameFromApp, canLeave: canLeave, leave: leave, open: open,
    isOpen: function () { return !!S; }, entry: entry, dropAddress: function () { setEntry(null, false); }, settled: settled,
    onReturn: function (fn) { onReturn = fn; }, leaveFor: leaveFor };
  root.SessionSetup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
