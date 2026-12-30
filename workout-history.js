/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Workout History (shared)
 *
 * Single source of truth for rendering completed-workout history. Used by:
 *   - workout.html        (start-screen "Recent Workouts", limited to 10)
 *   - workout-history.html (full chronological list, all workouts)
 *
 * Depends on these globals provided by the host page:
 *   - supabaseClient   (supabase.js)
 *   - currentUser      ({ id })
 *   - showToast(msg)
 *   - programName(slug) + sessionLabel(key)  (schedules.js)
 *   - pcRoutineNames(pairs)                  (program-catalog.js, optional)
 *
 * The host page must contain an element matching opts.targetId (default
 * "historyList") and include the history-card CSS classes.
 * ────────────────────────────────────────────────────────────────────────── */

var workoutHistory  = [];
// Routine names for the listed Program sessions, keyed 'slug|session_key'
// (Phase 4.3.9B CP4e-2). One batched read per history load; {} on any failure.
var _histRoutineNames = {};
var _histTargetId   = 'historyList';
var _histEmptyText  = 'No workouts yet — start your first session above.';

/* ── The training date a workout belongs to ─────────────────────────────────
 * Phase 4.3.5 real-device follow-up.
 *
 * `workouts.date` is the CANONICAL TRAINING DATE and is stamped once, when the
 * session is STARTED. Finishing a workout deliberately never rewrites it, which
 * is what makes the forgotten-finish case correct: a session begun Monday and
 * finished Tuesday morning still belongs to Monday.
 *
 * It must be the user's LOCAL calendar date. Every consumer of this value —
 * the dashboard's weekly circles, the streak, the rolling week count — derives
 * "today" locally (`wlToday()` in weight.js, `dashIso()` in snapshot.js), so a
 * UTC-derived date silently disagrees with all of them. `toISOString()` alone
 * returns the UTC date, so for any user west of UTC an evening session was
 * stamped with TOMORROW's date and the weekly check landed on the wrong day.
 * Shifting by the timezone offset before formatting is what those two existing
 * helpers already do; this is the same computation, available on the pages that
 * actually create workouts.
 *
 * NOTE: an identical three-line helper now exists in four places
 * (weight.js `wlToday`, snapshot.js `dashIso`, nutrition.js, here). Collapsing
 * them into one shared date module is recorded as a non-blocking follow-up —
 * it touches three tested modules and is not this phase's concern. */
function whLocalDate(d) {
  var when = (d instanceof Date) ? d : new Date();
  if (isNaN(when.getTime())) when = new Date();
  return new Date(when.getTime() - when.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

function esc(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* Load completed workouts (newest first) and render them.
 * opts: { limit, targetId, emptyText } — all optional. */
async function loadHistory(opts) {
  opts = opts || {};
  _histTargetId  = opts.targetId  || 'historyList';
  _histEmptyText = opts.emptyText || 'No workouts yet — start your first session above.';

  var query = supabaseClient
    .from('workouts')
    // `completed` and `user_id` are selected (not just filtered on) so the CP7
    // candidacy analyzer can re-verify both from the row itself rather than
    // trusting that the caller filtered correctly. `is_warmup` is selected so a
    // warm-up set is excluded from a derived prescription — unused in the data
    // today, but the analyzer must not silently count one if it appears.
    .select('id, name, notes, created_at, duration_minutes, completed, user_id, program_slug, session_key, mode, workout_exercises(id, exercise_name, exercise_id, user_exercise_id, order_index, workout_sets(id, set_number, weight_lbs, reps, completed, is_warmup))')
    .eq('user_id', currentUser.id).eq('completed', true)
    .order('created_at', { ascending: false });
  if (opts.limit) query = query.limit(opts.limit);

  var { data } = await query;

  var el = document.getElementById(_histTargetId);
  if (!el) return;
  if (!data || data.length === 0) {
    el.innerHTML = '<div class="empty-state">' + _histEmptyText + '</div>';
    return;
  }
  workoutHistory = data.map(function(w) { return Object.assign({ _editing: false }, w); });
  // The Routine's own name labels a Program session; resolve every listed one
  // in a single query. A failure leaves the existing label as the fallback.
  _histRoutineNames = (typeof pcRoutineNames === 'function')
    ? await pcRoutineNames(workoutHistory.filter(function(w) { return w.program_slug && w.session_key; })
        .map(function(w) { return { slug: w.program_slug, key: w.session_key }; }))
    : {};
  renderHistory();
}

function renderHistory() {
  var el = document.getElementById(_histTargetId);
  if (!el) return;
  el.innerHTML = workoutHistory.map(function(w, idx) {
    var d = new Date(w.created_at);
    var date = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    var exs = (w.workout_exercises || []).slice().sort(function(a,b){ return (a.order_index||0)-(b.order_index||0); });
    var totalSets = exs.reduce(function(n, e) { return n + (e.workout_sets || []).length; }, 0);
    var doneSets  = exs.reduce(function(n, e) { return n + (e.workout_sets || []).filter(function(s) { return s.completed; }).length; }, 0);

    // Program + session sub-line (only when stored on the workout)
    var progName = (w.program_slug && typeof programName === 'function') ? programName(w.program_slug) : '';
    var routineName = (w.program_slug && w.session_key) ? _histRoutineNames[w.program_slug + '|' + w.session_key] : null;
    var sessName = (typeof routineName === 'string' && routineName) ? routineName
      : ((w.session_key && typeof sessionLabel === 'function') ? sessionLabel(w.session_key) : '');
    var subParts = [];
    if (progName) subParts.push(progName);
    if (sessName) subParts.push(sessName);
    // Mode tag (Progression / Optional) — only meaningful for program-linked
    // workouts, so skip it for plain manual sessions.
    if (w.program_slug && w.mode) {
      subParts.push(w.mode === 'progression' ? 'Progression' : 'Optional');
    }
    var subLine = subParts.length ? '<div class="history-sub">' + esc(subParts.join(' · ')) + '</div>' : '';

    var exListInner;
    if (w._editing) {
      var exEditRows = exs.map(function(e) {
        var sets = (e.workout_sets || []).slice().sort(function(a,b){ return (a.set_number||0)-(b.set_number||0); });
        var setInputs = sets.map(function(s) {
          return '<div class="hist-edit-set">' +
            '<span class="hist-set-num">' + (s.set_number || '') + '</span>' +
            '<input class="hist-set-in" type="number" min="0" max="9999" step="2.5" ' +
              'value="' + (s.weight_lbs != null ? s.weight_lbs : '') + '" placeholder="lbs" id="hs-w-' + s.id + '">' +
            '<span class="hist-x">×</span>' +
            '<input class="hist-set-in" type="number" min="0" max="999" step="1" ' +
              'value="' + (s.reps != null ? s.reps : '') + '" placeholder="reps" id="hs-r-' + s.id + '">' +
          '</div>';
        }).join('');
        return '<div class="hist-edit-ex">' +
          '<div class="hist-edit-ex-name">' + esc(e.exercise_name) + '</div>' +
          (setInputs || '<div style="font-size:12px;color:var(--text-muted);">No sets</div>') +
        '</div>';
      }).join('');
      exListInner =
        '<input class="hist-name-in" type="text" value="' + esc(w.name || '') + '" placeholder="Workout name" id="hn-' + w.id + '">' +
        (exEditRows || '<div style="font-size:13px;color:var(--text-muted);">No exercises to edit.</div>') +
        '<div class="hist-edit-actions">' +
          '<button class="btn-hist-cancel" onclick="event.stopPropagation();cancelHistoryEdit(' + idx + ')">Cancel</button>' +
          '<button class="btn-hist-save" onclick="event.stopPropagation();saveHistoryEdit(\'' + w.id + '\',' + idx + ')">Save Changes</button>' +
        '</div>';
    } else {
      var exRows = exs.map(function(e) {
        var sets = (e.workout_sets || []).slice().sort(function(a,b){ return (a.set_number||0)-(b.set_number||0); });
        var setsHtml = sets.map(function(s) {
          var val = s.weight_lbs != null
            ? s.weight_lbs + ' lbs × ' + (s.reps != null ? s.reps : '?')
            : (s.reps != null ? s.reps + ' reps' : '—');
          return '<span class="hist-set-pill' + (s.completed ? ' done' : '') + '">' + esc(String(val)) + '</span>';
        }).join('');
        return '<div class="history-ex-row">' +
          '<div class="hist-ex-name">' + esc(e.exercise_name) + '</div>' +
          '<div class="hist-sets-row">' + (setsHtml || '<span class="hist-set-pill">no sets</span>') + '</div>' +
        '</div>';
      }).join('');
      exListInner =
        (exRows || '<div style="font-size:13px;color:var(--text-muted);padding:4px 0;">No exercises logged.</div>') +
        '<div class="history-delete">' +
          // "Save as Routine" only where the conversion surface actually
          // exists (Train). workout-history.html has no exercise picker, so an
          // unresolved identity could not be fixed there — the button would be
          // a dead end rather than a feature.
          (typeof openRoutineReview === 'function'
            ? '<button class="btn-edit-history" onclick="event.stopPropagation();' +
              'openRoutineReview(' + idx + ')">Save as Routine</button>'
            : '') +
          '<button class="btn-edit-history" onclick="event.stopPropagation();enterEditMode(' + idx + ')">Edit</button>' +
          '<button class="btn-del-history" onclick="event.stopPropagation();deleteHistoryWorkout(\'' + w.id + '\',\'' + esc(w.name || 'Workout') + '\')">Delete</button>' +
        '</div>';
    }

    return '<div class="history-card' + (w._editing ? ' expanded' : '') + '" onclick="' + (w._editing ? 'void(0)' : 'toggleHistory(this)') + '">' +
      '<div class="history-top">' +
        '<div class="history-name">' + esc(w.name || 'Workout') + '</div>' +
        '<div class="history-date">' + date + '</div>' +
      '</div>' +
      subLine +
      '<div class="history-meta">' +
        (w.duration_minutes ? '<span class="history-stat"><strong>' + w.duration_minutes + '</strong> min</span>' : '') +
        '<span class="history-stat"><strong>' + exs.length + '</strong> exercises</span>' +
        '<span class="history-stat"><strong>' + doneSets + '/' + totalSets + '</strong> sets done</span>' +
      '</div>' +
      '<div class="history-exlist">' + exListInner + '</div>' +
    '</div>';
  }).join('');
}

/* ── Incomplete workouts ───────────────────────────────────────────────────
 * Parked by public.workout_session (workout-session.js): saved, resumable and never counted as completed, so
 * they stay out of the list above. Renders nothing when there are none or the column does not exist yet. */
async function loadIncomplete(targetId) {
  var el = document.getElementById(targetId);
  if (!el) return;
  var res = await supabaseClient.from('workouts')
    .select('id, name, date, duration_minutes, session_rev, workout_exercises(id, exercise_name, order_index, workout_sets(id, set_number, weight_lbs, reps, completed))')
    .eq('user_id', currentUser.id).eq('completed', false).not('parked_at', 'is', null)
    .order('created_at', { ascending: false });
  var rows = (res && !res.error && res.data) || [];
  el.innerHTML = rows.length ? incompleteMarkup(rows) : '';
}

function incompleteMarkup(rows) {
  return '<div class="section-label">Incomplete Workouts</div>' + rows.map(function (w) {
    var total = 0, done = 0;
    var exs = (w.workout_exercises || []).slice().sort(function (a, b) { return (a.order_index || 0) - (b.order_index || 0); });
    var list = exs.map(function (e) {
      var pills = (e.workout_sets || []).slice().sort(function (a, b) { return a.set_number - b.set_number; }).map(function (s) {
        total++; if (s.completed) done++;
        if (s.reps == null) return '';
        var val = s.weight_lbs != null ? s.weight_lbs + ' lbs × ' + s.reps : s.reps + ' reps';
        return '<span class="hist-set-pill' + (s.completed ? ' done' : '') + '">' + esc(val) + '</span>';
      }).join('');
      return pills ? '<div class="history-ex-row"><div class="hist-ex-name">' + esc(e.exercise_name) +
        '</div><div class="hist-sets-row">' + pills + '</div></div>' : '';
    }).join('');
    var day = new Date(w.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return '<div class="history-card" onclick="toggleHistory(this)">' +
      '<div class="history-top"><div class="history-name">' + esc(w.name || 'Workout') + '</div><div class="history-date">' + esc(day) + '</div></div>' +
      '<div class="history-meta">' +
        (w.duration_minutes ? '<span class="history-stat"><strong>' + w.duration_minutes + '</strong> min</span>' : '') +
        '<span class="history-stat"><strong>' + done + '/' + total + '</strong> sets done</span></div>' +
      '<div class="history-exlist">' + (list || '<div class="history-sub">No sets logged.</div>') + '</div>' +
      '<div class="history-delete">' +
        '<a class="btn-edit-history" style="text-decoration:none;" onclick="event.stopPropagation()" href="workout.html?resume=' + encodeURIComponent(w.id) + '">Resume</a>' +
        '<button class="btn-del-history" onclick="event.stopPropagation();discardIncomplete(\'' + esc(w.id) + '\',' + Number(w.session_rev) + ')">Discard</button>' +
      '</div></div>';
  }).join('');
}

async function discardIncomplete(id, rev) {
  if (!confirm('Discard this incomplete workout and its sets? This cannot be undone.')) return;
  // Only the workout exactly as listed: resumed, finished or given a late set since, it is kept.
  var s = await WorkoutSession.act(supabaseClient, 'discard', id, rev);
  if (s === 'failed') { showToast('Error discarding — try again.'); return; }
  showToast(s === 'discarded' ? 'Workout discarded.' : 'This workout changed on another device, so it was not discarded.');
  await loadIncomplete('incompleteList');
}

function toggleHistory(card) {
  card.classList.toggle('expanded');
}

async function deleteHistoryWorkout(workoutId, workoutName) {
  if (!confirm('Delete "' + workoutName + '"? This cannot be undone.')) return;
  var { error } = await supabaseClient.from('workouts').delete().eq('id', workoutId);
  if (error) { showToast('Error deleting workout.'); return; }
  workoutHistory = workoutHistory.filter(function(w) { return w.id !== workoutId; });
  if (workoutHistory.length === 0) {
    var el = document.getElementById(_histTargetId);
    if (el) el.innerHTML = '<div class="empty-state">' + _histEmptyText + '</div>';
  } else {
    renderHistory();
  }
  showToast('Workout deleted.');
}

function enterEditMode(wIdx) {
  workoutHistory.forEach(function(w) { w._editing = false; });
  if (workoutHistory[wIdx]) workoutHistory[wIdx]._editing = true;
  renderHistory();
  setTimeout(function() {
    var expanded = document.querySelector('.history-card.expanded');
    if (expanded) expanded.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 60);
}

function cancelHistoryEdit(wIdx) {
  if (workoutHistory[wIdx]) workoutHistory[wIdx]._editing = false;
  renderHistory();
}

async function saveHistoryEdit(workoutId, wIdx) {
  var w = workoutHistory[wIdx];
  if (!w) return;
  try {
    var updates = [];
    var exs = w.workout_exercises || [];
    for (var i = 0; i < exs.length; i++) {
      var sets = exs[i].workout_sets || [];
      for (var j = 0; j < sets.length; j++) {
        var s = sets[j];
        var wEl = document.getElementById('hs-w-' + s.id);
        var rEl = document.getElementById('hs-r-' + s.id);
        // Sanitize at the persistence boundary (Phase 4.2.1J): blank stays
        // blank, decimals preserved on weight, reps kept whole; NaN/Infinity/
        // negative/malformed never overwrite a saved set.
        var newWeight, newReps;
        if (typeof ExerciseLog !== 'undefined') {
          newWeight = ExerciseLog.sanitizeWeight(wEl ? wEl.value : '').value;
          newReps   = ExerciseLog.sanitizeReps(rEl ? rEl.value : '').value;
        } else {
          newWeight = (wEl && wEl.value !== '') ? parseFloat(wEl.value) : null;
          newReps   = (rEl && rEl.value !== '') ? parseInt(rEl.value, 10) : null;
        }
        if (newWeight !== s.weight_lbs || newReps !== s.reps) {
          updates.push({ id: s.id, weight_lbs: newWeight, reps: newReps });
          s.weight_lbs = newWeight;
          s.reps = newReps;
        }
      }
    }
    if (updates.length) {
      await Promise.all(updates.map(function(u) {
        return supabaseClient.from('workout_sets').update({ weight_lbs: u.weight_lbs, reps: u.reps }).eq('id', u.id);
      }));
    }
    var nameEl = document.getElementById('hn-' + workoutId);
    var nameVal = nameEl ? nameEl.value.trim() : w.name;
    if (nameVal && nameVal !== w.name) {
      await supabaseClient.from('workouts').update({ name: nameVal }).eq('id', workoutId);
      w.name = nameVal;
    }
    w._editing = false;
    renderHistory();
    showToast('Workout updated.');
  } catch (err) {
    console.error('saveHistoryEdit', err);
    showToast('Error saving — try again.');
  }
}

/* Node: export the pure helpers for tests. Guarded so browsers never see
   `module` (same pattern as snapshot.js / weight.js / exercise-core.js). */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { whLocalDate: whLocalDate, esc: esc, incompleteMarkup: incompleteMarkup };
}
