/* ──────────────────────────────────────────────────────────────────────────
 * Training stats: the workout log, counted for one muscle group. Pure.
 *
 *   var h = TrainingStats.prepare({ workouts, catalog, customs });
 *   TrainingStats.analyze(h, 'chest', 90, '2026-12-16');
 *
 * Rows are the shapes Supabase returns: workouts with nested
 * workout_exercises and workout_sets, `exercises` rows, `user_exercises` rows.
 *
 * What the numbers mean
 *   direct     sets of exercises whose primary muscle is this group
 *   assisting  sets of other exercises that also work it. Shown on their own
 *              and never added to direct. One set counts at most once per group.
 *   A set counts when it was completed, is not a warm-up and has reps. Muscle
 *   words, mobility, cardio and custom exercises: muscle-groups.js.
 *
 * What an exercise is is read when the page opens, so choosing or changing the
 * muscle of a custom exercise moves every set ever logged with it, past ones
 * included. Nothing in the log is rewritten.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var node = typeof module !== 'undefined' && module.exports;
  var G = node ? require('./muscle-groups.js') : global.MuscleGroups;
  var P = node ? require('./progression.js') : global.Progression;
  var normalize = (node ? require('./exercise-log.js') : global.ExerciseLog).normalizeName;
  var dayNumber = (node ? require('./body-measures.js') : global.BodyMeasures).dayNumber;

  /* A period is 'week' (this calendar week so far, from Sunday), a number of days
   * ending today, or 0 for everything. fromDay gives its first day. */
  function weekStart(day) { return day - ((day + 4) % 7); }        // 1970-01-01 was a Thursday
  function fromDay(period, end) { return period === 'week' ? weekStart(end) : period ? end - period + 1 : -Infinity; }

  function workingSets(sets) {
    return (sets || []).filter(function (s) { return s.completed === true && !s.is_warmup && +s.reps > 0; });
  }

  /* Which exercise a logged row is. Its own id decides. A row from before ids
   * were stored has only a name, so an identical name decides: the catalog
   * first, then the person's own (one in use before an archived one), the same
   * rule as ExerciseLog.sameLoggedExercise. Aliases and near matches are not
   * used: that would be a guess. */
  function index(catalog, customs) {
    var byId = {}, byName = {}, custom = {}, customName = {};
    (catalog || []).forEach(function (r) {
      byId[r.id] = { key: String(r.id), meta: G.fromCatalog(r) };
      byName[normalize(r.name)] = byId[r.id];
    });
    (customs || []).forEach(function (r) {
      var e = custom[r.id] = { key: 'c:' + r.id, customId: r.id, name: r.name, meta: G.fromCustom(r) }, n = normalize(r.name);
      if (!customName[n] || !r.archived_at) customName[n] = e;
    });
    return function (row) {
      if (row.exercise_id != null) return byId[row.exercise_id] || null;
      if (row.user_exercise_id != null) return custom[row.user_exercise_id] || null;
      var n = normalize(row.exercise_name);
      return n ? byName[n] || customName[n] || null : null;
    };
  }

  function prepare(data) {
    var find = index(data.catalog, data.customs), sessions = [], metas = {};
    (data.workouts || []).forEach(function (w) {
      if (w.completed !== true || !w.date) return;
      var items = [];
      (w.workout_exercises || []).forEach(function (row) {
        var sets = workingSets(row.workout_sets);
        if (!sets.length) return;
        var hit = find(row), meta = hit && hit.meta;
        var key = hit ? hit.key : 'n:' + (normalize(row.exercise_name) || row.id);
        if (meta) metas[key] = meta;
        items.push({ key: key, meta: meta, name: meta ? meta.name : (hit && hit.name) || row.exercise_name || 'Unnamed exercise',
          customId: (hit && hit.customId) || null, sets: sets });
      });
      sessions.push({ id: w.id, date: w.date, day: dayNumber(w.date), name: w.name || 'Workout', items: items });
    });
    sessions.sort(function (a, b) { return a.day - b.day; });
    return { sessions: sessions, metas: metas };
  }

  function roleOf(meta, group) {
    var known = meta.roles || (meta.roles = {});
    return group in known ? known[group] : (known[group] = G.role(meta, group));
  }

  /* The one honest trend for an exercise, by what its logged numbers mean.
   * null = the numbers have no clear unit, so there is no trend to draw. A
   * custom exercise has no unit on record: only its weighted sets are used. */
  function strengthKind(meta) {
    if (!meta) return null;
    if (meta.assisted) return { kind: 'assist', label: 'Least assist', unit: 'lb', lowerIsStronger: true };
    if (meta.custom || meta.tracking === 'weight_reps') return { kind: 'e1rm', label: 'Estimated one-rep max', unit: 'lb' };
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

  // Weight × reps is load only where the weight is a load and the reps are reps.
  function hasLoad(meta, s) { return (meta.custom || meta.tracking === 'weight_reps') && !meta.assisted && +s.weight_lbs > 0; }

  function analyze(history, group, days, today) {
    var all = history.sessions, end = dayNumber(today), from = fromDay(days, end);
    var out = {
      group: group, direct: 0, assisting: 0, volume: 0, setsWithoutLoad: 0, days: 0, perWeek: null, lastTrained: null,
      exercises: [], assistingExercises: [], recent: [],
    };
    var lifts = {}, helpers = {}, trained = {}, first = null;
    all.forEach(function (w) {
      if (w.day > end) return;
      if (first == null) first = w.day;
      var inRange = w.day >= from, here = 0;
      w.items.forEach(function (it) {
        var r = it.meta && roleOf(it.meta, group);
        if (!r) return;
        if (r === 'assisting') {
          if (inRange) { out.assisting += it.sets.length; (helpers[it.key] = helpers[it.key] || { key: it.key, name: it.meta.name, sets: 0 }).sets += it.sets.length; }
          return;
        }
        out.lastTrained = w.date;
        if (!inRange) return;
        here += it.sets.length;
        var e = lifts[it.key] || (lifts[it.key] = { key: it.key, name: it.meta.name, sets: 0, last: null });
        e.sets += it.sets.length;
        e.last = w.date;
        it.sets.forEach(function (s) {
          if (hasLoad(it.meta, s)) out.volume += s.weight_lbs * s.reps; else out.setsWithoutLoad += 1;
        });
      });
      if (here) { out.direct += here; trained[w.day] = true; out.recent.push({ id: w.id, date: w.date, name: w.name, sets: here }); }
    });
    out.days = Object.keys(trained).length;                       // two sessions on one day are one training day
    var weeks = first == null ? 0 : (end - Math.max(first, from) + 1) / 7;
    if (out.days && weeks >= 2) out.perWeek = Math.round(out.days / weeks * 10) / 10;
    out.recent.reverse();
    out.volume = Math.round(out.volume);
    var bySets = function (m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.sets - a.sets || (a.name < b.name ? -1 : 1); }); };
    out.exercises = bySets(lifts);
    out.assistingExercises = bySets(helpers);
    return out;
  }

  /* Exercises whose sets reach no group because nothing says what they train.
   * customId set: the person can choose. Not set: the log has only a name. */
  function unmapped(history, days, today) {
    var end = dayNumber(today), from = fromDay(days, end), out = {};
    history.sessions.forEach(function (w) {
      if (w.day > end || w.day < from) return;
      w.items.forEach(function (it) {
        if (it.meta) return;
        var e = out[it.key] || (out[it.key] = { key: it.key, name: it.name, customId: it.customId, sets: 0, last: null });
        e.sets += it.sets.length;
        e.last = w.date;
      });
    });
    return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return b.sets - a.sets || (a.name < b.name ? -1 : 1); });
  }

  // All working sets ever logged with one custom exercise, whatever it counts for.
  function setsOf(history, customId) {
    return history.sessions.reduce(function (n, w) {
      return n + w.items.reduce(function (m, it) { return m + (it.customId === customId ? it.sets.length : 0); }, 0);
    }, 0);
  }

  /* Weekly totals, Sunday to Saturday like Home's week.
   *   weeks    finished weeks only. A week without a set is a real zero, from the
   *            week of the first workout on. A week the range cuts in two is out.
   *   current  the week in progress, always apart: it is not a result yet. */
  function weekly(history, group, metric, days, today) {
    var end = dayNumber(today), now = weekStart(end), out = { weeks: [], current: { day: now, value: 0 } };
    var all = history.sessions.filter(function (w) { return w.day <= end; });
    if (!all.length) return out;
    var first = weekStart(all[0].day), from = fromDay(days, end), at = {};
    if (days) first = Math.max(first, weekStart(from + 6));
    for (var d = first; d < now; d += 7) out.weeks.push(at[d] = { day: d, value: 0 });
    at[now] = out.current;
    all.forEach(function (w) {
      var p = at[weekStart(w.day)];
      w.items.forEach(function (it) {
        if (!it.meta || roleOf(it.meta, group) !== 'direct') return;
        if (p) it.sets.forEach(function (s) { p.value += metric === 'volume' ? (hasLoad(it.meta, s) ? s.weight_lbs * s.reps : 0) : 1; });
      });
    });
    return out;
  }

  // One exercise, one point per day it was done. Never mixes exercises.
  function strength(history, key, days, today) {
    var kind = strengthKind(history.metas[key]);
    if (!kind) return { kind: null, points: [] };
    var end = dayNumber(today), from = fromDay(days, end), points = [];
    history.sessions.forEach(function (w) {
      if (w.day > end || w.day < from) return;
      var v = best(kind, w.items.reduce(function (list, it) { return it.key === key ? list.concat(it.sets) : list; }, []));
      if (v == null) return;
      var last = points[points.length - 1];
      if (last && last.day === w.day) last.value = kind.lowerIsStronger ? Math.min(last.value, v) : Math.max(last.value, v);
      else points.push({ day: w.day, date: w.date, value: v });
    });
    return { kind: kind, points: points };
  }

  // The best set on record for an exercise, and the day it was first reached.
  function record(history, key, today) {
    var kind = strengthKind(history.metas[key]), top = null, end = dayNumber(today);
    if (!kind) return null;
    history.sessions.forEach(function (w) {
      if (w.day > end) return;
      w.items.forEach(function (it) {
        if (it.key !== key) return;
        it.sets.forEach(function (s) {
          var load = +s.weight_lbs || 0, reps = +s.reps, better;
          if (kind.kind === 'reps' || kind.kind === 'time') better = !top || reps > top.reps;
          else if (!(load > 0)) return;
          else if (kind.kind === 'assist') better = !top || load < top.load || (load === top.load && reps > top.reps);
          else better = !top || load > top.load || (load === top.load && reps > top.reps);
          if (better) top = { load: load, reps: reps, date: w.date };
        });
      });
    });
    if (!top) return null;
    top.text = kind.kind === 'time' ? top.reps + ' sec' : kind.kind === 'reps' ? top.reps + (top.reps === 1 ? ' rep' : ' reps')
      : top.load + ' lb' + (kind.kind === 'assist' ? ' assist' : '') + ' × ' + top.reps;
    return top;
  }

  var api = { prepare: prepare, workingSets: workingSets, strengthKind: strengthKind, analyze: analyze, unmapped: unmapped, weekStart: weekStart,
    setsOf: setsOf, weekly: weekly, strength: strength, record: record };
  if (node) module.exports = api;
  else global.TrainingStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
