/* ──────────────────────────────────────────────────────────────────────────
 * Muscle Motivation — Profile equipment checklist model (roadmap 4.3.9H, phase 6 DRAFT)
 *
 * The pure rules behind "What equipment do you have?". Nothing here reads or writes storage and
 * nothing renders: profile.html asks this module what to show and what to save, and
 * session-equipment.js later reads the saved answer. ACTIVATION IS OFF: the Profile section stays
 * hidden until PROFILE_EQUIPMENT_CHECKLIST is turned on, and `profiles.equipment` does not exist until
 * the owner approves p5_2 (so nothing here may be saved before then).
 *
 * The contract it keeps (plan §1a):
 *   NULL / unset  — the person has never answered. Derive the setup from gym_access, exactly as today.
 *   []            — the person said "I own no equipment". An answer; never the same as unset.
 *   [items…]      — what they own. ['full_gym'] means a full gym.
 * So "not answered" and "owns nothing" are different states, and only an explicit action moves a
 * person from the first to the second. Items come from ProgramVariants.ITEMS: a new equipment item
 * appears in the checklist without another edit here.
 *
 * Pure: no DOM, fetch, DB, env or clock.
 * ────────────────────────────────────────────────────────────────────────── */
(function (root) {
  'use strict';

  function dep() {
    if (root && root.ProgramVariants) return root.ProgramVariants;
    if (typeof require === 'function') { try { return require('./program-variants.js'); } catch (e) { return null; } }
    return null;
  }
  var PV = dep();
  var FULL_GYM = 'full_gym';

  // Plain-language labels and one-line help. Anything in ProgramVariants.ITEMS that is not listed
  // here still appears (under "Other"), so a new item can never be silently missing from the list.
  var LABELS = Object.freeze({
    dumbbells: { label: 'Dumbbells', help: 'Adjustable or a set.' },
    kettlebell: { label: 'Kettlebell', help: '' },
    adjustable_bench: { label: 'Adjustable bench', help: 'Inclines and lies flat.' },
    flat_bench: { label: 'Flat bench', help: 'A bench that stays flat.' },
    resistance_bands: { label: 'Resistance bands', help: 'With handles.' },
    door_anchor: { label: 'Door anchor', help: 'For bands on a closed door.' },
    ankle_strap: { label: 'Ankle strap', help: 'A padded cuff a band clips to.' },
    loop_band: { label: 'Loop band', help: 'A closed band strong enough for pull-up help.' },
    pull_up_bar: { label: 'Pull-up bar', help: 'Doorway or wall mounted.' },
    sliders: { label: 'Sliders', help: 'Or a towel on a smooth floor.' },
    step: { label: 'Step or box', help: 'A stable elevated surface, like the bottom stair.' },
    sturdy_chair: { label: 'Sturdy chair', help: 'One that does not slide.' },
    cardio_machine: { label: 'Cardio machine', help: 'Treadmill, bike or similar.' }
  });
  var GROUPS = Object.freeze([
    { id: 'weights', label: 'Weights and benches', items: ['dumbbells', 'kettlebell', 'adjustable_bench', 'flat_bench'] },
    { id: 'bands', label: 'Bands and attachments', items: ['resistance_bands', 'door_anchor', 'ankle_strap', 'loop_band'] },
    { id: 'stations', label: 'Bars, steps and sliders', items: ['pull_up_bar', 'step', 'sliders', 'sturdy_chair'] },
    { id: 'cardio', label: 'Cardio', items: ['cardio_machine'] }
  ]);

  function knownItems() { return PV && PV.ITEMS ? PV.ITEMS.slice() : []; }
  function isItem(i) { return knownItems().indexOf(i) !== -1; }
  function canon(list) {   // canonical order, known items only, no repeats
    var set = {};
    (list || []).forEach(function (i) { if (isItem(i)) set[i] = true; });
    return knownItems().filter(function (i) { return set[i]; });
  }

  // The checklist as rows: every ProgramVariants item exactly once, grouped; unknown-to-the-groups items go last.
  function groups() {
    var all = knownItems(), placed = {};
    var out = GROUPS.map(function (g) {
      var items = g.items.filter(function (i) { return all.indexOf(i) !== -1; });
      items.forEach(function (i) { placed[i] = true; });
      return { id: g.id, label: g.label, items: items.map(describe) };
    }).filter(function (g) { return g.items.length; });
    var rest = all.filter(function (i) { return !placed[i]; });
    if (rest.length) out.push({ id: 'other', label: 'Other', items: rest.map(describe) });
    return out;
  }
  function describe(item) {
    var l = LABELS[item];
    return { id: item, label: l ? l.label : item.replace(/_/g, ' '), help: l ? l.help : '' };
  }

  /* ── State: { answered, fullGym, items } ──────────────────────────────── */

  function state(answered, fullGym, items, invalid) {
    return Object.freeze({ answered: !!answered, fullGym: !!fullGym, items: Object.freeze(items || []), invalid: !!invalid });
  }

  // From profiles.equipment as stored. NULL/undefined = never answered; a non-array is corrupt and is
  // treated as unanswered (never as "owns nothing"), flagged so the page can say so.
  function fromProfile(profile) {
    var e = profile ? profile.equipment : undefined;
    if (e === undefined || e === null) return state(false, false, []);
    if (!Array.isArray(e)) return state(false, false, [], true);
    if (e.indexOf(FULL_GYM) !== -1) return state(true, true, []);
    return state(true, false, canon(e));
  }

  function toggle(s, item) {
    if (!isItem(item)) return s;
    var items = s.fullGym ? [] : s.items.slice();   // picking an item leaves "full gym"
    var at = items.indexOf(item);
    if (at === -1) items.push(item); else items.splice(at, 1);
    return state(true, false, canon(items));
  }
  function setFullGym(s, on) { return on ? state(true, true, []) : state(true, false, []); }
  // "I don't own any equipment": an explicit, saved answer (an empty list), never the unset state.
  function setNothing() { return state(true, false, []); }
  // Back to "never answered" (writes NULL): the setup is derived from gym_access again.
  function clear() { return state(false, false, []); }

  // What to write to profiles.equipment: null for unanswered, [] for none, the list, or ['full_gym'].
  function toValue(s) {
    if (!s.answered) return null;
    return s.fullGym ? [FULL_GYM] : canon(s.items);
  }
  function sameValue(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  // Save only what changed, and never write for an untouched, unanswered form.
  function isDirty(stored, current) { return !sameValue(toValue(stored), toValue(current)); }

  function summary(s) {
    if (!s.answered) return 'Not set';
    if (s.fullGym) return 'Full gym';
    if (!s.items.length) return 'No equipment';
    var names = s.items.map(function (i) { return describe(i).label; });
    return names.length <= 3 ? names.join(', ') : names.slice(0, 2).join(', ') + ' +' + (names.length - 2) + ' more';
  }

  // The inventory a state stands for, for previews ("with this you can do N exercises"). null = unanswered.
  function inventory(s) {
    if (!PV || !s.answered) return null;
    return PV.normalizeInventory(s.fullGym ? [FULL_GYM] : s.items.slice());
  }

  var api = {
    FULL_GYM: FULL_GYM,
    LABELS: LABELS,
    groups: groups,
    describe: describe,
    fromProfile: fromProfile,
    toggle: toggle,
    setFullGym: setFullGym,
    setNothing: setNothing,
    clear: clear,
    toValue: toValue,
    isDirty: isDirty,
    summary: summary,
    inventory: inventory
  };
  root.EquipmentChecklist = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
