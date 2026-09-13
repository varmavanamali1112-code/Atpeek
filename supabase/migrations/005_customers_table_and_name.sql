-- CRITICAL FIX: src/supabase/data.js has called supabase.from('customers')
-- since early in this project (getCustomerById, createCustomerProfile,
-- updateCustomerProfile - used on every single customer login, not just
-- for this feature) but no migration anywhere ever actually created this
-- table. Every customer login has likely been failing against the real
-- database with "relation customers does not exist" this whole time -
-- the same class of gap as the missing merchants.slug column and the
-- missing record_sale/toggle_store_exclusivity functions found earlier.

create table if not exists public.customers (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text not null,
  name text not null default '',
  saved_address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customers enable row level security;

drop policy if exists "customers_read_own_profile" on public.customers;
create policy "customers_read_own_profile" on public.customers
  for select to authenticated using (id = auth.uid());

drop policy if exists "customers_create_own_profile" on public.customers;
create policy "customers_create_own_profile" on public.customers
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "customers_update_own_profile" on public.customers;
create policy "customers_update_own_profile" on public.customers
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Providers need to see the FIRST NAME of whoever posted a request they're
-- considering quoting on - not the full customer row (phone/address stay
-- private until a quote is actually accepted, same principle as the
-- request's own address already being hidden pre-acceptance).
drop function if exists public.get_nearby_service_requests(text,double precision,double precision,double precision,uuid);
create or replace function public.get_nearby_service_requests(
  p_category text,
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision default 60,
  p_provider_id uuid default auth.uid()
)
returns table (
  id uuid,
  category text,
  description text,
  lat double precision,
  lng double precision,
  preferred_date date,
  preferred_time text,
  budget numeric,
  photo_paths text[],
  status text,
  created_at timestamptz,
  distance_km double precision,
  customer_first_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.category, r.description, r.lat, r.lng,
         r.preferred_date, r.preferred_time, r.budget, r.photo_paths, r.status,
         r.created_at,
         public.atpeek_distance_km(p_lat, p_lng, r.lat, r.lng) as distance_km,
         split_part(trim(c.name), ' ', 1) as customer_first_name
  from public.service_requests r
  left join public.customers c on c.id = r.customer_id
  where p_provider_id = auth.uid()
    and exists (select 1 from public.merchants m where m.id = auth.uid() and m.provider_type = 'service' and m.verification_status = 'verified')
    and r.category = p_category
    and r.status in ('open', 'quoted')
    and r.lat is not null and r.lng is not null
    and public.atpeek_distance_km(p_lat, p_lng, r.lat, r.lng) <= least(greatest(p_radius_km, 0), 60)
    and not exists (
      select 1 from public.service_quotes q
      where q.request_id = r.id and q.provider_id = p_provider_id
    )
  order by r.created_at desc;
$$;

grant execute on function public.get_nearby_service_requests(text,double precision,double precision,double precision,uuid) to authenticated;
