/* ──────────────────────────────────────────────────────────────────────────
 * Body measures: columns, units and numbers for tape measurements. Pure.
 *
 * A log is one measurement_logs row: { id, logged_on: 'YYYY-MM-DD',
 * <column>: inches, note }. Inches are always what is stored. Centimeters are
 * converted when typed and when shown.
 *
 * For arms, forearms, thighs and calves a person may also record a side, in
 * its own column. An entry with no side stays exactly that: it is never copied
 * into left or right, and left and right are never averaged into it.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var SIDES = ['single', 'left', 'right'];
  // In every database since 20261229000851. The rest needs the pending
  // migration progress_measurements_and_custom_muscles.
  var BASE_COLUMNS = ['waist_in', 'neck_in', 'shoulders_in', 'chest_in', 'hips_in', 'arm_in', 'thigh_in'];
  var ADDED_COLUMNS = ['forearm_in', 'calf_in', 'arm_left_in', 'arm_right_in', 'forearm_left_in', 'forearm_right_in',
    'thigh_left_in', 'thigh_right_in', 'calf_left_in', 'calf_right_in'];
  var COLUMNS = BASE_COLUMNS.concat(ADDED_COLUMNS);

  var UNITS = {
    in: { key: 'in', per: 1, name: 'inches', one: 'inch' },
    cm: { key: 'cm', per: 2.54, name: 'centimeters', one: 'centimeter' },
  };
  var MAX_IN = 200;                                   // the database check: more than 0, less than 200 inches

  function r1(n) { return Math.round(n * 10) / 10; }
  function unit(u) { return UNITS[u] || UNITS.in; }

  // Inches -> the number shown, to one decimal.
  function show(inches, u) { return r1(inches * unit(u).per); }

  /* What was typed -> inches to store. Inches keep the app's one decimal.
   * Centimeters keep four, enough for every 0.1 cm to come back unchanged. */
  function read(text, u) {
    var t = String(text == null ? '' : text).trim().replace(',', '.');
    if (!t) return { blank: true };
    var v = /^\d*\.?\d+$|^\d+\.$/.test(t) ? r1(parseFloat(t)) : NaN;
    var inches = unit(u).key === 'cm' ? Math.round(v / 2.54 * 1e4) / 1e4 : v;
    if (!(inches > 0 && inches < MAX_IN)) return { error: 'Enter a number between 0.1 and ' + (r1(MAX_IN * unit(u).per) - 0.1).toFixed(1).replace('.0', '') + ' ' + unit(u).name + '.' };
    return { inches: inches };
  }

  // 'arm_in' -> 'arm_left_in'
  function columnFor(category, side) {
    if (!category.sides || !side || side === 'single') return category.column;
    return category.column.replace(/_in$/, '_' + side + '_in');
  }
  function columnsOf(category) {
    return (category.sides ? SIDES : ['single']).map(function (s) { return columnFor(category, s); });
  }

  function dayNumber(iso) {
    var p = String(iso).slice(0, 10).split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000;
  }

  // Oldest first, already in the unit shown, so a change is always the
  // difference between two numbers the person can see.
  function series(logs, column, u) {
    return (logs || []).filter(function (l) { return l[column] != null && isFinite(+l[column]); })
      .map(function (l) { return { id: l.id, date: l.logged_on, day: dayNumber(l.logged_on), value: show(+l[column], u) }; })
      .sort(function (a, b) { return a.day - b.day; });
  }

  function within(points, days, today) {
    if (!days) return points.slice();
    var from = dayNumber(today) - days;
    return points.filter(function (p) { return p.day >= from; });
  }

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

  // The series a region opens on: the one with the newest entry. A tie goes to
  // the entry with no side, then left.
  function defaultSide(logs, category) {
    if (!category.sides) return 'single';
    var top = 'single', day = -Infinity;
    SIDES.forEach(function (s) {
      var p = series(logs, columnFor(category, s), 'in'), d = p.length ? p[p.length - 1].day : -Infinity;
      if (d > day) { top = s; day = d; }
    });
    return top;
  }

  // Would the row still hold a measurement after `patch`?
  function hasValue(row) { return COLUMNS.some(function (c) { return row[c] != null; }); }

  var api = { SIDES: SIDES, BASE_COLUMNS: BASE_COLUMNS, ADDED_COLUMNS: ADDED_COLUMNS, COLUMNS: COLUMNS, UNITS: UNITS, unit: unit,
    show: show, read: read, columnFor: columnFor, columnsOf: columnsOf, dayNumber: dayNumber, series: series, within: within,
    summary: summary, defaultSide: defaultSide, hasValue: hasValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.BodyMeasures = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
