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

const { runMemberAI } = require('./api/_member-ai');
function simulated() {
  const { services } = fixture();
  const calls = [], seen = new Set();
  services.reserveOnce = async ({requestId}) => {
    if (seen.has(requestId)) return 'duplicate';
    if (seen.size >= 2) return 'exhausted';
    seen.add(requestId);
    return 'reserved';
  };
  services.adapters = Object.fromEntries(['coach','photo'].map(feature => [feature, {
    prepare: input => input === 'sample' ? input : null,
    invoke: async (...args) => {
      calls.push([feature, ...args]);
      return { value: feature === 'photo' ? 'chicken' : 'Your next session is Upper A.', private: 'discard' };
    },
    review: raw => typeof raw.value === 'string' ? { text: raw.value } : null
  }]));
  return {services, calls};
}
test('photo and Coach share the limit, with no bearer or provider metadata in proposals', async () => {
  const {services, calls} = simulated();
  const send = (feature, key) => runMemberAI({...request, feature, requestId: request.requestId + key},policy,services,'sample');
  assert.deepEqual(await send('photo',1),{status:200,proposal:{text:'chicken'}});
  assert.deepEqual(await send('coach',2),{status:200,proposal:{text:'Your next session is Upper A.'}});
  assert.deepEqual(await send('photo',3),{status:429});
  assert.deepEqual(calls,[['photo','fixture','sample'],['coach','fixture','sample']]);
});
test('concurrent retries dispatch once with a single-use reservation', async () => {
  const {services,calls} = simulated();
  const results = await Promise.all(Array.from({length:12},()=>runMemberAI(request,policy,services,'sample')));
  assert.equal(results.filter(r=>r.status===409).length,11);
  assert.equal(calls.length,1);
});
test('invalid input, denied access and missing adapters never invoke a provider', async () => {
  const {services,calls} = simulated();
  assert.equal((await runMemberAI(request,policy,services,null)).status,400);
  assert.equal((await runMemberAI({...request,authorization:null},policy,services,'sample')).status,401);
  services.purchasesFor = async () => [];
  assert.equal((await runMemberAI(request,policy,services,'sample')).status,403);
  delete services.adapters;
  assert.equal((await runMemberAI(request,policy,services,'sample')).status,503);
  assert.deepEqual(calls,[]);
});
test('timeout and invalid output retain reservations and expose no raw response', async () => {
  for (const invoke of [async()=>{throw Error('private')},async()=>({private:'discard'})]) {
    const {services} = simulated();
    services.adapters.photo.invoke = invoke;
    assert.deepEqual(await runMemberAI(request,policy,services,'sample'),{status:502});
    assert.deepEqual(await runMemberAI(request,policy,services,'sample'),{status:409});
  }
});
