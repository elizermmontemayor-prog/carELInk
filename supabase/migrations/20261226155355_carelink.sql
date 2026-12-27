-- New independent database. Existing Sites/D1 data is not copied by this migration.
create table public.care_representatives (
 id uuid primary key default gen_random_uuid(), name text not null check (length(name) between 1 and 200),
 company text not null check (length(company) between 1 and 200), phone text not null check (length(phone) between 7 and 30)
);
create table public.care_orders (
 id uuid primary key default gen_random_uuid(), patient text not null check(length(patient) between 1 and 200),
 phone text not null check(length(phone) between 7 and 30), medication text not null check(length(medication) between 1 and 200),
 preparation text not null check(length(preparation) between 1 and 200),
 note text check(length(note)<=2000), brand text check(length(brand)<=200), created bigint not null,
 rep uuid references public.care_representatives(id) on delete set null
);
create index care_orders_created on public.care_orders(created,id);
create index care_orders_rep on public.care_orders(rep);
create table public.care_sessions (id text primary key, expires bigint not null);
create table public.care_rate_limits (key text primary key, started_at timestamptz not null, hits integer not null);
alter table public.care_representatives enable row level security;
alter table public.care_orders enable row level security;
alter table public.care_sessions enable row level security;
alter table public.care_rate_limits enable row level security;
-- No public policies: browsers cannot directly read or write patient data.
revoke all on public.care_representatives, public.care_orders, public.care_sessions, public.care_rate_limits from anon, authenticated;
grant all on public.care_representatives, public.care_orders, public.care_sessions, public.care_rate_limits to service_role;
create function public.care_take_rate_limit(bucket text, max_hits integer, window_seconds integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare count_now integer;
begin
 delete from public.care_rate_limits where started_at < now()-interval '1 day';
 insert into public.care_rate_limits as limits (key,started_at,hits) values(bucket,now(),1)
 on conflict(key) do update set
 hits=case when limits.started_at < now()-make_interval(secs=>window_seconds) then 1 else limits.hits+1 end,
 started_at=case when limits.started_at < now()-make_interval(secs=>window_seconds) then now() else limits.started_at end
 returning hits into count_now;
 return count_now<=max_hits;
end $$;
revoke all on function public.care_take_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.care_take_rate_limit(text,integer,integer) to service_role;
