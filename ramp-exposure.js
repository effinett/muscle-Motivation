/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Beginner ramp exposure (roadmap 4.3.9H, phase 6)
 *
 * Counts the saved workouts that are genuine training exposure to a Program,
 * for the beginner starting-volume ramp (program-variants.js applyExperience:
 * the ramp runs until rampWeeks × trainingDays qualifying sessions; that
 * threshold is unchanged here). Owner-approved rules (handoff 2026-12-17):
 *
 *   A workout qualifies only when ALL of these hold:
 *   1. It belongs to the Program: program_slug matches and session_key is one
 *      of the Program's sessions (ctx.sessionKeys). Scheduled, optional, gym
 *      and home sessions all qualify on the same terms; a free or custom
 *      workout never does.
 *   2. It is saved as completed. An abandoned (unfinished) workout never counts.
 *   3. It carries its ORIGINAL prescription: `prescription`, the snapshot
 *      written once at Start ({ v: 1, items: [{ exercise_id, name, sets }] })
 *      and never touched by a swap, a removal, an addition or a resume. The
 *      saved exercise rows cannot stand in for it — a swap rewrites a row in
 *      place and a removal deletes it — so a workout without a valid snapshot
 *      (all history before it existed) is unverified and does not count.
 *   4. Each prescribed item is matched to at most one performed row: the same
 *      exercise first, otherwise one the shared rule calls a direct or close
 *      replacement (ctx.equivalent). Only rows saved with a prescription
 *      (target_sets) are candidates, so a hand-added exercise never stands in
 *      for a skipped one; an unrelated swap or a removal leaves its item
 *      unmatched (0 sets done).
 *   5. Working sets: done ≥ ⅔ of the snapshot's prescribed sets. A done set is
 *      ticked complete, has reps (or seconds) > 0 and is not a warm-up; each
 *      item counts at most its own prescribed sets.
 *   6. Primary movements: every compound movement pattern in the snapshot
 *      (squat, hinge, lunge, horizontal/vertical push and pull, from the
 *      catalog's movement_pattern) has at least half of its prescribed sets
 *      done (minimum 1). A snapshot with no known compound pattern does not count.
 *   7. One per local calendar day: `date` is the local day the device saved at
 *      Start (whLocalDate) and is compared as a string, so time zones and
 *      daylight-saving changes cannot split or merge days. It must be a real
 *      calendar date (month 01–12, a day that exists in that month, leap years
 *      included); anything else does not count.
 *   Duplicates (the same id read twice, e.g. a stale copy beside a fresh one
 *   after a cross-device resume) are reconciled per id, independent of order:
 *   copies that do not qualify never hide one that does, and qualifying copies
 *   that disagree on the day are a conflict and count nothing.
 *   Missing a week never resets the count: it is cumulative.
 *
 * Pure: no DOM, fetch, DB or clock. Browser global `RampExposure`; Node module.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  var PRIMARY_PATTERNS = Object.freeze({
    squat: true, hinge: true, lunge: true,
    horizontal_push: true, horizontal_pull: true, vertical_push: true, vertical_pull: true
  });
  var MIN_SET_SHARE = { num: 2, den: 3 };          // ≥ ⅔ of prescribed working sets
  var DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
  var MAX_ITEMS = 40;

  function posInt(n) { return Number.isInteger(n) && n > 0 ? n : null; }

  // A real calendar date in YYYY-MM-DD, by arithmetic only (no Date, no time zone).
  function isCalendarDay(s) {
    var m = typeof s === 'string' ? DAY.exec(s) : null;
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1 || mo < 1 || mo > 12 || d < 1) return false;
    var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    var len = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
    return d <= len;
  }

  function doneSets(sets) {
    return (Array.isArray(sets) ? sets : []).filter(function (s) {
      var r = s && Number(s.reps);
      return !!s && s.completed === true && s.is_warmup !== true && s.reps != null && isFinite(r) && r > 0;
    }).length;
  }

  // The snapshot's items, or null when it is missing or malformed in any way. The
  // rules are exactly the database check mm_private.workout_prescription_valid (p6_1),
  // so a row the database accepts is a row this reads, and nothing else counts.
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var MAX_SETS = 20, MAX_NAME = 200;
  function plainObject(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function onlyKeys(o, keys) { return Object.keys(o).every(function (k) { return keys.indexOf(k) >= 0; }); }
  function chars(s) { return Array.from(s).length; }   // code points, as Postgres length() counts them
  function validItem(it) {
    if (!plainObject(it) || !onlyKeys(it, ['exercise_id', 'name', 'sets'])) return null;
    if (!Number.isInteger(it.sets) || it.sets < 1 || it.sets > MAX_SETS) return null;
    var id = it.exercise_id, name = it.name;
    if (id != null && (typeof id !== 'string' || !UUID.test(id))) return null;
    if (name != null && (typeof name !== 'string' || chars(name) < 1 || chars(name) > MAX_NAME)) return null;
    if (id == null && name == null) return null;
    return { exercise_id: id == null ? null : id, name: name == null ? null : name, sets: it.sets };
  }
  function snapshotItems(p) {
    if (!plainObject(p) || !onlyKeys(p, ['v', 'items']) || p.v !== 1 || !Array.isArray(p.items)) return null;
    if (!p.items.length || p.items.length > MAX_ITEMS) return null;
    var out = [];
    for (var i = 0; i < p.items.length; i++) {
      var it = validItem(p.items[i]);
      if (!it) return null;
      out.push(it);
    }
    return out;
  }
  function validSnapshot(p) { return snapshotItems(p) !== null; }

  // One workout → { qualifies, reason, day }. ctx.patternOf(exercise_id) is the
  // catalog movement_pattern or null; ctx.equivalent(prescribedId, performedId)
  // is true only for a direct or close replacement.
  function evaluate(w, ctx) {
    ctx = ctx || {};
    var keys = Array.isArray(ctx.sessionKeys) ? ctx.sessionKeys : [];
    var patternOf = typeof ctx.patternOf === 'function' ? ctx.patternOf : function () { return null; };
    var equivalent = typeof ctx.equivalent === 'function' ? ctx.equivalent : function () { return false; };
    if (!w || typeof w !== 'object') return { qualifies: false, reason: 'invalid' };
    if (!ctx.programSlug || w.program_slug !== ctx.programSlug || keys.indexOf(w.session_key) < 0) {
      return { qualifies: false, reason: 'unrelated' };
    }
    if (w.completed !== true) return { qualifies: false, reason: 'not_completed' };
    if (!isCalendarDay(w.date)) return { qualifies: false, reason: 'no_day' };
    var items = snapshotItems(w.prescription);
    if (!items) return { qualifies: false, reason: 'no_prescription', day: w.date };
    // Candidates: performed rows saved with a prescription, in a stable order.
    var rows = (Array.isArray(w.exercises) ? w.exercises : []).filter(function (e) {
      return e && posInt(e.target_sets);
    }).map(function (e, i) { return { e: e, i: i, used: false }; });
    rows.sort(function (a, b) {
      var oa = Number.isFinite(a.e.order_index) ? a.e.order_index : 1e9;
      var ob = Number.isFinite(b.e.order_index) ? b.e.order_index : 1e9;
      return oa - ob || String(a.e.id == null ? '' : a.e.id).localeCompare(String(b.e.id == null ? '' : b.e.id)) || a.i - b.i;
    });
    function same(it, e) {
      return it.exercise_id ? e.exercise_id === it.exercise_id : (e.exercise_id == null && e.exercise_name === it.name);
    }
    function take(test) {
      for (var k = 0; k < rows.length; k++) if (!rows[k].used && test(rows[k].e)) { rows[k].used = true; return rows[k].e; }
      return null;
    }
    var matched = items.map(function () { return null; });
    // Identity first for every item, then equivalents, so a swap never steals an exact match.
    items.forEach(function (it, k) { matched[k] = take(function (e) { return same(it, e); }); });
    items.forEach(function (it, k) {
      if (matched[k] || !it.exercise_id) return;
      matched[k] = take(function (e) { return e.exercise_id != null && equivalent(it.exercise_id, e.exercise_id) === true; });
    });
    var prescribed = 0, done = 0, byPattern = {};
    items.forEach(function (it, k) {
      var d = matched[k] ? Math.min(it.sets, doneSets(matched[k].sets)) : 0;
      prescribed += it.sets; done += d;
      var pat = it.exercise_id ? patternOf(it.exercise_id) : null;
      if (pat && PRIMARY_PATTERNS[pat] === true) {
        var b = byPattern[pat] || (byPattern[pat] = { prescribed: 0, done: 0 });
        b.prescribed += it.sets; b.done += d;
      }
    });
    if (done * MIN_SET_SHARE.den < prescribed * MIN_SET_SHARE.num) {
      return { qualifies: false, reason: 'too_few_sets', day: w.date, done: done, prescribed: prescribed };
    }
    var patterns = Object.keys(byPattern).sort();
    if (!patterns.length) return { qualifies: false, reason: 'no_primary', day: w.date };
    var missed = patterns.filter(function (k) {
      var b = byPattern[k];
      return b.done < Math.max(1, Math.ceil(b.prescribed / 2));
    });
    if (missed.length) return { qualifies: false, reason: 'primary_skipped', day: w.date, missed: missed };
    return { qualifies: true, reason: 'qualifies', day: w.date, done: done, prescribed: prescribed };
  }

  // Reconcile every copy of each workout id, independent of input order.
  function reconcile(workouts, ctx) {
    var byId = {};
    (Array.isArray(workouts) ? workouts : []).forEach(function (w) {
      if (!w || typeof w !== 'object' || w.id == null) return;     // no id: cannot be de-duplicated
      var k = String(w.id);
      (byId[k] || (byId[k] = [])).push(evaluate(w, ctx));
    });
    return Object.keys(byId).sort().map(function (k) {
      var days = {};
      byId[k].forEach(function (r) { if (r.qualifies) days[r.day] = true; });
      var list = Object.keys(days);
      if (list.length === 1) return { id: k, qualifies: true, day: list[0] };
      return { id: k, qualifies: false, reason: list.length ? 'conflict' : 'not_qualifying' };
    });
  }

  // The number of qualifying exposures: distinct local days with at least one
  // qualifying workout.
  function countQualifying(workouts, ctx) {
    var days = {};
    reconcile(workouts, ctx).forEach(function (r) { if (r.qualifies) days[r.day] = true; });
    return Object.keys(days).length;
  }

  // The snapshot to save at Start from the final prescription list (after the
  // length and equipment adjustments): one item per prescribed exercise.
  // The snapshot the Start INSERT carries, or null. Every entry must be valid: an
  // entry that cannot be recorded makes the whole snapshot absent (never counted),
  // because dropping it would make the session easier to qualify than prescribed.
  function snapshotOf(exList) {
    if (!Array.isArray(exList) || !exList.length || exList.length > MAX_ITEMS) return null;
    var items = [];
    for (var i = 0; i < exList.length; i++) {
      var ex = exList[i];
      if (!plainObject(ex)) return null;
      var it = validItem({ exercise_id: ex.exercise_id == null || ex.exercise_id === '' ? null : ex.exercise_id,
        name: ex.name == null || ex.name === '' ? null : ex.name, sets: Number(ex.sets) });
      if (!it) return null;
      items.push(it);
    }
    return { v: 1, items: items };
  }

  // Map the shape PostgREST returns for
  //   workouts(id, program_slug, session_key, date, completed, prescription,
  //            workout_exercises(id, exercise_id, exercise_name, order_index, target_sets,
  //                              workout_sets(reps, completed, is_warmup)))
  // into evaluate()'s shape.
  function fromRows(rows) {
    return (Array.isArray(rows) ? rows : []).map(function (w) {
      return w && {
        id: w.id, program_slug: w.program_slug, session_key: w.session_key, date: w.date, completed: w.completed,
        prescription: w.prescription,
        exercises: (Array.isArray(w.workout_exercises) ? w.workout_exercises : []).map(function (e) {
          return e && { id: e.id, exercise_id: e.exercise_id, exercise_name: e.exercise_name, order_index: e.order_index,
            target_sets: e.target_sets, sets: e.workout_sets };
        })
      };
    });
  }

  var api = { PRIMARY_PATTERNS: PRIMARY_PATTERNS, isCalendarDay: isCalendarDay, evaluate: evaluate, reconcile: reconcile,
    countQualifying: countQualifying, snapshotOf: snapshotOf, validSnapshot: validSnapshot, fromRows: fromRows, MAX_SETS: MAX_SETS, MAX_NAME: MAX_NAME };
  root.RampExposure = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
