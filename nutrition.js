/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Nutrition Tracking (shared logic)
 *
 * One source of truth for food-log queries, daily totals, and the shared
 * Add / Edit Food modal. Used by nutrition.html (full logger) and app.html
 * (dashboard summary). REQUIRES food-core.js (the shared food-resolution
 * core, Phase 4.2.1) loaded first — pure resolution logic lives there.
 *
 * Storage:
 *   public.foods      — reusable food definitions (default per-serving macros).
 *   public.food_logs  — one row per logged entry; macros are a SNAPSHOT
 *                       (per-serving × servings) so editing a food later or
 *                       deleting it never rewrites history.
 *
 * IMPORTANT: nutrition logging NEVER writes profiles targets (calories/macros).
 * Those are owned exclusively by Recalculate Goals — same rule as weight.js.
 * ──────────────────────────────────────────────────────────────────────── */

/* ── small helpers ─────────────────────────────────────────────────────── */
function nuEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// Local-time YYYY-MM-DD (avoids UTC off-by-one from toISOString()).
function nuToday() {
  var d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Parse a date-only string into a LOCAL Date (no timezone shift).
function nuParseDate(dateStr) {
  var p = String(dateStr).split('-');
  return new Date(+p[0], (+p[1]) - 1, +p[2]);
}

function nuFmtDateLong(dateStr) {
  return nuParseDate(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// Rounding + macro scaling (nuRound, nuRound1, nuScaleMacros) live in
// food-core.js — loaded before this file on every page and in the tests.

// Known-inaccurate external foods (food-quarantine.js). If its script is
// unavailable, do not reuse identifiable external foods without the check.
// A genuinely manual entry without external provenance remains available.
function nuQuarantineReady() { return typeof nqIsQuarantined === 'function'; }
function nuQuarantineMessage() {
  return nuQuarantineReady() ? 'This food has a data issue. Search for another food.'
    : 'Food safety checks are unavailable. Reload and try again; manual entry is still available.';
}
function nuExternalIdentity(food) {
  if (!food || typeof food !== 'object') return false;
  return [food, food.raw_food, food.raw_source_data, food.raw].some(function (o) {
    if (!o || typeof o !== 'object') return false;
    return ['usda_fdc_id', 'fdc_id', 'fdcId', 'gtin_upc', 'gtinUpc'].some(function (k) {
      return o[k] != null && String(o[k]) !== '';
    }) || (typeof o.food_key === 'string' && /^(usda|gtin):/.test(o.food_key))
      || /^(usda|openfoodfacts|off)$/i.test(String(o.source || ''));
  });
}
function nuQuarantined(o) {
  return nuQuarantineReady() ? nqIsQuarantined(o) : nuExternalIdentity(o);
}

var NU_MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
var NU_MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };

/* ── data access (exact Supabase queries) ──────────────────────────────── */
async function nuFetchLogs(userId, date) {
  try {
    var res = await supabaseClient
      .from('food_logs')
      // Identity columns (source…serving_unit) ride along so edit mode can keep a
      // USDA food's identity for favorites — cheap text columns, no raw payload.
      // serving_description rides along (Phase 4.2.8) so the compact daily-log
      // row can show the portion and keep an ESTIMATED portion visibly estimated.
      .select('id, food_id, name, date, meal, servings, calories, protein, carbs, fat, source, usda_fdc_id, brand, gtin_upc, serving_amount, serving_unit, serving_description' +
        // Write-boundary columns exist only after its (pending) migrations; requested only with its flag.
        (typeof window !== 'undefined' && window.NU_WRITE_BOUNDARY === true ? ', edit_revision, values_modified, grams, fiber, sugar' : ''))
      .eq('user_id', userId)
      .eq('date', date)
      .order('created_at', { ascending: true });
    if (res.error) throw res.error;
    return res.data || [];
  } catch (e) {
    console.error('nuFetchLogs error:', e);
    return [];
  }
}

// Fetch the user's recently-saved foods (per-serving defaults), newest first.
// Powers the quick-add chips in the Add Food modal. food_logs stays the source
// of truth for logged history — this is reuse convenience only.
async function nuFetchRecentFoods(userId, limit) {
  try {
    var res = await supabaseClient
      .from('foods')
      .select('id, name, default_calories, default_protein, default_carbs, default_fat, usda_fdc_id, brand, serving_description, default_fiber, default_sugar')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(limit || 12);
    if (res.error) throw res.error;
    return (res.data || []).filter(function (f) { return !nuQuarantined(f); });
  } catch (e) {
    console.error('nuFetchRecentFoods error:', e);
    return [];
  }
}

// Upsert the reusable food definition (per-serving defaults). Returns its id, or
// null on failure — a null food_id is fine, the log still stores its own snapshot.
// `src` (optional) carries USDA provenance so a saved food remembers its origin.
//
// Identity differs by source:
//   • USDA foods → (user_id, source='usda', usda_fdc_id). Never name alone, so the
//     same FDC id maps to ONE record that barcode/voice/photo/AI can all reuse.
//   • Manual foods → (user_id, name), the existing behavior.
// USDA uses select-then-write (not ON CONFLICT) so the partial unique index works
// without tripping the "no matching constraint" pitfall.
async function nuUpsertFood(userId, food, src) {
  try {
    var base = {
      default_calories: food.calories,
      default_protein: food.protein,
      default_carbs: food.carbs,
      default_fat: food.fat,
      updated_at: new Date().toISOString(),
    };

    if (src && src.usda_fdc_id != null) {
      var fdc = String(src.usda_fdc_id);
      var payload = Object.assign({}, base, {
        name: food.name,
        source: 'usda',
        brand: src.brand || null,
        usda_fdc_id: fdc,
        serving_description: src.serving_description || null,
        default_fiber: src.fiber != null ? src.fiber : null,
        default_sugar: src.sugar != null ? src.sugar : null,
      });

      // Reuse the existing record for this FDC id if we already have one.
      var found = await supabaseClient
        .from('foods')
        .select('id')
        .eq('user_id', userId).eq('source', 'usda').eq('usda_fdc_id', fdc)
        .limit(1).maybeSingle();
      if (found.error) throw found.error;

      if (found.data && found.data.id) {
        var upd = await supabaseClient
          .from('foods').update(payload).eq('id', found.data.id).select('id').single();
        if (upd.error) throw upd.error;
        return upd.data ? upd.data.id : found.data.id;
      }
      var ins = await supabaseClient
        .from('foods').insert(Object.assign({ user_id: userId }, payload)).select('id').single();
      if (ins.error) throw ins.error;
      return ins.data ? ins.data.id : null;
    }

    // Manual food: identity by name (existing behavior). Leave source columns at
    // their defaults so we never stamp a manual save over real provenance.
    var manual = Object.assign({ user_id: userId, name: food.name }, base);
    var res = await supabaseClient
      .from('foods')
      .upsert(manual, { onConflict: 'user_id,name' }) // matches the plain unique index on (user_id, name)
      .select('id')
      .single();
    if (res.error) throw res.error;
    return res.data ? res.data.id : null;
  } catch (e) {
    // Non-fatal: the log itself carries a full snapshot, so we proceed without a food_id.
    console.error('nuUpsertFood error:', e);
    return null;
  }
}

// Save a log entry. Macros passed in are PER SERVING; we store the multiplied snapshot.
// If id is provided, updates that row; otherwise inserts a new one.
//
// entry.src (optional) is the per-serving USDA source object from a database pick.
// When present we stamp source provenance (fdc id, brand, fiber/sugar, raw payload);
// when absent on an UPDATE we leave the existing source columns untouched so editing
// a USDA-logged food's macros never erases where it came from.
/* ── "Save as my own food" (DRAFT, write-boundary flag only) ───────────────────
 * Editing a provider-sourced entry (USDA / Open Food Facts) never changes the provider food.
 * When the member changes its nutrition values, a quiet panel explains that and offers to keep
 * the edited values as a separate reusable manual food under a distinct name. No dialogs. */
// A community (Open Food Facts) source reopened WITHOUT its payload opens the editable form. If the
// member changes the values, they are the member's own (draft boundary flag): saved without the
// provider source, so personal values are never stored as Open Food Facts data.
var nu_pendingBaseline = null;
function nuPendingBaselineCapture() {
  nu_pendingBaseline = nu_pendingSource ? ['nuCalories', 'nuProtein', 'nuCarbs', 'nuFat'].map(function (id) {
    return +document.getElementById(id).value || 0;
  }) : null;
}
function nuPendingCustomized() {
  if (!nu_pendingBaseline) return false;
  return ['nuCalories', 'nuProtein', 'nuCarbs', 'nuFat'].some(function (id, i) {
    return (+document.getElementById(id).value || 0) !== nu_pendingBaseline[i];
  });
}

var NU_OWN_TEXT = {
  manual: 'You already have a food with this name — saving will update it with these values.',
  provider: 'That name belongs to a database food. Choose another name for your version.',
};
var nu_ownBaseline = null;   // per-serving values as loaded for the entry being edited
var nu_ownNoticed = null;    // name whose "already exists" note the member has seen

function nuOwnProviderLabel(src) {
  if (!src) return null;
  if (src.source === 'usda') return 'USDA';
  if (src.source === 'off') return 'Open Food Facts';
  return null;
}

function nuOwnReset(baseline) {
  nu_ownBaseline = baseline;
  nu_ownNoticed = null;
  var box = document.getElementById('nuOwnFood');
  if (!box) return;
  box.style.display = 'none';
  document.getElementById('nuOwnSave').checked = false;
  document.getElementById('nuOwnBody').style.display = 'none';
  document.getElementById('nuOwnName').value = '';
  document.getElementById('nuOwnNote').textContent = '';
}

function nuOwnCustomized() {
  if (!nu_ownBaseline) return false;
  return ['calories', 'protein', 'carbs', 'fat'].some(function (k) {
    var id = { calories: 'nuCalories', protein: 'nuProtein', carbs: 'nuCarbs', fat: 'nuFat' }[k];
    return (+document.getElementById(id).value || 0) !== (+nu_ownBaseline[k] || 0);
  });
}

// Show the panel only for an edited provider entry whose values were changed, with the flag on.
function nuOwnRefresh() {
  var box = document.getElementById('nuOwnFood');
  if (!box) return;
  var label = nuOwnProviderLabel(nu_existingSource);
  var show = window.NU_WRITE_BOUNDARY === true && !!label && !nu_pendingSource && nuOwnCustomized();
  box.style.display = show ? 'block' : 'none';
  if (!show) return;
  document.getElementById('nuOwnMsg').textContent =
    'Your changes apply to this entry only. The original ' + label + ' food stays unchanged.';
}

function nuOwnToggle() {
  var on = document.getElementById('nuOwnSave').checked;
  document.getElementById('nuOwnBody').style.display = on ? 'block' : 'none';
  var nameEl = document.getElementById('nuOwnName');
  if (on && !nameEl.value.trim()) nameEl.value = (document.getElementById('nuName').value.trim() || 'My food') + ' (my version)';
  if (on) nuOwnCheckName();
}

function nuOwnNameChanged() {
  nu_ownNoticed = null;
  document.getElementById('nuOwnNote').textContent = '';
}

function nuOwnShowNote(name, own) {
  var note = document.getElementById('nuOwnNote');
  if (!note) return;
  note.textContent = own.kind === 'provider' ? NU_OWN_TEXT.provider : own.kind === 'manual' ? NU_OWN_TEXT.manual : '';
  if (own.kind === 'manual') nu_ownNoticed = name;
}

// Look up the member's food by exact name: none | manual (with revision) | provider | error.
async function nuOwnLookup(userId, name) {
  var r = await supabaseClient.from('foods').select('source, edit_revision').eq('user_id', userId).eq('name', name).maybeSingle();
  if (r.error) return { kind: 'error' };
  if (!r.data) return { kind: 'none' };
  return r.data.source === 'manual' ? { kind: 'manual', revision: r.data.edit_revision } : { kind: 'provider' };
}

async function nuOwnCheckName() {
  var nameEl = document.getElementById('nuOwnName');
  var name = nameEl ? nameEl.value.trim() : '';
  if (!name || !document.getElementById('nuOwnSave').checked) return;
  try {
    var s = await supabaseClient.auth.getSession();
    var own = await nuOwnLookup(s.data.session.user.id, name);
    if (nameEl.value.trim() === name) nuOwnShowNote(name, own);
  } catch (e) { /* the save re-checks */ }
}

// → { name } when the member asked to keep their version, else null.
function nuOwnSaveAs() {
  var box = document.getElementById('nuOwnFood');
  if (!box || box.style.display === 'none' || !document.getElementById('nuOwnSave').checked) return null;
  var name = document.getElementById('nuOwnName').value.trim();
  return name ? { name: name } : null;
}

// DRAFT trusted write boundary (docs/nutrition-write-boundary-design.md), OFF unless
// window.NU_WRITE_BOUNDARY === true (set nowhere today). A plain edit of an existing log goes
// through /api/nutrition-write: atomic, version-aware, server-enforced rules. Every non-saved
// outcome returns { error } so the caller keeps the form open with an actionable message.
var NU_BOUNDARY_RETRY = "Couldn't save right now. Your changes are still in the form — try again.";
// Each modal add keeps its original request across an ambiguous response. Batch positions
// keep the same request separately, for the entire operation, without the modal cache limits.
var nu_boundaryIntents = {};   // modal intent key → { fp, request (JSON), at }
var NU_BOUNDARY_PENDING_MAX = 200;
var NU_BOUNDARY_INTENT_TTL = 30 * 60 * 1000;
// Answers that mean "this request was NOT stored": the next attempt must re-read and build a fresh request.
var NU_BOUNDARY_FINAL_REFUSALS = { conflict: 1, name_reserved: 1, not_found: 1, invalid_input: 1, invalid_stored_servings: 1,
  quarantined: 1, implausible: 1, refresh_required: 1 };

function nuNewUuid() {
  return (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); });
}
function nuBoundaryIntentGet(key, fp) {
  var r = nu_boundaryIntents[key];
  if (!r) return null;
  if (r.fp !== fp || Date.now() - r.at > NU_BOUNDARY_INTENT_TTL) { delete nu_boundaryIntents[key]; return null; }   // changed entry, or stale
  return r;
}
function nuBoundaryIntentPut(key, rec) {
  var keys = Object.keys(nu_boundaryIntents);
  if (!nu_boundaryIntents[key] && keys.length >= NU_BOUNDARY_PENDING_MAX) delete nu_boundaryIntents[keys[0]];   // oldest first
  nu_boundaryIntents[key] = rec;
}
// Drop every record whose key starts with `prefix` ('' = all).
function nuBoundaryIntentsClear(prefix) {
  Object.keys(nu_boundaryIntents).forEach(function (k) { if (k.indexOf(prefix) === 0) delete nu_boundaryIntents[k]; });
}
// The intent of the add currently in the modal: stable across retries, renewed after each saved entry.
var nu_addIntent = null;
function nuAddIntentKey() { if (!nu_addIntent) nu_addIntent = 'add:' + nuNewUuid(); return nu_addIntent; }
// Pending batches own their immutable serialized input and per-position progress. The
// same operation can be retried until it finishes, even while other adds are in progress.
var nu_boundaryBatches = new Map();

function nuRunBoundaryBatch(key, readSnapshot, save) {
  var batch = nu_boundaryBatches.get(key);
  if (!batch) {
    batch = { snapshot: null, positions: [], running: null };
    nu_boundaryBatches.set(key, batch);
  }
  if (!batch.running) {
    batch.running = Promise.resolve().then(async function () {
      if (batch.snapshot === null) batch.snapshot = JSON.stringify(await readSnapshot());
      var result = await save(JSON.parse(batch.snapshot), batch.positions);
      nu_boundaryBatches.delete(key);
      return result;
    }).finally(function () { batch.running = null; });
  }
  return batch.running;
}

async function nuSaveBatchPosition(userId, entry, positions, i) {
  var position = positions && (positions[i] || (positions[i] = { intent: null, saved: false }));
  if (position && position.saved) return;
  if (position) entry.batchPosition = position;
  var res = await nuSaveLog(userId, entry);
  if (res.error) throw res.error;
  if (position) position.saved = true;
}

// Per-serving provider pick → the boundary's closed source object. Explicit null = unknown (v2).
function nuBoundarySource(src) {
  var num = function (v) { return v == null || v === '' || !isFinite(+v) ? null : +v; };
  var raw = src.raw && typeof src.raw === 'object' && !Array.isArray(src.raw) ? src.raw : null;
  var sup = nuSupplementalV2(src);   // shared v2 rule: unreported stays unknown
  var out = {
    source: nuIsUnverified(src) ? 'off' : 'usda',
    grams: num(src.grams), fiber: sup.fiber, sugar: sup.sugar,
  };
  if (src.usda_fdc_id != null && out.source === 'usda') out.usda_fdc_id = String(src.usda_fdc_id);
  var gtin = String(src.gtin_upc || '').replace(/\D/g, '');
  if (gtin) out.gtin_upc = gtin;
  if (src.brand) out.brand = String(src.brand);
  if (src.serving_description) out.serving_description = String(src.serving_description);
  if (num(src.serving_amount) != null) out.serving_amount = num(src.serving_amount);
  if (src.serving_unit) out.serving_unit = String(src.serving_unit);
  if (raw && raw.dataType) out.data_type = String(raw.dataType);
  if (raw) out.raw = raw;
  return out;
}

// DRAFT trusted write boundary: edits, source replacement and new entries → /api/nutrition-write.
// Atomic, version-aware, server-enforced rules. Every non-saved outcome returns { error } so the
// caller keeps the form open with an actionable message.
async function nuSaveLogViaBoundary(userId, entry) {
  var existing = entry.existingSource || {};
  var insert = !entry.id;
  if (!insert && existing.edit_revision == null) return { error: new Error('Refresh to edit this entry.') };
  var body = {
    protocol: 1, log_id: entry.id || null,
    name: entry.name, date: entry.date, meal: entry.meal, servings: entry.servings != null ? +entry.servings : 1,
    per_serving: { calories: +entry.calories || 0, protein: +entry.protein || 0, carbs: +entry.carbs || 0, fat: +entry.fat || 0 },
  };
  if (insert) body.action = 'insert'; else body.revision = String(existing.edit_revision);
  if (entry.src) body.source = nuBoundarySource(entry.src);
  // One intent per logical add. An unnamed caller gets a one-off intent: never shared, so never collapsed.
  var position = insert ? entry.batchPosition : null;
  var intentKey = insert && !position ? (entry.intent || ('once:' + nuNewUuid())) : null;
  var fingerprint = intentKey ? JSON.stringify([body, entry.saveAs ? entry.saveAs.name : null]) : null;
  var intent = position ? position.intent : (intentKey ? nuBoundaryIntentGet(intentKey, fingerprint) : null);
  if (intent) {
    body = JSON.parse(intent.request);   // the ORIGINAL request, id and revisions included
  } else {
    if (entry.saveAs) {
      // "Save as my own food": a separate manual food under the member's chosen name.
      var own = await nuOwnLookup(userId, entry.saveAs.name);
      if (own.kind === 'error') return { error: new Error(NU_BOUNDARY_RETRY) };
      if (own.kind === 'provider') { nuOwnShowNote(entry.saveAs.name, own); return { error: Object.assign(new Error(NU_OWN_TEXT.provider), { code: 'NU_OWN_NAME_NOTICE' }) }; }
      if (own.kind === 'manual' && nu_ownNoticed !== entry.saveAs.name) {
        // Existing food of theirs with this name: say so once, inline, before updating it.
        nuOwnShowNote(entry.saveAs.name, own);
        return { error: Object.assign(new Error(NU_OWN_TEXT.manual), { code: 'NU_OWN_NAME_NOTICE' }) };
      }
      body.save_as = { name: entry.saveAs.name, food_revision: own.kind === 'manual' ? String(own.revision) : 'absent' };
    } else if (!entry.src && (insert || ((existing.source || 'manual') === 'manual' && !nuQuarantined(existing)))) {
      // Revision of the same-named manual definition this save would update (or 'absent').
      var f = await supabaseClient.from('foods').select('edit_revision').eq('user_id', userId).eq('name', entry.name).maybeSingle();
      if (f.error) return { error: new Error(NU_BOUNDARY_RETRY) };
      body.food_revision = f.data && f.data.edit_revision != null ? String(f.data.edit_revision) : 'absent';
    }
    if (insert) {
      body.log_id = nuNewUuid();
      intent = { fp: fingerprint, request: JSON.stringify(body), at: Date.now() };
      if (position) position.intent = intent;
      else nuBoundaryIntentPut(intentKey, intent);
    }
  }
  var token = null;
  try {
    var session = (await supabaseClient.auth.getSession()).data.session;
    if (session && session.user && session.user.id === userId) token = session.access_token;
  } catch (e) { token = null; }
  if (!token) return { error: new Error('Check your account before saving.') };
  var out = null;
  try {
    var r = await fetch('/api/nutrition-write', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
    out = await r.json();
  } catch (e) {
    return { error: new Error(NU_BOUNDARY_RETRY) };   // the intent keeps its id and original request for the retry
  }
  if (out && (out.status === 'saved' || out.status === 'already_saved')) {
    var result = { id: body.log_id, edit_revision: out.revision };
    if (position) position.intent = null;
    else if (intentKey) delete nu_boundaryIntents[intentKey];
    return { data: result, error: null };
  }
  // A definite refusal stored nothing, so its request is stale; anything else stays ambiguous and keeps the intent.
  if (insert && out && NU_BOUNDARY_FINAL_REFUSALS[out.status] === 1) {
    if (position) position.intent = null;
    else delete nu_boundaryIntents[intentKey];
  }
  var err = new Error((out && out.message) || NU_BOUNDARY_RETRY);
  err.code = 'NU_BOUNDARY_' + String((out && out.status) || 'unavailable').toUpperCase();
  return { error: err };
}

async function nuSaveLog(userId, entry) {
  if (typeof window !== 'undefined' && window.NU_WRITE_BOUNDARY === true) {
    return nuSaveLogViaBoundary(userId, entry);
  }
  if (nuQuarantined(entry.src)) return { error: new Error(nuQuarantineMessage()) };
  var servings = entry.servings != null ? +entry.servings : 1;
  var src = entry.src || null;
  var rescaled = null;
  if (entry.id && !src) {
    // Read before any reusable-food upsert: a failed edit must not change either table.
    try {
      rescaled = await nuRescaledServingTotals(entry.id, servings);
    } catch (e) {
      console.error('Unable to read food log for serving edit:', e);
      if (e && e.code === 'NU_INVALID_STORED_SERVINGS') return { error: e };
      return { error: new Error('Unable to read this food entry. Please try again.') };
    }
  }

  // Per-serving base (fiber/sugar only exist on a USDA source). Scaled with the SAME
  // shared function the live readout uses, so saved values == displayed values.
  var perUnit = {
    calories: +entry.calories || 0, protein: +entry.protein || 0,
    carbs:    +entry.carbs    || 0, fat:     +entry.fat     || 0,
    fiber:    src ? (+src.fiber || 0) : 0, sugar: src ? (+src.sugar || 0) : 0,
  };
  var total = nuScaleMacros(perUnit, servings);

  // Editing an identified quarantined entry must not create an identity-free
  // manual reusable definition. Preserve its existing food_id and let the user
  // correct the historical log. Also fail safely when checks are unavailable.
  var community = !!(src && nuIsUnverified(src));
  var preserveFoodId = !!(entry.id && !src && (nuQuarantined(entry.existingSource) ||
    (entry.existingSource && entry.existingSource.source === 'off')));
  // `foods` has no GTIN column. A name-only upsert would produce an
  // unidentifiable copy of a community food, so keep its log snapshot instead.
  var foodId = (preserveFoodId || community) ? null : await nuUpsertFood(userId, {
    name: entry.name, calories: perUnit.calories, protein: perUnit.protein, carbs: perUnit.carbs, fat: perUnit.fat,
  }, src);

  var row = {
    user_id: userId,
    name: entry.name,
    date: entry.date,
    meal: entry.meal,
    servings: servings,
    calories: total.calories,
    protein: total.protein,
    carbs: total.carbs,
    fat: total.fat,
    updated_at: new Date().toISOString(),
  };

  if (!preserveFoodId) row.food_id = foodId;

  // Source columns: only written for a fresh USDA pick (insert or edit). A plain
  // manual insert relies on the DB default source='manual'; a plain edit omits
  // them entirely to preserve any existing provenance.
  if (src) {
    row.source              = community ? 'off' : 'usda';
    row.usda_fdc_id         = src.usda_fdc_id != null ? String(src.usda_fdc_id) : null;
    row.brand               = src.brand || null;
    row.serving_description = src.serving_description || null;
    row.serving_amount      = src.serving_amount != null ? src.serving_amount : null;
    row.serving_unit        = src.serving_unit || null;
    row.grams               = src.grams != null ? nuRound1(src.grams * servings) : null;
    row.fiber               = total.fiber;
    row.sugar               = total.sugar;
    row.gtin_upc            = src.gtin_upc || null;
    row.raw_source_data     = src.raw || null;
  }

  if (entry.id) {
    // A plain edit (no fresh source pick) changes servings without re-sending the
    // source's grams/fiber/sugar, so rescale the stored totals to the new servings.
    if (rescaled) Object.assign(row, rescaled);
    return await supabaseClient.from('food_logs').update(row).eq('id', entry.id).select().single();
  }
  return await supabaseClient.from('food_logs').insert(row).select().single();
}

// nuRescaleServingTotals lives in food-core.js (shared with the server write boundary).

// Read the current totals before making any writes; a failed or missing read
// must stop the edit rather than silently saving inconsistent serving totals.
async function nuRescaledServingTotals(id, newServings) {
  var res = await supabaseClient.from('food_logs').select('servings, grams, fiber, sugar').eq('id', id).maybeSingle();
  if (res.error) throw res.error;
  if (!res.data) throw new Error('Food log not found');
  var oldQ = +res.data.servings;
  var hasKnownTotals = ['grams', 'fiber', 'sugar'].some(function (k) { return res.data[k] != null; });
  if (hasKnownTotals && (!(oldQ > 0) || !isFinite(oldQ))) {
    var err = new Error('This entry has an invalid serving count. Search for it again or delete and re-log it.');
    err.code = 'NU_INVALID_STORED_SERVINGS';
    throw err;
  }
  return nuRescaleServingTotals(res.data, newServings);
}

async function nuDeleteLog(id) {
  return await supabaseClient.from('food_logs').delete().eq('id', id);
}

// Undo for a one-tap add: removes exactly the row that add wrote (by id), then
// refreshes the page the same way a manual delete does. A second tap is a no-op.
var nu_undoing = {};
async function nuUndoLog(id) {
  if (!id || nu_undoing[id]) return;
  nu_undoing[id] = true;
  try {
    var res = await nuDeleteLog(id);
    if (res.error) throw res.error;
    showToast('Removed.');
    if (typeof window.onFoodSaved === 'function') await window.onFoodSaved();
  } catch (err) {
    console.error('nuUndoLog error:', err);
    delete nu_undoing[id];
    showToast('Could not undo — tap the food in your log to remove it.');
  }
}

/* ── totals ────────────────────────────────────────────────────────────── */
function nuDayTotals(logs) {
  return (logs || []).reduce(function (t, l) {
    t.calories += +l.calories || 0;
    t.protein  += +l.protein  || 0;
    t.carbs    += +l.carbs    || 0;
    t.fat      += +l.fat      || 0;
    return t;
  }, { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

/* ── shared Add / Edit Food modal ──────────────────────────────────────── */
// Requires nuModalMarkup() mounted on the page, a showToast(msg) helper, and an
// optional window.onFoodSaved() refresh hook. nu_modalDate holds the active day.
var nu_modalDate = null;

function nuOpenModal(prefill) {
  prefill = prefill || {};
  nu_modalDate = prefill.date || nuToday();

  // When editing an existing log, the stored macros are the multiplied snapshot;
  // divide back to per-serving so the inputs stay "per serving" consistent.
  var servings = prefill.servings != null ? +prefill.servings : 1;
  var div = (prefill.id && servings) ? servings : 1;

  document.getElementById('nuFoodId').value   = prefill.id || '';
  document.getElementById('nuName').value      = prefill.name || '';
  document.getElementById('nuMeal').value      = prefill.meal || 'breakfast';
  document.getElementById('nuServings').value  = servings;
  document.getElementById('nuCalories').value  = prefill.id ? nuRound1((+prefill.calories || 0) / div) : (prefill.calories != null ? prefill.calories : '');
  document.getElementById('nuProtein').value   = prefill.id ? nuRound1((+prefill.protein  || 0) / div) : (prefill.protein  != null ? prefill.protein  : '');
  document.getElementById('nuCarbs').value     = prefill.id ? nuRound1((+prefill.carbs    || 0) / div) : (prefill.carbs    != null ? prefill.carbs    : '');
  document.getElementById('nuFat').value       = prefill.id ? nuRound1((+prefill.fat      || 0) / div) : (prefill.fat      != null ? prefill.fat      : '');

  document.getElementById('nuModalTitle').textContent = prefill.id ? 'Edit Food' : 'Add Food';
  document.getElementById('nuDeleteBtn').style.display = prefill.id ? 'block' : 'none';

  // Reset transient state and hide every sub-panel before choosing a start view.
  nuResetModalState();
  // Editing a USDA-logged entry: remember its identity for FAVORITES only.
  // nuSave's provenance rules are untouched — a plain edit still never rewrites
  // the log's source columns (nu_pendingSource stays null).
  if (prefill.id) nu_existingSource = prefill;
  nuOwnReset(prefill.id ? {
    calories: document.getElementById('nuCalories').value, protein: document.getElementById('nuProtein').value,
    carbs: document.getElementById('nuCarbs').value, fat: document.getElementById('nuFat').value,
  } : null);
  if (prefill.id && ((prefill.source === 'usda' && prefill.usda_fdc_id != null) ||
      (prefill.source === 'off' && prefill.gtin_upc))) {
    nu_editSource = {
      log_id: prefill.id, name: prefill.name || '', source: prefill.source,
      usda_fdc_id: prefill.usda_fdc_id, brand: prefill.brand || null,
      gtin_upc: prefill.gtin_upc || null, serving_unit: prefill.serving_unit || null,
      serving_amount: prefill.serving_amount != null ? prefill.serving_amount : null,
    };
  }
  nuUpdateTotalPreview();

  nuOpenFoodModal();

  if (prefill.id) {
    // Editing an existing entry → straight to the form (fields already filled).
    document.getElementById('nuRecentWrap').style.display = 'none';
    nuShowForm(false);
  } else {
    // New entry → USDA search is the default path (manual entry is the fallback).
    nu_recentLoaded = false;              // form's recent chips load lazily on demand
    nuShowUsdaSearch(true);
  }
}

// Show the add/detail form. `withBack` controls the header back arrow (used when
// the form was reached from the search results so the user can return to search).
function nuShowForm(withBack) {
  // One-tap add prepares the card WITHOUT showing it (nu_quickSilent): the same
  // code fills the form, but the user stays on the search list.
  if (!nu_quickSilent) {
    document.getElementById('nuSearchView').style.display = 'none';
    document.getElementById('nuUsdaView').style.display   = 'none';
    document.getElementById('nuAddView').style.display    = 'block';
  }
  var editing = !!document.getElementById('nuFoodId').value;
  // Database pick → polished selected-food card; manual/edit → plain editable
  // form. An unverified (Open Food Facts) food is a database pick too: it gets
  // the card — where its "Unverified" label and serving chips live — even
  // though it has no USDA id.
  var isUsda = !!(nu_pendingSource && (nu_pendingSource.usda_fdc_id || nuIsUnverified(nu_pendingSource)));
  nuSetMode(isUsda);
  document.getElementById('nuModalTitle').textContent = editing ? 'Edit Food' : 'Add Food';
  document.getElementById('nuSaveBtn').textContent = editing ? 'Save Changes' : 'Add Food';
  document.getElementById('nuBackBtn').style.display = withBack ? 'inline-block' : 'none';
  nuUpdateTotalPreview();
  nuSyncFavBtn();
}

// Toggle the two faces of the Add form. USDA shows the card header + serving
// dropdown + big macro readout; manual/edit shows the editable name + macro
// inputs. The hidden macro inputs still exist in BOTH modes (nuApplyServing keeps
// them filled for USDA) so nuSave stays unchanged.
function nuSetMode(isUsda) {
  function show(id, on) { var e = document.getElementById(id); if (e) e.style.display = on ? '' : 'none'; }
  show('nuDbSearchBtn', !isUsda);
  show('nuCardHeader',  isUsda);
  show('nuNameGroup',   !isUsda);
  show('nuServingRow',  isUsda);
  show('nuManualMacros', !isUsda);
  show('nuMacroReadout', isUsda);
  if (isUsda) { var rw = document.getElementById('nuRecentWrap'); if (rw) rw.style.display = 'none'; }
}

// Phase 4.3.5C — the food modal opens through the shared overlay primitive, so
// it inherits background scroll locking, Escape, backdrop dismissal and focus
// capture/restore. Stopping the scanner moved into onClose, which means the
// camera is now released on EVERY dismissal path (Escape and backdrop included);
// previously only the explicit ✕ and the backdrop handler did it.
function nuOpenFoodModal() {
  MMSheet.open(document.getElementById('foodModal'), {
    onClose: function () { nuStopScanner(); },
  });
}
function nuCloseModal() { MMSheet.close(document.getElementById('foodModal')); }

// opts.keepOpen (one-tap add): after a successful save the modal stays on a
// fresh search so the next food of the meal can be added straight away.
async function nuSave(opts) {
  var keepOpen = !!(opts && opts.keepOpen);
  var name = document.getElementById('nuName').value.trim();
  var meal = document.getElementById('nuMeal').value;
  var servings = parseFloat(document.getElementById('nuServings').value);
  var calories = parseFloat(document.getElementById('nuCalories').value);
  var protein  = parseFloat(document.getElementById('nuProtein').value);
  var carbs    = parseFloat(document.getElementById('nuCarbs').value);
  var fat      = parseFloat(document.getElementById('nuFat').value);

  if (!name) { showToast('Enter a food name.'); return; }
  if (!document.getElementById('nuFoodId').value && nuQuarantined(nu_pendingSource)) {
    showToast(nuQuarantineMessage()); return;
  }
  if (NU_MEALS.indexOf(meal) === -1) { showToast('Pick a meal.'); return; }
  if (!servings || servings <= 0) servings = 1;
  if (isNaN(calories) || calories < 0) { showToast('Enter calories.'); return; }

  var btn = document.getElementById('nuSaveBtn');
  btn.disabled = true;
  // This call takes the add's intent. A second save started while this one is in flight finds none and
  // mints its own, so two simultaneous independent entries never share an id; a failed save hands the
  // intent back so the member's retry re-sends the same request.
  var addIntent = nuAddIntentKey(); nu_addIntent = null; var intentSpent = false;
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session.user.id;
    // Keep community provenance even if the displayed name was edited. USDA
    // keeps its existing name-intact rule; manual foods have no source object.
    var src = (nu_pendingSource && (nu_pendingSource.name === name || nuIsUnverified(nu_pendingSource))) ? nu_pendingSource : null;
    if (src && window.NU_WRITE_BOUNDARY === true && nuPendingCustomized()) src = null;   // personal values
    var res = await nuSaveLog(uid, {
      id: document.getElementById('nuFoodId').value || null,
      name: name, meal: meal, servings: servings,
      date: nu_modalDate || nuToday(),
      calories: calories,
      protein: isNaN(protein) ? 0 : protein,
      carbs:   isNaN(carbs)   ? 0 : carbs,
      fat:     isNaN(fat)     ? 0 : fat,
      src: src, existingSource: nu_existingSource,
      saveAs: nuOwnSaveAs(),
      intent: addIntent,
    });
    if (res.error && res.error.code === 'NU_OWN_NAME_NOTICE') return false;   // inline note already shown
    if (res.error) throw res.error;
    intentSpent = true;   // saved: the next add (identical or not) is a new one
    if (keepOpen) {
      nu_pendingSource = null; nu_editSource = null; nu_existingSource = null; nu_cardQty = null;
      nuShowUsdaSearch(nu_usdaIsRoot, false);       // cleared box + Your foods, ready for the next one
      // One tap in, one tap out: the toast carries Undo for the row just written.
      var addedId = res.data && res.data.id;
      showToast('Added to ' + (NU_MEAL_LABELS[meal] || 'your log') + '.', addedId ? {
        actionLabel: 'Undo', duration: 6000,
        onAction: function () { nuUndoLog(addedId); },
      } : undefined);
    } else {
      nuCloseModal();
      showToast('Food logged!');
    }
    // PWA install onboarding (Phase 4.3.3): emit only AFTER a confirmed food_logs
    // write. Narrow signal — no logged food content is included.
    try { window.dispatchEvent(new CustomEvent('mm:pwa-value', { detail: { type: 'loggedFood' } })); } catch (e) {}
    if (typeof window.onFoodSaved === 'function') await window.onFoodSaved();
  } catch (err) {
    console.error('nuSave error:', err);
    if (err && (err.code === 'NU_INVALID_STORED_SERVINGS' || /^NU_BOUNDARY_/.test(err.code || ''))) showToast(err.message);
    else showToast('Error saving — try again.');
    return false;
  } finally {
    if (!intentSpent && !nu_addIntent) nu_addIntent = addIntent;   // not saved: a retry is the same add
    btn.disabled = false;
  }
}

async function nuDeleteFromModal() {
  var id = document.getElementById('nuFoodId').value;
  if (!id) return;
  var btn = document.getElementById('nuDeleteBtn');
  btn.disabled = true;
  try {
    var res = await nuDeleteLog(id);
    if (res.error) throw res.error;
    nuCloseModal();
    showToast('Entry removed.');
    if (typeof window.onFoodSaved === 'function') await window.onFoodSaved();
  } catch (err) {
    console.error('nuDeleteFromModal error:', err);
    showToast('Error removing — try again.');
  } finally {
    btn.disabled = false;
  }
}

/* ── recent / saved foods quick-add ────────────────────────────────────── */
var NU_RECENT_VISIBLE = 6;          // chips shown before the "Show more" chip
var nu_recentFoods = [];            // full saved-food list (recent-first), shared
                                    // by the chips and the Saved Foods search panel

// Fire-and-forget loader: the modal opens immediately, chips fill in when ready.
async function nuLoadRecent() {
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session && s.data.session.user && s.data.session.user.id;
    if (!uid) { nuRenderRecent([]); return; }
    var foods = await nuFetchRecentFoods(uid, 100);
    nuRenderRecent(foods);
  } catch (e) {
    console.error('nuLoadRecent error:', e);
    nuRenderRecent([]);
  }
}

function nuRenderRecent(foods) {
  nu_recentFoods = foods || [];
  var wrap = document.getElementById('nuRecentWrap');
  var chips = document.getElementById('nuRecentChips');
  if (!wrap || !chips) return;
  if (!nu_recentFoods.length) { wrap.style.display = 'none'; chips.innerHTML = ''; return; }
  // Shared compact label — same primary-name grammar as every surface, single
  // line; the accessible label keeps the full canonical name (+ brand). Canonical
  // identity in nu_recentFoods is used verbatim on tap (nuPickSaved).
  var html = nu_recentFoods.slice(0, NU_RECENT_VISIBLE).map(function (f, i) {
    var cl = FoodDisplay.fdCompactLabel(f);
    return '<button type="button" class="nu-chip" title="' + nuEsc(cl.ariaLabel) + '" aria-label="' + nuEsc(cl.ariaLabel) + '" onclick="nuPickSaved(' + i + ')">' +
        '<span class="nu-chip-name">' + nuEsc(cl.name) + '</span>' +
      '</button>';
  }).join('');
  if (nu_recentFoods.length > NU_RECENT_VISIBLE) {
    html += '<button type="button" class="nu-chip nu-chip-more" onclick="nuOpenSearch()">Show more</button>';
  }
  chips.innerHTML = html;
  wrap.style.display = 'block';
}

// Prefill from a saved food — works from a chip OR the Saved Foods search list.
// The FULL name fills the Food field (never the shortened chip label); servings
// resets to 1 and meal is left as-is so the user can still adjust before saving.
function nuPickSaved(i) {
  var f = nu_recentFoods[i];
  if (!f) return;
  if (nuQuarantined(f)) { showToast(nuQuarantineMessage()); return; }
  nu_pendingSource = f.usda_fdc_id != null ? {
    name: f.name, usda_fdc_id: f.usda_fdc_id, brand: f.brand || null,
    serving_description: f.serving_description || null,
    calories: f.default_calories, protein: f.default_protein,
    carbs: f.default_carbs, fat: f.default_fat,
    fiber: f.default_fiber, sugar: f.default_sugar,
  } : null;
  document.getElementById('nuName').value     = f.name;
  document.getElementById('nuCalories').value = +f.default_calories || 0;
  document.getElementById('nuProtein').value  = +f.default_protein  || 0;
  document.getElementById('nuCarbs').value    = +f.default_carbs    || 0;
  document.getElementById('nuFat').value       = +f.default_fat      || 0;
  document.getElementById('nuServings').value = 1;
  nuCloseSearch();                  // return to the form if we came from search
  document.getElementById('nuServings').focus();
}

/* ── Saved Foods search panel (opened via "Show more") ─────────────────── */
function nuOpenSearch() {
  document.getElementById('nuAddView').style.display    = 'none';
  var usdaView = document.getElementById('nuUsdaView');
  if (usdaView) usdaView.style.display = 'none';
  document.getElementById('nuSearchView').style.display = 'block';
  document.getElementById('nuBackBtn').style.display    = 'inline-block';
  document.getElementById('nuModalTitle').textContent   = 'Saved Foods';
  document.getElementById('nuSearch').value = '';
  nuRenderSearchList('');
  nuSyncFavBtn();
  setTimeout(function () { document.getElementById('nuSearch').focus(); }, 60);
}

function nuCloseSearch() {
  var sv = document.getElementById('nuSearchView');
  if (!sv || sv.style.display === 'none') return;
  sv.style.display = 'none';
  document.getElementById('nuAddView').style.display = 'block';
  document.getElementById('nuBackBtn').style.display = 'none';
  document.getElementById('nuModalTitle').textContent =
    document.getElementById('nuFoodId').value ? 'Edit Food' : 'Add Food';
  nuSyncFavBtn();
}

function nuFilterSaved() {
  nuRenderSearchList(document.getElementById('nuSearch').value);
}

function nuRenderSearchList(q) {
  var list = document.getElementById('nuSearchList');
  if (!list) return;
  q = (q || '').trim().toLowerCase();
  var rows = nu_recentFoods
    .map(function (f, i) { return { f: f, i: i }; })
    .filter(function (o) { return !q || o.f.name.toLowerCase().indexOf(q) >= 0; });
  if (!rows.length) {
    list.innerHTML = '<div class="nu-search-empty">' +
      (nu_recentFoods.length ? 'No saved foods match.' : 'No saved foods yet.') + '</div>';
    return;
  }
  list.innerHTML = rows.map(function (o) {
    // Shared display model (simplified primary name + Brand • Variety secondary);
    // the original saved food object (o.f) is used verbatim for selection/edit.
    var dm = FoodDisplay.buildFoodDisplay(o.f);
    var sec = dm.secondaryParts.map(nuEsc).join(' · ');
    return '<button type="button" class="nu-saved-row" title="' + nuEsc(dm.fullName) + '" aria-label="' + nuEsc(dm.ariaLabel) + '" onclick="nuPickSaved(' + o.i + ')">' +
        '<div class="nu-saved-main">' +
          '<div class="nu-saved-name">' + nuEsc(dm.name) + '</div>' +
          (sec ? '<div class="nu-saved-sub">' + sec + '</div>' : '') +
        '</div>' +
        '<span class="nu-saved-cal">' + nuRound(o.f.default_calories) + ' kcal</span>' +
      '</button>';
  }).join('');
}

// Chip labels use the shared FoodDisplay.fdCompactLabel (food-display.js).

/* ── Inline icons ─────────────────────────────────────────────────────────────
 * Stroke icons drawn inline (currentColor), so injected markup never waits on
 * an icon library and never falls back to an emoji (design system §13: no
 * emojis in product UI). Same visual weight as the Lucide set used elsewhere. */
function nuIcon(paths, size) {
  var n = size || 18;
  return '<svg class="nu-ico" width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true" focusable="false">' + paths + '</svg>';
}
var NU_ICON_PLUS    = '<path d="M12 5v14"/><path d="M5 12h14"/>';
var NU_ICON_CLOSE   = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
var NU_ICON_SEARCH  = '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>';
var NU_ICON_BARCODE = '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/>' +
  '<path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>' +
  '<path d="M8 7v10"/><path d="M12 7v10"/><path d="M16 7v10"/>';

/* ── One-tap add (roadmap 5.4 logging UI) ─────────────────────────────────────
 * The + on a result row logs that food's default serving without stopping on
 * the card. It is NOT a second save path: it opens the same card the row tap
 * opens (so serving choice, typed amount and provenance are computed by the
 * one existing code path) and then calls the same nuSave. Rules:
 *   • a generic food waits for its real household serving first, so one tap
 *     logs what the row shows (1 large egg), never a silent 100 g fallback;
 *   • if the user typed an amount with a unit and this food cannot express it,
 *     nothing is logged — the card opens so they choose a serving;
 *   • on success the search stays open (cleared) for the next food of the meal;
 *   • hidden while EDITING an existing entry (a tap there would overwrite it). */
var nu_quickAdding = false;
var nu_quickSilent = false;    // true only while one-tap add prepares the card off-screen

function nuAddButton(kind, i, fullName) {
  var fid = document.getElementById('nuFoodId');
  if (fid && fid.value) return '';                 // editing → no one-tap add
  // Community (unverified) data always goes through the card, so the user
  // sees the label and the numbers before anything is logged.
  if ((kind === 'usda' && nuIsUnverified(nu_usdaResults[i])) ||
      (kind === 'own' && nu_ownMatches[i] && nu_ownMatches[i].source === 'off')) return '';
  return '<button type="button" class="nu-usda-add" onclick="nuQuickAdd(\'' + kind + '\',' + i + ')"' +
    ' aria-label="Add ' + nuEsc(fullName) + '" title="Add">' + nuIcon(NU_ICON_PLUS, 20) + '</button>';
}

async function nuQuickAdd(kind, i) {
  if (nu_quickAdding) return;
  var own = (kind === 'own');
  var item = own ? nu_ownMatches[i] : nu_usdaResults[i];
  if (!item) return;
  if (nuQuarantined(item)) { showToast(nuQuarantineMessage()); return; }
  if (own && item.source === 'off') { nuPickOwn(i); return; }
  nu_quickAdding = true;
  try {
    var fdcId = own ? (item.raw_food && item.raw_food.fdcId) : item.usda_fdc_id;
    var hasServing = own ? !!(item.raw_food && item.raw_food.servingSize) : !!item.has_serving;
    if (fdcId != null && !hasServing && !nu_detailCache[fdcId] &&
        !(own && item.raw_food.portions && item.raw_food.portions.length)) {
      try { await nuFetchUsdaDetail(fdcId); } catch (e) { /* card falls back to its base options */ }
    }
    var typed = nu_searchQty;
    nu_quickSilent = true;                           // fill the card, stay on the list
    try { if (own) nuPickOwn(i); else nuPickUsda(i); } finally { nu_quickSilent = false; }
    // A typed unit/weight that could not be applied must never log silently as
    // "1 default serving" — show the card so the user chooses.
    if (typed && (typed.unit || typed.grams) && nu_pendingSource && !(nu_cardQty && nu_cardQty.applied)) {
      nuShowForm(true);
      showToast('Pick a serving for ' + nuQtyLabel(typed) + '.');
      return;
    }
    if (typed && typed.unit && !nu_pendingSource) {   // custom food + a unit it has no data for
      nuShowForm(true);
      showToast('Pick an amount for this food.');
      return;
    }
    await nuSave({ keepOpen: true });
  } finally {
    nu_quickSilent = false;
    nu_quickAdding = false;
  }
}

/* ── Your foods inside search (roadmap 5.4.1 / 5.4.2 refinement) ─────────────
 * Favorites + recently logged foods, matched locally as the user types and
 * shown above the database results — no request, so they appear instantly.
 * Matching is the shared nuMatchOwnFoods (food-core.js); a tapped row opens the
 * same card / form a Favorites or Recent chip opens, inside the modal that is
 * already open (the chosen meal and date are kept). */
var NU_OWN_LIMIT_TYPING = 4;   // rows while a query is typed (database list stays in view)
var NU_OWN_LIMIT_IDLE   = 6;   // rows on an empty search box
var nu_ownFoods   = null;      // merged pool (favorites first, then recents); null until loaded
var nu_ownLoading = null;      // in-flight load promise
var nu_ownMatches = [];        // rows currently rendered, index-aligned with nuPickOwn

// A user_food_favorites row → the per-serving item shape nuOpenModalWithFood takes.
function nuFavToItem(f) {
  return {
    name: f.food_name,
    calories: +f.calories  || 0, protein: +f.protein_g || 0,
    carbs:    +f.carbs_g   || 0, fat:     +f.fat_g     || 0,
    raw_food: f.raw_food || null, source: f.source || null,
    // USDA identity — keeps the star on 'usda:<fdcId>' even when the
    // favorite has no raw payload and opens the plain form.
    usda_fdc_id: f.fdc_id != null ? f.fdc_id : null,
    brand: f.brand_name || null, gtin_upc: f.gtin_upc || null,
    serving_unit: f.serving_unit || null,
    serving_amount: f.serving_qty != null ? f.serving_qty : null,
  };
}

// Favorites first, then recents, one row per food identity (nuFoodKey).
function nuMergeOwnFoods(favorites, recents) {
  var seen = {}, out = [];
  (favorites || []).forEach(function (f) {
    if (nuQuarantined(f)) return;            // known-inaccurate: never offered for re-logging
    var it = nuFavToItem(f);
    var key = f.food_key || nuFoodKey({ usda_fdc_id: it.usda_fdc_id, name: it.name });
    if (!key || seen[key]) return;
    seen[key] = true; it.food_key = key; it.own = 'favorite'; out.push(it);
  });
  (recents || []).forEach(function (r) {
    if (nuQuarantined(r)) return;
    var key = r.food_key || nuFoodKey({ usda_fdc_id: r.usda_fdc_id, name: r.name });
    if (!key || seen[key]) return;
    seen[key] = true;
    out.push(Object.assign({}, r, { food_key: key, own: 'recent' }));
  });
  return out;
}

// Load (or refresh) the pool. Never throws; a failure leaves the last pool.
function nuLoadOwnFoods(force) {
  if (nu_ownFoods && !force) return Promise.resolve(nu_ownFoods);
  if (nu_ownLoading) return nu_ownLoading;
  nu_ownLoading = (async function () {
    try {
      var s = await supabaseClient.auth.getSession();
      var uid = s.data.session && s.data.session.user && s.data.session.user.id;
      if (!uid) { nu_ownFoods = []; return nu_ownFoods; }
      var parts = await Promise.all([nuLoadFavorites(), nuFetchRecentLogged(uid, 30)]);
      nu_ownFoods = nuMergeOwnFoods(parts[0], parts[1]);
    } catch (e) {
      console.error('nuLoadOwnFoods error:', e);
      nu_ownFoods = nu_ownFoods || [];
    }
    return nu_ownFoods;
  })();
  nu_ownLoading.then(function () { nu_ownLoading = null; }, function () { nu_ownLoading = null; });
  return nu_ownLoading;
}

// USDA ids shown under "Your foods" — the database list omits these rows so a
// food never appears twice on one screen.
function nuOwnShownFdcIds() {
  var ids = {};
  nu_ownMatches.forEach(function (it) { if (it.usda_fdc_id != null) ids[String(it.usda_fdc_id)] = true; });
  return ids;
}

/* ── Saved meals inside search (roadmap 5.4.3 groundwork) ─────────────────────
 * Typing a saved meal's name lists it above "Your foods". Picking it hands the
 * meal to the page (window.onPickSavedMeal), which opens the SAME confirm sheet
 * a saved-meal chip opens — nothing is logged from the search row itself, and
 * a page without that hook simply shows no meal rows. One cache serves both the
 * page chips and search, so they can never disagree. */
var NU_MEAL_LIMIT_TYPING = 2;
var nu_savedMeals = null;      // saved_meals rows, newest first; null until loaded
var nu_savedMealsLoading = null;
var nu_mealMatches = [];       // rows currently rendered, index-aligned with nuPickSavedMeal

function nuLoadSavedMeals(force) {
  if (nu_savedMeals && !force) return Promise.resolve(nu_savedMeals);
  if (nu_savedMealsLoading) return nu_savedMealsLoading;
  nu_savedMealsLoading = nuFetchSavedMeals().then(function (rows) {
    nu_savedMeals = rows || [];
    return nu_savedMeals;
  });
  nu_savedMealsLoading.then(function () { nu_savedMealsLoading = null; }, function () { nu_savedMealsLoading = null; });
  return nu_savedMealsLoading;
}

function nuSavedMealRowsHtml(query) {
  nu_mealMatches = [];
  var fid = document.getElementById('nuFoodId');
  if (!query || typeof window.onPickSavedMeal !== 'function' || !nu_savedMeals || (fid && fid.value)) return '';
  nu_mealMatches = nuMatchOwnFoods(query, nu_savedMeals.filter(function (m) { return (m.items || []).length; }), NU_MEAL_LIMIT_TYPING);
  if (!nu_mealMatches.length) return '';
  return '<div class="nu-usda-group">Saved meals</div>' +
    nu_mealMatches.map(function (m, i) {
      var n = m.items.length;
      return '<div class="nu-usda-row">' +
          '<button type="button" class="nu-usda-open" onclick="nuPickSavedMeal(' + i + ')" title="' + nuEsc(m.name) + '">' +
            '<span class="nu-usda-main">' +
              '<span class="nu-usda-name">' + nuEsc(m.name) + '</span>' +
              '<span class="nu-usda-sub">Saved meal · ' + n + (n === 1 ? ' food' : ' foods') + '</span>' +
            '</span>' +
            '<span class="nu-usda-cals">' + nuRound(nuSavedMealTotals(m.items).calories) + '<small>kcal</small></span>' +
          '</button>' +
        '</div>';
    }).join('');
}

function nuPickSavedMeal(i) {
  var m = nu_mealMatches[i];
  if (!m || typeof window.onPickSavedMeal !== 'function') return;
  if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} nu_usdaAbort = null; }
  if (nu_usdaTimer) { clearTimeout(nu_usdaTimer); nu_usdaTimer = null; }
  var mealEl = document.getElementById('nuMeal');
  window.onPickSavedMeal(m, { meal: mealEl ? mealEl.value : null });
}

function nuRenderOwnResults(q) {
  var el = document.getElementById('nuOwnResults');
  if (!el) return;
  if (!nu_ownFoods) {
    el.innerHTML = '';
    nuLoadOwnFoods().then(function () {
      var input = document.getElementById('nuUsdaInput');
      if (nu_ownFoods && input) nuRenderOwnResults(nuOwnQueryText(input.value));
    });
    return;
  }
  var query = String(q || '').trim();
  var before = Object.keys(nuOwnShownFdcIds()).join(',');
  nu_ownMatches = nuMatchOwnFoods(query, nu_ownFoods, query ? NU_OWN_LIMIT_TYPING : NU_OWN_LIMIT_IDLE);
  if (query && !nu_savedMeals && typeof window.onPickSavedMeal === 'function') {
    nuLoadSavedMeals().then(function () {             // first search of the session: fill in when ready
      var input = document.getElementById('nuUsdaInput');
      if (input && nuOwnQueryText(input.value).trim() === query) nuRenderOwnResults(query);
    });
  }
  el.innerHTML = nuSavedMealRowsHtml(query) + (!nu_ownMatches.length ? '' :
    '<div class="nu-usda-group">Your foods</div>' +
    nu_ownMatches.map(function (it, i) {
      var dm = FoodDisplay.buildFoodDisplay(it);
      var meta = [it.own === 'favorite' ? 'Favorite' : 'Recent'].concat(it.own_version ? ['Your version'] : [])
        .concat(dm.secondaryParts.map(nuEsc));
      return '<div class="nu-usda-row">' +
          '<button type="button" class="nu-usda-open" onclick="nuPickOwn(' + i + ')" title="' + nuEsc(dm.fullName) + '">' +
            '<span class="nu-usda-main">' +
              '<span class="nu-usda-name" aria-label="' + nuEsc(dm.fullName) + '">' + nuEsc(dm.name) + '</span>' +
              '<span class="nu-usda-sub">' + meta.join(' · ') + '</span>' +
            '</span>' +
            '<span class="nu-usda-cals">' + nuRound(it.calories) + '<small>kcal</small></span>' +
          '</button>' +
          nuAddButton('own', i, dm.fullName) +
        '</div>';
    }).join(''));
  // Keep the database list in step when the set of foods shown here changed.
  if (nu_usdaResults.length && Object.keys(nuOwnShownFdcIds()).join(',') !== before) nuRenderUsdaResults();
}

// Tap on a "Your foods" row. A stored USDA payload opens the full serving card
// (same normalize → card path as a search result); anything else opens the
// form prefilled with the per-serving macros. Meal and date are untouched.
function nuPickOwn(i) {
  var item = nu_ownMatches[i];
  if (!item) return;
  if (nuQuarantined(item)) { showToast(nuQuarantineMessage()); return; }
  nuPickTelemetry(i, 'own');
  if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} nu_usdaAbort = null; }
  if (nu_usdaTimer) { clearTimeout(nu_usdaTimer); nu_usdaTimer = null; }
  var raw = item.raw_food;
  if (raw && (raw.fdcId != null || (raw.source === 'off' && raw.description && raw.nutrients))) {
    if (raw.portions && raw.portions.length && !nu_detailCache[raw.fdcId]) {
      nu_detailCache[raw.fdcId] = raw.portions;
    }
    nuOpenUsdaCard(nuNormalizeUsdaFood(raw), nu_searchQty);
    return;
  }
  nu_cardQty = null;
  nu_pendingSource = null;
  if (item.source === 'off' && item.gtin_upc) {
    nu_pendingSource = nuCommunityReplaySource(item);
  }
  // Same identity rule as nuOpenModalWithFood: a USDA food without a raw
  // payload keeps its 'usda:<fdcId>' favorite key.
  if (item.usda_fdc_id != null) {
    nu_editSource = {
      log_id: null, name: item.name || '',
      usda_fdc_id: item.usda_fdc_id, brand: item.brand || null,
      gtin_upc: item.gtin_upc || null, serving_unit: item.serving_unit || null,
      serving_amount: item.serving_amount != null ? item.serving_amount : null,
    };
  }
  document.getElementById('nuName').value     = item.name || '';
  document.getElementById('nuCalories').value = item.calories != null ? item.calories : '';
  document.getElementById('nuProtein').value  = item.protein  != null ? item.protein  : '';
  document.getElementById('nuCarbs').value    = item.carbs    != null ? item.carbs    : '';
  document.getElementById('nuFat').value       = item.fat      != null ? item.fat      : '';
  nuPendingBaselineCapture();   // a community source reopened in the editable form
  // A custom food has one saved serving, so only a bare count applies ("2 shakes").
  document.getElementById('nuServings').value =
    (nu_searchQty && !nu_searchQty.unit && +nu_searchQty.quantity > 0) ? +nu_searchQty.quantity : 1;
  document.getElementById('nuRecentWrap').style.display = 'none';
  nu_formBackTo = 'search';
  nuShowForm(true);
  setTimeout(function () { document.getElementById('nuServings').focus(); }, 60);
}

/* ── USDA FoodData Central search ──────────────────────────────────────────
 * The page never sees the USDA key — it calls the /api/usda-search proxy with
 * the user's Supabase token. Normalization (per-100g → per-serving) lives here
 * so future barcode/photo logging can reuse the same nuNormalizeUsdaFood path.
 * ──────────────────────────────────────────────────────────────────────── */
var nu_pendingSource = null;   // per-serving USDA provenance for the next save
var nu_usdaResults   = [];     // normalized results backing the result rows
var nu_usdaTimer     = null;   // debounce timer
var nu_usdaAbort     = null;   // AbortController for the in-flight request
var nu_usdaSeq       = 0;      // guards against stale responses landing late
var nu_usdaIsRoot    = false;  // true when search is the modal's root (new entry)
var nu_formBackTo    = null;   // where the form's back arrow returns ('search' | null)
var nu_recentLoaded  = false;  // lazy-load guard for the manual form's recent chips

// Session query cache: a plain (no-context) search answered moments ago is
// served from memory, so backspacing or retyping a query is instant and costs
// no request. Only NON-contextual, non-empty responses are stored — a query
// with correction or meal context always goes to the server, so a fresh
// correction can never be masked by a cached ranking. Bounded + short-lived.
var NU_QUERY_CACHE_MAX = 40;
var NU_QUERY_CACHE_TTL = 5 * 60 * 1000;
var nu_queryCache = {};        // normalized query → { at, foods }
var nu_queryCacheKeys = [];    // insertion order, for oldest-first eviction
function nuQueryCacheKey(q) { return String(q || '').trim().toLowerCase(); }
// An entry holds the ranked USDA `foods` and, separately, any `community`
// (Open Food Facts) fallback — so a cached hit can still answer callers that
// must never see community data (Quick Log, saved meals).
function nuQueryCacheGet(q) {
  var hit = nu_queryCache[nuQueryCacheKey(q)];
  if (!hit || Date.now() - hit.at > NU_QUERY_CACHE_TTL) return null;
  var clone = function (f) { return Object.assign({}, f); };
  return { foods: hit.foods.map(clone), community: hit.community.map(clone) };
}
function nuQueryCachePut(q, foods, community) {
  var k = nuQueryCacheKey(q);
  foods = foods || []; community = community || [];
  if (!k || (!foods.length && !community.length)) return;
  if (!nu_queryCache[k]) nu_queryCacheKeys.push(k);
  nu_queryCache[k] = { at: Date.now(),
    foods: foods.map(function (f) { return Object.assign({}, f); }),
    community: community.map(function (f) { return Object.assign({}, f); }) };
  while (nu_queryCacheKeys.length > NU_QUERY_CACHE_MAX) delete nu_queryCache[nu_queryCacheKeys.shift()];
}

// Fetch trimmed USDA foods through the proxy. `opts` = { signal?, mealContext? }:
// `signal` cancels stale requests (manual search); `mealContext` is the Phase
// 4.2.6 per-item meal projection attached by the resolver for AI Quick Log.
// (Back-compat note: callers pass an options object — the resolver binds a small
// adapter, the one manual-search caller passes { signal }.)
async function nuUsdaSearch(query, opts) {
  opts = opts || {};
  if (!nuQuarantineReady()) throw new Error(nuQuarantineMessage());
  var s = await supabaseClient.auth.getSession();
  var token = s.data.session && s.data.session.access_token;
  if (!token) throw new Error('Not authenticated');
  var headers = { Authorization: 'Bearer ' + token };
  var contextual = false;   // any request-specific context → bypass the URL cache
  // Session correction memory (Phase 4.2.4): attach only the corrections relevant
  // to THIS query so the server can apply them immediately (before/without the
  // persistent write landing). The server treats this as untrusted evidence and
  // re-validates it; a failure here must never block search, so it is guarded.
  try {
    if (typeof nmSelectRelevant === 'function' && nu_corrections.length) {
      var rel = nmSelectRelevant(nu_corrections, { query: query });
      if (rel.length) { headers['X-Correction-Context'] = nmSerializeContext(rel); contextual = true; }
    }
  } catch (e) { /* correction context is best-effort */ }
  // Meal-level reasoning (Phase 4.2.6): attach this item's bounded, candidate-
  // independent meal projection so the server can rank it in the context of the
  // whole meal. Untrusted + re-validated server-side; best-effort, never blocks.
  try {
    if (opts.mealContext && typeof nuSerializeMealContext === 'function') {
      var mc = nuSerializeMealContext(opts.mealContext);
      if (mc) { headers['X-Meal-Context'] = mc; contextual = true; }
    }
  } catch (e) { /* meal context is best-effort */ }
  var fetchOpts = { headers: headers, signal: opts.signal };
  // A context-influenced request must NEVER be answered from the browser's
  // per-query cache: the plain (no-context) response for the same URL is cached
  // `private, max-age=60`, so an identical query would otherwise be served the
  // STALE non-context ranking (the cache is keyed by URL and ignores these
  // headers). `no-store` bypasses that so the context applies immediately. Plain
  // searches keep the short cache (common while typing).
  if (contextual) fetchOpts.cache = 'no-store';
  else {
    var cached = nuQueryCacheGet(query);
    if (cached) return (opts.withCommunity ? cached.foods.concat(cached.community) : cached.foods)
      .filter(function (f) { return !nuQuarantined(f); });
  }
  var res = await fetch('/api/usda-search?q=' + encodeURIComponent(query), fetchOpts);
  if (!res.ok) {
    var msg = 'Search failed.';
    try { var j = await res.json(); if (j && j.error) msg = j.error; } catch (e) {}
    var err = new Error(msg); err.status = res.status; throw err;
  }
  var data = await res.json();
  var foods = ((data && data.foods) || []).filter(function (f) { return !nuQuarantined(f); });
  // `community` (Open Food Facts, unverified) is returned only to callers that
  // ask for it — the search screen. Every resolver path gets USDA foods only.
  var community = (data && Array.isArray(data.community)) ? data.community.filter(function (f) { return !nuQuarantined(f); }) : [];
  if (!contextual) nuQueryCachePut(query, foods, community);
  return opts.withCommunity ? foods.concat(community) : foods;
}

// Candidate normalization + the serving engine (nuNormalizeUsdaFood,
// nuScalePer100, nuBuildServingOptions, nuDefaultServingKey) live in
// food-core.js.

// Mutate a normalized USDA food so its result row previews its true default
// serving: generic + cached portions → portion label + macros for that portion
// (same nuScalePer100 math the card uses). Idempotent; returns true if applied.
function nuApplyDefaultPortion(f) {
  var portions = f.usda_fdc_id != null ? nu_detailCache[f.usda_fdc_id] : null;
  if (f.has_serving || !portions || !portions.length) return false;
  var p = portions[0];
  var g = +p.gramWeight;
  var per100 = f.raw && f.raw.nutrients;
  if (!(g > 0) || !per100) return false;
  var pu = nuScalePer100(per100, g);
  f.serving_description = p.label + ' (' + nuRound(g) + ' g)';
  f.serving_amount = p.amount || 1;
  f.serving_unit = 'serving';
  f.grams = g;
  f.calories = pu.calories; f.protein = pu.protein; f.carbs = pu.carbs;
  f.fat = pu.fat; f.fiber = pu.fiber; f.sugar = pu.sugar;
  if (f.raw) f.raw.portions = portions;      // keep saved raw payload in sync
  return true;
}

// Prefetch household portions for the generic rows of the current result set so
// each row previews its real default serving. Uses the SAME fetch + session
// cache as the card, so tapping a row opens with identical data. Stale-guarded
// by nu_usdaSeq; failures leave the honest 100 g row.
function nuPrefetchPortions() {
  var seq = nu_usdaSeq, dirty = false;
  nu_usdaResults.forEach(function (f) {
    if (f.has_serving || f.usda_fdc_id == null) return;
    if (nu_detailCache[f.usda_fdc_id]) { dirty = nuApplyDefaultPortion(f) || dirty; return; }
    nuFetchUsdaDetail(f.usda_fdc_id).then(function () {
      if (seq !== nu_usdaSeq) return;          // a newer search superseded us
      if (nuApplyDefaultPortion(f)) nuRenderUsdaResults();
    });
  });
  if (dirty) nuRenderUsdaResults();
}

/* ── USDA search view — the DEFAULT path for a new entry ───────────────────── */
// isRoot: true when search is the modal's root (new Add Food) so there's no back
//   arrow — the user reaches the form by picking a result or "enter manually".
// preserve: keep the current query + results (used when returning from the form).
function nuShowUsdaSearch(isRoot, preserve) {
  nu_usdaIsRoot = !!isRoot;
  document.getElementById('nuAddView').style.display    = 'none';
  document.getElementById('nuSearchView').style.display = 'none';
  document.getElementById('nuUsdaView').style.display   = 'block';
  document.getElementById('nuModalTitle').textContent   = isRoot ? 'Add Food' : 'Search Foods';
  // Root search has no back (use ✕); non-root returns to the form via the arrow.
  document.getElementById('nuBackBtn').style.display = isRoot ? 'none' : 'inline-block';

  if (!preserve) {
    document.getElementById('nuUsdaInput').value = '';
    nu_searchQty = null;
    nuRenderQtyHint();
    nu_usdaResults = [];
    document.getElementById('nuUsdaResults').innerHTML = '';
    nuUsdaSetStatus('Search the food database to auto-fill calories & macros.');
    // Show the current pool at once, then refresh it in the background so a
    // food logged or starred since the last open is included.
    nuRenderOwnResults('');
    nuLoadOwnFoods(true).then(function () {
      var input = document.getElementById('nuUsdaInput');
      var view = document.getElementById('nuUsdaView');
      if (input && view && view.style.display !== 'none') nuRenderOwnResults(nuOwnQueryText(input.value));
    });
  }
  nuSyncFavBtn();
  setTimeout(function () { document.getElementById('nuUsdaInput').focus(); }, 60);
}

// Kept name for the form's "Search food database" button — opens a non-root search.
function nuOpenUsda() { nuShowUsdaSearch(false, false); }

// Return from the search view to the form (non-root back arrow).
function nuCloseUsda() {
  var v = document.getElementById('nuUsdaView');
  if (!v || v.style.display === 'none') return false;
  if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} nu_usdaAbort = null; }
  if (nu_usdaTimer) { clearTimeout(nu_usdaTimer); nu_usdaTimer = null; }
  nuShowForm(nu_formBackTo === 'search');
  return true;
}

// Manual-entry fallback — for custom foods or when USDA has no match. Opens the
// form blank (no carried provenance) so the user types their own macros.
function nuManualEntry() {
  nu_pendingSource = null;
  if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} nu_usdaAbort = null; }
  if (nu_usdaTimer) { clearTimeout(nu_usdaTimer); nu_usdaTimer = null; }
  document.getElementById('nuName').value     = '';
  document.getElementById('nuCalories').value = '';
  document.getElementById('nuProtein').value  = '';
  document.getElementById('nuCarbs').value    = '';
  document.getElementById('nuFat').value       = '';
  document.getElementById('nuServings').value = 1;
  if (!nu_recentLoaded) { nu_recentLoaded = true; nuLoadRecent(); }
  nu_formBackTo = 'search';            // back arrow returns to the search results
  nuShowForm(true);
  setTimeout(function () { document.getElementById('nuName').focus(); }, 60);
}

// Single back-button dispatcher — context-aware across the modal's sub-panels.
function nuModalBack() {
  var scan = document.getElementById('nuScanView');
  if (scan && scan.style.display !== 'none') { nuCloseScanner(); return; }
  var usda = document.getElementById('nuUsdaView');
  if (usda && usda.style.display !== 'none') { nuCloseUsda(); return; }
  var saved = document.getElementById('nuSearchView');
  if (saved && saved.style.display !== 'none') { nuCloseSearch(); return; }
  // Form is showing — return to the search results it came from.
  if (nu_formBackTo === 'search') nuShowUsdaSearch(nu_usdaIsRoot, true);
}

function nuUsdaSetStatus(msg, kind) {
  var el = document.getElementById('nuUsdaStatus');
  if (!el) return;
  el.className = 'nu-usda-status' + (kind ? ' ' + kind : '');
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
}

// Debounced + stale-cancelling input handler.
function nuUsdaInputChanged() {
  var q = document.getElementById('nuUsdaInput').value.trim();
  if (nu_usdaTimer) clearTimeout(nu_usdaTimer);
  nuCancelZeroTelemetry();        // the text changed — the last empty result was not final
  nu_searchQty = nuReadSearchQty(q);
  nuRenderQtyHint();
  // Own foods match on the food words only ("2 eggs" → "eggs"); local + instant.
  nuRenderOwnResults(nu_searchQty ? nu_searchQty.food : q);

  if (q.length < 2) {
    if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} nu_usdaAbort = null; }
    nu_usdaResults = [];
    document.getElementById('nuUsdaResults').innerHTML = '';
    nuUsdaSetStatus('Type at least 2 letters to search the food database.');
    return;
  }

  // A query already answered this session renders at once; a new one waits out
  // the debounce so typing doesn't fan out a request per keystroke.
  nu_usdaTimer = setTimeout(function () { nuRunUsdaSearch(q); }, nuQueryCacheGet(q) ? 0 : 300);
}

/* ── Search telemetry hooks (roadmap 4.5.17) ─────────────────────────────────
 * Two anonymous signals through FoodTelemetry (food-telemetry.js): a search
 * that settled on zero results, and which result position was picked. Never
 * awaited; a page without the module emits nothing. */
var NU_ZERO_SETTLE_MS = 2000;  // a zero-result counts only if the text stops changing
var nu_zeroTimer = null;

function nuTelemetry(kind, fields) {
  try {
    if (typeof FoodTelemetry !== 'undefined') FoodTelemetry.emit(kind, fields);
  } catch (e) { /* telemetry can never break logging */ }
}
function nuCancelZeroTelemetry() {
  if (nu_zeroTimer) { clearTimeout(nu_zeroTimer); nu_zeroTimer = null; }
}
// Half-typed words ("chic") return nothing all the time; only a query the user
// left standing is evidence of a real gap.
function nuScheduleZeroTelemetry(q) {
  nuCancelZeroTelemetry();
  nu_zeroTimer = setTimeout(function () {
    nu_zeroTimer = null;
    nuTelemetry('zero_result', { query: q });
  }, NU_ZERO_SETTLE_MS);
}
function nuSearchText() {
  var input = document.getElementById('nuUsdaInput');
  return input ? String(input.value || '').trim() : '';
}
function nuPickTelemetry(rank, source) {
  nuTelemetry('pick', {
    query: nuSearchText(), resultCount: Math.min(nu_usdaResults.length, 200),
    rank: rank, source: source, via: nu_quickSilent ? 'add' : 'row',
  });
}

async function nuRunUsdaSearch(q) {
  // Cancel any in-flight request and tag this one so a late response can't win.
  if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} }
  nu_usdaAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var seq = ++nu_usdaSeq;

  // Keep the previous results on screen (dimmed) while the new ones load, so
  // the list never flashes empty between keystrokes. The rows still map to
  // nu_usdaResults, so tapping one mid-load opens the food that is shown.
  nuUsdaSetStatus('Searching…', 'loading');
  var listEl = document.getElementById('nuUsdaResults');
  if (listEl && listEl.classList) listEl.classList.add('is-stale');
  function settle(clear) {
    if (!listEl) return;
    if (listEl.classList) listEl.classList.remove('is-stale');
    if (clear) { nu_usdaResults = []; listEl.innerHTML = ''; }
  }

  try {
    var foods = await nuUsdaSearch(q, { signal: nu_usdaAbort ? nu_usdaAbort.signal : undefined, withCommunity: true });
    if (seq !== nu_usdaSeq) return;                       // a newer search superseded us
    var results = foods.map(nuNormalizeUsdaFood);
    if (!results.length) {
      settle(true);
      nuUsdaSetStatus('No foods found for “' + q + '”.', 'empty');
      nuScheduleZeroTelemetry(q);
      return;
    }
    nu_usdaResults = results;
    settle(false);
    nuUsdaSetStatus('');
    nuRenderUsdaResults();
    nuPrefetchPortions();   // rows update to their true default household serving
  } catch (err) {
    if (err && err.name === 'AbortError') return;         // stale request — ignore
    if (seq !== nu_usdaSeq) return;
    settle(true);
    console.error('nuRunUsdaSearch error:', err);
    nuUsdaSetStatus(err && err.message ? err.message : 'Search failed. Try again.', 'error');
  }
}

var NU_GROUP_LABELS = { branded: 'Branded foods', generic: 'USDA generic foods',
  community: 'Community foods · Open Food Facts' };

function nuRenderUsdaResults() {
  var list = document.getElementById('nuUsdaResults');
  if (!list) return;
  // Results arrive branded-first (proxy-ranked); insert a header whenever the
  // group changes so branded and generic foods are visually separated.
  // Presentation goes through the shared FoodDisplay model (Phase 4.2.8): the
  // primary line is the simplified name (brand stripped so it never shows
  // twice), the sub-line is USDA badge · brand · clean serving, and calories
  // live ONLY in the right column (no duplicate kcal in the macro line).
  var lastGroup = null;
  var shownAbove = nuOwnShownFdcIds();   // already listed under "Your foods"
  list.innerHTML = nu_usdaResults.map(function (f, i) {
    if (f.usda_fdc_id != null && shownAbove[String(f.usda_fdc_id)]) return '';
    var header = '';
    var group = f.group || 'generic';
    if (group !== lastGroup) {
      lastGroup = group;
      header = '<div class="nu-usda-group">' + (NU_GROUP_LABELS[group] || 'USDA foods') + '</div>';
    }
    var dm = FoodDisplay.buildFoodDisplay(f);
    var meta = dm.secondaryParts.map(nuEsc);   // brand · variety (identity)
    meta.push(nuEsc(dm.serving));
    var sub = (nuIsUnverified(f)
      ? '<span class="nu-unverified-sm">Unverified</span>'
      : '<span class="nu-verified-sm">USDA</span>') + ' · ' + meta.join(' · ');
    return header +
      '<div class="nu-usda-row">' +
        '<button type="button" class="nu-usda-open" onclick="nuPickUsda(' + i + ')" title="' + nuEsc(dm.fullName) + '">' +
          '<span class="nu-usda-main">' +
            '<span class="nu-usda-name" aria-label="' + nuEsc(dm.fullName) + '">' + nuEsc(dm.name) + '</span>' +
            '<span class="nu-usda-sub">' + sub + '</span>' +
            '<span class="nu-usda-macros">' + nuEsc(dm.macroSummary) + '</span>' +
          '</span>' +
          '<span class="nu-usda-cals">' + dm.calories + '<small>kcal</small></span>' +
        '</button>' +
        nuAddButton('usda', i, dm.fullName) +
      '</div>';
  }).join('');
}

// Selecting a USDA result opens the polished selected-food card: name + brand +
// ✓USDA header, a serving dropdown (built from the payload), a quantity stepper,
// and a big live macro readout. The user only picks serving + quantity.
var nu_servingOptions = [];
var nu_servingTouched = false;   // true once the user changes the serving select
var nu_detailCache = {};         // fdcId → trimmed portions[] (session cache)

// Render the serving <select> from nu_servingOptions, selecting `selectedKey`.
// The <select> stays the single source of truth for the chosen serving (every
// reader uses its value); it is visually replaced by a row of tappable chips —
// one tap to switch between grams, cups and pieces instead of tap-scroll-tap.
function nuRenderServingSelect(selectedKey) {
  var sel = document.getElementById('nuServingSelect');
  if (!sel) return;
  sel.innerHTML = nu_servingOptions.map(function (o) {
    return '<option value="' + o.key + '">' + nuEsc(o.label) + '</option>';
  }).join('');
  if (selectedKey != null) sel.value = selectedKey;
  var chips = document.getElementById('nuServingChips');
  if (chips) {
    // Long lists fold: the first few servings and Custom stay visible, the rest
    // sit behind "More" so the card never grows past a few rows. The selected
    // serving is always shown (nuSyncServingChips un-folds it).
    var fold = nu_servingOptions.length > NU_SERVING_CHIPS_MAX;
    var extras = 0;
    chips.innerHTML = nu_servingOptions.map(function (o, i) {
      var extra = fold && !o.custom && i >= NU_SERVING_CHIPS_LEAD;
      if (extra) extras++;
      return '<button type="button" class="nu-serving-chip' + (extra ? ' is-extra' : '') + '" role="radio" aria-checked="false"' +
        ' data-key="' + nuEsc(o.key) + '" onclick="nuPickServing(' + i + ')">' + nuEsc(nuServingChipLabel(o)) + '</button>';
    }).join('') + (extras
      ? '<button type="button" class="nu-serving-more" onclick="nuExpandServings()">More (' + extras + ')</button>'
      : '');
    if (chips.classList) chips.classList.toggle('is-expanded', !!nu_servingExpanded);
  }
  nuSyncServingChips();
}
var NU_SERVING_CHIPS_MAX  = 6;   // more options than this → fold
var NU_SERVING_CHIPS_LEAD = 4;   // servings kept visible ahead of the fold
var nu_servingExpanded = false;  // reset each time a card opens
function nuExpandServings() {
  nu_servingExpanded = true;
  var chips = document.getElementById('nuServingChips');
  if (chips && chips.classList) chips.classList.add('is-expanded');
}
// Chip text: the option's own label, with the custom entry named by its unit.
function nuServingChipLabel(o) {
  if (o.custom) return (nu_pendingSource && nu_pendingSource.is_liquid) ? 'Custom ml' : 'Custom grams';
  return o.label;
}
// Mirror the select's value onto the chips (called after every serving change,
// including programmatic ones — typed amounts, late-arriving portions).
function nuSyncServingChips() {
  var sel = document.getElementById('nuServingSelect');
  var chips = document.getElementById('nuServingChips');
  if (!sel || !chips || !chips.querySelectorAll) return;
  var list = chips.querySelectorAll('.nu-serving-chip');
  for (var i = 0; i < list.length; i++) {
    var on = list[i].getAttribute('data-key') === sel.value;
    list[i].setAttribute('aria-checked', on ? 'true' : 'false');
    list[i].classList.toggle('is-on', on);
    if (on) list[i].classList.remove('is-extra');     // the chosen serving is never folded away
  }
}
function nuPickServing(i) {
  var o = nu_servingOptions[i];
  var sel = document.getElementById('nuServingSelect');
  if (!o || !sel) return;
  sel.value = o.key;
  nuServingChanged(o.key);
  if (o.custom) {
    var customEl = document.getElementById('nuCustomGrams');
    if (customEl) customEl.focus();
  }
}

// User changed the serving — mark it touched so a late portions fetch won't override.
function nuServingChanged(key) {
  nu_servingTouched = true;
  nuApplyServing(key);
}

/* ── Quantity typed in the search box (roadmap 5.4.12) ────────────────────────
 * "200g chicken" / "2 eggs" / "1.5 cups rice": the shared parseQueryQuantity
 * (food-ranking.js) reads the amount the search query strips, and the picked
 * food opens with that amount already set. Serving choice is the SAME shared
 * rule AI Quick Log uses (nuAiChooseServing) — nothing is decided here:
 *   • a stated weight            → custom grams, quantity 1
 *   • a unit the food can express→ that serving, quantity ÷ the label's count
 *   • another volume unit        → converted (shared nuVolumeAmount): ml for a
 *                                  liquid, or grams through one of the food's
 *                                  own gram-weighted cup/spoon servings
 *   • a bare count               → the default serving × the count
 *   • a unit the food can NOT express → nothing is applied (never a guess)
 * The user still sees and confirms the card before anything is saved. */
var nu_searchQty = null;       // amount parsed from the current search text, or null
var nu_cardQty   = null;       // { pq, applied } for the card that is open

// The food words of a search text — own foods match on these ("2 eggs" → "eggs").
function nuOwnQueryText(text) {
  var pq = nuReadSearchQty(text);
  return pq ? pq.food : text;
}

// Plain-words label for a parsed amount: "200 g", "1.5 cup", "2 ×".
function nuQtyLabel(pq) {
  if (!pq) return '';
  var n = Math.round(+pq.quantity * 100) / 100;
  return pq.unit ? (n + ' ' + pq.unit) : (n + ' ×');
}

// One quiet line under the search box so the user knows the amount was read.
function nuRenderQtyHint() {
  var el = document.getElementById('nuQtyHint');
  if (!el) return;
  el.textContent = nu_searchQty ? ('Amount: ' + nuQtyLabel(nu_searchQty) + ' — set when you pick a food') : '';
  el.style.display = nu_searchQty ? 'block' : 'none';
}

function nuReadSearchQty(text) {
  try { return (typeof parseQueryQuantity === 'function') ? parseQueryQuantity(text) : null; }
  catch (e) { return null; }
}

// Apply the pending amount to the open card. Returns true once applied.
// Called on open and again when household portions arrive (a unit like "cup"
// often only exists in the fetched portions). Never overrides a serving the
// user has chosen by hand.
function nuApplySearchQuantity(f) {
  var st = nu_cardQty;
  if (!st || st.applied || nu_servingTouched || nu_pendingSource !== f) return false;
  var pq = st.pq, qty = +pq.quantity;
  var per100 = f.raw && f.raw.nutrients;
  var sel = document.getElementById('nuServingSelect');
  var customEl = document.getElementById('nuCustomGrams');
  var servingsEl = document.getElementById('nuServings');
  if (!sel || !servingsEl || !(qty > 0)) return false;
  function hasKey(k) { return nu_servingOptions.some(function (o) { return o.key === k; }); }
  var key = null, servings = 1, custom = null;

  if (per100 && +pq.grams > 0 && !f.is_liquid && hasKey('custom')) {
    key = 'custom'; custom = +pq.grams;
  } else if (pq.unit) {
    // (1) the food's own serving in that unit ("1 cup (158 g)", "2 tbsp (32 g)")…
    var sv = (pq.unit === 'ml' || pq.unit === 'l' || pq.unit === 'fl oz') ? null
      : nuAiChooseServing(f, nu_servingOptions, (f.raw && f.raw.portions) || nu_detailCache[f.usda_fdc_id] || [],
          { quantity: qty, unit: pq.unit, grams: null, text: '' });
    if (sv && sv.matchedUnit && sv.key && !sv.custom && hasKey(sv.key)) {
      key = sv.key;
      servings = qty / (sv.unitCount > 0 ? sv.unitCount : 1);
    } else {
      // (2) …else a volume converted through a verified anchor (shared
      // nuVolumeAmount): ml for a liquid, or grams via one of this food's own
      // gram-weighted volume servings. No anchor → nothing applied; retried
      // when household portions load.
      var vol = per100 && hasKey('custom') ? nuVolumeAmount(f, nu_servingOptions, qty, pq.unit) : null;
      if (!vol) return false;
      key = 'custom'; custom = (vol.ml != null) ? vol.ml : vol.grams;
    }
  } else {
    key = sel.value;                 // bare count × the default serving
    servings = qty;
  }
  servings = Math.round(servings * 100) / 100;
  if (!key || !(servings > 0)) return false;

  sel.value = key;
  if (custom != null && customEl) customEl.value = custom;
  servingsEl.value = servings;
  nuApplyServing(key);
  // A unit/weight match is an explicit serving choice: lock it so late-arriving
  // portions don't re-default it. A bare count keeps following the default
  // serving ("2 eggs" → 2 × 100 g → 2 × 1 large once portions arrive).
  if (pq.unit || custom != null) { nu_servingTouched = true; st.applied = true; }
  return true;
}

function nuPickUsda(i) {
  var f = nu_usdaResults[i];
  if (!f) return;
  if (nuQuarantined(f)) { showToast(nuQuarantineMessage()); return; }
  // Community rows report as 'branded' (the telemetry vocabulary has no
  // separate source for them yet).
  nuPickTelemetry(i, (f.group === 'branded' || f.group === 'community') ? 'branded' : 'generic');
  nuOpenUsdaCard(f, nu_searchQty);
}

// Open the selected-food card for a normalized USDA food — the one card path
// for a tapped search row AND a tapped "Your foods" row.
// A food from the Open Food Facts barcode fallback (community data, not USDA).
// Read from the raw payload so the shared NormalizedFood shape is untouched.
function nuIsUnverified(f) {
  return !!(f && (f.source === 'off' || (f.raw && f.raw.source === 'off')));
}
// Rebuild community provenance without representing it as a USDA food.
function nuCommunityReplaySource(item) {
  return { name: item.name, source: 'off', gtin_upc: item.gtin_upc, brand: item.brand || null,
    serving_unit: item.serving_unit || null, serving_amount: item.serving_amount,
    serving_description: item.serving_description || null, grams: item.grams,
    fiber: item.fiber, sugar: item.sugar,
    raw: item.raw_food || null };
}
// Card badge: the green USDA mark, or a neutral "Unverified" one that names the
// source (which is also the attribution Open Food Facts' licence asks for).
function nuRenderSourceBadge(f) {
  var badge = document.getElementById('nuCardSource');
  var note = document.getElementById('nuCardSourceNote');
  var off = nuIsUnverified(f);
  if (badge) {
    badge.textContent = off ? 'Unverified' : 'USDA';
    badge.className = off ? 'nu-unverified' : 'nu-verified';
  }
  if (note) {
    note.textContent = off ? 'From Open Food Facts, a community database. Check it against the label.' : '';
    note.style.display = off ? 'block' : 'none';
  }
}

function nuOpenUsdaCard(f, searchQty) {
  nu_servingExpanded = false;
  nu_cardQty = searchQty ? { pq: searchQty, applied: false } : null;
  nu_pendingSource = f;
  nu_servingTouched = false;
  document.getElementById('nuName').value = f.name;      // logged name keeps the brand suffix

  // Card header. Simplified name (matches the row the user tapped); the full
  // canonical description stays available on hover via title.
  var cardDm = FoodDisplay.buildFoodDisplay(f);
  var cnEl = document.getElementById('nuCardName');
  cnEl.textContent = cardDm.name;
  cnEl.title = cardDm.fullName;
  var bEl = document.getElementById('nuCardBrand');
  // Brand + variety as secondary identity metadata, from the shared model.
  var cardMeta = [cardDm.brand, cardDm.variety].filter(Boolean).join(' · ');
  bEl.textContent = cardMeta;
  bEl.style.display = cardMeta ? 'inline-block' : 'none';
  nuRenderSourceBadge(f);

  // Same serving rule as the search list (nuDefaultServingKey). Portions already
  // cached by the row prefetch apply synchronously, so the card opens showing
  // exactly what the row previewed; otherwise the async fetch merges them in.
  var cachedPortions = f.usda_fdc_id != null ? nu_detailCache[f.usda_fdc_id] : null;
  nu_servingOptions = nuBuildServingOptions(f, cachedPortions);
  var def = nuDefaultServingKey(f, nu_servingOptions, cachedPortions);
  nuRenderServingSelect(def);
  document.getElementById('nuCustomGrams').value = '';
  document.getElementById('nuServings').value = 1;

  nu_formBackTo = 'search';            // back arrow returns to the search results
  nuShowForm(true);                    // switches the form into USDA-card mode
  nuApplyServing(def);                 // fills hidden inputs + readout for the default serving
  nuApplySearchQuantity(f);            // "200g chicken" → opens already set to 200 g
  setTimeout(function () {
    var chips = document.getElementById('nuServingChips');
    var on = chips && chips.querySelector && chips.querySelector('.nu-serving-chip.is-on');
    if (on) on.focus();
  }, 60);

  // Non-blocking: enrich the dropdown with real household servings when they arrive.
  if (f.usda_fdc_id != null && !cachedPortions) nuLoadPortions(f);
}

// Fetch USDA detail portions (cached, abortable) and merge them into the serving
// dropdown. Purely additive — any failure leaves the 3.1.2 options in place.
async function nuLoadPortions(f) {
  var portions = await nuFetchUsdaDetail(f.usda_fdc_id);
  if (nu_pendingSource !== f) return;          // user moved on — stale result
  if (!portions || !portions.length) return;   // graceful fallback: keep base options

  // Persist the fuller detail (household portions) into the saved raw payload.
  if (f.raw) f.raw.portions = portions;

  var sel = document.getElementById('nuServingSelect');
  var prevKey = sel ? sel.value : null;
  nu_servingOptions = nuBuildServingOptions(f, portions);

  if (!nu_servingTouched && !f.has_serving) {
    // Generic food: default to the primary USDA household serving (egg →
    // 1 large). Foods with a manufacturer serving KEEP it as the default —
    // that's what their search row previewed (portions stay in the dropdown).
    var def = nuDefaultServingKey(f, nu_servingOptions, portions);
    nuRenderServingSelect(def);
    nuApplyServing(def);
    nuApplySearchQuantity(f);          // a typed unit may only exist now ("1 cup" portion)
  } else {
    // Respect the user's choice; keep it selected if it still exists.
    var keep = nu_servingOptions.some(function (o) { return o.key === prevKey; }) ? prevKey : (sel && sel.value);
    nuRenderServingSelect(keep);
  }
}

// GET trimmed USDA portions for an fdcId. Cached per session; ~3.5s timeout; any
// error/empty returns [] so the caller silently keeps the base serving options.
async function nuFetchUsdaDetail(fdcId) {
  if (nu_detailCache[fdcId]) return nu_detailCache[fdcId];
  try {
    var s = await supabaseClient.auth.getSession();
    var token = s.data.session && s.data.session.access_token;
    if (!token) return [];
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 3500) : null;
    var res = await fetch('/api/usda-food?fdcId=' + encodeURIComponent(fdcId), {
      headers: { Authorization: 'Bearer ' + token }, signal: ctrl ? ctrl.signal : undefined,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return [];
    var data = await res.json();
    var portions = (data && data.portions) || [];
    nu_detailCache[fdcId] = portions;          // cache even [] to avoid refetching
    return portions;
  } catch (e) {
    return [];                                  // network/abort → silent fallback
  }
}

/* ── Barcode scanner (Phase 3.2) ────────────────────────────────────────────
 * Scans a packaged food's UPC/EAN and feeds the matched USDA branded food into
 * the EXISTING flow: /api/usda-barcode returns the same trimmed shape as
 * search, so nuNormalizeUsdaFood → nuPickUsda → serving card → nuSave all run
 * unchanged. Engine: native BarcodeDetector where available, else ZXing UMD
 * lazy-loaded from jsdelivr (SRI-pinned). Structured so later phases (QR,
 * label/receipt scanning) can add engines/formats without reshaping the flow.
 * ─────────────────────────────────────────────────────────────────────────── */
var NU_SCAN_FORMATS  = ['ean_13', 'ean_8', 'upc_a', 'upc_e']; // retail barcodes only (QR later)
var NU_SCAN_COOLDOWN = 2000;      // ms before the same code may trigger again
var NU_ZXING_SRC = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
var NU_ZXING_SRI = 'sha384-BzBxP10ZE72aitqj5UMmUsbKFliP/DZqA8Wq+BNNhlIJDGoEd1tpkMYXOg9+n6sB';

var nu_scanStream  = null;        // getUserMedia stream (native-detector path)
var nu_scanTimer   = null;        // native detect-loop interval
var nu_scanReader  = null;        // ZXing reader (fallback path — owns its stream)
var nu_scanBusy    = false;       // a lookup is in flight — pause detections
var nu_scanTried   = {};          // per-session codes already looked up and not found
var nu_lastScan    = { code: null, at: 0 };
var nu_zxingLoad   = null;        // cached ZXing script-load promise

function nuScanSetStatus(msg, kind) {
  var el = document.getElementById('nuScanStatus');
  if (!el) return;
  el.className = 'nu-scan-status' + (kind ? ' ' + kind : '');
  el.textContent = msg || '';
}

// Open the scanner sub-view (from the USDA search view) and start the camera.
function nuOpenScanner() {
  if (nu_usdaAbort) { try { nu_usdaAbort.abort(); } catch (e) {} nu_usdaAbort = null; }
  if (nu_usdaTimer) { clearTimeout(nu_usdaTimer); nu_usdaTimer = null; }
  document.getElementById('nuUsdaView').style.display = 'none';
  document.getElementById('nuScanView').style.display = 'block';
  document.getElementById('nuModalTitle').textContent = 'Scan Barcode';
  document.getElementById('nuBackBtn').style.display  = 'inline-block';
  document.getElementById('nuScanSearchBtn').style.display = 'none';
  document.getElementById('nuScanCode').value = '';
  nu_scanTried = {};
  nu_lastScan = { code: null, at: 0 };
  nuSyncFavBtn();
  nuScanSetStatus('Starting camera…');
  nuStartCamera();
}

// Stop the scanner and return to the USDA search (preserving its results).
function nuCloseScanner() {
  nuStopScanner();
  document.getElementById('nuScanView').style.display = 'none';
  nuShowUsdaSearch(nu_usdaIsRoot, true);
}

// "Search manually instead" — back to the USDA search with the input focused.
function nuScanToSearch() {
  nuCloseScanner();
  setTimeout(function () { document.getElementById('nuUsdaInput').focus(); }, 80);
}

// Start live scanning. Native BarcodeDetector runs on our own camera stream;
// otherwise ZXing manages the (rear) camera itself. Camera failure NEVER blocks
// the flow — manual barcode entry and the search stay available.
async function nuStartCamera() {
  var video = document.getElementById('nuScanVideo');
  if (!video) return;
  var hasCamera = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  if (!hasCamera) {
    nuScanSetStatus('Camera not supported on this device — type the barcode below.', 'error');
    return;
  }
  // The permission prompt can outlive the scan view (user backs out / closes the
  // modal while it's up) — anything acquired after that must be released at once.
  function scanGone() {
    var v = document.getElementById('nuScanView');
    return !v || v.style.display === 'none';
  }
  try {
    if (typeof window.BarcodeDetector !== 'undefined') {
      var detector = new window.BarcodeDetector({ formats: NU_SCAN_FORMATS });
      nu_scanStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }, audio: false,
      });
      if (scanGone()) { nuStopScanner(); return; }
      video.srcObject = nu_scanStream;
      await video.play().catch(function () {});
      nuScanSetStatus('Point your camera at the barcode.');
      nu_scanTimer = setInterval(async function () {
        if (nu_scanBusy || !nu_scanStream || video.readyState < 2) return;
        try {
          var codes = await detector.detect(video);
          if (codes && codes.length) nuScanHit(codes[0].rawValue);
        } catch (e) { /* per-frame detect errors are non-fatal */ }
      }, 250);
    } else {
      await nuLoadZxing();
      if (scanGone()) return;
      var hints = new Map();
      hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [
        ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8,
        ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E,
      ]);
      nu_scanReader = new ZXing.BrowserMultiFormatReader(hints);
      // undefined deviceId → ZXing requests the environment (rear) camera.
      await nu_scanReader.decodeFromVideoDevice(undefined, video, function (result) {
        if (result && !nu_scanBusy) nuScanHit(result.getText());
      });
      nuScanSetStatus('Point your camera at the barcode.');
    }
  } catch (err) {
    nuStopScanner();
    var name = err && err.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      nuScanSetStatus('Camera access denied — allow camera in your browser, or type the barcode below.', 'error');
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      nuScanSetStatus('No camera found — type the barcode below.', 'error');
    } else {
      console.error('nuStartCamera error:', err);
      nuScanSetStatus('Couldn’t start the camera — type the barcode below.', 'error');
    }
  }
}

// Stop camera tracks / detect loop / ZXing reader. Safe to call repeatedly.
function nuStopScanner() {
  if (nu_scanTimer) { clearInterval(nu_scanTimer); nu_scanTimer = null; }
  if (nu_scanStream) {
    try { nu_scanStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    nu_scanStream = null;
  }
  if (nu_scanReader) {
    try { nu_scanReader.reset(); } catch (e) {}      // stops ZXing's own stream
    nu_scanReader = null;
  }
  var video = document.getElementById('nuScanVideo');
  if (video) video.srcObject = null;
}

// Rotating the phone can pause the live <video> (WebKit), and a paused feed
// keeps handing the detector the same frozen frame — scanning silently stops.
// Resume it whenever the viewport changes while a camera is running. Both the
// native and ZXing paths render into the same element.
function nuScanResume() {
  if (!nu_scanStream && !nu_scanReader) return;
  var video = document.getElementById('nuScanVideo');
  if (video && video.paused && video.srcObject) {
    try { var p = video.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('orientationchange', function () { setTimeout(nuScanResume, 600); });
  window.addEventListener('resize', nuScanResume);
}

// Lazy, SRI-pinned ZXing loader (CSP already allows cdn.jsdelivr.net scripts).
function nuLoadZxing() {
  if (typeof window.ZXing !== 'undefined') return Promise.resolve();
  if (nu_zxingLoad) return nu_zxingLoad;
  nu_zxingLoad = new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.src = NU_ZXING_SRC;
    s.integrity = NU_ZXING_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = resolve;
    s.onerror = function () { nu_zxingLoad = null; reject(new Error('scanner load failed')); };
    document.head.appendChild(s);
  });
  return nu_zxingLoad;
}

// A code was detected in frame. Debounce: ignore while a lookup is in flight,
// within the cooldown for the same code, or after this code already came back
// not-found this session (the same barcode stays in frame for many frames).
function nuScanHit(raw) {
  var code = String(raw || '').replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return;
  var now = Date.now();
  if (nu_scanBusy) return;
  if (nu_scanTried[code]) return;
  if (nu_lastScan.code === code && now - nu_lastScan.at < NU_SCAN_COOLDOWN) return;
  nu_lastScan = { code: code, at: now };
  nuBarcodeLookup(code);
}

// Manual barcode entry fallback (works even when the camera never started).
function nuManualBarcode() {
  var code = document.getElementById('nuScanCode').value.replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) {
    nuScanSetStatus('Enter the 8–14 digit barcode number.', 'error');
    return;
  }
  if (!nu_scanBusy) nuBarcodeLookup(code);
}

// Look the code up through the server proxy. Success stops the camera and opens
// the EXISTING selected-food card (nuPickUsda) with the matched food.
async function nuBarcodeLookup(code) {
  if (!nuQuarantineReady()) { nuScanSetStatus(nuQuarantineMessage(), 'error'); return; }
  nu_scanBusy = true;
  nuScanSetStatus('Looking up ' + code + '…', 'loading');
  try {
    var s = await supabaseClient.auth.getSession();
    var token = s.data.session && s.data.session.access_token;
    if (!token) throw new Error('Not authenticated');
    // `pv` = nutrition-panel rule version. Barcode answers are browser-cached for
    // a day; bumping it whenever the shared panel rule (api/_panel.js) changes
    // means no answer cached under an older rule is ever reused.
    var res = await fetch('/api/usda-barcode?code=' + encodeURIComponent(code) + '&pv=4', {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!res.ok) {
      var msg = 'Lookup failed. Try again.';
      try { var j = await res.json(); if (j && j.error) msg = j.error; } catch (e) {}
      throw new Error(msg);
    }
    var data = await res.json();
    if (!data || !data.food || nuQuarantined(data.food) || nuQuarantined({ gtin_upc: code })) {
      nu_scanTried[code] = true;                  // don't re-hit USDA while it stays in frame
      nuScanSetStatus('Food not found. Search manually instead.', 'error');
      document.getElementById('nuScanSearchBtn').style.display = 'block';
      return;
    }
    // Matched — stop the camera, hand the food to the normal USDA pick flow.
    nuStopScanner();
    document.getElementById('nuScanView').style.display = 'none';
    nu_usdaResults = [nuNormalizeUsdaFood(data.food)];
    nuRenderUsdaResults();                        // back arrow lands on this result
    nuPickUsda(0);
  } catch (err) {
    console.error('nuBarcodeLookup error:', err);
    nuScanSetStatus(err && err.message ? err.message : 'Lookup failed. Try again.', 'error');
  } finally {
    nu_scanBusy = false;
  }
}

/* ── Favorites + Recent foods (Phase 3.3) ───────────────────────────────────
 * Identity (nuFoodKey) lives in food-core.js — PERSISTED format, pinned by
 * regression test. Favorites persist in public.user_food_favorites (RLS:
 * own rows only) and keep the trimmed USDA raw payload, so tapping one
 * reopens the full serving-aware food card through the EXISTING
 * nuNormalizeUsdaFood → nuPickUsda path. Recent foods are derived from
 * food_logs history — no extra save action.
 * ─────────────────────────────────────────────────────────────────────────── */

var nu_favorites  = null;  // favorite rows (newest first); null until first load
var nu_favKeys    = {};    // food_key → true, for O(1) star state
var nu_favBusy    = false; // one toggle in flight at a time
var nu_favLoad    = null;  // in-flight first load (concurrent callers share it)
var nu_editSource = null;  // USDA identity of the log being edited — favorites only
var nu_existingSource = null; // original log identity, regardless of name or favorite eligibility

// Shared modal reset: clear carried state and hide every sub-panel. Used by
// BOTH modal entry points (nuOpenModal, nuOpenModalWithFood) so they can't drift.
function nuResetModalState() {
  nuOwnReset(null);
  nu_pendingBaseline = null;
  nu_addIntent = null; nuBoundaryIntentsClear('add:');
  nuCancelZeroTelemetry();
  nu_searchQty = null; nu_cardQty = null;
  nu_pendingSource = null;
  nu_editSource = null;
  nu_existingSource = null;
  nu_formBackTo = null;
  document.getElementById('nuSearchView').style.display = 'none';
  var usdaView = document.getElementById('nuUsdaView');
  if (usdaView) usdaView.style.display = 'none';
  var scanView = document.getElementById('nuScanView');
  if (scanView) { nuStopScanner(); scanView.style.display = 'none'; }
  document.getElementById('nuAddView').style.display = 'none';
}

async function nuLoadFavorites(force) {
  if (nu_favorites && !force) return nu_favorites;
  if (nu_favLoad) return nu_favLoad;      // first load in flight — share it
  nu_favLoad = nuRunFavoritesLoad();
  try { return await nu_favLoad; } finally { nu_favLoad = null; }
}

async function nuRunFavoritesLoad() {
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session && s.data.session.user && s.data.session.user.id;
    if (!uid) { nu_favorites = []; nu_favKeys = {}; return nu_favorites; }
    var res = await supabaseClient
      .from('user_food_favorites')
      .select('food_key, food_name, brand_name, source, fdc_id, gtin_upc, serving_unit, serving_qty, calories, protein_g, carbs_g, fat_g, raw_food')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });
    if (res.error) throw res.error;
    nu_favorites = res.data || [];
    nu_favKeys = {};
    nu_favorites.forEach(function (f) { nu_favKeys[f.food_key] = true; });
  } catch (e) {
    console.error('nuLoadFavorites error:', e);
    nu_favorites = nu_favorites || [];
  }
  return nu_favorites;
}

// The food currently shown in the Add/Edit form, as a favorites row (or null
// when there is nothing favoritable yet — e.g. blank manual form). USDA macros
// are the currently selected serving's per-unit values; the raw payload lets the
// card rebuild every serving option regardless.
function nuFavCandidate() {
  function num(id) { var v = parseFloat(document.getElementById(id).value); return isNaN(v) ? null : v; }
  var f = nu_pendingSource;
  if (f && nuIsUnverified(f) && f.gtin_upc) {
    if (typeof nqKey !== 'function') return null;
    return { food_key: nqKey(f), food_name: f.name, brand_name: f.brand || null,
      source: 'off', fdc_id: null, gtin_upc: f.gtin_upc,
      serving_unit: f.serving_unit || null, serving_qty: f.serving_amount != null ? f.serving_amount : null,
      calories: num('nuCalories'), protein_g: num('nuProtein'), carbs_g: num('nuCarbs'), fat_g: num('nuFat'),
      raw_food: f.raw || null };
  }
  if (f && f.usda_fdc_id != null) {
    return {
      food_key: nuFoodKey(f),
      food_name: f.name,
      brand_name: f.brand || null,
      source: 'usda',
      fdc_id: parseInt(f.usda_fdc_id, 10) || null,
      gtin_upc: f.gtin_upc || null,
      serving_unit: f.serving_unit || null,
      serving_qty: f.serving_amount != null ? f.serving_amount : null,
      calories: f.calories, protein_g: f.protein, carbs_g: f.carbs, fat_g: f.fat,
      raw_food: f.raw || null,
    };
  }
  var name = document.getElementById('nuName').value.trim();
  // Editing a USDA-logged entry: keep the food's USDA identity as long as the
  // name is untouched — the SAME rule nuSave uses for provenance. A renamed
  // entry is a different food, so it falls through to the custom key.
  // Personal values (draft boundary flag): an edited provider entry is favorited as the member's
  // own food, never as the provider food carrying edited numbers.
  var personal = window.NU_WRITE_BOUNDARY === true && ((typeof nuOwnCustomized === 'function' && nuOwnCustomized()) ||
    (nu_existingSource && nu_existingSource.values_modified === true));
  if (nu_editSource && name && !personal && (name === nu_editSource.name || nu_editSource.source === 'off')) {
    if (nu_editSource.source === 'off') {
      if (typeof nqKey !== 'function') return null;
      return { food_key: nqKey(nu_editSource), food_name: name, brand_name: nu_editSource.brand,
        source: 'off', fdc_id: null, gtin_upc: nu_editSource.gtin_upc,
        serving_unit: nu_editSource.serving_unit, serving_qty: nu_editSource.serving_amount,
        calories: num('nuCalories'), protein_g: num('nuProtein'), carbs_g: num('nuCarbs'), fat_g: num('nuFat'), raw_food: null };
    }
    return {
      food_key: nuFoodKey(nu_editSource),
      food_name: name,
      brand_name: nu_editSource.brand,
      source: 'usda',
      fdc_id: parseInt(nu_editSource.usda_fdc_id, 10) || null,
      gtin_upc: nu_editSource.gtin_upc,
      serving_unit: nu_editSource.serving_unit,
      serving_qty: nu_editSource.serving_amount,
      calories: num('nuCalories'), protein_g: num('nuProtein'),
      carbs_g: num('nuCarbs'), fat_g: num('nuFat'),
      raw_food: null,     // attached at toggle time from the log row (best effort)
    };
  }
  if (!name) return null;
  return {
    food_key: nuFoodKey({ name: name }),
    food_name: name, brand_name: null, source: 'custom',
    fdc_id: null, gtin_upc: null, serving_unit: null, serving_qty: null,
    calories: num('nuCalories'), protein_g: num('nuProtein'),
    carbs_g: num('nuCarbs'), fat_g: num('nuFat'),
    raw_food: null,
  };
}

// Header star: shown only while the Add/Edit form is visible AND the current
// food has an identity. Filled ★ = favorited. Safe to call from any view.
function nuSyncFavBtn() {
  var btn = document.getElementById('nuFavBtn');
  if (!btn) return;
  var formView = document.getElementById('nuAddView');
  var cand = (formView && formView.style.display !== 'none') ? nuFavCandidate() : null;
  if (!cand) { btn.style.display = 'none'; return; }
  btn.style.display = 'inline-block';
  var on = !!nu_favKeys[cand.food_key];
  btn.textContent = on ? '★' : '☆';
  btn.classList.toggle('on', on);
  btn.title = on ? 'Remove from favorites' : 'Save to favorites';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  // First open: favorites may not be loaded yet — refresh the star when they land.
  if (!nu_favorites) nuLoadFavorites().then(function () { nuSyncFavBtn(); });
}

async function nuToggleFavorite() {
  if (nu_favBusy) return;
  var cand = nuFavCandidate();
  if (!cand) { showToast('Enter a food name first.'); return; }
  nu_favBusy = true;
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session && s.data.session.user && s.data.session.user.id;
    if (!uid) throw new Error('Not authenticated');
    await nuLoadFavorites();
    if (nu_favKeys[cand.food_key]) {
      var del = await supabaseClient
        .from('user_food_favorites')
        .delete().eq('user_id', uid).eq('food_key', cand.food_key);
      if (del.error) throw del.error;
      delete nu_favKeys[cand.food_key];
      nu_favorites = nu_favorites.filter(function (x) { return x.food_key !== cand.food_key; });
      showToast('Removed from favorites.');
    } else {
      // Renaming a known-bad historical item cannot erase its identity and
      // create a reusable manual favorite. Removing an existing favorite stays allowed.
      if (nuQuarantined(cand) || nuQuarantined(nu_existingSource)) {
        showToast(nuQuarantineMessage()); return;
      }
      // Favorited from an edited log entry — pull the stored USDA payload so the
      // favorite reopens the full serving card. Best effort: null raw_food just
      // means the favorite opens the prefilled manual form instead.
      if (!cand.raw_food && nu_editSource && nu_editSource.log_id &&
          nuFoodKey(nu_editSource) === cand.food_key) {
        try {
          var rawRes = await supabaseClient
            .from('food_logs')
            .select('raw_source_data')
            .eq('id', nu_editSource.log_id)
            .maybeSingle();
          if (!rawRes.error && rawRes.data && rawRes.data.raw_source_data) {
            cand.raw_food = rawRes.data.raw_source_data;
          }
        } catch (rawErr) { /* non-fatal */ }
      }
      var ins = await supabaseClient
        .from('user_food_favorites')
        .upsert(Object.assign({ user_id: uid }, cand), { onConflict: 'user_id,food_key' })
        .select('food_key').single();
      if (ins.error) throw ins.error;
      nu_favKeys[cand.food_key] = true;
      nu_favorites.unshift(cand);
      showToast('Added to favorites.');
    }
    nuSyncFavBtn();
    if (typeof window.onFavoritesChanged === 'function') window.onFavoritesChanged();
  } catch (e) {
    console.error('nuToggleFavorite error:', e);
    showToast('Error updating favorites — try again.');
  } finally {
    nu_favBusy = false;
  }
}

// Recently LOGGED foods from food_logs history, newest first, de-duplicated by
// nuFoodKey. Macros come back PER SERVING (log snapshots are total, so divide by
// servings) — the same shape favorites use, so both feed nuOpenModalWithFood.
async function nuFetchRecentLogged(userId, limit) {
  try {
    var res = await supabaseClient
      .from('food_logs')
      .select('name, brand, source, usda_fdc_id, gtin_upc, serving_amount, serving_unit, servings, calories, protein, carbs, fat, raw_source_data' +
        (window.NU_WRITE_BOUNDARY === true ? ', values_modified' : ''))   // draft boundary column (flag only)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(60);
    if (res.error) throw res.error;
    var seen = {}, out = [];
    (res.data || []).forEach(function (l) {
      l = nuPersonalVersion(l);   // a personally modified entry is reused as the member's own food
      var key = l.food_key || (l.source === 'off' && typeof nqKey === 'function' ? nqKey(l) :
        nuFoodKey({ usda_fdc_id: l.usda_fdc_id, name: l.name }));
      if (!key || seen[key]) return;
      seen[key] = true;
      var div = (+l.servings > 0) ? +l.servings : 1;
      out.push({
        food_key: key,
        name: l.name,
        calories: nuRound1((+l.calories || 0) / div),
        protein:  nuRound1((+l.protein  || 0) / div),
        carbs:    nuRound1((+l.carbs    || 0) / div),
        fat:      nuRound1((+l.fat      || 0) / div),
        raw_food: l.raw_source_data || null, source: l.source || null,
        // USDA identity — keeps the star on 'usda:<fdcId>' even when the log
        // has no raw payload and reopens as the plain form.
        usda_fdc_id: l.usda_fdc_id != null ? l.usda_fdc_id : null,
        brand: l.brand || null, gtin_upc: l.gtin_upc || null,
        serving_unit: l.serving_unit || null,
        serving_amount: l.serving_amount != null ? l.serving_amount : null,
        own_version: !!l.own_version, provider_ref: l.provider_ref || null,
      });
    });
    return out.slice(0, limit || 10);
  } catch (e) {
    console.error('nuFetchRecentLogged error:', e);
    return [];
  }
}

// Open the shared modal directly on a known food (Recent / Favorites tap).
// item: { name, calories, protein, carbs, fat, raw_food } with PER-SERVING macros.
// A stored USDA payload goes through the SAME normalize → pick path search and
// barcode use (full serving card); anything else opens the manual form prefilled.
function nuOpenModalWithFood(item, opts) {
  opts = opts || {};
  nu_modalDate = opts.date || nuToday();
  document.getElementById('nuFoodId').value = '';
  document.getElementById('nuMeal').value =
    NU_MEALS.indexOf(opts.meal) >= 0 ? opts.meal : 'breakfast';
  document.getElementById('nuModalTitle').textContent = 'Add Food';
  document.getElementById('nuDeleteBtn').style.display = 'none';
  document.getElementById('nuRecentWrap').style.display = 'none';
  nu_recentLoaded = false;
  nuResetModalState();
  nuOpenFoodModal();

  var raw = item && item.raw_food;
  if (raw && (raw.fdcId != null || (raw.source === 'off' && raw.description && raw.nutrients))) {
    // Stored household portions open the card instantly (and stay consistent
    // with any later fetch, which would return the same trimmed portions).
    if (raw.portions && raw.portions.length && !nu_detailCache[raw.fdcId]) {
      nu_detailCache[raw.fdcId] = raw.portions;
    }
    nu_usdaIsRoot = true;                       // back arrow lands on this single result
    nu_usdaResults = [nuNormalizeUsdaFood(raw)];
    nuRenderUsdaResults();
    nuUsdaSetStatus('');
    nuPickUsda(0);
    return;
  }
  if (item && item.source === 'off' && item.gtin_upc) nu_pendingSource = nuCommunityReplaySource(item);
  // Manual/custom food → plain form, per-serving macros prefilled, quantity 1.
  // A USDA food without a raw payload can't rebuild the serving card, but its
  // identity still matters: the star must keep the 'usda:<fdcId>' key, or
  // re-starring here would create a duplicate 'custom:' favorite. Same
  // name-intact rule as edit mode (nu_editSource).
  if (item && item.usda_fdc_id != null) {
    nu_editSource = {
      log_id: null, name: item.name || '',
      usda_fdc_id: item.usda_fdc_id, brand: item.brand || null,
      gtin_upc: item.gtin_upc || null, serving_unit: item.serving_unit || null,
      serving_amount: item.serving_amount != null ? item.serving_amount : null,
    };
  }
  document.getElementById('nuName').value     = item.name || '';
  document.getElementById('nuCalories').value = item.calories != null ? item.calories : '';
  document.getElementById('nuProtein').value  = item.protein  != null ? item.protein  : '';
  document.getElementById('nuCarbs').value    = item.carbs    != null ? item.carbs    : '';
  document.getElementById('nuFat').value       = item.fat      != null ? item.fat      : '';
  nuPendingBaselineCapture();   // a community source reopened in the editable form
  document.getElementById('nuServings').value = 1;
  nuShowForm(false);
  setTimeout(function () { document.getElementById('nuServings').focus(); }, 60);
}

// Apply a chosen serving: compute its PER-UNIT macros, fill the (hidden) macro
// inputs so nuSave is unchanged, sync the USDA provenance to the chosen serving,
// and refresh the live readout. 'custom' reveals a grams field.
function nuApplyServing(key) {
  if (!nu_pendingSource) return;
  var per100 = nu_pendingSource.raw && nu_pendingSource.raw.nutrients;
  var customEl = document.getElementById('nuCustomGrams');
  var pu, grams, amount, unit, desc;

  if (key === 'custom') {
    // Unit follows the food: grams for weight foods, ml for liquids (per-100
    // basis matches — nutrients are per 100 g or per 100 ml respectively).
    var isMl = !!nu_pendingSource.is_liquid;
    if (customEl) {
      customEl.style.display = 'block';
      customEl.placeholder = isMl ? 'ml' : 'grams';
    }
    var g = parseFloat(customEl && customEl.value);
    if (!g || g <= 0) g = 100;
    pu = nuScalePer100(per100, g);
    grams = isMl ? null : g; amount = g; unit = isMl ? 'ml' : 'g';
    desc = nuRound1(g) + (isMl ? ' ml' : ' g');
  } else {
    if (customEl) customEl.style.display = 'none';
    var opt = null;
    for (var i = 0; i < nu_servingOptions.length; i++) {
      if (nu_servingOptions[i].key === key) { opt = nu_servingOptions[i]; break; }
    }
    if (!opt) return;
    pu = opt.perUnit; grams = opt.grams; amount = opt.amount; unit = opt.unit; desc = opt.description;
  }

  // Hidden per-unit inputs (the unchanged save path reads these).
  document.getElementById('nuCalories').value = pu.calories;
  document.getElementById('nuProtein').value  = pu.protein;
  document.getElementById('nuCarbs').value    = pu.carbs;
  document.getElementById('nuFat').value      = pu.fat;
  // Keep provenance in lockstep with the chosen serving.
  nu_pendingSource.calories = pu.calories; nu_pendingSource.protein = pu.protein;
  nu_pendingSource.carbs = pu.carbs; nu_pendingSource.fat = pu.fat;
  nu_pendingSource.fiber = pu.fiber; nu_pendingSource.sugar = pu.sugar;
  nu_pendingSource.grams = (grams != null ? grams : null);
  nu_pendingSource.serving_amount = amount;
  nu_pendingSource.serving_unit = unit;
  nu_pendingSource.serving_description = desc;

  nuSyncServingChips();
  nuUpdateTotalPreview();
}

// Quantity stepper — one centralized 0.25 step. `dir` is a direction (+1 / −1),
// so − then + (or + then −) always returns to the previous value. Rounded to 2dp
// to avoid float drift; never below the 0.25 minimum. Typing still allows decimals.
var NU_SERVING_STEP = 0.25;
var NU_SERVING_MIN  = 0.25;
function nuQtyStep(dir) {
  var el = document.getElementById('nuServings');
  var v = parseFloat(el.value);
  if (isNaN(v)) v = 1;
  v = Math.round((v + dir * NU_SERVING_STEP) * 100) / 100;
  if (v < NU_SERVING_MIN) v = NU_SERVING_MIN;
  el.value = v;
  nuUpdateTotalPreview();          // live macro refresh from the new serving state
}

// Live nutrition = per-unit inputs × quantity. Updates BOTH the manual preview
// line and the big USDA readout (whichever is visible); cheap and idempotent.
function nuUpdateTotalPreview() {
  var sv = parseFloat(document.getElementById('nuServings').value);
  if (!sv || sv <= 0) sv = 1;
  var src = nu_pendingSource;
  // Base per serving: macros from the (hidden) inputs; fiber/sugar from the USDA
  // source when present. Scaled with the SAME function the save path uses.
  var base = {
    calories: parseFloat(document.getElementById('nuCalories').value) || 0,
    protein:  parseFloat(document.getElementById('nuProtein').value)  || 0,
    carbs:    parseFloat(document.getElementById('nuCarbs').value)    || 0,
    fat:      parseFloat(document.getElementById('nuFat').value)      || 0,
    fiber:    src ? (+src.fiber || 0) : 0,
    sugar:    src ? (+src.sugar || 0) : 0,
  };
  var t = nuScaleMacros(base, sv);

  if (typeof nuOwnRefresh === 'function') nuOwnRefresh();
  var prev = document.getElementById('nuTotalPreview');
  if (prev) prev.innerHTML = 'Total: <strong>' + t.calories + ' kcal</strong>' +
    ' · P ' + t.protein + ' · C ' + t.carbs + ' · F ' + t.fat;

  function set(id, v) { var e = document.getElementById(id); if (e) e.textContent = v; }
  set('nuRoCal', t.calories); set('nuRoPro', t.protein + 'g'); set('nuRoCarb', t.carbs + 'g'); set('nuRoFat', t.fat + 'g');

  // Second row inside the card: fiber + sugar (USDA only; 0 when USDA has no data).
  var micros = document.getElementById('nuMicros');
  if (micros) {
    if (src && window.NU_WRITE_BOUNDARY === true) {
      // v2 (draft, flag only): an unreported value shows as unavailable, never as 0g.
      var v2 = nuScaleSupplementalV2(nuSupplementalV2(src), sv > 0 ? sv : 1);
      var sums = nuSumSupplementalV2([v2]);
      [['nuRoFiber', 'fiber'], ['nuRoSugar', 'sugar']].forEach(function (p) {
        var f = nuFormatSupplementalV2(sums[p[1]]);
        var e = document.getElementById(p[0]);
        if (e) { e.textContent = f.text; e.title = f.title; e.classList.toggle('nu-incomplete', f.incomplete); }
      });
      micros.style.display = 'block';
    } else if (src) {
      set('nuRoFiber', t.fiber + 'g'); set('nuRoSugar', t.sugar + 'g');
      micros.style.display = 'block';
    } else {
      micros.style.display = 'none';
    }
  }
}

// Clears carried USDA provenance the moment the user hand-edits the food name
// (manual mode only — the name input is hidden during a USDA pick).
function nuNameEdited() {
  if (nu_pendingSource && !nuIsUnverified(nu_pendingSource) &&
      document.getElementById('nuName').value !== nu_pendingSource.name) {
    nu_pendingSource = null;
  }
  nuSyncFavBtn();          // manual identity is the name — keep the star honest
}

// Reusable modal markup (kept identical on every page that logs food).
/* ── saved meals (Phase 3.4) ───────────────────────────────────────────── */
// A saved meal snapshots one logged meal so the whole thing re-logs in two
// taps. items = array of per-food snapshots with PER-SERVING macros plus the
// serving count and USDA identity (+ raw_food when the log kept one):
//   { food_key, name, servings, calories, protein, carbs, fat, source,
//     usda_fdc_id, brand, gtin_upc, serving_amount, serving_unit,
//     serving_description, grams, fiber, sugar, raw_food }
// Re-adding replays each item through the untouched nuSaveLog path, so
// identity/provenance rules stay exactly the ones single foods use.

async function nuFetchSavedMeals() {
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session && s.data.session.user && s.data.session.user.id;
    if (!uid) return [];
    var res = await supabaseClient
      .from('saved_meals')
      .select('id, name, items, updated_at')
      .eq('user_id', uid)
      .order('updated_at', { ascending: false });
    if (res.error) throw res.error;
    return res.data || [];
  } catch (e) {
    console.error('nuFetchSavedMeals error:', e);
    return [];
  }
}

// Snapshot one meal's log rows into items. One extra query pulls the columns
// nuFetchLogs deliberately skips (raw payload, fiber, sugar, grams, serving
// description) — best effort: on failure the items still save without them.
async function nuSnapshotMealItems(rows) {
  var extras = {};
  try {
    var res = await supabaseClient
      .from('food_logs')
      .select('id, fiber, sugar, grams, serving_description, raw_source_data' +
        (window.NU_WRITE_BOUNDARY === true ? ', values_modified' : ''))   // draft boundary column (flag only)
      .in('id', rows.map(function (r) { return r.id; }));
    if (!res.error) (res.data || []).forEach(function (x) { extras[x.id] = x; });
  } catch (e) { console.error('nuSnapshotMealItems extras error:', e); }
  return rows.map(function (l) {
    var div = (+l.servings > 0) ? +l.servings : 1;
    var ex = extras[l.id] || {};
    // The edit marker is already on the log row. A failed optional read must not lose it, or a
    // personally modified USDA/OFF entry would replay under provider identity with the member's values.
    // Unknown history (null/undefined) stays unknown.
    var modified = ex.values_modified !== undefined ? ex.values_modified : l.values_modified;
    return {
      food_key: l.source === 'off' && typeof nqKey === 'function' ? nqKey(l) :
        nuFoodKey({ usda_fdc_id: l.usda_fdc_id, name: l.name }),
      name: l.name,
      servings: div,
      calories: nuRound1((+l.calories || 0) / div),
      protein:  nuRound1((+l.protein  || 0) / div),
      carbs:    nuRound1((+l.carbs    || 0) / div),
      fat:      nuRound1((+l.fat      || 0) / div),
      source: l.source || null,
      usda_fdc_id: l.usda_fdc_id != null ? l.usda_fdc_id : null,
      brand: l.brand || null,
      gtin_upc: l.gtin_upc || null,
      serving_amount: l.serving_amount != null ? l.serving_amount : null,
      serving_unit: l.serving_unit || null,
      serving_description: ex.serving_description || null,
      grams: ex.grams != null ? nuRound1((+ex.grams || 0) / div) : null,
      fiber: ex.fiber != null ? nuRound1((+ex.fiber || 0) / div) : null,
      sugar: ex.sugar != null ? nuRound1((+ex.sugar || 0) / div) : null,
      raw_food: ex.raw_source_data || null,
      values_modified: modified === true ? true : undefined,
    };
  }).map(function (item) {
    var mine = nuPersonalVersion(item);   // personal values replay as the member's own food
    if (mine !== item) delete mine.raw_source_data, delete mine.raw;
    else delete item.values_modified;
    return mine;
  });
}

// Insert-or-update by name (plain unique user_id,name) — re-saving an existing
// name replaces its items, which is v1's "edit saved meal".
async function nuUpsertSavedMeal(name, items) {
  var s = await supabaseClient.auth.getSession();
  var uid = s.data.session && s.data.session.user && s.data.session.user.id;
  if (!uid) throw new Error('Not authenticated');
  var res = await supabaseClient
    .from('saved_meals')
    .upsert(
      { user_id: uid, name: name, items: items, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,name' })
    .select('id').single();
  if (res.error) throw res.error;
  return res.data;
}

async function nuDeleteSavedMeal(id) {
  var res = await supabaseClient.from('saved_meals').delete().eq('id', id);
  if (res.error) throw res.error;
}

function nuSavedMealTotals(items) {
  return (items || []).reduce(function (t, it) {
    var q = (+it.servings > 0) ? +it.servings : 1;
    t.calories += (+it.calories || 0) * q;
    t.protein  += (+it.protein  || 0) * q;
    return t;
  }, { calories: 0, protein: 0 });
}

// Log every item of a saved meal into `meal` on `date`. USDA items rebuild the
// same src shape nuSave passes, so nuSaveLog stamps identity + provenance (and
// re-attaches raw_source_data) exactly as if each food were picked by hand.
// `report` (optional) receives { skipped: [names] } — known-inaccurate foods
// (food-quarantine.js) are never re-logged; the caller tells the member which
// to pick again. Returns the number of foods actually logged.
async function nuLogSavedMeal(savedMeal, meal, date, report) {
  var s = await supabaseClient.auth.getSession();
  var uid = s.data.session && s.data.session.user && s.data.session.user.id;
  if (!uid) throw new Error('Not authenticated');
  var items = (savedMeal && savedMeal.items) || [];
  if (window.NU_WRITE_BOUNDARY !== true) return nuLogSavedMealItems(uid, items, meal, date, report);
  var key = JSON.stringify(['saved', uid, date, meal, (savedMeal && savedMeal.id) || items]);
  var result = await nuRunBoundaryBatch(key, function () { return items; }, async function (snapshot, positions) {
    var outcome = {};
    var count = await nuLogSavedMealItems(uid, snapshot, meal, date, outcome, positions);
    return { count: count, skipped: outcome.skipped };
  });
  if (report) report.skipped = result.skipped;
  return result.count;
}

async function nuLogSavedMealItems(uid, items, meal, date, report, positions) {
  var skipped = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (nuQuarantined(it)) { skipped.push(it.name); continue; }
    // Shape shared with nuAiLogItems via the core's nuBuildSaveSrc — saved-meal
    // items carry every canonical field flat, with the raw payload as raw_food.
    var src = null;
    if (it.source === 'off' && it.gtin_upc) {
      src = nuCommunityReplaySource(it);
    } else if (it.usda_fdc_id != null) {
      src = nuBuildSaveSrc({
        name: it.name, usda_fdc_id: it.usda_fdc_id,
        brand: it.brand, gtin_upc: it.gtin_upc,
        serving_amount: it.serving_amount, serving_unit: it.serving_unit,
        serving_description: it.serving_description, grams: it.grams,
        fiber: it.fiber, sugar: it.sugar,
        calories: it.calories, protein: it.protein, carbs: it.carbs, fat: it.fat,
        raw: it.raw_food,
      });
    }
    await nuSaveBatchPosition(uid, {
      id: null, name: it.name, meal: meal, date: date,
      servings: (+it.servings > 0) ? +it.servings : 1,
      calories: +it.calories || 0, protein: +it.protein || 0,
      carbs: +it.carbs || 0, fat: +it.fat || 0,
      src: src,
    }, positions, i);
  }
  if (report) report.skipped = skipped;
  return items.length - skipped.length;
}

// Copy Yesterday snapshots every meal before the first write when the boundary is on.
async function nuCopyLoggedMeals(date, rows) {
  var s = await supabaseClient.auth.getSession();
  var userId = s.data.session && s.data.session.user && s.data.session.user.id;
  if (!userId) throw new Error('Not authenticated');
  var key = JSON.stringify(['copy', userId, date]);
  if (window.NU_WRITE_BOUNDARY !== true) return nuWriteCopiedMeals(userId, date, rows);
  return nuRunBoundaryBatch(key, async function () {
    var copies = JSON.parse(JSON.stringify(rows));
    var meals = [];
    for (var i = 0; i < NU_MEALS.length; i++) {
      var meal = NU_MEALS[i];
      var logs = copies.filter(function (l) { return l.meal === meal; });
      meals.push(logs.length ? await nuSnapshotMealItems(logs) : []);
    }
    return meals;
  }, function (snapshot, positions) {
    return nuWriteCopiedMeals(userId, date, null, snapshot, positions);
  });
}

async function nuWriteCopiedMeals(userId, date, rows, snapshot, positions) {
  var total = 0, skipped = [];
  for (var i = 0; i < NU_MEALS.length; i++) {
    var meal = NU_MEALS[i], items;
    if (snapshot) {
      items = snapshot[i];
    } else {
      var logs = rows.filter(function (l) { return l.meal === meal; });
      if (!logs.length) continue;
      items = await nuSnapshotMealItems(logs);
    }
    if (!items.length) continue;
    var report = {};
    var mealPositions = positions && (positions[i] || (positions[i] = []));
    total += await nuLogSavedMealItems(userId, items, meal, date, report, mealPositions);
    skipped = skipped.concat(report.skipped || []);
  }
  return { total: total, skipped: skipped };
}

// Toast suffix naming foods a replay skipped ('' when none).
function nuSkippedNote(report) {
  var names = (report && report.skipped) || [];
  if (!names.length) return '';
  if (!nuQuarantineReady()) return ' Skipped ' + names.join(', ') + ' — food safety checks are unavailable. Reload and try again.';
  return ' Skipped ' + names.join(', ') + ' — its nutrition data has a known error; log it again from search.';
}

function nuModalMarkup() {
  var mealOpts = NU_MEALS.map(function (m) {
    return '<option value="' + m + '">' + NU_MEAL_LABELS[m] + '</option>';
  }).join('');
  return '' +
  '<div class="modal-overlay" id="foodModal">' +
    '<div class="modal-box">' +
      '<div class="modal-header">' +
        '<button class="nu-back" id="nuBackBtn" style="display:none;" onclick="nuModalBack()" title="Back">←</button>' +
        '<div class="modal-title" id="nuModalTitle">Add Food</div>' +
        '<button class="nu-fav" id="nuFavBtn" style="display:none;" onclick="nuToggleFavorite()" title="Save to favorites">☆</button>' +
        '<button class="modal-close" onclick="nuCloseModal()" aria-label="Close">' + nuIcon(NU_ICON_CLOSE) + '</button>' +
      '</div>' +
      '<div id="nuAddView">' +
        '<input type="hidden" id="nuFoodId">' +
        // manual/edit only — jump (back) to the food-database search
        '<button type="button" class="nu-dbsearch" id="nuDbSearchBtn" onclick="nuOpenUsda()">' +
          '<span class="nu-dbsearch-ico">' + nuIcon(NU_ICON_SEARCH, 16) + '</span>' +
          '<span>Search food database</span>' +
        '</button>' +
        '<div class="nu-recent" id="nuRecentWrap" style="display:none;">' +
          '<div class="nu-recent-label">Recent foods</div>' +
          '<div class="nu-recent-chips" id="nuRecentChips"></div>' +
        '</div>' +
        // USDA pick only — selected-food card header
        '<div class="nu-card-header" id="nuCardHeader" style="display:none;">' +
          '<div class="nu-card-name" id="nuCardName"></div>' +
          '<div class="nu-card-meta">' +
            '<span class="nu-card-brand" id="nuCardBrand" style="display:none;"></span>' +
            '<span class="nu-verified" id="nuCardSource">USDA</span>' +
          '</div>' +
          '<div class="nu-source-note" id="nuCardSourceNote" style="display:none;"></div>' +
        '</div>' +
        // manual/edit only — editable food name
        '<div class="field-group" id="nuNameGroup">' +
          '<label class="field-label">Food</label>' +
          '<input type="text" id="nuName" maxlength="80" placeholder="e.g. Chicken breast, 6 oz" oninput="nuNameEdited()">' +
        '</div>' +
        // USDA pick only — serving chips (+ optional custom grams). The select
        // holds the value; the chips are what the user taps.
        '<div class="field-group" id="nuServingRow" style="display:none;">' +
          '<label class="field-label" id="nuServingLabel">Serving</label>' +
          '<div class="nu-serving-chips" id="nuServingChips" role="radiogroup" aria-labelledby="nuServingLabel"></div>' +
          '<select id="nuServingSelect" class="nu-serving-native" tabindex="-1" aria-hidden="true" onchange="nuServingChanged(this.value)"></select>' +
          '<input type="number" id="nuCustomGrams" class="nu-custom-grams" style="display:none;" inputmode="decimal" step="1" min="1" placeholder="grams" oninput="nuApplyServing(\'custom\')">' +
        '</div>' +
        // common — meal + quantity stepper
        '<div class="nu-row" id="nuMealQtyRow">' +
          '<div class="field-group">' +
            '<label class="field-label">Meal</label>' +
            '<select id="nuMeal">' + mealOpts + '</select>' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label">Quantity</label>' +
            '<div class="nu-stepper">' +
              '<button type="button" class="nu-step" onclick="nuQtyStep(-1)" aria-label="Decrease quantity">−</button>' +
              '<input type="number" id="nuServings" inputmode="decimal" step="0.25" min="0.25" value="1" oninput="nuUpdateTotalPreview()">' +
              '<button type="button" class="nu-step" onclick="nuQtyStep(1)" aria-label="Increase quantity">+</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        // manual/edit only — editable per-serving macro inputs + small preview
        '<div id="nuManualMacros">' +
          '<div class="field-hint">Values below are per serving — quantity scales them.</div>' +
          '<div class="nu-row nu-row-4">' +
            '<div class="field-group">' +
              '<label class="field-label">Calories</label>' +
              '<input type="number" id="nuCalories" inputmode="numeric" step="1" min="0" placeholder="0" oninput="nuUpdateTotalPreview()">' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label">Protein (g)</label>' +
              '<input type="number" id="nuProtein" inputmode="decimal" step="0.1" min="0" placeholder="0" oninput="nuUpdateTotalPreview()">' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label">Carbs (g)</label>' +
              '<input type="number" id="nuCarbs" inputmode="decimal" step="0.1" min="0" placeholder="0" oninput="nuUpdateTotalPreview()">' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label">Fat (g)</label>' +
              '<input type="number" id="nuFat" inputmode="decimal" step="0.1" min="0" placeholder="0" oninput="nuUpdateTotalPreview()">' +
            '</div>' +
          '</div>' +
          '<div class="nu-total-preview" id="nuTotalPreview"></div>' +
          // DRAFT (write boundary flag only): personal changes to a provider-sourced entry.
          '<div class="nu-own" id="nuOwnFood" style="display:none;">' +
            '<div class="nu-own-msg" id="nuOwnMsg"></div>' +
            '<label class="nu-own-toggle"><input type="checkbox" id="nuOwnSave" onchange="nuOwnToggle()">' +
              '<span>Also save as my own food</span></label>' +
            '<div class="nu-own-body" id="nuOwnBody" style="display:none;">' +
              '<div class="field-group">' +
                '<label class="field-label" for="nuOwnName">Name for your food</label>' +
                '<input type="text" id="nuOwnName" maxlength="200" autocomplete="off" oninput="nuOwnNameChanged()" onblur="nuOwnCheckName()">' +
              '</div>' +
              '<div class="nu-own-note" id="nuOwnNote" aria-live="polite"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        // USDA pick only — live nutrition card (chosen serving × quantity).
        // Primary macros up top; fiber + sugar on a quieter second row inside the card.
        '<div class="nu-readout" id="nuMacroReadout" style="display:none;">' +
          '<div class="nu-readout-row">' +
            '<div class="nu-readout-cell cal"><div class="nu-readout-num" id="nuRoCal">0</div><div class="nu-readout-lab">Calories</div></div>' +
            '<div class="nu-readout-cell"><div class="nu-readout-num" id="nuRoPro">0g</div><div class="nu-readout-lab">Protein</div></div>' +
            '<div class="nu-readout-cell"><div class="nu-readout-num" id="nuRoCarb">0g</div><div class="nu-readout-lab">Carbs</div></div>' +
            '<div class="nu-readout-cell"><div class="nu-readout-num" id="nuRoFat">0g</div><div class="nu-readout-lab">Fat</div></div>' +
          '</div>' +
          '<div class="nu-readout-sub" id="nuMicros" style="display:none;">' +
            '<div class="nu-readout-divider"></div>' +
            '<div class="nu-readout-row nu-readout-row-2">' +
              '<div class="nu-readout-cell nu-readout-cell-sm"><div class="nu-readout-num" id="nuRoFiber">0g</div><div class="nu-readout-lab">Fiber</div></div>' +
              '<div class="nu-readout-cell nu-readout-cell-sm"><div class="nu-readout-num" id="nuRoSugar">0g</div><div class="nu-readout-lab">Sugar</div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<button class="btn-calc" id="nuSaveBtn" onclick="nuSave()">Add Food</button>' +
        '<button class="btn-delete-log" id="nuDeleteBtn" style="display:none;" onclick="nuDeleteFromModal()">Delete Entry</button>' +
      '</div>' +
      '<div id="nuSearchView" style="display:none;">' +
        '<input type="text" class="nu-search-input" id="nuSearch" maxlength="80" placeholder="Search saved foods…" oninput="nuFilterSaved()">' +
        '<div class="nu-saved-list" id="nuSearchList"></div>' +
      '</div>' +
      '<div id="nuUsdaView" style="display:none;">' +
        '<div class="nu-search-wrap">' +
          '<input type="text" class="nu-search-input" id="nuUsdaInput" maxlength="80" autocomplete="off" placeholder="Search foods (e.g. 2 eggs, 200g chicken)…" oninput="nuUsdaInputChanged()">' +
          '<button type="button" class="nu-scan-ico" onclick="nuOpenScanner()" aria-label="Scan a barcode" title="Scan a barcode">' + nuIcon(NU_ICON_BARCODE, 20) + '</button>' +
        '</div>' +
        '<div class="nu-qty-hint" id="nuQtyHint" style="display:none;"></div>' +
        '<div class="nu-own-list" id="nuOwnResults"></div>' +
        '<div class="nu-usda-status" id="nuUsdaStatus"></div>' +
        '<div class="nu-usda-list" id="nuUsdaResults"></div>' +
        '<button type="button" class="nu-usda-manual" onclick="nuManualEntry()">Can\'t find it? Enter food manually →</button>' +
      '</div>' +
      '<div id="nuScanView" style="display:none;">' +
        '<div class="nu-scan-frame">' +
          '<video id="nuScanVideo" playsinline muted autoplay></video>' +
        '</div>' +
        '<div class="nu-scan-status" id="nuScanStatus"></div>' +
        '<button type="button" class="nu-usda-manual" id="nuScanSearchBtn" style="display:none;" onclick="nuScanToSearch()">Search manually instead →</button>' +
        '<div class="field-group nu-scan-manual">' +
          '<label class="field-label">Or type the barcode number</label>' +
          '<div class="nu-scan-manual-row">' +
            '<input type="text" id="nuScanCode" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="e.g. 016000275287" onkeydown="if(event.key===\'Enter\')nuManualBarcode()">' +
            '<button type="button" class="nu-scan-lookup" onclick="nuManualBarcode()">Look up</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

/* ── Phase 4.2: natural-language quick log (AI parse → USDA match) ──────────
 * "2 eggs and toast with peanut butter" → /api/ai-food-parse returns
 * structured items (search query + quantity/unit ONLY — never nutrition), and
 * each item is resolved through the SAME pipeline as a hand-picked food:
 * nuUsdaSearch → nuNormalizeUsdaFood → portions from nu_detailCache →
 * nuBuildServingOptions. Logging replays nuSaveLog with the exact src shape
 * nuLogSavedMeal uses, so identity/provenance/foods-dedupe stay shared.
 * Self-contained section — nothing above this line changed.
 * ────────────────────────────────────────────────────────────────────────── */

// POST the raw text to the parse route (auth mirrors nuUsdaSearch).
async function nuAiParse(text) {
  var s = await supabaseClient.auth.getSession();
  var token = s.data.session && s.data.session.access_token;
  if (!token) throw new Error('Not authenticated');
  var res = await fetch('/api/ai-food-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ text: text }),
  });
  var data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    var err = new Error((data && data.error) || 'AI logging failed.');
    err.status = res.status;
    throw err;
  }
  return data; // { items, meal, remaining }
}

// Measure tables, serving choice, and confidence (NU_APPROX_UNITS,
// NU_VOLUME_ML, NU_CUP_GRAMS, nuAiCupServing, nuAiLabelCount,
// nuAiChooseServing, NU_ASK_CATEGORIES, nuAiIsConfident) live in
// food-core.js.

// Chooser dedupe (nuAiChoicesAlike, NU_SIG_FILLER, nuAiNameSig,
// nuAiDedupeChoices) lives in food-core.js.

// The resolution pipeline itself lives in food-core.js (nuCreateResolver) —
// this file binds the BROWSER source adapter (the authenticated proxy fetch
// wrappers above) and keeps the original global names for every call site.
var nu_resolver = nuCreateResolver({ search: nuUsdaSearch, portions: nuFetchUsdaDetail });
function nuAiResolveFood(rawFood, parsed) { return nu_resolver.resolveFood(rawFood, parsed); }
function nuAiResolveItem(parsed) {
  // Phase 4.2.5: attach the session portion-correction store so the shared
  // interpreter can override a default vague estimate with the user's own prior
  // portion (matched by food identity + vague class inside food-portion.js).
  // Clone so the caller's parsed object is never mutated.
  var req = Object.assign({}, parsed);
  if (nu_portionCorrections.length) req.portionCorrections = nu_portionCorrections;
  // Phase 4.2.6: carry any meal projection + index the meal orchestrator attached
  // (single-item / non-meal callers set neither → identical behavior as before).
  if (parsed && parsed.mealContext) { req.mealContext = parsed.mealContext; req.mealIndex = parsed.mealIndex; }
  return nu_resolver.resolveItem(req);
}

/* ── Meal-level reasoning orchestration (Phase 4.2.6) ─────────────────────────
 * The ONE place a parsed AI meal becomes meal-aware. Build one IMMUTABLE meal
 * context from the raw text + parsed items, then hand each item only its stable
 * mealIndex + a reference to that same frozen context's per-item projection.
 * Computed exactly once per meal (never per item), and only for a ≥2-item meal —
 * nuBuildMealContext returns an inert context otherwise, so a single-food log is
 * byte-for-byte the pre-4.2.6 path. Fully guarded: any meal-reasoning failure
 * degrades to the plain per-item resolver. */
async function nuAiResolveMealItems(items, mealText, mealType) {
  var list = items || [];
  var context = null;
  try {
    if (typeof nuBuildMealContext === 'function') {
      context = nuBuildMealContext(mealText, list, { mealType: mealType || null });
    }
  } catch (e) { context = null; }
  return Promise.all(list.map(function (it, i) {
    var parsed = it;
    try {
      if (context && context.active && typeof nuMealItemProjection === 'function') {
        var proj = nuMealItemProjection(context, i);
        if (proj) parsed = Object.assign({}, it, { mealContext: proj, mealIndex: i });
      }
    } catch (e) { parsed = it; }
    return nuAiResolveItem(parsed);
  }));
}
function nuAiResolveChoice(item, ci) { return nu_resolver.resolveChoice(item, ci); }

/* ── Quick Log telemetry (roadmap 4.5.17) ─────────────────────────────────────
 * One anonymous event per resolved item, keyed by the AI's short per-food query
 * (never the member's sentence). Same never-awaited, never-throws contract as
 * the search hooks (nuTelemetry). */
function nuAiItemQuery(it) {
  var p = (it && it.parsed) || {};
  return String(p.query || '').trim();
}
function nuAiOutcomeTelemetry(items) {
  try {
    (items || []).forEach(function (it) {
      if (!it) return;
      var kind = it.unmatched ? 'ql_unmatched'
        : it.needsClarification ? 'ql_clarify'
        : it.needsChoice ? 'ql_chooser' : 'ql_matched';
      var n = it.needsChoice ? (it.choices || []).length : (it.unmatched ? 0 : 1);
      nuTelemetry(kind, { query: nuAiItemQuery(it), resultCount: Math.min(n, 200) });
    });
  } catch (e) { /* telemetry can never break logging */ }
}
function nuAiChoiceTelemetry(it, ci) {
  try {
    nuTelemetry('pick', {
      query: nuAiItemQuery(it), resultCount: Math.min(((it && it.choices) || []).length, 200),
      rank: ci, source: 'quicklog', via: 'chooser',
    });
  } catch (e) {}
}
function nuAiManualTelemetry(it) {
  try { nuTelemetry('ql_manual', { query: nuAiItemQuery(it) }); } catch (e) {}
}
function nuAiResolveClarification(item, choice) { return nu_resolver.resolveClarification(item, choice); }

/* ── Correction memory capture (Phase 4.2.4) ─────────────────────────────────
 * A bounded, request-scoped SESSION store of explicit corrections, plus a
 * best-effort PERSISTENT write under RLS (same client-write pattern as
 * favorites). The resolver never reranks — captured corrections reach ranking
 * only via nuUsdaSearch's X-Correction-Context header + the server's persistent
 * lookup, both feeding the shared nmCorrectionSignal. Every step is guarded:
 * capturing/persisting a correction can never break logging. */
var nu_corrections = [];   // in-memory session store (bounded by nmSessionAdd)

/* ── Portion correction memory (Phase 4.2.5) ─────────────────────────────────
 * A DIFFERENT axis than the 4.2.4 candidate corrections above: this learns HOW
 * MUCH (a gram amount) the user means by a vague portion phrase for a specific
 * food, not WHICH food. Read at resolve time through nuAiResolveItem →
 * food-portion.js (nuMatchPortionCorrection). Applied ONLY to an inferred vague
 * estimate, never to a verified serving, and isolated by food identity + vague
 * class.
 *
 * PERSISTENCE STATUS — read this before "adding persistence":
 *   1. Food-IDENTITY correction memory (Phase 4.2.4, nuPersistCorrection →
 *      public.food_corrections) REMAINS PERSISTENT and cross-session. Unchanged.
 *   2. Vague-PORTION correction reuse (this store) is CURRENTLY SESSION-SCOPED:
 *      nu_portionCorrections is in-memory only and resets on reload.
 *   3. Persistent cross-session PORTION corrections HAVE NOT SHIPPED. There is
 *      deliberately NO food_portion_corrections table and NO DB write here
 *      (Effi 2026-07-24: do not add it during 4.2.5).
 *   4. The capture hook (nuRecordPortionCorrection) and the resolver seam
 *      (parsed.portionCorrections → nuMatchPortionCorrection) are the READY
 *      extension points — persistence can be added later WITHOUT redesigning the
 *      vague-portion intelligence, as its own focused follow-up (write UX +
 *      storage contract designed and tested together; needs a migration +
 *      approval per CLAUDE.md §3, and MUST stay a separate table from
 *      food_corrections — these are different axes).
 *   5. This limitation does NOT affect the shipped Phase 4.2.5 behavior:
 *      deterministic category-aware estimates, clarification, exact-over-vague
 *      precedence, provenance/labeling, and the phase Definition of Done are all
 *      complete and covered by tests. Only cross-session portion PERSONALIZATION
 *      waits for the follow-up. */
var nu_portionCorrections = [];   // in-memory session store (bounded)

// Record that the user corrected an ESTIMATED vague portion to a specific amount
// (grams for a weight food). Reuses the food-portion.js record shape and merges
// into the bounded session store (reinforcing a repeat). Guarded — never throws.
function nuRecordPortionCorrection(item, grams) {
  try {
    if (!item || !item.estimated || !item.portion || !(+grams > 0)) return;
    if (typeof nuBuildPortionCorrection !== 'function' || typeof nuFoodKey !== 'function') return;
    var rec = nuBuildPortionCorrection({
      food_key: nuFoodKey(item.food),
      portion_class: item.portion.portionClass,
      grams: +grams,
      family: item.portion.family,
    });
    if (!rec) return;
    var merged = false;
    nu_portionCorrections = nu_portionCorrections.map(function (m) {
      if (m.food_key === rec.food_key && m.portion_class === rec.portion_class) {
        merged = true;
        return Object.assign({}, m, { grams: rec.grams,
          reinforcement_count: (+m.reinforcement_count || 1) + 1, last_used_at: rec.last_used_at });
      }
      return m;
    });
    if (!merged) nu_portionCorrections.unshift(rec);
    nu_portionCorrections = nu_portionCorrections.slice(0, 20);   // bounded
  } catch (e) { /* portion learning must never break logging */ }
}

// Record an explicit chooser correction: the user picked a candidate OTHER than
// the top hit. Updates the session store immediately, then persists best-effort.
function nuRecordCorrection(item, ci) {
  if (typeof nmIsExplicitCorrection !== 'function' || !nmIsExplicitCorrection(item, ci)) return;
  var ev;
  try {
    ev = nmBuildCorrectionEvent({
      request: item.parsed || {}, choices: item.choices, chosenIndex: ci,
      sourceSurface: 'ai_quick_log', provenance: 'choose_candidate',
    });
  } catch (e) { return; }
  if (!ev || !ev.corrected_key || !ev.norm_query) return;
  nu_corrections = nmSessionAdd(nu_corrections, ev);
  nuPersistCorrection(ev);   // fire-and-forget; session learning already applied
}

// Persist a correction for the authenticated user (RLS enforces ownership).
// Idempotent by (user_id, norm_query, corrected_key): a repeat REINFORCES the
// row; a contradictory correction for the same query supersedes the old ones.
// Never throws — a storage failure leaves session learning fully intact.
async function nuPersistCorrection(ev) {
  try {
    var s = await supabaseClient.auth.getSession();
    var uid = s.data.session && s.data.session.user && s.data.session.user.id;
    if (!uid) return;
    // Contradiction policy: same query, a DIFFERENT corrected food → retire the
    // prior active rows for this query so exactly one preference stays dominant.
    await supabaseClient.from('food_corrections')
      .update({ status: 'superseded', updated_at: new Date().toISOString() })
      .eq('user_id', uid).eq('norm_query', ev.norm_query).eq('status', 'active')
      .neq('corrected_key', ev.corrected_key);
    // Reinforce an identical prior correction, else insert a fresh one.
    var found = await supabaseClient.from('food_corrections')
      .select('id, reinforcement_count')
      .eq('user_id', uid).eq('norm_query', ev.norm_query).eq('corrected_key', ev.corrected_key)
      .limit(1).maybeSingle();
    if (found.data && found.data.id) {
      await supabaseClient.from('food_corrections').update({
        reinforcement_count: (+found.data.reinforcement_count || 1) + 1,
        status: 'active',
        last_used_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq('id', found.data.id);
    } else {
      await supabaseClient.from('food_corrections').insert({
        user_id: uid,
        schema_version: ev.schema_version,
        status: 'active',
        raw_query: ev.raw_query,
        norm_query: ev.norm_query,
        intent_key: ev.intent_key,
        incorrect_key: ev.incorrect_key,
        corrected_key: ev.corrected_key,
        incorrect_meta: ev.incorrect_meta,
        corrected_meta: ev.corrected_meta,
        source_surface: ev.source_surface,
        provenance: ev.provenance,
        confidence_before: ev.confidence_before,
        ambiguity: ev.ambiguity,
        reinforcement_count: 1,
        last_used_at: ev.last_used_at,
      });
    }
  } catch (e) {
    console.error('nuPersistCorrection error (non-fatal):', e);
  }
}

// Friendly display names (nuAiDisplayName + its tables, nuNameSingular,
// nuTitleCase) and nuAiTotals live in food-core.js.

// Log every CONFIRMED item into `meal` on `date`. Rebuilds the same src shape
// nuSave passes for a hand-picked USDA food (see nuLogSavedMeal), so nuSaveLog
// stamps identity + provenance identically. Returns the number logged.
async function nuAiLogItems(items, meal, date, reviewOwner) {
  var s = await supabaseClient.auth.getSession();
  var uid = s.data.session && s.data.session.user && s.data.session.user.id;
  if (!uid) throw new Error('Not authenticated');
  if (reviewOwner !== undefined && uid !== reviewOwner) throw new Error('Meal review expired.');
  if ((items || []).some(function (it) {
    return !it.unmatched && !it.needsChoice && !it.needsClarification && nuQuarantined(it.food);
  })) throw new Error(nuQuarantineMessage());
  items = items || [];
  if (window.NU_WRITE_BOUNDARY !== true) return nuAiLogBatch(uid, items, meal, date);
  var key = JSON.stringify(['ai', uid, date, meal, items]);
  return nuRunBoundaryBatch(key, function () { return items; }, function (snapshot, positions) {
    return nuAiLogBatch(uid, snapshot, meal, date, positions);
  });
}

async function nuAiLogBatch(uid, items, meal, date, positions) {
  var count = 0;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (it.unmatched || it.needsChoice || it.needsClarification) continue;
    var f = it.food, pu = it.perUnit || {};
    // Shape shared with nuLogSavedMeal via the core's nuBuildSaveSrc — identity
    // from the resolved food, serving from the ResolvedItem, macros per-unit.
    var src = nuBuildSaveSrc({
      name: f.name, usda_fdc_id: f.usda_fdc_id,
      brand: f.brand, gtin_upc: f.gtin_upc,
      serving_amount: it.serving_amount, serving_unit: it.serving_unit,
      serving_description: it.serving_description, grams: it.grams,
      fiber: pu.fiber, sugar: pu.sugar,
      calories: pu.calories, protein: pu.protein, carbs: pu.carbs, fat: pu.fat,
      raw: f.raw,
    });
    await nuSaveBatchPosition(uid, {
      id: null, name: f.name, meal: meal, date: date,
      servings: (+it.servings > 0) ? +it.servings : 1,
      calories: +pu.calories || 0, protein: +pu.protein || 0,
      carbs: +pu.carbs || 0, fat: +pu.fat || 0,
      src: src,
    }, positions, i);
    count++;
  }
  return count;
}
