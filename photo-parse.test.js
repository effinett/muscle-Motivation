'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { photoAdapter, cleanJpeg, SCHEMA, UNITS } = require('./api/_photo-parse');
const { createAnalyzer, requests } = require('./food-photo');
const { fakeJpeg, segment, answer } = require('./coach-evaluation/fixtures');

test('metadata, comments and trailing data are removed and the picture is unchanged', () => {
  const plain = fakeJpeg({});
  const gps = segment(0xe1, 'Exif\0\0GPS 40.7,-74.0');
  const dirty = fakeJpeg({ before: [gps, segment(0xe2, 'ICC'), segment(0xfe, 'taken by Private Person')], after: 'PRIVATE TRAILER' });
  const out = cleanJpeg(dirty);
  assert.deepEqual(out, { ...cleanJpeg(plain), bytes: out.bytes });
  assert.ok(out.bytes.equals(plain));
  assert.doesNotMatch(out.bytes.toString('latin1'), /GPS|Private|PRIVATE|ICC/);
  assert.equal(out.width, 1280);
  assert.equal(out.height, 960);
});
test('metadata hidden between progressive scans is removed', () => {
  const out = cleanJpeg(fakeJpeg({ scans: 3, between: [segment(0xe1, 'Exif GPS'), segment(0xfe, 'note')] }));
  assert.ok(out.bytes.equals(fakeJpeg({ scans: 3 })));
});
test('anything that is not one bounded JPEG is refused before a reservation', () => {
  const adapter = photoAdapter({ call: async () => assert.fail('must not call') });
  const send = image => { try { return adapter.prepare({ image }); } catch { return null; } };
  const b64 = b => Buffer.from(b).toString('base64');
  assert.ok(send(b64(fakeJpeg({}))));
  for (const image of [undefined, null, 5, '', 'data:image/jpeg;base64,AAAA', 'not base64!', b64('<svg onload=x>'.repeat(20)),
    b64(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(200)])),
    b64(fakeJpeg({ width: 1281 })), b64(fakeJpeg({ height: 5000 })), b64(fakeJpeg({ width: 10 })), b64(fakeJpeg({ frame: 0xc3 })),
    b64(fakeJpeg({ frames: 2 })), b64(fakeJpeg({ scans: 0 })), b64(fakeJpeg({}).subarray(0, -3)),
    b64(fakeJpeg({ before: [segment(0xee, 'Private note')] })), b64(Buffer.concat([fakeJpeg({}), Buffer.alloc(1500001)]))]) {
    assert.equal(send(image), null, String(image).slice(0, 30));
  }
  assert.equal(adapter.prepare(null), null);
});
test('truncating a valid photo at any point never crashes or passes', () => {
  const full = fakeJpeg({ before: [segment(0xe1, 'Exif')], scans: 2 });
  for (let n = 0; n < full.length; n++) assert.throws(() => cleanJpeg(full.subarray(0, n)), /Invalid photo/);
});

test('the provider sees the cleaned photo and fixed instructions, and nothing about the member', async () => {
  const seen = [];
  const adapter = photoAdapter({ call: async (...a) => { seen.push(a); return answer({ items: [] }); } });
  const p = adapter.prepare({ image: fakeJpeg({ before: [segment(0xe1, 'Exif PRIVATE')] }).toString('base64'), userId: 'PRIVATE', name: 'PRIVATE' });
  await adapter.invoke('fixture', p, { maxOutputTokens: 5 });
  assert.equal(seen[0][1].content[0].source.data, fakeJpeg({}).toString('base64'));
  assert.doesNotMatch(JSON.stringify(seen), /PRIVATE/);
  assert.deepEqual(adapter.cost(p).images, [{ width: 1280, height: 960 }]);
});
test('model output is reduced to food names and portions, and refused as a whole when malformed', () => {
  const { review } = photoAdapter({});
  const egg = { query: 'egg', quantity: 2, unit: null, unsure: false, mixed: false };
  assert.deepEqual(review(answer({ photo: 'clear', items: [{ ...egg, calories: 999, grams: 500, brand: 'x' }] })), { photo: 'clear', items: [egg] });
  for (const photo of ['no_food', 'unclear']) assert.deepEqual(review(answer({ photo, items: [] })), { photo, items: [] });
  assert.equal(review(answer({ photo: 'clear', items: [{ ...egg, quantity: null }] })).items[0].quantity, null);
  // Doubt has to be stated. A missing or contradictory field is never read as certainty.
  for (const bad of [{ items: [egg] }, { photo: 'fine', items: [egg] }, { photo: 'no_food', items: [egg] }, { photo: 'clear', items: [] },
    { photo: 'clear', items: [{ ...egg, unsure: undefined }] }, { photo: 'clear', items: [{ ...egg, mixed: 'no' }] }]) assert.throws(() => review(answer(bad)));
  for (const items of [null, [{ ...egg, quantity: -1 }], [egg, { ...egg, query: '<b>' }], Array(11).fill(egg), [{ ...egg, unit: 'grams' }]]) {
    assert.throws(() => review(answer({ photo: 'clear', items })));
  }
  assert.throws(() => review({ ...answer({ photo: 'clear', items: [egg] }), stop_reason: 'refusal' }));
});
test('the schema and the shared review accept the same units and forbid nutrients', () => {
  const fields = SCHEMA.properties.items.items;
  assert.deepEqual(Object.keys(fields.properties), ['query', 'quantity', 'unit', 'unsure', 'mixed']);
  assert.equal(fields.additionalProperties, false);
  for (const unit of UNITS) assert.equal(requests({ items: [{ query: 'rice', quantity: 1, unit }] })[0].unit, unit);
});

const jpeg = { arrayBuffer: async () => new Uint8Array(70000).fill(7).buffer };
function client(patch = {}) {
  const sent = [];
  return { sent, analyze: createAnalyzer({ endpoint: '/x', userId: 'a', newId: () => 'id-0000000000000001',
    session: async () => ({ userId: 'a', accessToken: 't' }),
    send: async (...args) => { sent.push(args); return { ok: true, json: async () => ({ proposal: { items: [] }, extra: 1 }) }; }, ...patch }) };
}
test('the browser sends one request with the photo, a request id and the session token', async () => {
  const { sent, analyze } = client();
  assert.deepEqual(await analyze(jpeg, new AbortController().signal), { items: [] });
  const [[url, options]] = sent;
  assert.equal(sent.length, 1);
  assert.equal(url, '/x');
  const body = JSON.parse(options.body);
  assert.deepEqual(Object.keys(body), ['feature', 'requestId', 'image']);
  assert.equal(Buffer.from(body.image, 'base64').length, 70000);
  assert.equal(options.headers.Authorization, 'Bearer t');
});
test('a changed account, a missing session, cancellation and errors never send or never succeed', async () => {
  for (const session of [async () => null, async () => ({ userId: 'b', accessToken: 't' }), async () => ({ userId: 'a' })]) {
    const { sent, analyze } = client({ session });
    await assert.rejects(analyze(jpeg, new AbortController().signal));
    assert.equal(sent.length, 0);
  }
  const { sent, analyze } = client();
  assert.equal(await analyze(jpeg, AbortSignal.abort()), null);
  assert.equal(sent.length, 0);
  let tries = 0;
  const failing = client({ send: async () => { tries++; return { ok: false, status: 502 }; } });
  await assert.rejects(failing.analyze(jpeg, new AbortController().signal), /502/);
  assert.equal(tries, 1);
});
