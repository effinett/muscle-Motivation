-- Draft only. Apply to isolated QA first. No existing account is modified.
begin;
create table public.mm_setup (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check (octet_length(payload::text) < 4096),
 saved_at timestamptz not null default now()
);
alter table public.mm_setup enable row level security;
revoke all on public.mm_setup from public,anon,authenticated;
grant select on public.mm_setup to authenticated;
create policy read_own_setup on public.mm_setup for select to authenticated
 using (owner_id=auth.uid() and saved_at > now()-interval '7 days');
create function public.mm_save_setup(owner_id uuid,payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is distinct from $1 or $1 is null or jsonb_typeof($2->'answers') is distinct from 'object'
    or ($2->>'updatedAt') is null or abs(extract(epoch from now())*1000-($2->>'updatedAt')::bigint)>604800000
    or ($2->>'updatedAt')::bigint > extract(epoch from now())*1000+60000
 then raise exception 'invalid draft'; end if;
 perform 1 from public.profiles p where p.id=$1 and p.onboarding_complete is not true for update;
 if not found then return; end if;
 insert into public.mm_setup values ($1,$2,now())
 on conflict on constraint mm_setup_pkey do update set payload=excluded.payload,saved_at=now()
 where (mm_setup.payload->>'updatedAt')::bigint < (excluded.payload->>'updatedAt')::bigint;
end $$;
revoke all on function public.mm_save_setup(uuid,jsonb) from public,anon;
grant execute on function public.mm_save_setup(uuid,jsonb) to authenticated;
create function public.mm_finish_setup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.mm_setup where owner_id=new.id;
 return new;
end $$;
revoke all on function public.mm_finish_setup() from public,anon,authenticated;
create trigger mm_setup_complete after update of onboarding_complete on public.profiles
 for each row when (new.onboarding_complete is true) execute function public.mm_finish_setup();

-- Fail rather than merge any legacy duplicates without review.
create unique index leads_email_normalized on public.leads(lower(trim(email)));
revoke insert on public.leads from anon, authenticated;
alter table public.leads
 add column phone text,
 add column sources text[] not null default '{}',
 add column last_request timestamptz not null default now(),
 add column account_id uuid references auth.users(id) on delete set null,
 add column email_requested timestamptz, add column sms_requested timestamptz,
 add column unsubscribed timestamptz, add column confirmed timestamptz,
 add column stop_key uuid not null unique default gen_random_uuid(),
 add column delivered_at timestamptz, add column followed_at timestamptz, add column lead_goal text;
alter table public.profiles add column workout_intensity text check (workout_intensity in ('low','moderate','high'));
create table public.mm_limits(bucket text primary key, hits int not null, expires timestamptz not null);
alter table public.leads enable row level security;
alter table public.mm_limits enable row level security;
revoke all on public.leads,public.mm_limits from public,anon,authenticated;
grant select,update on public.leads to service_role;
create function public.mm_capture(first_name text,addr text, mobile text, source_name text, requested_goal text,
 mail boolean,sms boolean,ip_bucket text) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid; n int; limiter text;
begin
 foreach limiter in array array['ip:'||ip_bucket,'email:'||md5(addr),'all'] loop
   insert into public.mm_limits values(limiter,1,now()+interval '1 hour')
   on conflict(bucket) do update set
     hits=case when mm_limits.expires<=now() then 1 else mm_limits.hits+1 end,
     expires=case when mm_limits.expires<=now() then now()+interval '1 hour' else mm_limits.expires end
   returning hits into n;
   if n>(case when limiter='all' then 80 when left(limiter,3)='ip:' then 12 else 3 end) then return null; end if;
 end loop;
 insert into public.leads as l(name,source,email,phone,sources,email_requested,sms_requested,lead_goal)
 values(coalesce(first_name,''),source_name,addr,mobile,array[source_name],case when mail then now() end,case when sms then now() end,requested_goal)
 on conflict(lower(trim(email))) do update set
   sources=case when source_name=any(l.sources) then l.sources else l.sources||array[source_name] end,
   lead_goal=coalesce(l.lead_goal,requested_goal),phone=coalesce(l.phone,mobile),last_request=now(),
   email_requested=coalesce(l.email_requested,excluded.email_requested),
   sms_requested=case when l.phone is null or l.phone=mobile then coalesce(l.sms_requested,excluded.sms_requested) else l.sms_requested end
 returning stop_key into k;
 return k;
end $$;
revoke all on function public.mm_capture(text,text,text,text,text,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.mm_capture(text,text,text,text,text,boolean,boolean,text) to service_role;
-- Only report the earliest non-refunded checkout after the initial request.
-- A checkout record is not proof of settled revenue. Never expose account or Stripe ids.
create function public.mm_lead_page(page_offset integer) returns jsonb
language sql stable security definer set search_path='' as $$
 with page as (
   select l.* from public.leads l order by l.created_at desc,l.email
   limit 50 offset greatest(page_offset,0)
 ), report as (
   select l.name,l.email,l.phone,l.created_at,l.lead_goal as goal,
     case when cardinality(l.sources)=0 then array[coalesce(l.source,'legacy')] else l.sources end as sources,
     l.email_requested,l.sms_requested,l.confirmed,l.unsubscribed,l.delivered_at,
     l.account_id is not null as registered,
     checkout.created_at as checkout_at, checkout.product, checkout.status as checkout_status
   from page l left join lateral (
     select p.created_at,p.product,p.status from public.purchases p
     where p.user_id=l.account_id and p.created_at>=l.created_at
       and p.stripe_session_id is not null and p.status in ('active','past_due','canceled')
     order by p.created_at,p.id limit 1
   ) checkout on true
 )
 select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.email),'[]'::jsonb)
 from report r
$$;
revoke all on function public.mm_lead_page(integer) from public,anon,authenticated;
grant execute on function public.mm_lead_page(integer) to service_role;
commit;
