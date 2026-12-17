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
 *   3. It carries its prescription: at least one exercise row with a saved
 *      target_sets. A legacy workout with none gives no evidence and does not
 *      count. Rows without a target (hand-added extras) neither help nor hurt.
 *   4. Working sets: done ≥ ⅔ of prescribed. A done set is ticked complete,
 *      has reps (or seconds) > 0 and is not a warm-up; each exercise counts at
 *      most its own prescribed sets, so extra sets never make up a skipped one.
 *   5. Primary movements: every compound movement pattern prescribed in the
 *      workout (squat, hinge, lunge, horizontal/vertical push and pull, from
 *      the catalog's movement_pattern) has at least half of its prescribed
 *      sets done (minimum 1). Skipping a whole primary movement therefore
 *      never advances the ramp, however often it happens. A workout in which
 *      no prescribed exercise has a known compound pattern does not count.
 *   6. One per local calendar day: `date` is the local day the device saved at
 *      Start (whLocalDate), so time zones and daylight-saving changes cannot
 *      split or merge days. A workout without a valid date does not count.
 *      Duplicate rows (the same id, e.g. a cross-device resume) count once.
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
  var DAY = /^\d{4}-\d{2}-\d{2}$/;

  function posInt(n) { return Number.isInteger(n) && n > 0 ? n : null; }

  function doneSets(sets) {
    return (Array.isArray(sets) ? sets : []).filter(function (s) {
      var r = s && Number(s.reps);
      return !!s && s.completed === true && s.is_warmup !== true && s.reps != null && isFinite(r) && r > 0;
    }).length;
  }

  // One workout → { qualifies, reason, day }. `patternOf(exercise_id)` returns
  // the catalog movement_pattern, or null when unknown.
  function evaluate(w, ctx) {
    ctx = ctx || {};
    var keys = Array.isArray(ctx.sessionKeys) ? ctx.sessionKeys : [];
    var patternOf = typeof ctx.patternOf === 'function' ? ctx.patternOf : function () { return null; };
    if (!w || typeof w !== 'object') return { qualifies: false, reason: 'invalid' };
    if (!ctx.programSlug || w.program_slug !== ctx.programSlug || keys.indexOf(w.session_key) < 0) {
      return { qualifies: false, reason: 'unrelated' };
    }
    if (w.completed !== true) return { qualifies: false, reason: 'not_completed' };
    if (typeof w.date !== 'string' || !DAY.test(w.date)) return { qualifies: false, reason: 'no_day' };
    var rows = (Array.isArray(w.exercises) ? w.exercises : []).filter(function (e) {
      return e && posInt(e.target_sets);
    });
    if (!rows.length) return { qualifies: false, reason: 'no_prescription' };
    var prescribed = 0, done = 0, byPattern = {};
    rows.forEach(function (e) {
      var p = e.target_sets, d = Math.min(p, doneSets(e.sets));
      prescribed += p; done += d;
      var pat = e.exercise_id != null ? patternOf(e.exercise_id) : null;
      if (pat && PRIMARY_PATTERNS[pat] === true) {
        var b = byPattern[pat] || (byPattern[pat] = { prescribed: 0, done: 0 });
        b.prescribed += p; b.done += d;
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

  // The number of qualifying exposures: distinct local days with at least one
  // qualifying workout, each workout id read once.
  function countQualifying(workouts, ctx) {
    var seen = {}, days = {};
    (Array.isArray(workouts) ? workouts : []).forEach(function (w) {
      if (!w || w.id == null || seen[String(w.id)]) return;
      seen[String(w.id)] = true;
      var r = evaluate(w, ctx);
      if (r.qualifies) days[r.day] = true;
    });
    return Object.keys(days).length;
  }

  // Map the shape PostgREST returns for
  //   workouts(id, program_slug, session_key, date, completed,
  //            workout_exercises(exercise_id, target_sets, workout_sets(reps, completed, is_warmup)))
  // into evaluate()'s shape.
  function fromRows(rows) {
    return (Array.isArray(rows) ? rows : []).map(function (w) {
      return w && {
        id: w.id, program_slug: w.program_slug, session_key: w.session_key, date: w.date, completed: w.completed,
        exercises: (Array.isArray(w.workout_exercises) ? w.workout_exercises : []).map(function (e) {
          return e && { exercise_id: e.exercise_id, target_sets: e.target_sets, sets: e.workout_sets };
        })
      };
    });
  }

  var api = { PRIMARY_PATTERNS: PRIMARY_PATTERNS, evaluate: evaluate, countQualifying: countQualifying, fromRows: fromRows };
  root.RampExposure = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
