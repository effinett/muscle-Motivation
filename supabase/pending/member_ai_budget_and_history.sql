-- Draft only. No activation. Server supplies reviewed limits in millionths of
-- one billing currency unit. This covers photo and Coach, not legacy text.
-- Keep aggregate spend after account deletion. No image or prompt in usage.
create table public.member_ai_month (
  month_start date primary key,
  reserved_micros bigint not null default 0 check (reserved_micros >= 0)
);
create table public.member_ai_reservations (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null check (request_id ~ '^[a-zA-Z0-9_-]{16,80}$'),
  feature text not null check (feature in ('photo','coach')),
  model text not null check (length(btrim(model)) between 1 and 128),
  reserved_micros bigint not null check (reserved_micros > 0),
  reserved_at timestamptz not null,
  primary key (user_id, request_id),
  unique (user_id, request_id, feature)
);
create index member_ai_by_user_time on public.member_ai_reservations(user_id, reserved_at);
-- Store completed exchanges together. A photo request cannot own a chat turn.
create table public.member_coach_turns (
  user_id uuid not null,
  request_id text not null,
  feature text not null default 'coach' check (feature = 'coach'),
  conversation_id uuid not null,
  question text not null check (length(btrim(question)) between 1 and 2000),
  answer text not null check (length(btrim(answer)) between 1 and 8000),
  created_at timestamptz not null default now(),
  primary key (user_id, request_id),
  foreign key (user_id, request_id, feature)
    references public.member_ai_reservations(user_id, request_id, feature) on delete cascade
);
create index member_coach_history on public.member_coach_turns(user_id, conversation_id, created_at, request_id);
alter table public.member_ai_month enable row level security;
alter table public.member_ai_reservations enable row level security;
alter table public.member_coach_turns enable row level security;
revoke all on public.member_ai_month, public.member_ai_reservations, public.member_coach_turns
  from public, anon, authenticated, service_role;
grant select, insert, update on public.member_ai_month to service_role;
grant select, insert on public.member_ai_reservations, public.member_coach_turns to service_role;

create function public.reserve_member_ai(
  p_user_id uuid, p_request_id text, p_feature text, p_model text, p_max_micros bigint,
  p_daily_requests integer, p_member_monthly_micros bigint, p_monthly_micros bigint
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  stamp timestamptz := clock_timestamp();
  today date := (stamp at time zone 'UTC')::date;
  month_key date := date_trunc('month', stamp at time zone 'UTC')::date;
  used bigint;
  daily bigint;
  personal numeric;
begin
  if p_user_id is null or p_feature is null or p_feature not in ('photo','coach')
     or coalesce(p_max_micros,0) <= 0 or coalesce(p_daily_requests,0) <= 0
     or coalesce(p_member_monthly_micros,0) <= 0 or coalesce(p_monthly_micros,0) <= 0
     or p_request_id is null or p_request_id !~ '^[a-zA-Z0-9_-]{16,80}$'
     or coalesce(length(btrim(p_model)),0) not between 1 and 128 then
    raise exception 'Invalid reservation input';
  end if;
  -- All clients of both features take the same monthly lock before reading
  -- totals. No provider request runs inside this transaction.
  insert into public.member_ai_month(month_start) values(month_key) on conflict do nothing;
  select reserved_micros into strict used from public.member_ai_month
    where month_start = month_key for update;
  if (clock_timestamp() at time zone 'UTC')::date <> today then
    raise exception 'Reservation day changed';
  end if;
  if exists (select 1 from public.member_ai_reservations
             where user_id = p_user_id and request_id = p_request_id) then
    return 'duplicate';
  end if;
  select coalesce(sum(reserved_micros),0),
         count(*) filter (where feature = p_feature and reserved_at >= (today::timestamp at time zone 'UTC'))
    into personal, daily from public.member_ai_reservations
    where user_id = p_user_id and reserved_at >= (month_key::timestamp at time zone 'UTC');
  if daily >= p_daily_requests or personal + p_max_micros > p_member_monthly_micros
     or used > p_monthly_micros - p_max_micros then
    return 'exhausted';
  end if;
  update public.member_ai_month set reserved_micros = used + p_max_micros where month_start = month_key;
  insert into public.member_ai_reservations values
    (p_user_id, p_request_id, p_feature, p_model, p_max_micros, stamp);
  insert into public.ai_usage(user_id, route, created_at) values (p_user_id, 'member-' || p_feature, stamp);
  return 'reserved';
end;
$$;
revoke all on function public.reserve_member_ai(uuid,text,text,text,bigint,integer,bigint,bigint)
  from public, anon, authenticated;
grant execute on function public.reserve_member_ai(uuid,text,text,text,bigint,integer,bigint,bigint)
  to service_role;
