/* ──────────────────────────────────────────────────────────────────────────
 * Body regions: what each part of the Progress body map means.
 *
 * Data and pure lookups only. The artwork stays in body-map.js; nothing here
 * redraws it. The same drawn muscle can belong to a different category in each
 * mode, so every table below points AT data-muscle names and never the reverse.
 *
 *   MUSCLES       the drawn regions, per view
 *   MEASUREMENTS  nine tape measurements, and how to take each one
 *   TRAINING      twelve training groups (keys and names: muscle-groups.js)
 *   EQUIVALENT    where a selection goes when the mode changes
 *
 * Which exercises count for a group is muscle-groups.js. Numbers come from
 * body-measures.js and training-stats.js.
 *
 * Drill-down later: a subdivision is another entry with a `parent` and a
 * shorter muscle list. The avatar does not change.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  /* Every drawn muscle, by view. A test holds this equal to body-map.js. */
  var MUSCLES = {
    front: ['neck', 'front-traps', 'upper-chest', 'chest', 'front-shoulder', 'side-shoulder', 'biceps', 'triceps',
      'forearm-outer', 'forearm-inner', 'serratus-1', 'serratus-2', 'serratus-3', 'obliques', 'abs-1', 'abs-2', 'abs-3',
      'abs-4', 'hip-flexor', 'outer-hip', 'adductors', 'rectus-femoris', 'vastus-lateralis', 'vastus-medialis', 'knee',
      'shin', 'inner-calf', 'foot'],
    back: ['neck', 'upper-traps', 'lower-traps', 'rear-shoulder', 'side-shoulder', 'triceps-long', 'triceps-outer',
      'rotator-cuff', 'lats', 'lower-back', 'obliques', 'upper-glutes', 'glutes', 'outer-hamstring', 'inner-hamstring',
      'outer-calf', 'inner-calf', 'lower-calf', 'heel', 'forearm-outer', 'forearm-inner'],
  };

  /* Category fields
   *   muscles  what lights up, per view. A name, or [name, top, bottom] to
   *            light only the slice between two heights (figure units).
   *   touch    what answers a tap, per view, where that is not what lights up
   *   labels   the callout's words on one view, where they are not `label`
   *   at       where the callout touches the body, per view; absent = no
   *            callout on that view. `side` -1 left, 1 right.
   *   one      the word before "sets" or "entry", where it is not the label
   *   home     the view that shows it best */

  /* `column` is the measurement_logs column; `sides` = a left and right may be
   * recorded too (body-measures.js columnFor).
   * tape: the loop, per view: [centre x, height, half width, tilt]. */
  var MEASUREMENTS = [
    { key: 'shoulders', label: 'Shoulders', one: 'shoulder', column: 'shoulders_in', home: 'front', side: { front: -1, back: -1 },
      muscles: { front: ['front-shoulder', 'side-shoulder'], back: ['rear-shoulder', 'side-shoulder'] },
      at: { front: [-86, 150], back: [-92, 154] }, tape: [0, 160, 104, 0],
      how: 'Arms relaxed at your sides. Go round the widest part of both shoulders, tape level all the way.' },
    { key: 'arm', label: 'Upper arms', one: 'upper arm', column: 'arm_in', sides: true, home: 'front', side: { front: -1, back: -1 },
      muscles: { front: ['biceps', 'triceps'], back: ['triceps-long', 'triceps-outer'] },
      at: { front: [-92, 218], back: [-101, 216] }, tape: [93.5, 212, 20, -8],
      how: 'Go round the thickest part of one upper arm, halfway between shoulder and elbow. Relaxed or flexed, keep it the same each time.' },
    { key: 'waist', label: 'Waist', column: 'waist_in', home: 'front', side: { front: -1, back: -1 },
      muscles: { front: ['abs-1', 'abs-2', 'abs-3', 'abs-4', 'obliques'], back: [['lower-back', 236, 292], 'obliques'] },
      at: { front: [-44, 268], back: [-44, 268] }, tape: [0, 268, 60, 0],
      how: 'Stand tall, breathe out, and go round level with your belly button. Snug, not tight.' },
    { key: 'thigh', label: 'Thighs', one: 'thigh', column: 'thigh_in', sides: true, home: 'front', side: { front: -1, back: -1 },
      muscles: { front: ['adductors', 'rectus-femoris', 'vastus-lateralis', 'vastus-medialis'], back: ['outer-hamstring', 'inner-hamstring'] },
      at: { front: [-42, 430], back: [-42, 430] }, tape: [35.5, 396, 35, 0],
      how: 'Weight even on both feet. Go round the thickest part of one thigh, just below the glute.' },
    { key: 'neck', label: 'Neck', column: 'neck_in', home: 'front', side: { front: 1, back: 1 },
      muscles: { front: ['neck'], back: ['neck'] },
      at: { front: [11, 108], back: [13, 104] }, tape: [0, 109, 25, 0],
      how: 'Look straight ahead. Go round just below the Adam’s apple, tape level.' },
    { key: 'chest', label: 'Chest', column: 'chest_in', home: 'front', side: { front: 1, back: 1 },
      // Behind, the tape crosses back muscles that are not the chest: they answer a
      // tap at that height, but never light up.
      labels: { back: 'Chest circumference' },
      muscles: { front: ['upper-chest', 'chest'], back: [] },
      touch: { back: [['lower-traps', 164, 198], ['rotator-cuff', 164, 198], ['lats', 164, 198]] },
      at: { front: [40, 178], back: [40, 181] }, tape: [0, 181, 75, 0],
      how: 'Go under your arms and round the fullest part of your chest, level across your back. Arms down, breathe out.' },
    { key: 'forearm', label: 'Forearms', one: 'forearm', column: 'forearm_in', sides: true, home: 'front', side: { front: 1, back: 1 },
      muscles: { front: ['forearm-outer', 'forearm-inner'], back: ['forearm-outer', 'forearm-inner'] },
      at: { front: [106, 282], back: [106, 282] }, tape: [104, 268, 20, -8],
      how: 'Arm relaxed, palm up. Go round the thickest part, just below the elbow.' },
    { key: 'hips', label: 'Hips', one: 'hip', column: 'hips_in', home: 'front', side: { front: 1, back: 1 },
      muscles: { front: ['hip-flexor', 'outer-hip'], back: ['upper-glutes', 'glutes'] },
      at: { front: [54, 326], back: [46, 344] }, tape: [0, 350, 68, 0],
      how: 'Feet together. Go round the widest part of your glutes, tape level.' },
    { key: 'calf', label: 'Calves', one: 'calf', column: 'calf_in', sides: true, home: 'front', side: { front: 1, back: 1 },
      muscles: { front: [['shin', 515, 628], ['inner-calf', 515, 628]], back: ['outer-calf', 'inner-calf'] },
      at: { front: [44, 560], back: [44, 548] }, tape: [34, 556, 27, 0],
      how: 'Stand with your weight even on both feet. Go round the thickest part of one calf.' },
  ];

  var TRAINING = [
    { key: 'shoulders', label: 'Shoulders', one: 'shoulder', home: 'front', side: { front: -1, back: -1 },
      muscles: { front: ['front-shoulder', 'side-shoulder'], back: ['rear-shoulder', 'side-shoulder'] },
      at: { front: [-86, 150], back: [-92, 154] } },
    { key: 'biceps', label: 'Biceps', home: 'front', side: { front: -1 },
      muscles: { front: ['biceps'], back: [] }, at: { front: [-90, 212] } },
    { key: 'triceps', label: 'Triceps', home: 'back', side: { back: -1 },
      muscles: { front: ['triceps'], back: ['triceps-long', 'triceps-outer'] }, at: { back: [-101, 216] } },
    { key: 'core', label: 'Core', home: 'front', side: { front: -1 },
      muscles: { front: ['abs-1', 'abs-2', 'abs-3', 'abs-4', 'obliques'], back: ['obliques'] }, at: { front: [-44, 268] } },
    { key: 'glutes', label: 'Glutes', one: 'glute', home: 'back', side: { back: -1 },
      muscles: { front: [], back: ['upper-glutes', 'glutes'] }, at: { back: [-46, 344] } },
    { key: 'quads', label: 'Quadriceps', home: 'front', side: { front: -1 },
      muscles: { front: ['rectus-femoris', 'vastus-lateralis', 'vastus-medialis'], back: [] }, at: { front: [-42, 430] } },
    { key: 'neck', label: 'Neck', home: 'front', side: { front: 1, back: 1 },
      muscles: { front: ['neck'], back: ['neck'] }, at: { front: [11, 108], back: [13, 104] } },
    { key: 'chest', label: 'Chest', home: 'front', side: { front: 1 },
      muscles: { front: ['upper-chest', 'chest'], back: [] }, at: { front: [40, 178] } },
    // The whole back is one group. The traps belong to it; the rear delts do not.
    { key: 'back', label: 'Back', home: 'back', side: { back: 1 },
      muscles: { front: ['front-traps'], back: ['upper-traps', 'lower-traps', 'rotator-cuff', 'lats', 'lower-back'] },
      at: { back: [46, 206] } },
    { key: 'forearms', label: 'Forearms', one: 'forearm', home: 'front', side: { front: 1, back: 1 },
      muscles: { front: ['forearm-outer', 'forearm-inner'], back: ['forearm-outer', 'forearm-inner'] },
      at: { front: [106, 282], back: [106, 282] } },
    { key: 'hamstrings', label: 'Hamstrings', one: 'hamstring', home: 'back', side: { back: 1 },
      muscles: { front: [], back: ['outer-hamstring', 'inner-hamstring'] }, at: { back: [46, 440] } },
    // Gastrocnemius and soleus. The shin is a different muscle, so it stays out.
    { key: 'calves', label: 'Calves', one: 'calf', home: 'back', side: { front: 1, back: -1 },
      muscles: { front: ['inner-calf'], back: ['outer-calf', 'inner-calf', ['lower-calf', 585, 640]] },
      at: { front: [22, 570], back: [-44, 548] } },
  ];

  /* Mode change. Only pairs with one possible answer are listed. Upper arms
   * and Thighs are missing from the second table on purpose: each covers two
   * training groups, and choosing one would be a guess. Back has no tape
   * measurement, and it is not Chest. */
  var EQUIVALENT = {
    training: { shoulders: 'shoulders', neck: 'neck', chest: 'chest', biceps: 'arm', triceps: 'arm', forearms: 'forearm',
      core: 'waist', glutes: 'hips', quads: 'thigh', hamstrings: 'thigh', calves: 'calf' },
    measurements: { shoulders: 'shoulders', neck: 'neck', chest: 'chest', forearm: 'forearms', waist: 'core',
      hips: 'glutes', calf: 'calves' },
  };

  // The order people see in menus and forms: top of the body to the bottom for
  // the tape, and the order of MuscleGroups for training.
  var ORDER = {
    measurements: ['neck', 'shoulders', 'chest', 'arm', 'forearm', 'waist', 'hips', 'thigh', 'calf'],
    training: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'neck', 'core', 'glutes', 'quads', 'hamstrings', 'calves'],
  };

  function list(mode) { return mode === 'training' ? TRAINING : MEASUREMENTS; }
  function ordered(mode) { return ORDER[mode].map(function (k) { return get(mode, k); }); }
  function get(mode, key) {
    return list(mode).filter(function (c) { return c.key === key; })[0] || null;
  }
  function slice(m) { return typeof m === 'string' ? { name: m, clip: null } : { name: m[0], clip: [m[1], m[2]] }; }
  function musclesOf(mode, key, view) {
    var c = get(mode, key);
    return c ? c.muscles[view].map(slice) : [];
  }
  function touchOf(mode, c, view) { return c.touch && c.touch[view] ? c.touch[view].map(slice) : musclesOf(mode, c.key, view); }
  function labelIn(c, view) { return c.labels && c.labels[view] || c.label; }
  function labelled(mode, view) { return list(mode).filter(function (c) { return !!c.at[view]; }); }

  /* The category under a tap. y only matters where a muscle is lit in part. */
  function categoryAt(mode, view, muscle, y) {
    var hit = list(mode).filter(function (c) {
      return touchOf(mode, c, view).some(function (m) {
        return m.name === muscle && (!m.clip || y == null || (y >= m.clip[0] && y <= m.clip[1]));
      });
    });
    return hit.length ? hit[0].key : null;
  }

  // Where a selection lands in the other mode: its one equivalent, else what
  // was last chosen there, else nothing.
  function carry(fromMode, key, lastInOther) {
    return (key && EQUIVALENT[fromMode][key]) || lastInOther || null;
  }

  /* Callout heights: as near their anchors as each one's room (h, or `gap`)
   * allows. Anchors and callouts keep the same order, so connectors never cross. */
  function layout(items, gap, top, bottom) {
    var sorted = items.slice().sort(function (a, b) { return a.y - b.y; });
    function room(it) { return it.h || gap; }
    var blocks = [];
    sorted.forEach(function (it) {
      blocks.push({ items: [it], size: room(it), want: it.y });
      while (blocks.length > 1) {
        var b = blocks[blocks.length - 1], a = blocks[blocks.length - 2], n = a.items.length + b.items.length;
        if (b.want - a.want >= (a.size + b.size) / 2) break;
        blocks.splice(-2, 2, { items: a.items.concat(b.items), size: a.size + b.size, want: (a.want * a.items.length + b.want * b.items.length) / n });
      }
    });
    var out = {}, edge = top - gap / 2;                          // the bottom of the callout above
    blocks.forEach(function (b) {
      var y = b.want - b.size / 2;
      b.items.forEach(function (it) { edge = Math.max(y, edge); out[it.key] = edge + room(it) / 2; y += room(it); edge += room(it); });
    });
    edge = bottom + gap / 2;
    sorted.slice().reverse().forEach(function (it) { out[it.key] = Math.min(out[it.key], edge - room(it) / 2); edge = out[it.key] - room(it) / 2; });
    return out;
  }

  var api = {
    MUSCLES: MUSCLES, MEASUREMENTS: MEASUREMENTS, TRAINING: TRAINING, EQUIVALENT: EQUIVALENT,
    list: list, ordered: ordered, get: get, musclesOf: musclesOf, labelIn: labelIn, labelled: labelled, categoryAt: categoryAt, carry: carry, layout: layout,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.BodyRegions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
