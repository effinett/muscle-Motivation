// Static checks only. The isolated PostgreSQL review is a separate gate.
const test = require('node:test');
const assert = require('node:assert/strict');
const sql = require('node:fs').readFileSync('supabase/pending/member_ai_budget_and_history.sql', 'utf8')
  .replace(/--.*/g, '').replace(/\s+/g,' ').toLowerCase();

test('private AI tables have RLS and no browser grants', () => {
  for (const table of ['member_ai_month','member_ai_reservations','member_coach_turns']) {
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
  for (const step of ['for update;', "return 'duplicate'", 'sum(reserved_micros)', 'daily >= p_daily_requests',
    'personal + p_max_micros > p_member_monthly_micros', 'used > p_monthly_micros - p_max_micros',
    "return 'exhausted'", 'update public.member_ai_month', 'insert into public.member_ai_reservations',
    'insert into public.ai_usage', "return 'reserved'"]) {
    const next = sql.indexOf(step);
    assert.ok(next > cursor, step);
    cursor = next;
  }
});
