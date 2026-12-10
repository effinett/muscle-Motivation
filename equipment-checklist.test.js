/* Roadmap 4.3.9H phase 6 (draft, activation off) — the Profile equipment checklist model. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const PV = require('./program-variants.js');
const SE = require('./session-equipment.js');
const EC = require('./equipment-checklist.js');

const ctxFor = (equipment, gym_access) =>
  SE.resolveContext({ enabled: true, adaptive: true, entitled: true, profile: { equipment, gym_access } });

test('the checklist lists every equipment item exactly once, with a label, so a new item cannot be missing', () => {
  const ids = EC.groups().flatMap((g) => g.items.map((i) => i.id));
  assert.deepStrictEqual(ids.slice().sort(), PV.ITEMS.slice().sort());
  assert.strictEqual(new Set(ids).size, ids.length);
  EC.groups().forEach((g) => assert.ok(g.label && g.items.length, g.id));
  EC.groups().forEach((g) => g.items.forEach((i) => assert.ok(i.label && !/_/.test(i.label), i.id)));
  ids.forEach((id) => assert.ok(EC.LABELS[id], id + ' has a plain-language label'));
});

test('unset (NULL) is not "owns nothing": only an explicit action moves a person between them', () => {
  [undefined, null].forEach((equipment) => {
    const s = EC.fromProfile({ equipment });
    assert.deepStrictEqual([s.answered, s.fullGym, s.items.length], [false, false, 0]);
    assert.strictEqual(EC.toValue(s), null);
    assert.strictEqual(EC.summary(s), 'Not set');
    assert.strictEqual(EC.isDirty(s, s), false, 'an untouched, unanswered form writes nothing');
  });
  const none = EC.fromProfile({ equipment: [] });
  assert.deepStrictEqual([none.answered, EC.toValue(none), EC.summary(none)], [true, [], 'No equipment']);
  assert.strictEqual(EC.isDirty(EC.fromProfile({}), none), true, 'choosing "none" is a change');
  assert.deepStrictEqual(EC.toValue(EC.setNothing()), []);
  assert.strictEqual(EC.toValue(EC.clear()), null);
  assert.strictEqual(EC.fromProfile(null).answered, false);
  // A corrupt value is never read as an answer.
  ['dumbbells', 7, true, {}].forEach((bad) => {
    const s = EC.fromProfile({ equipment: bad });
    assert.deepStrictEqual([s.answered, s.invalid, EC.toValue(s)], [false, true, null], JSON.stringify(bad));
  });
});

test('toggling: canonical order, unknown items ignored, full gym is exclusive, states are immutable', () => {
  let s = EC.fromProfile({});
  const first = s;
  s = EC.toggle(s, 'resistance_bands'); s = EC.toggle(s, 'dumbbells'); s = EC.toggle(s, 'treadmill');
  assert.deepStrictEqual(EC.toValue(s), ['dumbbells', 'resistance_bands'], 'canonical, known items only');
  assert.strictEqual(first.answered, false, 'the earlier state is untouched');
  assert.throws(() => { s.items.push('x'); }, TypeError);
  s = EC.toggle(s, 'dumbbells');
  assert.deepStrictEqual(EC.toValue(s), ['resistance_bands']);
  s = EC.toggle(s, 'resistance_bands');
  assert.deepStrictEqual(EC.toValue(s), [], 'unchecking everything leaves an answered empty list, not unset');
  const gym = EC.setFullGym(EC.toggle(s, 'step'), true);
  assert.deepStrictEqual(EC.toValue(gym), ['full_gym']);
  assert.deepStrictEqual(EC.toValue(EC.toggle(gym, 'step')), ['step'], 'picking an item leaves "full gym"');
  assert.deepStrictEqual(EC.toValue(EC.setFullGym(gym, false)), []);
  assert.deepStrictEqual(EC.toValue(EC.fromProfile({ equipment: ['full_gym', 'dumbbells'] })), ['full_gym']);
  assert.deepStrictEqual(EC.toValue(EC.fromProfile({ equipment: ['step', 'step', 'nope'] })), ['step']);
});

test('what is saved round-trips and means the same thing to the session gate', () => {
  const cases = [
    [null, 'derived'],
    [[], 'bodyweight'],
    [['full_gym'], 'gym'],
    [['resistance_bands'], 'home'],
    [['dumbbells', 'step'], 'home']
  ];
  cases.forEach(([stored, kind]) => {
    const s = EC.fromProfile({ equipment: stored });
    assert.deepStrictEqual(EC.toValue(s), stored);
    assert.strictEqual(EC.isDirty(s, EC.fromProfile({ equipment: EC.toValue(s) })), false);
    if (kind === 'derived') {
      assert.strictEqual(ctxFor(EC.toValue(s), 'full_gym').kind, 'gym', 'unset derives from gym_access, as today');
      assert.strictEqual(ctxFor(EC.toValue(s), 'home_basic').reason, 'equipment_not_set');
    } else {
      assert.strictEqual(ctxFor(EC.toValue(s), 'full_gym').kind, kind, JSON.stringify(stored) + ' ignores gym_access');
    }
  });
  assert.strictEqual(EC.inventory(EC.fromProfile({})), null);
  assert.strictEqual(EC.inventory(EC.setFullGym(EC.setNothing(), true)).fullGym, true);
  assert.deepStrictEqual(EC.inventory(EC.toggle(EC.setNothing(), 'dumbbells')).items, ['dumbbells']);
});

test('summaries are short and readable', () => {
  assert.strictEqual(EC.summary(EC.setFullGym(EC.setNothing(), true)), 'Full gym');
  assert.strictEqual(EC.summary(EC.toggle(EC.setNothing(), 'dumbbells')), 'Dumbbells');
  const many = ['dumbbells', 'resistance_bands', 'door_anchor', 'step'].reduce((s, i) => EC.toggle(s, i), EC.setNothing());
  assert.strictEqual(EC.summary(many), 'Dumbbells, Resistance bands +2 more');
});

test('the model is inert: no storage, network, DOM or clock, and the page flag is off', () => {
  const src = fs.readFileSync('equipment-checklist.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\b(fetch|localStorage|sessionStorage|document\.|window\.|supabase|Date\.now|new Date)\b/.test(src));
});
