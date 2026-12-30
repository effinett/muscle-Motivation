/* ──────────────────────────────────────────────────────────────────────────
 * Muscle match: what a logged exercise trains when only its name can say. Pure.
 *
 * For a custom exercise nobody has classified, and for rows from before
 * exercises had ids. It reads names, writes nothing and changes no identity:
 * records, last weights and progression keep their own rules (exercise-log.js).
 *
 *   sure   the name is a catalog exercise's own name or one of its recorded
 *          aliases, apart from case, punctuation, plural and the short forms in
 *          exercise-core.js. Exactly one exercise may answer.
 *   ask    anything less: a near match, several candidates, or a name that says
 *          another muscle than the match. Never counted, only suggested.
 *   none   nothing in the catalog resembles it.
 *
 * What a person chose always wins and never reaches this file.
 * NOT IN USE: TrainingStats.prepare takes it as `match`, and no page passes it yet.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var node = typeof module !== 'undefined' && module.exports;
  var E = node ? require('./exercise-core.js') : global.ExerciseIntelligence;
  var G = node ? require('./muscle-groups.js') : global.MuscleGroups;

  // The resolver's tiers that are an identity, not a resemblance.
  var SURE = { exact_canonical: 'name', normalized: 'name', exact_alias: 'alias', normalized_alias: 'alias' };

  /* Muscle words inside a name. "Chest dips" is an alias of Dips, whose main muscle
   * is the triceps: the name and the match disagree, so a person decides. "Back" and
   * "lat" are left out: back squat and lat raise are not about those muscles. */
  var SAYS = { chest: 'chest', pec: 'chest', shoulder: 'shoulders', delt: 'shoulders', bicep: 'biceps', tricep: 'triceps',
    forearm: 'forearms', wrist: 'forearms', neck: 'neck', ab: 'core', core: 'core', oblique: 'core', glute: 'glutes',
    quad: 'quads', hamstring: 'hamstrings', calf: 'calves', calve: 'calves' };

  function contradicts(name, row) {
    var said = E.buildExerciseLookupKey(name).split(' ').map(function (t) { return SAYS[t]; }).filter(Boolean);
    if (!said.length) return false;
    var works = [row.primary_muscle].concat(row.secondary_muscles || []).map(G.groupOf);
    return said.indexOf(works[0]) < 0 && !(works[0] == null && said.some(function (g) { return works.indexOf(g) >= 0; }));
  }

  function create(catalog) {
    var index = E.createExerciseIndex(catalog), seen = {};
    function read(typed) {
      // The shared plural rule leaves three-letter words alone, so "pull ups" is read as "pull up" here.
      var name = E.normalizeExerciseName(typed).replace(/\bups\b/g, 'up');
      var r = index.resolve(name), row = r.canonicalExerciseId != null ? index.getById(r.canonicalExerciseId) : null, via = SURE[r.matchType];
      if (row && via && r.confidence === 'high') {
        // An identical name is the exercise itself, whatever words are in it.
        if (r.matchType === 'exact_canonical' || !contradicts(name, row)) return { status: 'sure', via: via, row: row, options: [row] };
        return { status: 'ask', via: null, row: null, options: [row] };
      }
      var options = row ? [row] : r.candidates.map(function (c) { return index.getById(c.id); }).filter(Boolean);
      return { status: options.length ? 'ask' : 'none', via: null, row: null, options: options };
    }
    function match(name) { var k = E.normalizeExerciseName(name); return seen[k] || (seen[k] = read(name)); }
    match.meta = meta;
    return match;
  }

  /* The facts for counting. Muscles come from the catalog row. What the logged
   * numbers mean does not follow from a name, so only plain weight × reps lifts
   * keep volume and a strength trend; holds, assisted and bodyweight count as sets. */
  function meta(name, row) {
    var m = G.fromCatalog(row), plain = m.tracking === 'weight_reps' && !m.assisted;
    return { name: name, primary: m.primary, secondary: m.secondary, pattern: m.pattern, tracking: null, assisted: false, custom: plain };
  }

  var api = { create: create, meta: meta };
  if (node) module.exports = api;
  else global.ExerciseMuscleMatch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
