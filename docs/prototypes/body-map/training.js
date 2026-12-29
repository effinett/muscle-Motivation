/* ──────────────────────────────────────────────────────────────────────────
 * Body map: numbers for one training group. Pure.
 *
 * workouts  [{ id, date, name, completed, exercises: [{ name, exercise_id,
 *             user_exercise_id, sets: [{ weight_lbs, reps, completed, is_warmup }] }] }]
 * catalog   { <exercise_id>: { name, primary, secondary, pattern, tracking, assisted } }
 *
 * What the numbers mean
 *   direct     sets of exercises whose catalog primary muscle is this group
 *   assisting  sets of other exercises that list this group as secondary.
 *              Shown on their own line and never added to direct.
 * One set is counted at most once per group. Warm-up mobility work and cardio
 * are not sets for any group, the same rule as ProgramVariants.evaluateWeek.
 * A custom exercise has no muscle on record, so it is counted for no group and
 * the count of those is returned.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var node = typeof module !== 'undefined' && module.exports;
  var Regions = node ? require('./regions.js') : global.BodyRegions;
  var P = node ? require('../../../progression.js') : global.Progression;
  var dayNumber = (node ? require('./measurements.js') : global.BodyMeasurements).dayNumber;

  var NOT_SETS = { gait: true, mobility: true };

  function workingSets(ex) {
    return (ex.sets || []).filter(function (s) { return s.completed === true && !s.is_warmup && +s.reps > 0; });
  }

  // 'direct', 'assisting' or null for one catalog entry and one group.
  function role(meta, group) {
    if (!meta || NOT_SETS[meta.pattern]) return null;
    if (Regions.CATALOG[meta.primary] === group) return 'direct';
    return (meta.secondary || []).some(function (m) { return Regions.CATALOG[m] === group; }) ? 'assisting' : null;
  }

  /* The one honest trend for an exercise, by what its logged numbers mean.
   * null = the numbers have no clear unit, so there is no trend to draw. */
  function strengthKind(meta) {
    if (!meta) return null;
    if (meta.assisted) return { kind: 'assist', label: 'Least assist', unit: 'lb', lowerIsStronger: true };
    if (meta.tracking === 'weight_reps') return { kind: 'e1rm', label: 'Estimated one-rep max', unit: 'lb' };
    if (meta.tracking === 'weighted_bodyweight' || meta.tracking === 'bodyweight_reps') return { kind: 'reps', label: 'Most reps in a set', unit: 'reps' };
    if (P.trackingUnit(meta.tracking) === P.TRACKING_UNIT.SECONDS) return { kind: 'time', label: 'Longest hold', unit: 'sec' };
    return null;
  }

  function best(kind, sets) {
    var vals = sets.map(function (s) {
      var w = +s.weight_lbs, r = +s.reps;
      if (kind.kind === 'reps' || kind.kind === 'time') return r;
      if (!(w > 0)) return null;
      return kind.kind === 'assist' ? w : P.estimate1RM(w, r);
    }).filter(function (v) { return v != null && isFinite(v); });
    if (!vals.length) return null;
    return Math.round(kind.lowerIsStronger ? Math.min.apply(null, vals) : Math.max.apply(null, vals));
  }

  function finished(workouts) {
    return (workouts || []).filter(function (w) { return w.completed === true && w.date; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function hasLoad(meta, s) { return meta.tracking === 'weight_reps' && !meta.assisted && +s.weight_lbs > 0; }

  function analyze(workouts, catalog, group, days, today) {
    var all = finished(workouts), end = dayNumber(today), from = days ? end - days : -Infinity;
    var out = {
      group: group, direct: 0, assisting: 0, volume: 0, setsWithoutLoad: 0, days: 0, perWeek: null, lastTrained: null,
      unmapped: 0, exercises: [], assistingExercises: [], recent: [],
    };
    var byName = {}, helpers = {}, unmapped = {};
    all.forEach(function (w) {
      var day = dayNumber(w.date), inRange = day >= from && day <= end, here = 0;
      (w.exercises || []).forEach(function (ex) {
        var sets = workingSets(ex);
        if (!sets.length) return;
        var meta = catalog[ex.exercise_id];
        if (!meta) { if (inRange) unmapped[ex.user_exercise_id || ex.name] = true; return; }
        var r = role(meta, group);
        if (!r) return;
        if (r === 'assisting') {
          if (inRange) { out.assisting += sets.length; helpers[meta.name] = (helpers[meta.name] || 0) + sets.length; }
          return;
        }
        out.lastTrained = w.date;
        if (!inRange) return;
        here += sets.length;
        var e = byName[ex.exercise_id] || (byName[ex.exercise_id] = { id: ex.exercise_id, name: meta.name, sets: 0, last: null });
        e.sets += sets.length;
        e.last = w.date;
        sets.forEach(function (s) {
          if (hasLoad(meta, s)) out.volume += s.weight_lbs * s.reps; else out.setsWithoutLoad += 1;
        });
      });
      if (here) { out.direct += here; out.days += 1; out.recent.push({ id: w.id, date: w.date, name: w.name, sets: here }); }
    });
    // Two sessions on one day are one training day.
    out.days = Object.keys(out.recent.reduce(function (m, r) { m[r.date] = 1; return m; }, {})).length;
    var firstDay = all.length ? Math.max(dayNumber(all[0].date), from) : end;
    var weeks = (end - firstDay + 1) / 7;
    if (out.days && weeks >= 2) out.perWeek = Math.round(out.days / weeks * 10) / 10;
    out.recent.reverse();
    out.volume = Math.round(out.volume);
    out.unmapped = Object.keys(unmapped).length;
    out.exercises = Object.keys(byName).map(function (k) { return byName[k]; }).sort(function (a, b) { return b.sets - a.sets; });
    out.assistingExercises = Object.keys(helpers).map(function (k) { return { name: k, sets: helpers[k] }; })
      .sort(function (a, b) { return b.sets - a.sets; });
    return out;
  }

  /* Weekly totals, Monday to Sunday. Whole weeks only, except the current one,
   * which is marked. A week with no sets inside the logged period is a real
   * zero. Weeks before the first workout are left out. */
  function weekly(workouts, catalog, group, metric, days, today) {
    var all = finished(workouts);
    if (!all.length) return [];
    var monday = function (d) { return d - ((Math.floor(d) + 3) % 7); };   // 1970-01-01 was a Thursday
    var end = dayNumber(today), first = monday(dayNumber(all[0].date));
    if (days) { var f = end - days, m = monday(f); first = Math.max(first, m < f ? m + 7 : m); }
    var points = [], index = {};
    for (var d = first; d <= end; d += 7) {
      index[d] = { day: d, value: 0, partial: d + 6 > end };
      points.push(index[d]);
    }
    var any = false;
    all.forEach(function (w) {
      var p = index[monday(dayNumber(w.date))];
      if (!p || dayNumber(w.date) > end) return;
      (w.exercises || []).forEach(function (ex) {
        var meta = catalog[ex.exercise_id];
        if (role(meta, group) !== 'direct') return;
        workingSets(ex).forEach(function (s) {
          any = true;
          p.value += metric === 'volume' ? (hasLoad(meta, s) ? s.weight_lbs * s.reps : 0) : 1;
        });
      });
    });
    return any ? points : [];
  }

  // One exercise, one point per session. Never mixes exercises.
  function strength(workouts, catalog, exerciseId, days, today) {
    var kind = strengthKind(catalog[exerciseId]);
    if (!kind) return { kind: null, points: [] };
    var end = dayNumber(today), points = [];
    finished(workouts).forEach(function (w) {
      var day = dayNumber(w.date);
      if (day > end || (days && day < end - days)) return;
      var sets = [];
      (w.exercises || []).forEach(function (ex) { if (ex.exercise_id === exerciseId) sets = sets.concat(workingSets(ex)); });
      var v = best(kind, sets);
      if (v != null) points.push({ day: day, date: w.date, value: v });
    });
    return { kind: kind, points: points };
  }

  // The best set on record for an exercise, and the day it was first reached.
  function record(workouts, catalog, exerciseId, today) {
    var meta = catalog[exerciseId], kind = strengthKind(meta), top = null;
    if (!kind) return null;
    finished(workouts).forEach(function (w) {
      if (dayNumber(w.date) > dayNumber(today)) return;
      (w.exercises || []).forEach(function (ex) {
        if (ex.exercise_id !== exerciseId) return;
        workingSets(ex).forEach(function (s) {
          var load = +s.weight_lbs || 0, reps = +s.reps, better;
          if (kind.kind === 'reps' || kind.kind === 'time') better = !top || reps > top.reps;
          else if (!load) return;
          else if (kind.kind === 'assist') better = !top || load < top.load || (load === top.load && reps > top.reps);
          else better = !top || load > top.load || (load === top.load && reps > top.reps);
          if (better) top = { load: load, reps: reps, date: w.date };
        });
      });
    });
    if (!top) return null;
    top.text = kind.kind === 'time' ? top.reps + ' sec' : kind.kind === 'reps' ? top.reps + ' reps'
      : top.load + ' lb' + (kind.kind === 'assist' ? ' assist' : '') + ' × ' + top.reps;
    return top;
  }

  var api = { role: role, workingSets: workingSets, strengthKind: strengthKind, analyze: analyze, weekly: weekly, strength: strength, record: record };
  if (node) module.exports = api;
  else global.BodyTraining = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
