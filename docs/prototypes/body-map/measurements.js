/* ──────────────────────────────────────────────────────────────────────────
 * Body map: numbers for one tape measurement. Pure.
 *
 * A log is { id, logged_on: 'YYYY-MM-DD', <column>: inches, … }, the shape of
 * a measurement_logs row. For arms, forearms, thighs and calves a person may
 * also record a side, in its own column. An entry with no side stays exactly
 * that: it is never copied into left or right.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var SIDES = ['single', 'left', 'right'];

  // 'arm_in' -> 'arm_left_in'
  function columnFor(category, side) {
    if (!category.sides || !side || side === 'single') return category.column;
    return category.column.replace(/_in$/, '_' + side + '_in');
  }

  function dayNumber(iso) {
    var p = String(iso).split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000;
  }

  function series(logs, column) {
    return (logs || []).filter(function (l) { return l[column] != null && isFinite(+l[column]); })
      .map(function (l) { return { id: l.id, date: l.logged_on, day: dayNumber(l.logged_on), value: +l[column] }; })
      .sort(function (a, b) { return a.day - b.day; });
  }

  function within(points, days, today) {
    if (!days) return points.slice();
    var from = dayNumber(today) - days;
    return points.filter(function (p) { return p.day >= from; });
  }

  function r1(n) { return Math.round(n * 10) / 10; }

  function summary(points) {
    var n = points.length;
    if (!n) return { count: 0, current: null, date: null, sincePrevious: null, sinceStart: null };
    var last = points[n - 1];
    return {
      count: n, current: last.value, date: last.date,
      sincePrevious: n > 1 ? { change: r1(last.value - points[n - 2].value), date: points[n - 2].date } : null,
      sinceStart: n > 1 ? { change: r1(last.value - points[0].value), date: points[0].date } : null,
    };
  }

  // The series a region opens on: the plain one if it has entries, otherwise
  // the first side that does.
  function defaultSide(logs, category) {
    if (!category.sides) return 'single';
    return SIDES.filter(function (s) { return series(logs, columnFor(category, s)).length; })[0] || 'single';
  }

  var api = { SIDES: SIDES, columnFor: columnFor, dayNumber: dayNumber, series: series, within: within, summary: summary, defaultSide: defaultSide };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.BodyMeasurements = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
