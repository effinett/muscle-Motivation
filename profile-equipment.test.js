/* Roadmap 4.3.9H phase 6 (draft, activation off) — the Profile "items you own" checklist, on the real page
 * functions. Flag off (as shipped) the Your Equipment sheet is exactly what it was; flag on it renders from the
 * saved answer and writes profiles.equipment only when changed. Supabase and the DOM are stubbed. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const EC = require('./equipment-checklist.js');

const PAGE = fs.readFileSync(path.join(__dirname, 'profile.html'), 'utf8');

function extractFn(src, name) {
  let start = src.indexOf('function ' + name + '(');
  assert.ok(start > -1, 'profile.html defines ' + name + '()');
  if (src.slice(Math.max(0, start - 6), start) === 'async ') start -= 6;
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1); }
  throw new Error('unbalanced braces in ' + name);
}
const FNS = ['esc', 'eqChecklistOn', 'renderEqChecklist', 'eqOnChange', 'eqOnClick', 'openEquip', 'closeEquip', 'saveEquip'];
const DECL = 'var eqStored = null, eqState = null;';

function harness(opts) {
  const o = opts || {};
  const wrap = { hidden: true, innerHTML: '' };
  const els = { eqChecklistWrap: wrap, 'eq-gym': { value: '' }, equipForm: { style: {} }, equipResult: { style: {} },
    equipSaveBtn: { disabled: false }, equipModal: {} };
  const updates = [];
  const sandbox = {
    console: { error() {} },
    EquipmentChecklist: o.noModule ? undefined : EC,
    document: { getElementById: (id) => els[id] || (els[id] = { style: {}, value: '' }) },
    MMSheet: { open() {}, close() {} },
    showToast() {},
    showEquipMatch: async () => {},
    currentUserId: 'u1',
    currentProfile: Object.assign({ gym_access: 'home_basic' }, o.profile || {}),
    supabaseClient: { from: () => ({ update: (patch) => { updates.push(JSON.parse(JSON.stringify(patch))); return { eq: async () => ({ error: o.fail ? new Error('x') : null }) }; } }) },
  };
  vm.createContext(sandbox);
  vm.runInContext(DECL + '\nvar PROFILE_EQUIPMENT_CHECKLIST = ' + (o.on ? 'true' : 'false') + ';\n' + FNS.map((n) => extractFn(PAGE, n)).join('\n'), sandbox);
  return { s: sandbox, wrap, els, updates,
    change: (attr, v, checked) => sandbox.eqOnChange({ target: { hasAttribute: (a) => a === attr, getAttribute: (a) => (a === attr ? v : null), checked } }),
    none: () => sandbox.eqOnClick({ target: { hasAttribute: (a) => a === 'data-eq-none' } }) };
}

test('flag OFF (as shipped): the sheet is untouched and saving writes gym_access only', async () => {
  assert.match(PAGE, /var PROFILE_EQUIPMENT_CHECKLIST = false;/);
  const h = harness({ profile: { equipment: ['dumbbells'] } });
  h.s.openEquip();
  assert.strictEqual(h.wrap.hidden, true);
  assert.strictEqual(h.wrap.innerHTML, '');
  h.els['eq-gym'].value = 'full_gym';
  await h.s.saveEquip();
  assert.deepStrictEqual(h.updates, [{ gym_access: 'full_gym' }]);
  assert.ok(!('equipment' in h.updates[0]));
});

test('flag ON, never answered: every item is listed, nothing is checked, and saving without a choice writes no equipment', async () => {
  const h = harness({ on: true });
  h.s.openEquip();
  assert.strictEqual(h.wrap.hidden, false);
  assert.match(h.wrap.innerHTML, /Not set yet/);
  EC.groups().forEach((g) => g.items.forEach((i) => assert.ok(h.wrap.innerHTML.includes('data-eq-item="' + i.id + '"'), i.id)));
  assert.ok(!/checked/.test(h.wrap.innerHTML));
  await h.s.saveEquip();
  assert.deepStrictEqual(h.updates, [{ gym_access: 'home_basic' }], 'unanswered and untouched: NULL stays NULL');
});

test('flag ON: ticking items saves the canonical list with gym_access; "none" saves [] (an answer); full gym is exclusive', async () => {
  const h = harness({ on: true });
  h.s.openEquip();
  h.change('data-eq-item', 'resistance_bands', true);
  h.change('data-eq-item', 'dumbbells', true);
  assert.match(h.wrap.innerHTML, /data-eq-item="dumbbells" checked/);
  await h.s.saveEquip();
  assert.deepStrictEqual(h.updates[0], { gym_access: 'home_basic', equipment: ['dumbbells', 'resistance_bands'] });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(h.s.currentProfile.equipment)), ['dumbbells', 'resistance_bands']);

  const none = harness({ on: true });
  none.s.openEquip(); none.none();
  assert.match(none.wrap.innerHTML, /No equipment/);
  await none.s.saveEquip();
  assert.deepStrictEqual(none.updates[0].equipment, [], 'an explicit empty list, not null');

  const gym = harness({ on: true });
  gym.s.openEquip(); gym.change('data-eq-item', 'step', true); gym.change('data-eq-gym', null, true);
  assert.ok(!/data-eq-item="step" checked/.test(gym.wrap.innerHTML));
  await gym.s.saveEquip();
  assert.deepStrictEqual(gym.updates[0].equipment, ['full_gym']);
});

test('flag ON: an unchanged saved answer is not rewritten; a stored empty list reads as "No equipment", not unset', async () => {
  const same = harness({ on: true, profile: { equipment: ['step'] } });
  same.s.openEquip();
  assert.match(same.wrap.innerHTML, /data-eq-item="step" checked/);
  await same.s.saveEquip();
  assert.deepStrictEqual(same.updates, [{ gym_access: 'home_basic' }]);
  const empty = harness({ on: true, profile: { equipment: [] } });
  empty.s.openEquip();
  assert.match(empty.wrap.innerHTML, /Saved: No equipment/);
  await empty.s.saveEquip();
  assert.ok(!('equipment' in empty.updates[0]));
  const clear = harness({ on: true, profile: { equipment: ['step'] } });
  clear.s.openEquip(); clear.change('data-eq-item', 'step', false);
  await clear.s.saveEquip();
  assert.deepStrictEqual(clear.updates[0].equipment, [], 'unchecking everything saves an empty list');
});

test('flag ON but the module failed to load: the sheet falls back to exactly the old behavior', async () => {
  const h = harness({ on: true, noModule: true });
  h.s.openEquip();
  assert.strictEqual(h.wrap.hidden, true);
  await h.s.saveEquip();
  assert.deepStrictEqual(h.updates, [{ gym_access: 'home_basic' }]);
});

test('a failed save leaves the profile unchanged and the equipment write uses a single update', async () => {
  const h = harness({ on: true, fail: true });
  h.s.openEquip(); h.change('data-eq-item', 'step', true);
  await h.s.saveEquip();
  assert.strictEqual(h.updates.length, 1);
  assert.strictEqual(h.s.currentProfile.equipment, undefined);
  assert.strictEqual(h.s.currentProfile.gym_access, 'home_basic');
  assert.match(PAGE, /<script src="program-variants.js"><\/script>\s*<script src="equipment-checklist.js"><\/script>/);
});
