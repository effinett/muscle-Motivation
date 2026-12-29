-- Recovery for member_ai_budget_and_history.sql. Draft only. Never run without
-- separate approval. Disable every caller first.
-- Step 1 always removes the functions, so no new spending can be reserved.
-- Step 2 removes the tables only while spending and conversations are empty. Those
-- records are never dropped by this file. Pilot invitations are.
begin;
drop function if exists public.settle_member_ai(uuid,text,bigint,bigint,bigint);
drop function if exists public.reserve_member_ai(uuid,text,text,text,bigint,integer,bigint,bigint,bigint);
do $$
begin
  if to_regclass('public.member_ai_month') is null then
    raise notice 'nothing to remove';
    return;
  end if;
  lock table public.member_ai_month, public.member_ai_reservations, public.member_coach_turns
    in access exclusive mode;
  if exists (select 1 from public.member_ai_month)
     or exists (select 1 from public.member_ai_reservations)
     or exists (select 1 from public.member_coach_turns) then
    raise notice 'records kept: functions removed, tables left in place';
  else
    drop table public.member_coach_turns;
    drop table public.member_ai_reservations;
    drop table public.member_ai_month;
    drop table public.member_ai_pilot;
    drop index if exists public.ai_usage_quick_log_month;
  end if;
end;
$$;
commit;
