'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { authorize } = require('./api/_member-ai');
const request = { feature: 'photo', authorization: 'Bearer synthetic', requestId: 'synthetic-request-01' };
const limit = { model: 'fixture', dailyRequests: 3, maxMicros: 10 };
const policy = { monthlyMicros: 30, memberMonthlyMicros: 20, features: { photo: limit, coach: limit } };
const membership = { user_id: 'member', product: 'ai_membership', status: 'active' };
function fixture() {
  const calls = [];
  const services = {
    verifyBearer: async token => token === 'synthetic' ? { id: 'member' } : null,
    purchasesFor: async uid => uid === 'member' ? [membership] : [],
    reserveOnce: async args => { calls.push(args); return 'reserved'; }
  };
  return { calls, services };
}
test('both features bind identity, model and cost to server data', async () => {
  for (const feature of ['photo', 'coach']) {
    const { calls, services } = fixture();
    const result = await authorize({ ...request, feature, userId: 'other', model: 'bogus', maxMicros: 1 }, policy, services);
    assert.equal(result.status, 200);
    assert.deepEqual(calls, [{ userId:'member', feature, requestId:request.requestId, ...limit,
      monthlyMicros:30, memberMonthlyMicros:20 }]);
  }
});
test('invalid identity, missing limits and invalid model cannot reserve', async () => {
  const { services, calls } = fixture();
  for (const change of [{ authorization:'Bearer invalid' },{ authorization:null },{ feature:'other' },{ requestId:'' }]) {
    assert.notEqual((await authorize({ ...request,...change },policy,services)).status,200);
  }
  for (const invalid of [null, {}, { ...policy, monthlyMicros: Infinity }, { ...policy, memberMonthlyMicros: 9 },
    { ...policy, features:{ photo:{ ...limit, model:'' } } }]) {
    assert.equal((await authorize(request,invalid,services)).status,503);
  }
  assert.deepEqual(calls, []);
});
test('standalone, canceled, refunded, absent or foreign purchases do not qualify', async () => {
  const { services, calls } = fixture();
  for (const rows of [[], null, [{ ...membership, product:'muscle_gain' }], [{ ...membership, status:'canceled' }],
    [{ ...membership, status:'refunded' }], [{ ...membership, user_id:'other' }]]) {
    services.purchasesFor = async () => rows;
    assert.notEqual((await authorize(request,policy,services)).status,200);
  }
  assert.deepEqual(calls, []);
  services.purchasesFor = async () => [{ ...membership, status:'past_due' }];
  assert.equal((await authorize(request,policy,services)).status,200);
});
test('reservation errors and duplicate requests fail closed without leaking provider details', async () => {
  const { services } = fixture();
  for (const [value, status] of [['duplicate',409],['exhausted',429],[true,503],[undefined,503]]) {
    services.reserveOnce = async () => value;
    assert.deepEqual(await authorize(request,policy,services),{ status });
  }
  services.reserveOnce = async () => { throw Error('private'); };
  assert.deepEqual(await authorize(request,policy,services),{ status:503 });
});
