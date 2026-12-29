// Static checks only. The isolated PostgreSQL review is a separate gate.
const test = require('node:test');
const assert = require('node:assert/strict');
const sql = require('node:fs').readFileSync('supabase/pending/member_ai_budget_and_history.sql', 'utf8')
  .replace(/--.*/g, '').replace(/\s+/g,' ').toLowerCase();

test('private AI tables have RLS and no browser grants', () => {
  for (const table of ['member_ai_pilot','member_ai_month','member_ai_reservations','member_coach_turns']) {
    assert.ok(sql.includes('alter table public.' + table + ' enable row level security'));
    assert.ok(sql.split(';').some(stmt => stmt.includes('revoke all on ') &&
      stmt.includes('public.' + table) && stmt.includes('from public, anon, authenticated, service_role')));
  }
  assert.doesNotMatch(sql, /grant [^;]* to (public|authenticated|anon)/);
  assert.match(sql, /security invoker set search_path = ''/);
  assert.match(sql, /revoke all on function [^;]+ from public, anon, authenticated/);
});

test('history binds both owner and feature to the original coach reservation', () => {
  assert.match(sql, /check \(feature = 'coach'\)/);
  assert.ok(sql.includes('foreign key (user_id, request_id, feature) references public.member_ai_reservations(user_id, request_id, feature)'));
  assert.ok(sql.includes('on public.member_coach_turns(user_id, conversation_id, created_at, request_id)'));
});

test('reservation locks shared month before counting and recording, including replays', () => {
  let cursor = -1;
  for (const step of ['for update;', "return 'duplicate'", "return 'not_invited'", 'sum(coalesce(charged_micros, reserved_micros))', 'daily >= p_daily_requests',
    'personal + p_max_micros > p_member_monthly_micros', 'used + quick_logs > p_monthly_micros - p_max_micros',
    "return 'exhausted'", 'update public.member_ai_month', 'insert into public.member_ai_reservations',
    'insert into public.ai_usage', "return 'reserved'"]) {
    const next = sql.indexOf(step);
    assert.ok(next > cursor, step);
    cursor = next;
  }
});

const { reservationService } = require('./api/_member-ai-reservation');
const fixture = { userId:'00000000-0000-4000-8000-000000000001', requestId:'sample-request-0001',
  feature:'photo', model:'fixture', maxMicros:7, dailyRequests:5, memberMonthlyMicros:50, monthlyMicros:500, quickLogMicros:3 };

test('dispatches only the nine SQL parameters for both features', async () => {
  const signature = sql.split('create function public.reserve_member_ai(')[1].split(') returns')[0];
  const names = signature.split(',').map(s=>s.trim().split(' ')[0]);
  for (const feature of ['photo','coach']) {
    const calls = [];
    const reserve = reservationService({rpc:async (...args)=>{
      calls.push(args);
      return {data:'reserved',error:null};
    }});
    assert.equal(await reserve({...fixture,feature,token:'private',image:'private',prompt:'private'}),'reserved');
    assert.equal(calls.length,1);
    const [name,params] = calls[0];
    assert.equal(name,'reserve_member_ai');
    assert.deepEqual(Object.keys(params),names);
    assert.deepEqual(params,{p_user_id:fixture.userId,p_request_id:fixture.requestId,p_feature:feature,
      p_model:'fixture',p_max_micros:7,p_daily_requests:5,p_member_monthly_micros:50,p_monthly_micros:500,p_quick_log_micros:3});
  }
});

test('refuses missing identity, invalid limits and unsupported feature before RPC', async () => {
  let calls = 0;
  const reserve=reservationService({rpc:async()=>{calls++;}});
  for (const patch of [{userId:'other'},{requestId:'x'},{feature:'text'},{model:' '},{model:'x'.repeat(129)},
    {maxMicros:51},{monthlyMicros:6},{memberMonthlyMicros:NaN},{maxMicros:1.5},{dailyRequests:2147483648},
    {monthlyMicros:Number.MAX_SAFE_INTEGER+1},{dailyRequests:0},{quickLogMicros:0},{quickLogMicros:undefined}]) {
    assert.equal(await reserve({...fixture,...patch}),'unavailable');
  }
  assert.equal(calls,0);
  assert.equal(await reservationService(null)(fixture),'unavailable');
});

test('never retries ambiguous outcomes or treats malformed success as approval', async () => {
  for (const result of [null,{}, {data:'reserved'}, {data:'reserved',error:{message:'private'}},
    {data:['reserved'],error:null},{data:'ok',error:null},new Error('private')]) {
    let calls=0;
    const reserve=reservationService({rpc:async()=>{
      calls++;
      if (result instanceof Error) throw result;
      return result;
    }});
    assert.equal(await reserve(fixture),'unavailable');
    assert.equal(calls,1);
  }
  for (const data of ['exhausted','duplicate','not_invited']) {
    assert.equal(await reservationService({rpc:async()=>({data,error:null})})(fixture),data);
  }
});

const { settlementService } = require('./api/_member-ai-reservation');
const usage = { userId:fixture.userId, requestId:fixture.requestId, inputTokens:900, outputTokens:80, chargedMicros:5 };
test('settlement sends only the five SQL parameters', async () => {
  const names = sql.split('create function public.settle_member_ai(')[1].split(') returns')[0]
    .split(',').map(s=>s.trim().split(' ')[0]);
  const calls = [];
  const settle = settlementService({rpc:async(...args)=>{ calls.push(args); return {data:'settled',error:null}; }});
  assert.equal(await settle({...usage,question:'private',answer:'private'}),'settled');
  assert.equal(calls[0][0],'settle_member_ai');
  assert.deepEqual(Object.keys(calls[0][1]),names);
  assert.doesNotMatch(JSON.stringify(calls),/private/);
});
test('settlement refuses untrusted usage and never throws or claims success', async () => {
  let calls = 0;
  const settle = settlementService({rpc:async()=>{ calls++; }});
  for (const patch of [{inputTokens:undefined},{outputTokens:-1},{chargedMicros:1.5},{userId:null},{requestId:null},
    {inputTokens:NaN},{outputTokens:'80'}]) assert.equal(await settle({...usage,...patch}),'unavailable');
  assert.equal(await settle(),'unavailable');
  assert.equal(calls,0);
  for (const result of [null,{data:'settled'},{data:'ok',error:null},{data:'settled',error:{}}]) {
    assert.equal(await settlementService({rpc:async()=>result})(usage),'unavailable');
  }
  assert.equal(await settlementService({rpc:async()=>{throw Error('private');}})(usage),'unavailable');
  assert.equal(await settlementService(null)(usage),'unavailable');
});
test('settlement locks the month before the reservation, matching the reservation order', () => {
  const body = sql.split('create function public.settle_member_ai(')[1];
  const month = body.indexOf('from public.member_ai_month where month_start = month_key for update');
  const row = body.indexOf('request_id = p_request_id for update');
  assert.ok(month > 0 && row > month);
});
