'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const demo = require('./exercise-demos');
const id = '9c8998ab-9713-43f4-940b-5f8feec39d3c';
const ref = { exerciseId: id, name: 'Dead Bug' };
const valid = { version: 'v1', paidAppApproved: true, motionReviewed: true, licenseRef: 'test-only' };
const tick = () => new Promise(resolve => setImmediate(resolve));

test('only a canonical UUID can address a demo, regardless of name', () => {
  assert.equal(demo.key(ref), id);
  for (const bad of [null, {}, { name: ref.name }, { ...ref, customId: 'x' },
    { exerciseId: '../' }, { exerciseId: [id] }]) assert.equal(demo.key(bad), null);
});

test('requires affirmative motion and paid use review, plus license reference', () => {
  for (const change of [{ motionReviewed: false }, { paidAppApproved: 'true' },
    { licenseRef: '   ' }, { version: '../outside' }, { version: 'https://example.org' }]) {
    assert.equal(demo.asset({ [id]: { ...valid, ...change } }, id), null);
  }
  assert.equal(demo.asset(Object.create({ [id]: valid }), id), null);
  assert.equal(demo.asset({ [id]: { status: 'exact', id: '027612' } }, id), null);
  assert.deepEqual(demo.asset({ [id]: { ...valid, url: 'https://example.org' } }, id),
    { poster: '/exercise-media/' + id + '/v1.webp', movie: '/exercise-media/' + id + '/v1.mp4' });
});

test('close invalidates pending lookup, detached cards cannot receive thumbnails', async t => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const fetch = t.mock.method(global, 'fetch', () => pending);
  const host = { isConnected: true, querySelector: () => null, replaceChildren() {} };
  demo.show(host, { name: ref.name });
  await tick();
  assert.equal(fetch.mock.callCount(), 0);
  demo.show(host, ref);
  demo.thumbnail({ isConnected: false }, ref);
  demo.close(host);
  resolve({ ok: true, json: () => ({ [id]: valid }) });
  await tick();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[0], '/exercise-media/manifest.json');
});

test('closing a sheet releases media and clears stale error handlers', () => {
  const calls = [];
  const video = { onerror() {}, pause() { calls.push('pause'); },
    removeAttribute(key) { calls.push(key); }, load() { calls.push('load'); } };
  demo.close({ querySelector: () => video, replaceChildren() { calls.push('clear'); } });
  assert.deepEqual(calls, ['pause', 'src', 'load', 'clear']);
  assert.equal(video.onerror, null);
});

test('publication manifest has only supported entries and no procurement records', () => {
  const data = require('./exercise-media/manifest.json');
  for (const key of Object.keys(data)) assert.ok(demo.asset(data, key));
});
