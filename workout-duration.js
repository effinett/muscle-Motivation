/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Workout length (Phase 4.3.9G, owner decision 2026-11-26)
 *
 * Pure and shared: estimates how long a Program session takes and builds that
 * session toward a target length of 30, 45, 60 or 90 minutes. No DOM, fetch,
 * DB or clock. Used by the pre-workout sheet (session-setup.js) and the start
 * path in workout.html, with the plan stored per Program session.
 *
 * What it owns
 *   • estimate(exercises)        → seconds for warm-up, work, rest, changeovers
 *   • build(exercises, plan, min) → the session for that length, with every
 *                                   change listed and a `fits` flag
 *   • lengthForSession(usual, today) → today's choice applies to ONE session
 *   • evaluateWeek(sessions, min) → per-session results + weekly gaps
 *
 * Rules it enforces (as approved)
 *   • A plan lists, per session, an ordered TRIM list (what goes first when
 *     time is short) and an ordered ADD list (purposeful work for longer
 *     sessions). Priorities are per session: the same exercise can be
 *     essential on one day and an accessory on another.
 *   • Essential exercises are never removed, never go below their minimum
 *     sets, and keep their full planned rest. If the essentials alone do not
 *     fit, the result is flagged (`fits: false`) — never silently cut.
 *   • Identity and prescription are preserved: an exercise keeps its
 *     exercise_id, name, rep range, rest and notes; only `sets` changes, or it
 *     is removed/added whole. One exception, for ADDED work only: a single
 *     timed block (easy cardio) may be shortened within its own time range.
 *     Such a block is marked `optional: true`, reported apart
 *     (`liftingMin` / `optionalMin`) so Train can show it as skippable, and
 *     always listed last so it finishes the workout. Progression keys on exercise identity, so a
 *     length change never touches history or progression.
 *   • Inputs are never mutated.
 *
 * Browser: global `WorkoutDuration`.  Node: guarded module.exports.
 * ──────────────────────────────────────────────────────────────────────── */

(function (root) {
  'use strict';

  var VERSION = '0.3.0';
  var LENGTHS = Object.freeze([30, 45, 60, 90]);
  var DEFAULT_LENGTH = 60;

  /* Estimate model. Plain constants so they can be tuned in one place.
   *   warm-up      general warm-up plus ramp-up sets, scaled by length
   *   set work     time under load for one rep-based working set
   *   timed set    a timed set lasts its prescribed top time (reps_high sec)
   *   changeover   moving to the next exercise: setup, plates, walking
   * Rest is counted between sets of an exercise; the changeover replaces the
   * rest after its last set. */
  var MODEL = Object.freeze({
    warmupSec: Object.freeze({ 30: 300, 45: 360, 60: 420, 90: 480 }),
    setWorkSec: 45,
    changeoverSec: 75
  });

  /* The detailed model (roadmap 4.3.9H phase 4). The app uses it for every
   * session (`opts.strict`); outside that a plan opts in with
   * `durationModel: 'detailed'`. It adds what MODEL leaves out:
   *   rep range    a rep set lasts setSetupSec + secPerRep × the range's
   *                midpoint (8–12 → 45 s, the same as MODEL)
   *   both sides   a row marked `per_side: true` (unilateral, reps per side)
   *                works each side in turn, with a side switch between; rest
   *                comes after both sides. See bothSides() for how a row
   *                without the flag is read
   *   alternating  a row marked `alternating` (left, right, left) does the reps of
   *                both sides in one go: one set-up and no switch
   *   setup        a row may carry `setup_sec`, once per exercise, for setup
   *                beyond the usual changeover (anchoring a band in a door)
   *   tempo        a row may carry `sec_per_rep` when a rep takes longer than
   *                the generic 3.5 s (a 3–5 s lowering plus stepping back up for
   *                a negative chin-up; walking the heels out and back)
   * Rest and changeovers count as in MODEL. */
  var DETAILED = Object.freeze({
    secPerRep: 3.5,
    setSetupSec: 10,
    sideSwitchSec: 10
  });

  // Tolerances: a session may run slightly over a short target, and "around
  // 90" means within a band under the target.
  var OVER_TOLERANCE_SEC = 120;   // never more than 2 min over
  var UNDER_TOLERANCE_SEC = 480;  // a built session aims within 8 min under

  function isLength(min) { return LENGTHS.indexOf(min) >= 0; }

  function int(v, fallback) {
    var n = parseInt(v, 10);
    return isFinite(n) ? n : fallback;
  }

  /* A Program row with what the timer needs from its catalog row. Everything that times a Program goes
   * through this. Carries are "distance" there, but every Program prescribes them in seconds.
   * Two facts are not in the catalog, so the timer knows them itself and nothing that builds a workout can
   * forget them: every Program prescribes Dead Bug per side although it is not flagged one-sided, and Dead Bug
   * and Walking Lunge alternate sides rep by rep. */
  var DEAD_BUG = '9c8998ab-9713-43f4-940b-5f8feec39d3c', WALKING_LUNGE = 'ebfb4a3a-28b9-4093-bcb2-d14b1d61aa88';
  function withCatalog(ex, row) {
    var add = {}, id = ex.exercise_id;
    if (row && /^(time|distance)$/.test(row.tracking_type || '')) add.tracking = 'time';
    if ((row && row.is_unilateral === true) || id === DEAD_BUG) add.one_sided = true;
    if (id === DEAD_BUG || id === WALKING_LUNGE) add.alternating = true;
    return Object.keys(add).length ? Object.assign({}, ex, add) : ex;
  }

  /* Is each set done on both sides? The one rule for the estimate and for what the sheet says:
   *   1. the row's own `per_side`   2. its words: "per leg", or "total, not per side"
   *   3. the catalog's one-sided flag (withCatalog), or Dead Bug, where the words say nothing */
  function bothSides(ex) {
    if (ex.per_side === true || ex.per_side === false) return ex.per_side;
    if (/\b(in )?total\b|not per side/i.test(ex.notes || '')) return false;
    return !!sideWord(ex.notes) || ex.one_sided === true || ex.exercise_id === DEAD_BUG;
  }
  function alternates(ex) { return ex.alternating === true || ex.exercise_id === DEAD_BUG || ex.exercise_id === WALKING_LUNGE; }

  /* 'arm' | 'leg' | 'side' when a prescription's notes say each set is done on both sides, else ''.
   * Stored Program prescriptions say it only in words ("Reps are per leg."). */
  function sideWord(notes) {
    var m = /\b(?:per|each) (arm|leg|side)\b/i.exec(notes || '');
    return m && !/not per side/i.test(notes) ? m[1].toLowerCase() : '';
  }

  function isTimed(ex) { return ex && ex.tracking === 'time'; }

  // One timed block with room to be shorter: the optional easy walk.
  function flexibleBlock(ex) { return isTimed(ex) && int(ex.sets, 0) === 1 && int(ex.reps_low, 0) < int(ex.reps_high, 0); }

  function isDetailed(model) { return model === 'detailed'; }

  function exerciseSec(ex, model) {
    var sets = int(ex.sets, 0);
    if (sets <= 0) return 0;
    var rest = int(ex.rest_sec, 90);
    if (!isDetailed(model)) {
      var work = isTimed(ex) ? int(ex.reps_high, MODEL.setWorkSec) : MODEL.setWorkSec;
      return sets * work + (sets - 1) * rest + MODEL.changeoverSec;
    }
    var lo = int(ex.reps_low, 10), hi = int(ex.reps_high, lo);
    var perRep = Number(ex.sec_per_rep) > 0 ? Number(ex.sec_per_rep) : DETAILED.secPerRep;
    var reps = perRep * (lo + hi) / 2;
    var side = isTimed(ex) ? hi : DETAILED.setSetupSec + reps;
    var setWork = !bothSides(ex) ? side
      : alternates(ex) && !isTimed(ex) ? DETAILED.setSetupSec + reps * 2
      : side * 2 + DETAILED.sideSwitchSec;
    return Math.round(sets * setWork + (sets - 1) * rest + MODEL.changeoverSec + Math.max(0, int(ex.setup_sec, 0)));
  }

  /* Seconds for a session at a given length's warm-up (default 60). `model`
   * is 'detailed' for the detailed model; anything else is MODEL. */
  function estimate(exercises, lengthMin, model) {
    var warm = MODEL.warmupSec[isLength(lengthMin) ? lengthMin : DEFAULT_LENGTH];
    var total = warm;
    (exercises || []).forEach(function (ex) { total += exerciseSec(ex, model); });
    return total;
  }

  function toMin(sec) { return Math.round(sec / 60); }

  function key(ex) { return ex.exercise_id || ex.name; }

  function copyEx(ex) {
    var c = {};
    Object.keys(ex).forEach(function (k) { c[k] = ex[k]; });
    return c;
  }

  function find(list, ref) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].exercise_id === ref || list[i].name === ref) return i;
    }
    return -1;
  }

  /* plan = {
   *   essential: [ref, …]            refs are exercise_id or name
   *   minSets:   { ref: n, … }       floor for essentials (default 3)
   *   trim: [ {cut: ref} | {sets: ref, to: n}, … ]   in the order to apply
   *   add:  [ {exercise: {...}} | {sets: ref, to: n}, … ] in the order to apply
   *                                  orSets: n on an exercise allows fewer sets if it does not fit in full
   *   durationModel: 'detailed'      optional; see DETAILED
   *   perSide:   [ref, …]            optional; each set is done on both sides
   *                                  (counted by the detailed model only)
   *   versions:  { '30': [[ref, sets], …] }  optional; opts.strict only. The session at that
   *                                  length, written out: which exercises, in what order, how
   *                                  many sets. Rows come from the session or from `add`, with
   *                                  their own reps and rest; a flexible block fits what is left.
   *                                  An app that does not know `versions` ignores it
   * }
   * opts.strict: never longer than the chosen length, timed with the detailed
   * model whatever the plan says. The plan's own order runs first; then, only
   * if the session is still over, single sets come off: accessories first (last
   * listed first, never below 2), then main lifts with more sets than their
   * floor, and last of all one set from a main lift at its floor (last listed
   * first, never below 2). Exercises are never removed here. If that is not
   * enough, `fits` is false and the length is not offered.
   * opts.catalog(exercise_id) → catalog row, so that added work is timed like the session's own. */
  function build(exercises, plan, lengthMin, opts) {
    if (!isLength(lengthMin)) throw new Error('length must be one of ' + LENGTHS.join(', '));
    plan = plan || {};
    var essential = (plan.essential || []).slice();
    var minSets = plan.minSets || {};
    var targetSec = lengthMin * 60;
    // A plan may tighten how far over its length a session may run (default
    // 2 min). 0 means never longer than the length the user chose.
    var overSec = (plan.overToleranceSec != null && isFinite(plan.overToleranceSec))
      ? Math.max(0, plan.overToleranceSec) : OVER_TOLERANCE_SEC;
    var strict = !!opts && opts.strict === true;
    if (strict) overSec = 0;
    var perSide = plan.perSide || [];
    // An own row's flag wins; otherwise the plan says which work is per side.
    function markSides(ex) {
      if (ex.per_side == null && (perSide.indexOf(ex.exercise_id) >= 0 || perSide.indexOf(ex.name) >= 0)) ex.per_side = true;
      return ex;
    }
    function known(ex) { return opts && typeof opts.catalog === 'function' ? withCatalog(ex, opts.catalog(ex.exercise_id)) : ex; }
    var out = (exercises || []).map(known).map(copyEx).map(markSides);
    var changes = [];

    function isEssential(ex) {
      return essential.indexOf(ex.exercise_id) >= 0 || essential.indexOf(ex.name) >= 0;
    }
    function floorFor(ex) {
      var f = minSets[ex.exercise_id];
      if (f == null) f = minSets[ex.name];
      return isEssential(ex) ? int(f, 3) : 1;
    }
    var model = strict ? 'detailed' : plan.durationModel;
    function now() { return estimate(out, lengthMin, model); }

    // One line per exercise, against what the session prescribes today.
    function noteReduction(ex) {
      for (var c = 0; c < changes.length; c++) {
        if (changes[c].name !== ex.name || changes[c].to == null) continue;
        changes[c].to = ex.sets;
        if (changes[c].from === ex.sets) changes.splice(c, 1);
        else changes[c].action = ex.sets > changes[c].from ? 'sets_added' : 'sets_reduced';
        return;
      }
      changes.push({ action: 'sets_reduced', name: ex.name, from: ex.sets + 1, to: ex.sets });
    }

    var version = strict && plan.versions ? plan.versions[lengthMin] : null;
    if (version) {
      var base = out, pool = (plan.add || []).map(function (s) { return s.exercise; }).filter(Boolean);
      out = [];
      version.forEach(function (v) {
        var own = find(base, v[0]), extra = find(pool, v[0]);
        if (own < 0 && extra < 0) return;
        var row = own >= 0 ? base[own] : markSides(copyEx(known(pool[extra])));
        var was = own >= 0 ? row.sets : 0;
        row.sets = v[1];
        out.push(row);
        if (was !== v[1]) changes.push(was ? { action: v[1] > was ? 'sets_added' : 'sets_reduced', name: row.name, from: was, to: v[1] }
          : { action: 'added', name: row.name, sets: v[1] });
        if (flexibleBlock(row)) {
          row.optional = true;
          while (now() > targetSec && row.reps_high - 60 >= int(row.reps_low, 0)) row.reps_high -= 60;
          if (now() > targetSec) { out.pop(); changes.pop(); }
        }
      });
      base.forEach(function (ex) { if (find(out, key(ex)) < 0) changes.push({ action: 'removed', name: ex.name, sets: ex.sets }); });
    } else if (now() > targetSec + overSec) {
      (plan.trim || []).forEach(function (step) {
        if (now() <= targetSec + overSec) return;
        if (step.cut != null) {
          var i = find(out, step.cut);
          if (i < 0 || isEssential(out[i])) return;
          changes.push({ action: 'removed', name: out[i].name, sets: out[i].sets });
          out.splice(i, 1);
        } else if (step.sets != null) {
          var j = find(out, step.sets);
          if (j < 0) return;
          var to = Math.max(int(step.to, 1), floorFor(out[j]));
          if (to >= out[j].sets) return;
          changes.push({ action: 'sets_reduced', name: out[j].name, from: out[j].sets, to: to });
          out[j].sets = to;
        }
      });
    } else {
      (plan.add || []).forEach(function (step) {
        // A step may start at a given length (the optional walk: 60 and up).
        if (step.fromLength != null && lengthMin < step.fromLength) return;
        var before = now();
        // By default adding stops once the session is within the under-band.
        // A plan with fillToTarget keeps adding any step that still fits.
        if (!plan.fillToTarget && before >= targetSec - UNDER_TOLERANCE_SEC) return;
        if (step.exercise) {
          if (find(out, key(step.exercise)) >= 0) return;
          var ex = markSides(copyEx(known(step.exercise)));
          out.push(ex);
          // A single timed block (e.g. easy cardio) may run anywhere between
          // its reps_low and reps_high seconds: shorten it a minute at a time
          // until it fits rather than dropping it.
          var flexible = flexibleBlock(ex);
          // That block is optional by definition: shown and estimated apart
          // from the lifting, and the user may skip it and finish normally.
          if (flexible) ex.optional = true;
          while (flexible && now() > targetSec + overSec && ex.reps_high - 60 >= int(ex.reps_low, 0)) {
            ex.reps_high -= 60;
          }
          if (now() > targetSec + overSec) { out.pop(); return; }
          changes.push({ action: 'added', name: ex.name, sets: ex.sets });
        } else if (step.sets != null) {
          var k = find(out, step.sets);
          if (k < 0 || int(step.to, 0) <= out[k].sets) return;
          var from = out[k].sets;
          out[k].sets = int(step.to, from);
          if (now() > targetSec + overSec) { out[k].sets = from; return; }
          changes.push({ action: 'sets_added', name: out[k].name, from: from, to: out[k].sets });
        }
      });
      // `orSets`: an addition that did not fit at its full sets may be made with fewer. Only after every full
      // addition had its turn, so it never takes another one's time.
      (plan.add || []).forEach(function (step) {
        if (!step.exercise || !(int(step.orSets, 0) >= 1) || now() >= targetSec) return;
        if (step.fromLength != null && lengthMin < step.fromLength) return;
        if (find(out, key(step.exercise)) >= 0) return;
        var less = markSides(copyEx(known(step.exercise)));
        if (step.orSets >= less.sets) return;
        less.sets = step.orSets;
        out.push(less);
        if (now() > targetSec + overSec) { out.pop(); return; }
        changes.push({ action: 'added', name: less.name, sets: less.sets });
      });
    }

    if (strict) {
      for (var over = now() > targetSec; over;) {
        var pick = -1;
        for (var a = out.length - 1; a >= 0 && pick < 0; a--) {
          if (!isEssential(out[a]) && out[a].sets > 2) pick = a;
        }
        out.forEach(function (ex, b) {
          if (pick >= 0 && !isEssential(out[pick])) return;
          if (isEssential(ex) && ex.sets > floorFor(ex) && (pick < 0 || ex.sets > out[pick].sets)) pick = b;
        });
        for (var m = out.length - 1; m >= 0 && pick < 0; m--) if (out[m].sets > 2) pick = m;
        if (pick < 0) break;
        out[pick].sets -= 1;
        noteReduction(out[pick]);
        over = now() > targetSec;
      }
    }

    // An optional block (the easy walk) always finishes the workout: time is
    // reserved for it first, but it is listed after every lifting exercise,
    // so the preview and the started workout both end with it.
    out = out.filter(function (e) { return e.optional !== true; })
      .concat(out.filter(function (e) { return e.optional === true; }));
    var sec = now();
    var optionalSec = 0;
    // The block's own time; the changeover into it stays with the lifting.
    out.forEach(function (e) { if (e.optional === true) optionalSec += exerciseSec(e, model) - MODEL.changeoverSec; });
    return {
      lengthMin: lengthMin,
      exercises: out,
      estimateSec: sec,
      estimateMin: toMin(sec),
      changes: changes,
      fits: sec <= targetSec + overSec,
      onTarget: sec <= targetSec + overSec && sec >= targetSec - UNDER_TOLERANCE_SEC,
      underBy: Math.max(0, toMin(targetSec - sec)),
      // The lifting (warm-up included) and any optional block, apart.
      liftingMin: toMin(sec - optionalSec),
      optionalMin: toMin(optionalSec)
    };
  }

  /* Today's choice applies to this session only; with none, the usual length
   * (or 60 when the user never chose one). */
  function lengthForSession(usualMin, todayMin) {
    if (isLength(todayMin)) return todayMin;
    if (isLength(usualMin)) return usualMin;
    return DEFAULT_LENGTH;
  }

  /* sessions = [{ key, exercises, plan }]. Returns every built session plus
   * the week's gaps: sessions whose essentials do not fit, and exercises
   * removed that the rest of the week never trains. */
  function evaluateWeek(sessions, lengthMin) {
    var results = (sessions || []).map(function (s) {
      var r = build(s.exercises, s.plan, lengthMin);
      r.key = s.key;
      return r;
    });
    var trained = {};
    results.forEach(function (r) {
      r.exercises.forEach(function (ex) { trained[key(ex)] = true; });
    });
    var gaps = [];
    results.forEach(function (r) {
      if (!r.fits) gaps.push({ type: 'essentials_do_not_fit', session: r.key, estimateMin: r.estimateMin });
    });
    var reported = {};
    results.forEach(function (r) {
      r.changes.forEach(function (c) {
        if (c.action !== 'removed') return;
        var src = (sessions.filter(function (s) { return s.key === r.key; })[0] || {}).exercises || [];
        var orig = src[find(src, c.name)];
        var k = orig ? key(orig) : c.name;
        if (!trained[k] && !reported[k]) {
          reported[k] = true;
          gaps.push({ type: 'dropped_for_week', session: r.key, name: c.name });
        }
      });
    });
    return { lengthMin: lengthMin, sessions: results, gaps: gaps };
  }

  var api = {
    VERSION: VERSION, LENGTHS: LENGTHS, DEFAULT_LENGTH: DEFAULT_LENGTH, MODEL: MODEL, DETAILED: DETAILED,
    OVER_TOLERANCE_SEC: OVER_TOLERANCE_SEC, UNDER_TOLERANCE_SEC: UNDER_TOLERANCE_SEC,
    isLength: isLength, sideWord: sideWord, bothSides: bothSides, withCatalog: withCatalog, estimate: estimate, build: build,
    lengthForSession: lengthForSession, evaluateWeek: evaluateWeek
  };
  root.WorkoutDuration = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
