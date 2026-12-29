/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Body Metrics (shared logic)  ·  Phase 4.0
 *
 * Body fat: queries, stats and the Log/Edit modal. Body measurements: the
 * window and change figures the Coach snapshot reads (snapshot.js); the page
 * itself uses body-measures.js, body-store.js and body-progress.js.
 * Loads AFTER weight.js and reuses its helpers (wlToday, wlParseDate, wlRound1).
 *
 * Storage (one row per user_id + logged_on, client upserts on conflict):
 *   public.body_fat_logs     — body_fat_pct, note
 * ──────────────────────────────────────────────────────────────────────── */

/* ── body fat: data access ─────────────────────────────────────────────── */
async function bfFetchLogs(userId, limit) {
  try {
    var q = supabaseClient
      .from('body_fat_logs')
      .select('id, body_fat_pct, logged_on, note')
      .eq('user_id', userId)
      .order('logged_on', { ascending: false });
    if (limit) q = q.limit(limit);
    var res = await q;
    if (res.error) throw res.error;
    return res.data || [];
  } catch (e) {
    console.error('bfFetchLogs error:', e);
    return [];
  }
}

async function bfUpsert(userId, pct, loggedOn, note) {
  return await supabaseClient
    .from('body_fat_logs')
    .upsert(
      {
        user_id: userId,
        body_fat_pct: pct,
        logged_on: loggedOn,
        note: note || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,logged_on' }
    )
    .select()
    .single();
}

async function bfDelete(id) {
  return await supabaseClient.from('body_fat_logs').delete().eq('id', id);
}

// Mirror profiles.body_fat_pct to the most recent log (same contract as
// wlSyncProfileWeight): Recalculate Goals reads it, and calcBMR switches to
// the lean-mass formula when it's present. History stays the source of truth.
// NEVER touches calorie/macro targets. No logs left → profile unchanged.
async function bfSyncProfileBodyFat(userId) {
  try {
    var res = await supabaseClient
      .from('body_fat_logs')
      .select('body_fat_pct, logged_on')
      .eq('user_id', userId)
      .order('logged_on', { ascending: false })
      .limit(1);
    if (res.error) throw res.error;
    var latest = (res.data || [])[0];
    if (!latest) return null;

    var pct = wlRound1(latest.body_fat_pct);
    var upd = await supabaseClient
      .from('profiles')
      .update({ body_fat_pct: pct, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (upd.error) throw upd.error;

    if (window.currentProfile) window.currentProfile.body_fat_pct = pct;
    return pct;
  } catch (e) {
    console.error('bfSyncProfileBodyFat error:', e);
    return null;
  }
}

/* ── body fat: stats (same shape wlStats returns, for the snapshot layer) ── */
function bfStats(logs, profileBf) {
  var desc = (logs || []).slice().sort(function (a, b) {
    return a.logged_on < b.logged_on ? 1 : a.logged_on > b.logged_on ? -1 : 0;
  });
  if (!desc.length) {
    return { count: 0, current: profileBf != null ? +profileBf : null, currentFromProfile: true, change30: null };
  }
  var current = +desc[0].body_fat_pct;
  var today = wlParseDate(wlToday());
  var thirtyAgo = new Date(today); thirtyAgo.setDate(thirtyAgo.getDate() - 30);
  var win30 = desc.filter(function (l) { return wlParseDate(l.logged_on) >= thirtyAgo; });
  var change30 = win30.length >= 2 ? current - (+win30[win30.length - 1].body_fat_pct) : null;
  return { count: desc.length, current: current, currentFromProfile: false, change30: change30 };
}

/* ── body fat: shared Log / Edit modal ─────────────────────────────────── */
// Requires bfModalMarkup() mounted, showToast(msg), optional window.onBodyFatSaved().
function bfOpenModal(prefill) {
  prefill = prefill || {};
  var dateEl = document.getElementById('bfDate');
  dateEl.max = wlToday();
  dateEl.value = prefill.logged_on || wlToday();
  document.getElementById('bfPct').value = prefill.body_fat_pct != null ? prefill.body_fat_pct : '';
  document.getElementById('bfNote').value = prefill.note || '';
  document.getElementById('bfModalTitle').textContent = prefill.logged_on ? 'Edit Body Fat' : 'Log Body Fat';
  MMSheet.open(document.getElementById('bfModal'), { initialFocus: '#bfPct' });
}

// Phase 4.3.5C — opened through the shared overlay primitive (mm-sheet.js),
// which owns background scroll locking, Escape, backdrop dismissal and focus
// capture/restore. The modal's own markup and styling are unchanged.
function bfCloseModal() { MMSheet.close(document.getElementById('bfModal')); }

async function bfSave() {
  var pct = parseFloat(document.getElementById('bfPct').value);
  var date = document.getElementById('bfDate').value || wlToday();
  var note = document.getElementById('bfNote').value.trim();

  if (!pct || pct <= 0 || pct >= 75) { showToast('Enter a valid body fat % (1–74).'); return; }
  if (date > wlToday()) { showToast("Date can't be in the future."); return; }

  var btn = document.getElementById('bfSaveBtn');
  btn.disabled = true;
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session.user.id;
    var res = await bfUpsert(uid, wlRound1(pct), date, note);
    if (res.error) throw res.error;
    await bfSyncProfileBodyFat(uid); // keep profiles.body_fat_pct on the latest log
    bfCloseModal();
    showToast('Body fat logged!');
    if (typeof window.onBodyFatSaved === 'function') await window.onBodyFatSaved();
  } catch (err) {
    console.error('bfSave error:', err);
    showToast('Error saving — try again.');
  } finally {
    btn.disabled = false;
  }
}

function bfModalMarkup() {
  return '' +
  '<div class="modal-overlay" id="bfModal">' +
    '<div class="modal-box">' +
      '<div class="modal-header">' +
        '<div class="modal-title" id="bfModalTitle">Log Body Fat</div>' +
        '<button class="modal-close" onclick="bfCloseModal()">✕</button>' +
      '</div>' +
      '<div class="field-group">' +
        '<label class="field-label">Body Fat (%)</label>' +
        '<input type="number" id="bfPct" inputmode="decimal" step="0.1" min="1" max="74" placeholder="e.g. 18.5">' +
      '</div>' +
      '<div class="field-group">' +
        '<label class="field-label">Date</label>' +
        '<input type="date" id="bfDate">' +
      '</div>' +
      '<div class="field-group">' +
        '<label class="field-label">Note <span class="field-optional">(optional)</span></label>' +
        '<input type="text" id="bfNote" maxlength="120" placeholder="e.g. smart scale, caliper">' +
      '</div>' +
      '<button class="btn-calc" id="bfSaveBtn" onclick="bfSave()">Save Body Fat</button>' +
    '</div>' +
  '</div>';
}

/* ── measurements: the Coach snapshot's read ──────────────────────────── */
// Home and the Coach only (snapshot.js). The Progress page reads through body-store.js.
async function msFetchLogs(userId, limit) {
  try {
    var q = supabaseClient
      .from('measurement_logs')
      .select('id, logged_on, waist_in, neck_in, shoulders_in, chest_in, hips_in, arm_in, thigh_in, note')
      .eq('user_id', userId)
      .order('logged_on', { ascending: false });
    if (limit) q = q.limit(limit);
    var res = await q;
    if (res.error) throw res.error;
    return res.data || [];
  } catch (e) {
    console.error('msFetchLogs error:', e);
    return [];
  }
}

/* ── measurements: per-site series + stats ─────────────────────────────── */
// Rows that have this site filled — chartable directly via wlChartSVG(yField).
function msSiteSeries(logs, siteKey) {
  return (logs || []).filter(function (l) { return l[siteKey] != null; });
}

// One site over a trailing window (days; falsy = everything), oldest → newest.
// The ONE definition of "this site over N days": the number and the chart both
// read it, so they always describe the same entries. `change` runs from the
// first entry in the window to the last and `spanDays` is the real time between
// them, which is what the page says instead of the window's nominal length.
function msWindow(logs, siteKey, days) {
  var cutoff = null;
  if (days) {
    cutoff = wlParseDate(wlToday());
    cutoff.setDate(cutoff.getDate() - days);
  }
  var rows = msSiteSeries(logs, siteKey).filter(function (l) {
    return !cutoff || wlParseDate(l.logged_on) >= cutoff;
  }).sort(function (a, b) {
    return a.logged_on < b.logged_on ? -1 : a.logged_on > b.logged_on ? 1 : 0;
  });
  if (rows.length < 2) return { rows: rows, change: null, spanDays: null };
  var first = rows[0], last = rows[rows.length - 1];
  return {
    rows: rows,
    change: +last[siteKey] - +first[siteKey],
    spanDays: Math.round((wlParseDate(last.logged_on) - wlParseDate(first.logged_on)) / 86400000),
  };
}

function msStats(logs, siteKey) {
  var desc = msSiteSeries(logs, siteKey).slice().sort(function (a, b) {
    return a.logged_on < b.logged_on ? 1 : a.logged_on > b.logged_on ? -1 : 0;
  });
  if (!desc.length) return { count: 0, current: null, change30: null };
  return {
    count: desc.length,
    current: +desc[0][siteKey],
    change30: msWindow(desc, siteKey, 30).change,
  };
}

/* Node (AI-coach route / offline tests): export the PURE helpers only.
   Guarded so browsers never see `module`. In Node, wl* helpers come from
   requiring weight.js (browser gets them from script order). */
if (typeof module !== 'undefined' && module.exports) {
  var _wlNode = require('./weight.js');
  if (typeof wlToday === 'undefined') {
    var wlToday = _wlNode.wlToday, wlParseDate = _wlNode.wlParseDate, wlRound1 = _wlNode.wlRound1;
  }
  module.exports = {
    bfStats: bfStats, msStats: msStats, msSiteSeries: msSiteSeries, msWindow: msWindow,
  };
}
