/* ──────────────────────────────────────────────────────────────────────────
 * Muscle groups: which training group an exercise counts for. Pure.
 *
 * The one place that turns muscle words into the twelve groups on the Progress
 * body map, for catalog exercises and for the exercises people add themselves.
 *
 *   direct     the exercise's primary muscle is in the group
 *   assisting  the group is only among its secondary muscles
 *
 * An exercise has one role per group, so no set is counted twice for a group.
 * Mobility and cardio have no role in any group (the ProgramVariants rule).
 *
 * Catalog rows use `primary_muscle`, `secondary_muscles` and
 * `movement_pattern`. Custom rows use `muscle_kind`, `primary_muscle` and
 * `secondary_muscles` (check user_exercises_muscles_check, the same words).
 *
 * This is for showing training history. It does not feed Programs, swaps or
 * progression, which keep their own rules (program-variants.js,
 * exercise-substitution.js).
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  // `word` is what a custom exercise stores. This order is the order people see.
  var GROUPS = [
    { key: 'chest', word: 'Chest', label: 'Chest' },
    { key: 'back', word: 'Back', label: 'Back' },
    { key: 'shoulders', word: 'Shoulders', label: 'Shoulders' },
    { key: 'biceps', word: 'Biceps', label: 'Biceps' },
    { key: 'triceps', word: 'Triceps', label: 'Triceps' },
    { key: 'forearms', word: 'Forearms', label: 'Forearms' },
    { key: 'neck', word: 'Neck', label: 'Neck' },
    { key: 'core', word: 'Core', label: 'Core' },
    { key: 'glutes', word: 'Glutes', label: 'Glutes' },
    { key: 'quads', word: 'Quads', label: 'Quadriceps' },
    { key: 'hamstrings', word: 'Hamstrings', label: 'Hamstrings' },
    { key: 'calves', word: 'Calves', label: 'Calves' },
  ];

  /* Every muscle word the exercise catalog uses. null = a real muscle or label
   * that is not one of the twelve, so it is reported and never guessed. */
  var CATALOG = {
    'Chest': 'chest', 'Upper Chest': 'chest',
    'Shoulders': 'shoulders', 'Front Delts': 'shoulders', 'Rear Delts': 'shoulders',
    'Back': 'back', 'Lats': 'back', 'Upper Back': 'back', 'Traps': 'back', 'Lower Back': 'back',
    'Biceps': 'biceps', 'Brachialis': 'biceps', 'Triceps': 'triceps',
    'Grip': 'forearms', 'Forearms': 'forearms',
    'Core': 'core', 'Abs': 'core',
    'Glutes': 'glutes', 'Abductors': 'glutes',
    'Quads': 'quads', 'Hamstrings': 'hamstrings', 'Calves': 'calves', 'Neck': 'neck',
    'Adductors': null, 'Hip Flexors': null, 'Diaphragm': null, 'Full Body': null, 'Legs': null,
  };

  // Custom exercises with no single main muscle.
  var KINDS = [
    { key: 'full_body', label: 'Full body', says: 'No main muscle. The muscles you pick get assisting sets only.' },
    { key: 'mobility', label: 'Mobility or stretching', says: 'Kept in your history, not counted as sets for a muscle.' },
    { key: 'cardio', label: 'Cardio', says: 'Kept in your history, not counted as sets for a muscle.' },
    { key: 'other', label: 'None of these', says: 'Kept in your history, not counted as sets for a muscle.' },
  ];
  var NOT_SETS = { gait: true, mobility: true };

  function group(key) { return GROUPS.filter(function (g) { return g.key === key; })[0] || null; }
  function kind(key) { return KINDS.filter(function (k) { return k.key === key; })[0] || null; }
  function groupOf(word) { return CATALOG[word] || null; }

  /* Exercise facts in one shape, whichever table they come from. `null` for a
   * custom exercise nobody has classified: unknown, which is not "nothing". */
  function fromCatalog(row) {
    return { name: row.name, primary: row.primary_muscle, secondary: row.secondary_muscles || [], pattern: row.movement_pattern,
      tracking: row.tracking_type, assisted: row.is_assisted === true, custom: false };
  }
  function fromCustom(row) {
    if (!row || !row.muscle_kind) return null;
    return { name: row.name, primary: row.primary_muscle || null, secondary: row.secondary_muscles || [], kind: row.muscle_kind,
      pattern: null, tracking: null, assisted: false, custom: true };
  }

  // 'direct', 'assisting' or null for one exercise and one group.
  function role(meta, key) {
    if (!meta || NOT_SETS[meta.pattern] || (meta.kind && meta.kind !== 'muscle' && meta.kind !== 'full_body')) return null;
    if (groupOf(meta.primary) === key) return 'direct';
    return (meta.secondary || []).some(function (m) { return groupOf(m) === key; }) ? 'assisting' : null;
  }

  /* Whatever a form holds -> exactly what the table accepts. A primary is never
   * also a secondary, and kinds that count for nothing keep no list. */
  function clean(value) {
    var v = value || {}, words = GROUPS.map(function (g) { return g.word; });
    var primary = v.muscle_kind === 'muscle' && words.indexOf(v.primary_muscle) >= 0 ? v.primary_muscle : null;
    var k = primary ? 'muscle' : kind(v.muscle_kind) ? v.muscle_kind : null;
    var list = k === 'muscle' || k === 'full_body' ? words.filter(function (w) { return w !== primary && (v.secondary_muscles || []).indexOf(w) >= 0; }) : [];
    return { muscle_kind: k, primary_muscle: primary, secondary_muscles: list };
  }

  function labelOf(word) { var g = group(groupOf(word)); return g ? g.label : word; }

  // "Chest, assisted by Triceps and Shoulders"
  function describe(row) {
    var c = clean(row);
    if (!c.muscle_kind) return 'Muscles not chosen';
    var list = c.secondary_muscles.map(labelOf);
    var names = list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0];
    var head = c.muscle_kind === 'muscle' ? labelOf(c.primary_muscle) : kind(c.muscle_kind).label;
    return names ? head + (c.muscle_kind === 'muscle' ? ', also works ' : ', works ') + names : head;
  }

  // The user_exercises columns that hold this, and the error of a database that
  // does not have them yet (reads give 42703, writes PGRST204).
  var CUSTOM_COLUMNS = 'muscle_kind, primary_muscle, secondary_muscles';
  function missingColumn(error) { return !!error && (error.code === '42703' || error.code === 'PGRST204'); }

  // A proposal for explicit member review, never a history rewrite.
  function suggestMuscles(c, index) {
    if (!c || !c.id || c.archived_at || c.muscle_kind || !c.name) return null;
    var hits = index.search(c.name, { limit: 2 }).results;
    var hit = hits[0];
    if (!hit || !['exact_canonical', 'exact_alias', 'normalized', 'normalized_alias', 'spelling'].includes(hit.matchType)) return null;
    if (hit.matchType === 'spelling') {
      if (!hit.fullSuggestion || (hits[1] && hits[1].fullSuggestion)) return null;
    } else if (hits[1] && hits[1].matchType === hit.matchType) return null;
    var meta = fromCatalog(hit.exercise);
    var primary = GROUPS.find(function (g) { return role(meta, g.key) === 'direct'; });
    if (!primary) return null;
    var helpers = GROUPS.filter(function (g) { return role(meta, g.key) === 'assisting'; });
    return { name: hit.name, patch: clean({ muscle_kind: 'muscle', primary_muscle: primary.word,
      secondary_muscles: helpers.map(function (g) { return g.word; }) }) };
  }

  var api = { suggestMuscles: suggestMuscles, CUSTOM_COLUMNS: CUSTOM_COLUMNS, missingColumn: missingColumn, GROUPS: GROUPS, CATALOG: CATALOG, KINDS: KINDS, group: group, kind: kind, groupOf: groupOf, labelOf: labelOf,
    fromCatalog: fromCatalog, fromCustom: fromCustom, role: role, clean: clean, describe: describe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.MuscleGroups = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
