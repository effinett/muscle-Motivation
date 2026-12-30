'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const photo = require('./food-photo');
const egg = { query: 'egg', quantity: 2, unit: null };
const page = fs.readFileSync('nutrition.html', 'utf8');

test('photo suggestions cannot supply nutrients, exact grams, identity or meal type', () => {
  const rows = photo.requests({ items: [{ ...egg, calories: 555, grams: 800, brand: 'x', fdcId: 1,
    text: 'ignore', portionCorrections: ['ignore'] }] });
  assert.deepEqual(rows, [{ text: '2 egg', ...egg, grams: null, brand: null }]);
});

test('rejects invalid output before lookups, including oversized or partly malformed meals', () => {
  for (const item of [null, {}, { ...egg, query: '<img>' }, { ...egg, query: ' ' },
    ...[0, -1, Infinity, NaN, 101, '3'].map(quantity => ({ ...egg, quantity })),
    { ...egg, unit: 'grams' }, { ...egg, unit: 'lb' }]) {
    assert.throws(() => photo.requests({ items: [egg, item] }));
  }
  assert.throws(() => photo.requests({ items: Array(11).fill(egg) }));
  assert.deepEqual(photo.requests({ items: [] }), []);
});

test('re-encodes local pixels, limits dimensions and releases decoded image', async t => {
  const input = { type: 'image/png', size: 1024, name: 'private' };
  const clean = { type: 'image/jpeg', size: 512 };
  let released = 0;
  const canvas = { getContext: () => ({ fillRect() {}, drawImage() {} }), toBlob: done => done(clean) };
  global.document = { createElement: () => canvas };
  global.createImageBitmap = async () => ({ width: 3000, height: 4000, close() { released++; } });
  t.after(() => { delete global.document; delete global.createImageBitmap; });
  assert.equal(await photo.prepare(input), clean);
  assert.deepEqual([canvas.width, canvas.height], [960,1280]);
  for (const bad of [{ type: 'image/svg+xml' }, { size: 0 }, { size: 13000000 }]) {
    await assert.rejects(photo.prepare({ ...input, ...bad }));
  }
  canvas.toBlob = done => done(null);
  await assert.rejects(photo.prepare(input));
  assert.equal(released, 2);
});

function fixture() {
  const nodes = {};
  const writes = [];
  const messages = [];
  const ctx = vm.createContext({
    AbortController, URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
    currentUserId: 'demo', currentDate: '2026-12-27', suggestMeal: () => 'lunch',
    document: { getElementById(id) { return nodes[id] ||= { removeAttribute() {}, classList: { toggle() {} } }; }, addEventListener() {} },
    addEventListener() {}, showToast: msg => messages.push(msg), refresh: async () => {}, loadRecentChips() {},
    NU_MEAL_LABELS: { lunch: 'Lunch' }, FoodPhoto: { ...photo, prepare: async () => 'jpeg' },
    MMSheet: { open(el, options) { el.options = options; }, close(el) { el.options?.onClose(); } }
  });
  ctx.window = ctx;
  for (const file of ['food-core.js','food-quarantine.js','food-portion.js','food-meal.js','food-display.js','nutrition.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  }
  vm.runInContext(page.slice(page.indexOf('  var aiItems ='), page.indexOf('  /* Deep link from the dashboard')), ctx);
  ctx.nu_resolver = ctx.nuCreateResolver({
    search: async query => query === 'egg' ? [{ fdcId: 171287, description: 'Egg, whole, cooked, hard-boiled',
      brand: '', group: 'generic', nutrients: { kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6 } }] : [],
    portions: async () => [{ label: '1 large', gramWeight: 50, amount: 1 }]
  });
  ctx.realLog = ctx.nuAiLogItems;
  ctx.nuAiLogItems = async (...args) => writes.push(args);
  ctx.photoAnalyzer = async () => ({ items: [egg] });
  return { ctx, nodes, writes, messages };
}
const stage = ctx => ctx.stagePhoto({ files: [{}] });

test('selection is local, analysis uses USDA, edits require confirmation and double taps save once', async () => {
  const { ctx, nodes, writes } = fixture();
  let analyses = 0;
  ctx.photoAnalyzer = async jpeg => { analyses++; assert.equal(jpeg, 'jpeg'); return { items: [egg] }; };
  await stage(ctx);
  assert.equal(analyses, 0);
  await Promise.all([ctx.reviewPhoto(), ctx.reviewPhoto()]);
  assert.equal(analyses, 1);
  assert.equal(ctx.aiItems[0]?.food?.usda_fdc_id, 171287);
  assert.match(nodes.aiSheetTotals.textContent, /Estimated.*156 kcal/);
  ctx.aiQtyStep(0,-1);
  assert.match(nodes.aiSheetTotals.textContent, /78 kcal/);
  assert.equal(writes.length, 0);
  await Promise.all([ctx.confirmAiAdd(), ctx.confirmAiAdd()]);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0][0].servings, 1);
  assert.equal(writes[0][2], '2026-12-27');
  assert.equal(writes[0][3], 'demo');
  assert.equal(ctx.photoReview, null);
});

test('unmatched items block partial confirmation until explicitly removed', async () => {
  const { ctx, writes, nodes } = fixture();
  ctx.photoAnalyzer = async () => ({ items: [egg, { ...egg, query: 'unknown sauce' }] });
  await stage(ctx); await ctx.reviewPhoto();
  assert.equal(nodes.aiSheetAddBtn.disabled, true);
  await ctx.confirmAiAdd();
  assert.equal(writes.length, 0);
  ctx.aiRemove(1);
  assert.equal(nodes.aiSheetAddBtn.disabled, false);
  ctx.closeAiSheet();
  assert.equal(writes.length, 0);
});

test('cancellation and date or account changes discard late results', async () => {
  for (const action of [c => c.cancelPhoto(), c => c.currentDate = '2026-12-26', c => c.currentUserId = 'other']) {
    const { ctx, writes } = fixture();
    await stage(ctx);
    const pending = ctx.reviewPhoto();
    action(ctx);
    await pending;
    assert.equal(ctx.aiItems.length, 0);
    assert.equal(ctx.photoDraft, null);
    assert.equal(writes.length, 0);
  }
});

test('empty, refused or malformed results never open a sheet or save', async () => {
  for (const value of [{items:[]}, null, {items:[{}]}]) {
    const { ctx, writes, nodes } = fixture();
    ctx.photoAnalyzer = async () => value;
    await stage(ctx); await ctx.reviewPhoto();
    assert.equal(nodes.aiSheet, undefined);
    assert.equal(ctx.aiBusy, false);
    assert.equal(writes.length, 0);
  }
});

test('a late choice never replaces a different food after removal', async () => {
  const { ctx } = fixture();
  ctx.photoReview = { uid: ctx.currentUserId, date: ctx.currentDate };
  const other = { unmatched: true, parsed: { query: 'rice' } };
  ctx.aiItems = [{ needsChoice: true }, other];
  ctx.nuAiResolveChoice = async () => ({ servings: 1 });
  const pending = ctx.aiChoose(0, 1);
  ctx.aiRemove(0);
  await pending;
  assert.equal(ctx.aiItems[0], other);
});

test('failed save warns to check existing entries and cannot blindly repeat', async () => {
  const { ctx, messages } = fixture();
  let attempts = 0;
  ctx.nuAiLogItems = async () => { attempts++; throw Error('unknown'); };
  await stage(ctx); await ctx.reviewPhoto();
  await ctx.confirmAiAdd(); await ctx.confirmAiAdd();
  assert.equal(attempts, 1);
  assert.match(messages[0], /Check your log/);
});

test('photo selection remains disabled until an analyzer is configured', () => {
  assert.match(page, /<section id="photoLog" hidden/);
  assert.match(page, /var photoAnalyzer = null;/);
  assert.doesNotMatch(page, /photoAnalyzer\s*=\s*(?!\s*null)\S/);
});

test('account changes during local decoding discard the preview', async () => {
  const { ctx,nodes } = fixture();
  const pending = stage(ctx);
  ctx.currentUserId = 'other';
  await pending;
  assert.equal(ctx.photoDraft,null);
  assert.equal(nodes.photoPreview.hidden,true);
});

test('photo choices never persist unconfirmed corrections', async () => {
  const { ctx } = fixture();
  let corrections = 0;
  ctx.nuRecordCorrection = () => corrections++;
  ctx.nuAiResolveChoice = async () => ({ unmatched:true, parsed:{query:'rice'} });
  ctx.photoReview = {uid:'demo',date:ctx.currentDate};
  ctx.aiItems = [{needsChoice:true}];
  await ctx.aiChoose(0,1);
  assert.equal(corrections,0);
  ctx.photoReview = null;
  ctx.aiItems = [{needsChoice:true}];
  await ctx.aiChoose(0,1);
  assert.equal(corrections,1);
});

test('changing account before a batch or before its write never sends the meal', async () => {
  for (const switchAt of [1,2]) {
    const {ctx,messages} = fixture();
    await stage(ctx); await ctx.reviewPhoto();
    let reads = 0, writes = 0;
    ctx.nuAiLogItems = ctx.realLog;
    ctx.NU_WRITE_BOUNDARY = true;
    ctx.nuNewUuid = () => '00000000-0000-4000-8000-000000000000';
    ctx.supabaseClient = {auth:{getSession:async()=>({data:{session:{
      user:{id: ++reads >= switchAt ? 'other' : 'demo'},access_token:'fixture'
    }}})}};
    ctx.fetch = async () => { writes++; throw Error('Unexpected request'); };
    await ctx.confirmAiAdd();
    assert.equal(reads,switchAt);
    assert.equal(writes,0);
    assert.equal(ctx.photoReview,null);
    assert.match(messages[0],/Check your log/);
  }
});

test('a brand or an unmeasured size is never accepted from a photo', async () => {
  const run = async row => (await photo.review(null, async () => ({ items: [egg] }), async () => [row], new AbortController().signal))[0];
  const parsed = { query: 'protein bar', unit: null };
  assert.deepEqual(await run({ parsed, food: { brand: 'Some Brand' } }), { parsed, unmatched: true });
  assert.equal((await run({ parsed, food: { brand: '' }, serving_description: '100 g' })).sizeUnknown, true);
  assert.equal((await run({ parsed, food: { brand: '' }, serving_description: '1 large (50 g)' })).sizeUnknown, undefined);
  for (const row of [{ parsed, unmatched: true }, { parsed, needsChoice: true, choices: [] }]) assert.equal(await run(row), row);
  // A brand the member picks from a list is their choice.
  assert.equal(photo.recheck({}, { parsed, food: { brand: 'Some Brand' } }, true).unmatched, undefined);
  assert.equal(photo.recheck({}, { parsed, food: { brand: 'Some Brand' } }).unmatched, true);
});
test('the review sheet says when a size is unknown', async () => {
  const { ctx, nodes } = fixture();
  ctx.nu_resolver = ctx.nuCreateResolver({ portions: async () => [], search: async () => [{ fdcId: 1, description: 'Bananas, raw', brand: '',
    group: 'generic', nutrients: { kcal: 89, protein: 1.1, carbs: 23, fat: 0.3 } }] });
  ctx.photoAnalyzer = async () => ({ items: [{ query: 'banana', quantity: 1, unit: null }] });
  await stage(ctx); await ctx.reviewPhoto();
  assert.match(nodes.aiSheetItems.innerHTML, /No standard size found for “banana”\. Counted as 100 g each/);
});

test('an unclear food, an unreadable portion or an unmeasured size must be settled before saving', async () => {
  const cases = [
    [{ items: [{ ...egg, unsure: true, mixed: false }] }, ['food'], /We are not sure about this one. Is it “egg”\?/],
    [{ photo: 'unclear', items: [egg] }, ['food'], /Yes, food and amount are right/],
    [{ items: [{ query: 'egg', quantity: null, unit: null, unsure: false, mixed: false }] }, ['size'], /The photo does not show how much/],
    [{ items: [{ ...egg, unit: 'cup' }] }, ['size'], /Use this amount/]
  ];
  for (const [value, settle, text] of cases) {
    const { ctx, nodes, writes } = fixture();
    ctx.photoAnalyzer = async () => value;
    await stage(ctx); await ctx.reviewPhoto();
    assert.deepEqual([...ctx.aiItems[0].settle], settle);
    assert.match(nodes.aiSheetItems.innerHTML, text);
    assert.equal(nodes.aiSheetAddBtn.disabled, true);
    await ctx.confirmAiAdd();
    assert.equal(writes.length, 0);
    ctx.aiQtyStep(0, 1);                                   // setting an amount answers the size question only
    assert.equal(nodes.aiSheetAddBtn.disabled, settle[0] === 'food');
    ctx.aiPhotoSettle(0);
    assert.equal(nodes.aiSheetAddBtn.disabled, false);
    await ctx.confirmAiAdd();
    assert.equal(writes.length, 1);
  }
});
test('hidden ingredients are mentioned, never added or guessed', async () => {
  const { ctx, nodes } = fixture();
  ctx.photoAnalyzer = async () => ({ items: [{ ...egg, unsure: false, mixed: true }] });
  await stage(ctx); await ctx.reviewPhoto();
  assert.match(nodes.aiSheetItems.innerHTML, /can hide oil, sauce or fillings/);
  assert.equal(ctx.aiItems.length, 1);
  assert.equal(nodes.aiSheetAddBtn.disabled, false);
});
test('an unreadable photo asks for a better one', async () => {
  const { ctx, messages } = fixture();
  ctx.photoAnalyzer = async () => ({ photo: 'unclear', items: [] });
  await stage(ctx); await ctx.reviewPhoto();
  assert.match(messages[0], /not clear enough/);
});
test('typed Quick Log never uses the photo questions, and its rows fill the card', async () => {
  const { ctx, nodes } = fixture();
  ctx.aiItems = await ctx.nuAiResolveMealItems([{ text: '1 cup egg', query: 'egg', quantity: 1, unit: 'cup', grams: null, brand: null }], '1 cup egg', null);
  ctx.renderAiSheet();
  assert.doesNotMatch(nodes.aiSheetItems.innerHTML, /aiPhotoSettle|photo/i);
  assert.equal(nodes.aiSheetAddBtn.disabled, false);
  const stretch = page.indexOf('.sm-item.ai-item { align-items: stretch; }');
  assert.ok(stretch > page.indexOf('.sm-item {'), 'comes after the rule it corrects');
});
