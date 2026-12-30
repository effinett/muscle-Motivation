/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Weight Tracking (shared logic)
 *
 * One source of truth for body-weight queries, stats, the SVG trend chart and
 * the shared Log/Edit Weight modal. Used by app.html (dashboard) and
 * weight-history.html. No external dependencies.
 *
 * Storage: public.body_weight_logs — one row per (user_id, logged_on).
 * Weight is stored and displayed in LBS to match the rest of the app.
 * ──────────────────────────────────────────────────────────────────────── */

/* ── small helpers ─────────────────────────────────────────────────────── */
function wlEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// Local-time YYYY-MM-DD (avoids UTC off-by-one from toISOString()).
function wlToday() {
  var d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Parse a date-only string into a LOCAL Date (no timezone shift).
function wlParseDate(dateStr) {
  var p = String(dateStr).split('-');
  return new Date(+p[0], (+p[1]) - 1, +p[2]);
}

function wlFmtDate(dateStr) {
  return wlParseDate(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function wlFmtDateLong(dateStr) {
  return wlParseDate(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function wlRound1(n) { return Math.round(n * 10) / 10; }
function wlFmtWeight(n) { return wlRound1(+n) + ' lbs'; }

/* ── data access (exact Supabase queries) ──────────────────────────────── */
async function wlFetchLogs(userId, limit) {
  try {
    var q = supabaseClient
      .from('body_weight_logs')
      .select('id, weight_lbs, logged_on, note')
      .eq('user_id', userId)
      .order('logged_on', { ascending: false });
    if (limit) q = q.limit(limit);
    var res = await q;
    if (res.error) throw res.error;
    return res.data || [];
  } catch (e) {
    console.error('wlFetchLogs error:', e);
    return [];
  }
}

async function wlUpsert(userId, weightLbs, loggedOn, note) {
  return await supabaseClient
    .from('body_weight_logs')
    .upsert(
      {
        user_id: userId,
        weight_lbs: weightLbs,
        logged_on: loggedOn,
        note: note || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,logged_on' }
    )
    .select()
    .single();
}

async function wlDelete(id) {
  return await supabaseClient.from('body_weight_logs').delete().eq('id', id);
}

// Mirror profiles.weight_lbs to the most recent weigh-in so the dashboard,
// profile and calculator stay consistent. body_weight_logs remains the source
// of truth for history. If no logs remain, the profile is left unchanged.
// NEVER touches calorie/macro targets — Recalculate Goals owns those.
async function wlSyncProfileWeight(userId) {
  try {
    var res = await supabaseClient
      .from('body_weight_logs')
      .select('weight_lbs, logged_on')
      .eq('user_id', userId)
      .order('logged_on', { ascending: false })
      .limit(1);
    if (res.error) throw res.error;
    var latest = (res.data || [])[0];
    if (!latest) return null; // no logs remain — leave profiles.weight_lbs as-is

    var w = wlRound1(latest.weight_lbs);
    var upd = await supabaseClient
      .from('profiles')
      .update({ weight_lbs: w, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (upd.error) throw upd.error;

    if (window.currentProfile) window.currentProfile.weight_lbs = w;
    return w;
  } catch (e) {
    console.error('wlSyncProfileWeight error:', e);
    return null;
  }
}

/* ── stats ─────────────────────────────────────────────────────────────── */

// The real weigh-ins inside a trailing window, oldest → newest.
//
// This is the ONE definition of "recent weight history": wlStats derives
// change30 from it, and any surface that VISUALISES that change consumes the
// same rows, so a number and a chart can never describe different sets.
//
// It only ever returns rows that exist. body_weight_logs is unique on
// (user_id, logged_on) — enforced by the wlUpsert conflict target — so there is
// at most one weigh-in per day and no same-day resolution to invent here.
//
// `today` (optional YYYY-MM-DD) is the member's local date. A page omits it; a
// server must pass it, because its own clock is not in the member's time zone.
function wlRecentSeries(logs, days, today) {
  var cutoff = wlParseDate(today || wlToday());
  cutoff.setDate(cutoff.getDate() - (days || 30));
  return (logs || [])
    .filter(function (l) {
      return l && l.logged_on && isFinite(+l.weight_lbs) &&
        wlParseDate(l.logged_on) >= cutoff;
    })
    .sort(function (a, b) {
      return a.logged_on < b.logged_on ? -1 : a.logged_on > b.logged_on ? 1 : 0;
    })
    .map(function (l) {
      return { logged_on: l.logged_on, weight_lbs: +l.weight_lbs };
    });
}

// logs: array as returned by wlFetchLogs (any order). profileWeight: fallback.
function wlStats(logs, profileWeight, todayIso) {
  var desc = (logs || []).slice().sort(function (a, b) {
    return a.logged_on < b.logged_on ? 1 : a.logged_on > b.logged_on ? -1 : 0;
  });

  if (!desc.length) {
    return { count: 0, current: profileWeight != null ? +profileWeight : null, currentFromProfile: true, avg7: null, change30: null };
  }

  var current = +desc[0].weight_lbs;
  var today = wlParseDate(todayIso || wlToday());

  var sevenAgo = new Date(today); sevenAgo.setDate(sevenAgo.getDate() - 6);
  var win7 = desc.filter(function (l) { return wlParseDate(l.logged_on) >= sevenAgo; });
  var avg7 = win7.length >= 2
    ? win7.reduce(function (s, l) { return s + (+l.weight_lbs); }, 0) / win7.length
    : null;

  // Same rows, same window, same order as every consumer of wlRecentSeries —
  // ascending, so the oldest in-window weigh-in is the first element.
  var win30 = wlRecentSeries(desc, 30, todayIso);
  var change30 = win30.length >= 2 ? current - win30[0].weight_lbs : null;

  return { count: desc.length, current: current, currentFromProfile: false, avg7: avg7, change30: change30 };
}

// Signed delta pill (▲/▼). Neutral by design — direction "good/bad" depends on goal.
function wlDeltaHTML(delta) {
  if (delta == null || isNaN(delta)) return '';
  var r = wlRound1(delta);
  if (r === 0) return '<span class="wi-delta same">±0</span>';
  var up = r > 0;
  return '<span class="wi-delta ' + (up ? 'up' : 'down') + '">' + (up ? '▲' : '▼') + ' ' + Math.abs(r) + '</span>';
}

function wlChangeStr(delta) {
  if (delta == null || isNaN(delta)) return '—';
  var r = wlRound1(delta);
  return (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r) + ' lbs';
}

/* ── dependency-free SVG trend chart ───────────────────────────────────── */
// Generic over the y column: opts.yField (default 'weight_lbs'), opts.ariaLabel,
// opts.gradId (unique per chart when several render on one page). Rows must
// carry logged_on. Existing weight callers pass no opts and are unchanged.
//
// ONE renderer, every size. A caller may draw a COMPACT version of this chart, so
// what varies is presentation only — box, padding, label size, marker size —
// never what the chart means. Data, scaling, point selection and the x/y
// mapping below are shared, so the small chart and the large one can never tell
// different stories. Every default reproduces the full chart byte for byte, so
// the Progress page is unaffected by the parameterisation.
//
// opts.sparkline strips the surroundings (labels, area, per-entry markers) for
// Home's small trend line. It returns before any of that is built, so it still
// shares every coordinate with the full chart.
//
// opts.axis is the Progress look: dashed guides at the high, middle and low
// value, readable labels on the right, and an emphasised latest entry. Pass the
// container's real width with it, so type is drawn at its true size on a phone.
//
// Colour comes from `currentColor`, set by whichever container the chart is
// dropped into, so a future user-selectable accent flows through both sizes.
// The neutral label grey is chrome, not accent, and stays fixed.
function wlChartSVG(logs, opts) {
  opts = opts || {};
  var w = opts.width || 640, h = opts.height || 200;
  var pad = opts.pad != null ? opts.pad : 30;
  var labelSize = opts.labelSize || 11;
  var dotR = opts.dotRadius != null ? opts.dotRadius : 2.6;
  var strokeW = opts.strokeWidth != null ? opts.strokeWidth : 2.5;
  var yField = opts.yField || 'weight_lbs';
  var gradId = opts.gradId || 'wlgrad';

  var pts = (logs || []).slice().sort(function (a, b) {
    return a.logged_on < b.logged_on ? -1 : a.logged_on > b.logged_on ? 1 : 0;
  });
  if (pts.length < 2) return '';

  // x is a CALENDAR-day position. Date.UTC has no DST, so a span that crosses
  // a clock change stays whole days; local midnights there are 23h/25h apart.
  var xs = pts.map(function (p) {
    var d = wlParseDate(p.logged_on);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  });
  var ys = pts.map(function (p) { return +p[yField]; });
  var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
  var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
  if (minY === maxY) { minY -= 1; maxY += 1; }
  var rangeY = maxY - minY;
  minY -= rangeY * 0.12; maxY += rangeY * 0.12; rangeY = maxY - minY;

  // The axis labels need a gutter on the right and nothing above the line, so
  // the plot fills the space the plain chart keeps for its left-hand labels.
  var axis = !!opts.axis;
  var gutter = axis ? Math.round(labelSize * 3.8) : pad;
  var left = axis ? 4 : pad, top = axis ? 2 : pad;
  var plotW = w - left - gutter, plotH = h - top - pad;
  function X(t) { return left + (maxX === minX ? plotW / 2 : (t - minX) / (maxX - minX) * plotW); }
  function Y(v) { return top + (1 - (v - minY) / rangeY) * plotH; }

  var line = pts.map(function (p, i) {
    return (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(ys[i]).toFixed(1);
  }).join(' ');
  var area = line + ' L ' + X(maxX).toFixed(1) + ' ' + (top + plotH).toFixed(1) +
             ' L ' + X(minX).toFixed(1) + ' ' + (top + plotH).toFixed(1) + ' Z';
  var dots = pts.map(function (p, i) {
    return '<circle cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(ys[i]).toFixed(1) + '" r="' + dotR + '" fill="currentColor"/>';
  }).join('');

  // Sparkline: the same points, scaling and calendar spacing with nothing
  // around the line. Only the latest weigh-in keeps its marker.
  if (opts.sparkline) {
    var end = pts.length - 1;
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h +
      '" aria-hidden="true" focusable="false">' +
      '<path d="' + line + '" fill="none" stroke="currentColor" stroke-width="' + strokeW +
      '" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + X(xs[end]).toFixed(1) + '" cy="' + Y(ys[end]).toFixed(1) +
      '" r="' + dotR + '" fill="currentColor"/></svg>';
  }

  var hi = Math.max.apply(null, ys), lo = Math.min.apply(null, ys);

  // A chart that sits inside its own labelled control announces the control,
  // not a wall of coordinates — so the drawing can opt out of the a11y tree.
  var a11y = opts.decorative
    ? 'aria-hidden="true" focusable="false"'
    : 'role="img" aria-label="' + wlEsc(opts.ariaLabel || 'Weight trend') + '"';

  function svg(marks) {
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block" ' + a11y + '>' +
      '<defs><linearGradient id="' + wlEsc(gradId) + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="currentColor" stop-opacity="0.32"/>' +
      '<stop offset="100%" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      marks + '</svg>';
  }
  var areaPath = '<path d="' + area + '" fill="url(#' + wlEsc(gradId) + ')"/>';
  var linePath = '<path d="' + line + '" fill="none" stroke="currentColor" stroke-width="' + strokeW +
    '" stroke-linejoin="round" stroke-linecap="round"/>';

  function axisText(x, y, text, anchor) {
    return '<text x="' + x + '" y="' + y + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') +
      ' style="fill:var(--mm-text-secondary,#B6B6B8)" font-size="' + labelSize +
      '" font-family="Barlow,sans-serif">' + text + '</text>';
  }
  if (axis) {
    var last = pts.length - 1;
    var guide = function (v) {
      return '<line x1="' + left + '" x2="' + (left + plotW) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) +
        '" style="stroke:var(--mm-line-strong,#3A3A3A)" stroke-dasharray="4 6"/>' +
        axisText(w, (Y(v) + labelSize * 0.35).toFixed(1), (+v).toFixed(1), 'end');
    };
    // A flat series has one value to name, not three.
    var guides = (hi === lo ? [hi] : [hi, (hi + lo) / 2, lo]).map(guide).join('');
    // Past a month of entries the markers would merge into a second line.
    var marks = pts.map(function (p, i) {
      if (i !== last && pts.length > 31) return '';
      return '<circle cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(ys[i]).toFixed(1) + '" r="' +
        (i === last ? 4.5 : 2.2) + '" fill="currentColor"' +
        (i === last ? ' stroke="currentColor" stroke-opacity="0.28" stroke-width="9"' : '') + '/>';
    }).join('');
    return svg(guides + areaPath + linePath + marks +
      axisText(0, h - 4, wlEsc(wlFmtDate(pts[0].logged_on))) +
      axisText(left + plotW, h - 4, wlEsc(wlFmtDate(pts[last].logged_on)), 'end'));
  }

  // Label offsets track the label SIZE rather than being fixed pixel constants.
  // At the default 11px these round to the original 5 / 14 / 8, so the full
  // chart is unchanged; at a larger compact size the rows move apart with the
  // type instead of overlapping it. The caller must keep
  // `pad > below + bottom`, or the low-value label would land on the dates.
  var above = Math.round(labelSize * 5 / 11);
  var below = Math.round(labelSize * 14 / 11);
  var bottom = Math.round(labelSize * 8 / 11);
  function label(x, y, text, anchor) {
    return '<text x="' + x + '" y="' + y + '"' +
      (anchor ? ' text-anchor="' + anchor + '"' : '') +
      ' fill="#666" font-size="' + labelSize +
      '" font-family="Barlow,sans-serif">' + text + '</text>';
  }
  var yLabels =
    label(6, (Y(hi) - above).toFixed(1), wlRound1(hi)) +
    label(6, (Y(lo) + below).toFixed(1), wlRound1(lo));
  var xLabels =
    label(pad, h - bottom, wlEsc(wlFmtDate(pts[0].logged_on))) +
    label(w - pad, h - bottom, wlEsc(wlFmtDate(pts[pts.length - 1].logged_on)), 'end');

  return svg(areaPath + linePath + dots + yLabels + xLabels);
}

/* ── shared Log / Edit Weight modal ────────────────────────────────────── */
// Requires the modal markup (see wlModalMarkup) present on the page, a
// showToast(msg) helper, and an optional window.onWeightSaved() refresh hook.
function wlOpenModal(prefill) {
  prefill = prefill || {};
  var dateEl = document.getElementById('wlDate');
  dateEl.max = wlToday();
  dateEl.value = prefill.logged_on || wlToday();
  document.getElementById('wlWeight').value = prefill.weight_lbs != null ? prefill.weight_lbs : '';
  document.getElementById('wlNote').value = prefill.note || '';
  document.getElementById('wlModalTitle').textContent = prefill.logged_on ? 'Edit Weigh-In' : 'Log Weight';
  MMSheet.open(document.getElementById('weightModal'), { initialFocus: '#wlWeight' });
}

// Phase 4.3.5C — opened through the shared overlay primitive (mm-sheet.js),
// which owns background scroll locking, Escape, backdrop dismissal and focus
// capture/restore. The modal's own markup and styling are unchanged.
function wlCloseModal() { MMSheet.close(document.getElementById('weightModal')); }

async function wlSave() {
  var weight = parseFloat(document.getElementById('wlWeight').value);
  var date = document.getElementById('wlDate').value || wlToday();
  var note = document.getElementById('wlNote').value.trim();

  if (!weight || weight < 50 || weight > 1000) { showToast('Enter a valid weight (50–1000 lbs).'); return; }
  if (date > wlToday()) { showToast("Date can't be in the future."); return; }

  var btn = document.getElementById('wlSaveBtn');
  btn.disabled = true;
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session.user.id;
    var res = await wlUpsert(uid, wlRound1(weight), date, note);
    if (res.error) throw res.error;
    await wlSyncProfileWeight(uid); // keep profiles.weight_lbs on the latest weigh-in
    wlCloseModal();
    showToast('Weight logged!');
    // PWA install onboarding (Phase 4.3.3): emit only AFTER a confirmed
    // body_weight_logs write. Narrow signal — no body-metric value is included.
    try { window.dispatchEvent(new CustomEvent('mm:pwa-value', { detail: { type: 'loggedWeight' } })); } catch (e) {}
    if (typeof window.onWeightSaved === 'function') await window.onWeightSaved();
  } catch (err) {
    console.error('wlSave error:', err);
    showToast('Error saving — try again.');
  } finally {
    btn.disabled = false;
  }
}

/* Node (AI-coach route / offline tests): export the PURE helpers only.
   Guarded so browsers never see `module`. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    wlEsc: wlEsc, wlToday: wlToday, wlParseDate: wlParseDate,
    wlFmtDate: wlFmtDate, wlRound1: wlRound1,
    wlStats: wlStats, wlChangeStr: wlChangeStr, wlChartSVG: wlChartSVG,
    wlRecentSeries: wlRecentSeries,
  };
}

// Reusable modal markup (kept identical on every page that logs weight).
function wlModalMarkup() {
  return '' +
  '<div class="modal-overlay" id="weightModal">' +
    '<div class="modal-box">' +
      '<div class="modal-header">' +
        '<div class="modal-title" id="wlModalTitle">Log Weight</div>' +
        '<button class="modal-close" onclick="wlCloseModal()">✕</button>' +
      '</div>' +
      '<div class="field-group">' +
        '<label class="field-label">Weight (lbs)</label>' +
        '<input type="number" id="wlWeight" inputmode="decimal" step="0.1" min="50" max="1000" placeholder="e.g. 184.5">' +
      '</div>' +
      '<div class="field-group">' +
        '<label class="field-label">Date</label>' +
        '<input type="date" id="wlDate">' +
      '</div>' +
      '<div class="field-group">' +
        '<label class="field-label">Note <span class="field-optional">(optional)</span></label>' +
        '<input type="text" id="wlNote" maxlength="120" placeholder="e.g. morning, after workout">' +
      '</div>' +
      '<button class="btn-calc" id="wlSaveBtn" onclick="wlSave()">Save Weigh-In</button>' +
    '</div>' +
  '</div>';
}
