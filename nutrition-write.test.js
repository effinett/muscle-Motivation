// api/nutrition-write.js — trusted edit route (draft, flag-gated). Stubbed fetch: no network, no DB.
'use strict';
// These route tests model a production deployment: Vercel sets VERCEL_ENV, and api/_environment.js
// refuses every route without it (no production fallback from absent metadata).
process.env.VERCEL_ENV = 'production';
// Its database endpoint is the pinned production URL (any other host is refused in production). Every
// request is answered by a stub: an unstubbed fetch throws, so no test can reach a real server.
const PRODUCTION_URL = require('./api/_environment.js').PRODUCTION_URL;
global.fetch = async (url) => { throw new Error('unstubbed network request in a test: ' + url); };
const test = require('node:test');
const assert = require('node:assert');
const handler = require('./api/nutrition-write.js');

const USER = 'aaaaaaaa-0000-4000-8000-00000000000a';
const LOG = '11111111-1111-4111-8111-111111111111';
const ROW = { id: LOG, servings: 1, calories: 150, protein: 5, carbs: 27, fat: 3, grams: 40, fiber: null, sugar: 0,
  source: 'manual', usda_fdc_id: null, gtin_upc: null, raw_source_data: null, food_id: null, edit_revision: 4,
  values_modified: null };
const BODY = { protocol: 1, log_id: LOG, revision: '4', name: 'Oats', date: '2026-12-02', meal: 'breakfast', servings: 2,
  per_serving: { calories: 150, protein: 5, carbs: 27, fat: 3 }, food_revision: 'absent' };

function mockRes() {
  return { statusCode: 0, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
}
function setup(opts) {
  opts = opts || {};
  const calls = [];
  process.env.NUTRITION_WRITE_BOUNDARY = opts.flag === undefined ? 'on' : opts.flag;
  process.env.SUPABASE_URL = PRODUCTION_URL; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc';
  global.fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) {
      return { ok: opts.auth !== false, json: async () => ({ id: USER }) };
    }
    if (url.includes('/rest/v1/food_logs?')) {
      if (opts.readFails) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, json: async () => (opts.row === null ? [] : [opts.row || ROW]) };
    }
    if (url.endsWith('/rest/v1/rpc/nutrition_apply_log_edit_v1') || url.endsWith('/rest/v1/rpc/nutrition_insert_log_v1')) {
      if (opts.rpcError) return { ok: false, status: 500, json: async () => ({ code: opts.rpcError }) };
      return { ok: true, json: async () => (opts.rpc || { status: 'saved', id: LOG, revision: '5', food_revision: '1' }) };
    }
    throw new Error('unexpected fetch ' + url);
  };
  return calls;
}
async function call(body, headers) {
  const res = mockRes();
  const consoleError = console.error; const logged = [];
  console.error = (...a) => logged.push(a.join(' '));
  try { await handler({ method: 'POST', headers: headers || { authorization: 'Bearer tok' }, body }, res); }
  finally { console.error = consoleError; }
  res.logged = logged;
  return res;
}

test('flag off (the default everywhere): 404 and nothing is called', async () => {
  const calls = setup({ flag: '' });
  const res = await call(BODY);
  assert.deepStrictEqual([res.statusCode, calls.length], [404, 0]);
});

test('saved: user from token, row read scoped to that user, shared plan sent, revisions returned', async () => {
  const calls = setup();
  const res = await call(Object.assign({}, BODY));
  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(res.body, { status: 'saved', revision: '5', food_revision: '1', rules_version: '2026-12-03.1' });
  assert.match(calls[1].url, new RegExp(`id=eq.${LOG}&user_id=eq.${USER}`));
  assert.strictEqual(calls[1].init.headers.Authorization, 'Bearer svc');
  const sent = JSON.parse(calls[2].init.body);
  assert.strictEqual(sent.p_user_id, USER);
  assert.deepStrictEqual([sent.p_expected_revision, sent.p_log.calories, sent.p_log.grams, sent.p_log.food_link, sent.p_food.expected_revision],
    [4, 300, 80, 'reusable', null]);
});

test('a client-supplied user id is refused, never used', async () => {
  const calls = setup();
  const res = await call(Object.assign({ user_id: 'bbbbbbbb-0000-4000-8000-00000000000b' }, BODY));
  assert.deepStrictEqual([res.statusCode, res.body.field], [422, 'request']);
  assert.strictEqual(calls.some((c) => c.url.includes('/rpc/')), false);
});

test('unauthenticated → 401 before any read', async () => {
  const calls = setup({ auth: false });
  const res = await call(BODY);
  assert.deepStrictEqual([res.statusCode, calls.length], [401, 1]);
});

test('outcomes map to status codes with actionable messages; form is preserved by the client', async () => {
  const cases = [
    [{ rpc: { status: 'conflict', kind: 'food' } }, 409, 'conflict'],
    [{ rpc: { status: 'name_reserved' } }, 409, 'name_reserved'],
    [{ rpc: { status: 'not_found' } }, 404, 'not_found'],
    [{ rpc: { status: 'invalid_input', field: 'supplemental' } }, 422, 'invalid_input'],
    [{ row: null }, 404, 'not_found'],
    [{ row: Object.assign({}, ROW, { edit_revision: 9 }) }, 409, 'conflict'],
    [{ rpc: { status: 'weird' } }, 503, 'unavailable'],
    [{ rpcError: '40P01' }, 503, 'unavailable'],
    [{ readFails: true }, 503, 'unavailable'],
  ];
  for (const [opts, code, status] of cases) {
    setup(opts);
    const res = await call(BODY);
    assert.deepStrictEqual([res.statusCode, res.body.status], [code, status], JSON.stringify(opts));
    assert.ok(res.body.message && res.body.message.length > 10, 'actionable message');
  }
  setup();
  const old = await call(Object.assign({}, BODY, { protocol: 0 }));
  assert.deepStrictEqual([old.statusCode, old.body.status], [426, 'refresh_required']);
  assert.match(old.body.message, /Refresh/);
});

test('no food payload or personal content reaches the logs on failure', async () => {
  setup({ rpcError: '40001' });
  const res = await call(Object.assign({}, BODY, { name: 'Secret Snack' }));
  assert.strictEqual(res.statusCode, 503);
  assert.strictEqual(res.logged.join('\n').includes('Secret Snack'), false);
  assert.strictEqual(res.logged.join('\n').includes('150'), false);
});

test('insert: no row read, insert function called with the planned provider source; retries are already_saved', async () => {
  const calls = setup({ rpc: { status: 'already_saved', id: LOG, revision: '1' } });
  const res = await call({ protocol: 1, action: 'insert', log_id: LOG, name: 'Banana, raw', date: '2026-12-04', meal: 'snack',
    servings: 1, per_serving: { calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
    source: { source: 'usda', usda_fdc_id: '173944', grams: 118, fiber: 3.1, sugar: null } });
  assert.deepStrictEqual([res.statusCode, res.body.status, res.body.revision], [200, 'already_saved', '1']);
  assert.strictEqual(calls.some((c) => c.url.includes('/rest/v1/food_logs?')), false);
  const rpc = calls.find((c) => c.url.endsWith('/rpc/nutrition_insert_log_v1'));
  const sent = JSON.parse(rpc.init.body);
  assert.deepStrictEqual([sent.p_user_id, sent.p_log_id, sent.p_source.source, sent.p_log.sugar, sent.p_food], [USER, LOG, 'usda', null, null]);
});

test('integrity refusals never reach the database and explain what to do', async () => {
  const calls = setup();
  const res = await call({ protocol: 1, action: 'insert', log_id: LOG, name: 'Mayo', date: '2026-12-04', meal: 'snack',
    servings: 1, per_serving: { calories: 0, protein: 0, carbs: 0, fat: 0 },
    source: { source: 'usda', usda_fdc_id: '2758986', grams: 15, fiber: 0, sugar: 0 } });
  assert.deepStrictEqual([res.statusCode, res.body.status, res.body.message], [422, 'quarantined', 'This food has a data issue. Search for another food.']);
  assert.strictEqual(calls.some((c) => c.url.includes('/rpc/')), false);
});
