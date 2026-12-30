/* ──────────────────────────────────────────────────────────────────────────
 * Muscle picker: what a custom exercise trains.
 *
 *   var p = MusclePicker.mount(el, { value: row, onChange: fn });
 *   p.value();   // { muscle_kind, primary_muscle, secondary_muscles }
 *
 * One native select for the main muscle, or for the kinds that have none, and
 * optional toggles for the muscles it also works. Choosing nothing is always
 * allowed. Words and rules: muscle-groups.js. Styles: muscle-picker.css.
 * ──────────────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var G = global.MuscleGroups, count = 0;

  function option(value, label, chosen) {
    return '<option value="' + value + '"' + (value === chosen ? ' selected' : '') + '>' + label + '</option>';
  }

  function mount(el, opts) {
    opts = opts || {};
    var v = G.clean(opts.value), id = 'mp' + (++count);
    var chosen = v.muscle_kind === 'muscle' ? v.primary_muscle : v.muscle_kind || '';
    el.classList.add('mp');
    el.innerHTML = '<label class="mp-label" for="' + id + '">Main muscle</label>' +
      '<div class="mp-select"><select id="' + id + '" aria-describedby="' + id + 'n">' + option('', 'Not chosen', chosen) +
      '<optgroup label="Muscle">' + G.GROUPS.map(function (g) { return option(g.word, g.label, chosen); }).join('') + '</optgroup>' +
      '<optgroup label="No single main muscle">' + G.KINDS.map(function (k) { return option(k.key, k.label, chosen); }).join('') + '</optgroup></select></div>' +
      '<p class="mp-note" id="' + id + 'n"></p>' +
      '<fieldset class="mp-also"><legend class="mp-label">Also works <span>(optional)</span></legend><div>' +
      G.GROUPS.map(function (g) { return '<button type="button" class="mp-chip" data-word="' + g.word + '">' + g.label + '</button>'; }).join('') + '</div></fieldset>';
    var select = el.querySelector('select'), note = el.querySelector('.mp-note'), also = el.querySelector('.mp-also');

    function paint() {
      var muscle = v.muscle_kind === 'muscle', k = G.kind(v.muscle_kind);
      note.textContent = muscle ? 'Every working set counts once for ' + G.labelOf(v.primary_muscle).toLowerCase() + '.'
        : k ? k.says : 'Until you choose, its sets are not counted for any muscle.';
      also.hidden = !muscle && v.muscle_kind !== 'full_body';
      Array.prototype.forEach.call(also.querySelectorAll('.mp-chip'), function (b) {
        var w = b.getAttribute('data-word');
        b.hidden = w === v.primary_muscle;
        b.setAttribute('aria-pressed', String(v.secondary_muscles.indexOf(w) >= 0));
      });
    }
    function change(next) { v = G.clean(next); paint(); if (opts.onChange) opts.onChange(v); }

    select.addEventListener('change', function () {
      var w = select.value, kind = G.kind(w) ? w : w ? 'muscle' : null;
      change({ muscle_kind: kind, primary_muscle: kind === 'muscle' ? w : null, secondary_muscles: v.secondary_muscles });
    });
    also.addEventListener('click', function (e) {
      var b = e.target.closest('.mp-chip');
      if (!b) return;
      var w = b.getAttribute('data-word'), list = v.secondary_muscles, has = list.indexOf(w) >= 0;
      change({ muscle_kind: v.muscle_kind, primary_muscle: v.primary_muscle, secondary_muscles: has ? list.filter(function (x) { return x !== w; }) : list.concat(w) });
    });
    paint();
    return { value: function () { return G.clean(v); } };
  }

  global.MusclePicker = { mount: mount };
})(window);
