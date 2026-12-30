'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { authorize } = require('./api/_member-ai');
const request = { feature: 'photo', authorization: 'Bearer synthetic', requestId: 'synthetic-request-01' };
const reserved = { model: 'fixture', dailyRequests: 3, maxMicros: 10 };
const limit = { ...reserved, enabled: true, maxOutputTokens: 100, timeoutMs: 1000,
  rates: { input: 1, output: 10, checkedAt: '2026-12-29' } };
const policy = { enabled: true, monthlyMicros: 30, memberMonthlyMicros: 20, quickLogMicros: 2, features: { photo: limit, coach: limit } };
const membership = { user_id: 'member', product: 'ai_membership', status: 'active' };
function fixture() {
  const calls = [];
  const services = {
    verifyBearer: async token => token === 'synthetic' ? { id: 'member' } : null,
    purchasesFor: async uid => uid === 'member' ? [membership] : [],
    invited: async uid => uid === 'member',
    reserveOnce: async args => { calls.push(args); return 'reserved'; }
  };
  return { calls, services };
}
test('both features bind identity, model and cost to server data', async () => {
  for (const feature of ['photo', 'coach']) {
    const { calls, services } = fixture();
    const result = await authorize({ ...request, feature, userId: 'other', model: 'bogus', maxMicros: 1 }, policy, services);
    assert.equal(result.status, 200);
    assert.deepEqual(calls, [{ userId:'member', feature, requestId:request.requestId, ...reserved,
      monthlyMicros:30, memberMonthlyMicros:20, quickLogMicros:2 }]);
  }
});
test('invalid identity, missing limits and invalid model cannot reserve', async () => {
  const { services, calls } = fixture();
  for (const change of [{ authorization:'Bearer invalid' },{ authorization:null },{ feature:'other' },{ requestId:'' }]) {
    assert.notEqual((await authorize({ ...request,...change },policy,services)).status,200);
  }
  const off = patch => ({ ...policy, features:{ photo:{ ...limit, ...patch } } });
  for (const invalid of [null, {}, { ...policy, enabled:false }, { ...policy, enabled:'true' }, off({ enabled:false }),
    off({ enabled:undefined }), off({ rates:null }), off({ rates:{ ...limit.rates, checkedAt:'' } }),
    off({ rates:{ ...limit.rates, output:0 } }), off({ maxOutputTokens:null }), off({ timeoutMs:0 }), off({ timeoutMs:60001 }), { ...policy, monthlyMicros: Infinity }, { ...policy, memberMonthlyMicros: 9 }, { ...policy, quickLogMicros: null },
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
test('a member who is not invited, or cannot be checked, never reserves or loads records', async () => {
  for (const [invited, status] of [[async () => false, 403], [async () => 'yes', 403], [async () => { throw Error('down'); }, 503], [undefined, 503]]) {
    const { services, calls } = fixture();
    services.invited = invited;
    assert.deepEqual(await authorize(request,policy,services),{ status });
    assert.deepEqual(calls,[]);
  }
});
test('reservation errors and duplicate requests fail closed without leaking provider details', async () => {
  const { services } = fixture();
  for (const [value, status] of [['duplicate',409],['not_invited',403],['exhausted',429],[true,503],[undefined,503]]) {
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
    cost: text => ({ text }),
    usage: raw => raw.usage ?? null,
    invoke: async (model, payload, options) => {
      assert.equal(options.maxOutputTokens, limit.maxOutputTokens);
      assert.ok(options.signal instanceof AbortSignal);
      calls.push([feature, model, payload]);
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

test('a hung provider is aborted, answers 502 and keeps its reservation', async () => {
  const {services} = simulated();
  const quick = { ...policy, features:{ photo:{ ...limit, timeoutMs:20 } } };
  let aborted = false;
  services.adapters.photo.invoke = (m,p,{signal}) => new Promise(() => signal.addEventListener('abort',()=>{aborted=true;}));
  const settled = [];
  services.settle = async s => { settled.push(s); return 'settled'; };
  assert.deepEqual(await runMemberAI(request,quick,services,'sample'),{status:502});
  assert.equal(aborted,true);
  assert.deepEqual(settled,[]);
  assert.deepEqual(await runMemberAI(request,quick,services,'sample'),{status:409});
});
test('a call that could cost more than its approved maximum is never reserved or sent', async () => {
  const {services,calls} = simulated();
  let reservations = 0;
  services.reserveOnce = async () => { reservations++; return 'reserved'; };
  for (const cost of [()=>({text:'x'.repeat(9000)}), ()=>({images:[{width:0,height:10}]}), ()=>({text:null}), ()=>{throw Error('x');}]) {
    services.adapters.photo.cost = cost;
    assert.deepEqual(await runMemberAI(request,policy,services,'sample'),{status:503});
  }
  assert.equal(reservations,0);
  assert.deepEqual(calls,[]);
});
test('reported usage is settled even when the answer is rejected; unreported usage is not', async () => {
  for (const [raw,status,expected] of [
    [{value:'x',usage:{inputTokens:2000,outputTokens:50}},200,3],
    [{usage:{inputTokens:2000,outputTokens:50}},502,3],
    [{value:'x'},200,null], [{value:'x',usage:{inputTokens:-1,outputTokens:5}},200,null]]) {
    const {services} = simulated();
    const settled = [];
    services.settle = async s => { settled.push(s); return 'settled'; };
    services.adapters.photo.invoke = async () => raw;
    assert.equal((await runMemberAI(request,policy,services,'sample')).status,status);
    assert.deepEqual(settled, expected === null ? [] : [{userId:'member',requestId:request.requestId,
      inputTokens:2000,outputTokens:50,chargedMicros:expected}]);
  }
});
test('a failed settlement never changes the answer, and alerts carry no member data', async () => {
  for (const [settle,alerts] of [[async()=>{throw Error('private');},[]],
    [async()=>'overrun',['member-ai settlement: overrun']],[async()=>'unavailable',['member-ai settlement: unavailable']]]) {
    const {services} = simulated();
    const seen = [];
    services.settle = settle; services.alert = m => seen.push(m);
    services.adapters.photo.invoke = async () => ({value:'egg',usage:{inputTokens:1,outputTokens:1}});
    assert.deepEqual(await runMemberAI(request,policy,services,'sample'),{status:200,proposal:{text:'egg'}});
    assert.deepEqual(seen,alerts);
  }
});
test('context loads only for a verified member, and an unavailable context spends nothing', async () => {
  const {services,calls} = simulated();
  const owners = [];
  services.adapters.coach.load = async owner => { owners.push(owner); return { payload:'sample', fallback:'plan' }; };
  const coach = { ...request, feature:'coach' };
  assert.equal((await runMemberAI({...coach,authorization:'Bearer no'},policy,services,'sample')).status,401);
  const rows = services.purchasesFor;
  services.purchasesFor = async()=>[];
  assert.equal((await runMemberAI(coach,policy,services,'sample')).status,403);
  assert.deepEqual(owners,[]);
  services.purchasesFor = rows;
  let reservations = 0;
  const reserveOnce = services.reserveOnce;
  services.reserveOnce = async a => { reservations++; return reserveOnce(a); };
  for (const load of [async()=>{throw Error('private');},async()=>null,async()=>({})]) {
    const good = services.adapters.coach.load;
    services.adapters.coach.load = load;
    assert.deepEqual(await runMemberAI(coach,policy,services,'sample'),{status:503});
    services.adapters.coach.load = good;
  }
  services.adapters.coach.load = async()=>({proposal:{text:'fixed answer'}});
  assert.deepEqual(await runMemberAI(coach,policy,services,'sample'),{status:200,proposal:{text:'fixed answer'}});
  assert.equal(reservations,0);
  assert.deepEqual(calls,[]);
  services.adapters.coach.load = async owner => { owners.push(owner); return { payload:'sample', fallback:'plan' }; };
  services.adapters.coach.invoke = async()=>{throw Error('private');};
  assert.deepEqual(await runMemberAI(coach,policy,services,'sample'),{status:502,fallback:'plan'});
  assert.deepEqual(owners,[{userId:'member',authorization:'Bearer synthetic'}]);
});

const { POLICY, worstCaseMicros, chargeMicros, OVERHEAD_TOKENS } = require('./api/_member-ai-policy');
test('the shipped policy is off, frozen and refuses both features', async () => {
  const {services,calls} = simulated();
  assert.throws(()=>{ POLICY.enabled = true; },TypeError);
  assert.throws(()=>{ POLICY.features.coach.enabled = true; },TypeError);
  for (const feature of ['photo','coach']) {
    assert.deepEqual(await runMemberAI({...request,feature},POLICY,services,'sample'),{status:503});
    assert.deepEqual(await runMemberAI({...request,feature},{...POLICY,enabled:true},services,'sample'),{status:503});
  }
  assert.deepEqual(calls,[]);
  assert.doesNotMatch(require('node:fs').readFileSync('api/_member-ai-policy.js','utf8'),/process\.env/);
});
test('the price bound covers text, images and the whole output allowance', () => {
  const rates = { input:1000, output:5000, checkedAt:'2026-12-29' };
  assert.equal(worstCaseMicros({text:''},1000,rates),OVERHEAD_TOKENS+5000);
  assert.equal(worstCaseMicros({text:'é'.repeat(10)},1000,rates),OVERHEAD_TOKENS+20+5000,'bytes, not characters');
  assert.equal(worstCaseMicros({images:[{width:1280,height:960}]},1000,rates),OVERHEAD_TOKENS+46*35+5000);
  assert.equal(chargeMicros({inputTokens:1,outputTokens:0},{...rates,input:1}),1,'rounds up');
  assert.equal(chargeMicros({inputTokens:Number.MAX_SAFE_INTEGER,outputTokens:1},rates),null);
  assert.equal(worstCaseMicros({text:'x'},undefined,rates),null);
});

const { providerCall, usageOf, jsonOf } = require('./api/_member-ai-provider');
test('the provider call is single-attempt and sends only the reviewed fields', async () => {
  const seen = [];
  const call = providerCall({messages:{create:async(...a)=>{seen.push(a);return 'raw';}}});
  const signal = new AbortController().signal;
  const payload = {system:'s',content:'c',schema:{type:'object'},userId:'private',authorization:'private'};
  assert.equal(await call('fixture',payload,{signal,maxOutputTokens:9,effort:null}),'raw');
  assert.deepEqual(seen,[[{model:'fixture',max_tokens:9,system:'s',messages:[{role:'user',content:'c'}],
    output_config:{format:{type:'json_schema',schema:{type:'object'}}}},{signal,maxRetries:0}]]);
  await call('fixture',payload,{signal,maxOutputTokens:9,effort:'low'});
  assert.equal(seen[1][0].output_config.effort,'low');
});
test('only a normally completed response is read, and usage is never guessed', () => {
  const ok = {stop_reason:'end_turn',content:[{type:'thinking',thinking:''},{type:'text',text:'{"a":1}'}]};
  assert.deepEqual(jsonOf(ok),{a:1});
  for (const patch of [{stop_reason:'refusal'},{stop_reason:'max_tokens'},{stop_reason:'schema_enforcement_failed'},
    {stop_reason:undefined},{content:[]},{content:null},{content:[{type:'text',text:'{'}]},
    {content:[...ok.content,...ok.content]}]) assert.equal(jsonOf({...ok,...patch}),null);
  assert.equal(jsonOf(null),null);
  assert.deepEqual(usageOf({usage:{input_tokens:5,cache_read_input_tokens:7,cache_creation_input_tokens:null,output_tokens:2}}),
    {inputTokens:12,outputTokens:2});
  for (const usage of [undefined,{},{input_tokens:5},{input_tokens:'5',output_tokens:2},{input_tokens:-5,output_tokens:2}]) {
    assert.equal(usageOf({usage}),null);
  }
});
test('the proposed pilot settings are a record only: nothing reads them and the live policy stays empty', () => {
  const { PROPOSED_PILOT, MINIMUM_AGE } = require('./api/_member-ai-policy');
  assert.deepEqual(PROPOSED_PILOT, { members: 10, minimumAge: 18, monthlyMicros: 25000000, daily: { coach: 10, photo: 3 }, quickLogDaily: 30 });
  assert.equal(PROPOSED_PILOT.minimumAge, MINIMUM_AGE);
  assert.throws(() => { PROPOSED_PILOT.daily.coach = 99; }, TypeError);
  assert.equal(POLICY.enabled, false);
  assert.equal(POLICY.quickLogMicros, null);
  const fs = require('node:fs');
  for (const f of fs.readdirSync('api')) if (f !== '_member-ai-policy.js') assert.doesNotMatch(fs.readFileSync('api/' + f, 'utf8'), /PROPOSED_PILOT/, f);
});
