-- Atpeek Services marketplace hardening.
-- Run this migration in the Atpeek Supabase project before publishing the app.
-- It is intentionally idempotent for columns, indexes and functions.

create extension if not exists pgcrypto;

alter table public.merchant_services
  add column if not exists is_available boolean not null default true;

alter table public.service_quotes
  add column if not exists booking_status text;

alter table public.service_requests
  add column if not exists preferred_date date,
  add column if not exists preferred_time text,
  add column if not exists budget numeric(12,2),
  add column if not exists photo_paths text[] default '{}';

create table if not exists public.service_bookings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete restrict,
  quote_id uuid not null unique references public.service_quotes(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  provider_id uuid not null references auth.users(id) on delete restrict,
  agreed_amount numeric(12,2) not null check (agreed_amount > 0),
  currency text not null default 'INR',
  status text not null default 'confirmed',
  scheduled_date date,
  scheduled_time text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_at timestamptz
);

create table if not exists public.business_transactions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete restrict,
  quote_id uuid not null references public.service_quotes(id) on delete restrict,
  booking_id uuid not null unique references public.service_bookings(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  provider_id uuid not null references auth.users(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'INR',
  status text not null default 'completed' check (status = 'completed'),
  created_at timestamptz not null default now(),
  completed_at timestamptz not null default now()
);

create index if not exists merchant_services_provider_available_idx
  on public.merchant_services (merchant_id, is_available);
create index if not exists service_requests_category_status_idx
  on public.service_requests (category, status, created_at desc);
create index if not exists service_requests_customer_idx
  on public.service_requests (customer_id, created_at desc);
create index if not exists service_quotes_request_status_idx
  on public.service_quotes (request_id, status, created_at desc);
create index if not exists service_quotes_provider_idx
  on public.service_quotes (provider_id, created_at desc);
create index if not exists service_bookings_customer_idx
  on public.service_bookings (customer_id, created_at desc);
create index if not exists service_bookings_provider_status_idx
  on public.service_bookings (provider_id, status, created_at desc);
create index if not exists business_transactions_provider_idx
  on public.business_transactions (provider_id, completed_at desc);
create index if not exists business_transactions_customer_idx
  on public.business_transactions (customer_id, completed_at desc);

-- Prevent duplicate active service names per provider. Existing duplicates must
-- be cleaned manually if this index creation fails on the first deployment.
create unique index if not exists service_reviews_request_customer_provider_unique_idx on public.service_reviews (request_id, customer_id, provider_id);

create unique index if not exists merchant_services_provider_name_unique_idx
  on public.merchant_services (merchant_id, lower(trim(name)));

create or replace function public.atpeek_distance_km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision
language sql
immutable
parallel safe
as $$
  select 6371.0088 * 2 * asin(sqrt(
    power(sin(radians(b_lat - a_lat) / 2), 2) +
    cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)
  ));
$$;

create or replace function public.get_nearby_service_providers(
  p_category text,
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision default 60
)
returns table (
  id uuid,
  name text,
  cat text,
  cat_label text,
  provider_type text,
  verification_status text,
  online boolean,
  lat double precision,
  lng double precision,
  address text,
  about_text text,
  experience_years integer,
  working_hours text,
  slug text,
  exclusive boolean,
  subscription_expires_at timestamptz,
  distance_km double precision
)
language sql
stable
security invoker
as $$
  select m.id, m.name, m.cat, m.cat_label, m.provider_type, m.verification_status,
         m.online, m.lat, m.lng, m.address, m.about_text, m.experience_years,
         m.working_hours, m.slug, m.exclusive, m.subscription_expires_at,
         public.atpeek_distance_km(p_lat, p_lng, m.lat, m.lng) as distance_km
  from public.merchants m
  where m.provider_type = 'service'
    and m.verification_status = 'verified'
    and coalesce(m.online, true) = true
    and m.cat = p_category
    and m.lat is not null and m.lng is not null
    and public.atpeek_distance_km(p_lat, p_lng, m.lat, m.lng) <= least(greatest(p_radius_km, 0), 60)
  order by distance_km asc, m.name asc;
$$;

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
  distance_km double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.category, r.description, r.lat, r.lng,
         r.preferred_date, r.preferred_time, r.budget, r.photo_paths, r.status,
         r.created_at,
         public.atpeek_distance_km(p_lat, p_lng, r.lat, r.lng) as distance_km
  from public.service_requests r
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

-- Only authenticated users can call the discovery RPCs.
revoke all on function public.get_nearby_service_providers(text,double precision,double precision,double precision) from public;
grant execute on function public.get_nearby_service_providers(text,double precision,double precision,double precision) to authenticated;
revoke all on function public.get_nearby_service_requests(text,double precision,double precision,double precision,uuid) from public;
grant execute on function public.get_nearby_service_requests(text,double precision,double precision,double precision,uuid) to authenticated;

create or replace function public.get_public_service_provider(p_provider_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when m.provider_type = 'service' and m.verification_status = 'verified' then
    jsonb_build_object(
      'id', m.id,
      'name', m.name,
      'cat', m.cat,
      'cat_label', m.cat_label,
      'provider_type', m.provider_type,
      'verification_status', m.verification_status,
      'online', coalesce(m.online, true),
      'lat', m.lat,
      'lng', m.lng,
      'about_text', m.about_text,
      'experience_years', m.experience_years,
      'working_hours', m.working_hours,
      'slug', m.slug
    )
  else null end
  from public.merchants m where m.id = p_provider_id;
$$;

grant execute on function public.get_public_service_provider(uuid) to authenticated;

create or replace function public.get_public_service_providers(p_provider_ids uuid[])
returns table (
  id uuid, name text, cat text, cat_label text, provider_type text,
  verification_status text, online boolean, lat double precision, lng double precision,
  about_text text, experience_years integer, working_hours text, slug text
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.name, m.cat, m.cat_label, m.provider_type, m.verification_status,
         coalesce(m.online, true), m.lat, m.lng, m.about_text, m.experience_years,
         m.working_hours, m.slug
  from public.merchants m
  where m.id = any(p_provider_ids)
    and m.provider_type = 'service'
    and m.verification_status = 'verified';
$$;

grant execute on function public.get_public_service_providers(uuid[]) to authenticated;

create or replace function public.update_provider_profile(p_provider_id uuid, p_updates jsonb)
returns public.merchants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.merchants;
begin
  if v_user is null or v_user <> p_provider_id then raise exception 'Unauthorized'; end if;
  update public.merchants
  set name = case when p_updates ? 'name' then left(trim(p_updates->>'name'),120) else name end,
      about_text = case when p_updates ? 'about_text' then left(p_updates->>'about_text',2000) else about_text end,
      experience_years = case when p_updates ? 'experience_years' then greatest(0, least(100, (p_updates->>'experience_years')::integer)) else experience_years end,
      working_hours = case when p_updates ? 'working_hours' then left(p_updates->>'working_hours',200) else working_hours end,
      address = case when p_updates ? 'address' then left(p_updates->>'address',500) else address end
  where id = p_provider_id and provider_type = 'service'
  returning * into v_row;
  if not found then raise exception 'Service provider not found'; end if;
  return v_row;
end;
$$;

grant execute on function public.update_provider_profile(uuid,jsonb) to authenticated;

create or replace function public.finish_provider_password_change(p_provider_id uuid)
returns public.merchants
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.merchants;
begin
  if auth.uid() is null or auth.uid() <> p_provider_id then raise exception 'Unauthorized'; end if;
  update public.merchants set must_change_password = false where id = p_provider_id returning * into v_row;
  if not found then raise exception 'Provider not found'; end if;
  return v_row;
end;
$$;

grant execute on function public.finish_provider_password_change(uuid) to authenticated;

create or replace function public.set_merchant_online_status(p_merchant_id uuid, p_online boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.merchants set online = coalesce(p_online, false) where id = p_merchant_id and id = auth.uid();
  if not found then raise exception 'Provider not found or unauthorized'; end if;
  return true;
end;
$$;

grant execute on function public.set_merchant_online_status(uuid,boolean) to authenticated;

create or replace function public.set_merchant_payment_qr(p_merchant_id uuid, p_path text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_path is null or length(trim(p_path)) = 0 then raise exception 'Invalid QR path'; end if;
  update public.merchants set payment_qr_path = left(trim(p_path), 500) where id = p_merchant_id and id = auth.uid();
  if not found then raise exception 'Provider not found or unauthorized'; end if;
  return true;
end;
$$;

grant execute on function public.set_merchant_payment_qr(uuid,text) to authenticated;

create or replace function public.complete_merchant_setup(p_merchant_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.merchants set setup_complete = true where id = p_merchant_id and id = auth.uid();
  if not found then raise exception 'Provider not found or unauthorized'; end if;
  return true;
end;
$$;

grant execute on function public.complete_merchant_setup(uuid) to authenticated;

create or replace function public.add_service_listing(p_merchant_id uuid, p_name text, p_pricing_type text, p_price numeric, p_description text)
returns public.merchant_services
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.merchant_services;
begin
  if auth.uid() is null or auth.uid() <> p_merchant_id then raise exception 'Unauthorized'; end if;
  if trim(coalesce(p_name,'')) = '' or length(p_name) > 100 then raise exception 'Invalid service name'; end if;
  if trim(coalesce(p_description,'')) = '' or length(p_description) > 1000 then raise exception 'Invalid service description'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000000 then raise exception 'Invalid service price'; end if;
  insert into public.merchant_services(merchant_id,name,pricing_type,price,description,is_available)
  values (p_merchant_id,left(trim(p_name),100),case when p_pricing_type in ('per_hour','per_project') then p_pricing_type else 'per_project' end,p_price,left(trim(p_description),1000),true)
  returning * into v_row;
  return v_row;
exception when unique_violation then raise exception 'A service with this name already exists';
end;
$$;

grant execute on function public.add_service_listing(uuid,text,text,numeric,text) to authenticated;

create or replace function public.update_service_listing(p_merchant_id uuid, p_service_id uuid, p_updates jsonb)
returns public.merchant_services
language plpgsql
security definer
set search_path = public
as $$
declare v_row public.merchant_services;
begin
  if auth.uid() is null or auth.uid() <> p_merchant_id then raise exception 'Unauthorized'; end if;
  update public.merchant_services
  set name = case when p_updates ? 'name' then left(trim(p_updates->>'name'),100) else name end,
      pricing_type = case when p_updates ? 'pricing_type' then case when p_updates->>'pricing_type' in ('per_hour','per_project') then p_updates->>'pricing_type' else pricing_type end else pricing_type end,
      price = case when p_updates ? 'price' then (p_updates->>'price')::numeric else price end,
      description = case when p_updates ? 'description' then left(trim(p_updates->>'description'),1000) else description end,
      is_available = case when p_updates ? 'is_available' then (p_updates->>'is_available')::boolean else is_available end
  where id = p_service_id and merchant_id = p_merchant_id
  returning * into v_row;
  if not found then raise exception 'Service not found'; end if;
  if v_row.price <= 0 then raise exception 'Service price must be greater than zero'; end if;
  if trim(coalesce(v_row.name,'')) = '' then raise exception 'Service name is required'; end if;
  if trim(coalesce(v_row.description,'')) = '' then raise exception 'Service description is required'; end if;
  return v_row;
exception when unique_violation then raise exception 'A service with this name already exists';
end;
$$;

grant execute on function public.update_service_listing(uuid,uuid,jsonb) to authenticated;

create or replace function public.delete_service_listing(p_merchant_id uuid, p_service_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.merchant_services where id = p_service_id and merchant_id = p_merchant_id and p_merchant_id = auth.uid();
  if not found then raise exception 'Service not found or unauthorized'; end if;
  return true;
end;
$$;

grant execute on function public.delete_service_listing(uuid,uuid) to authenticated;

create or replace function public.complete_service_provider_setup(p_merchant_id uuid, p_services jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_merchant public.merchants;
  v_count integer;
begin
  if v_user is null or v_user <> p_merchant_id then raise exception 'Unauthorized'; end if;
  select * into v_merchant from public.merchants where id = p_merchant_id for update;
  if not found or v_merchant.provider_type <> 'service' then raise exception 'This account is not a service provider'; end if;
  if v_merchant.verification_status <> 'verified' then raise exception 'Provider account is not verified'; end if;
  select count(*) into v_count from jsonb_array_elements(coalesce(p_services, '[]'::jsonb));
  if v_count < 1 then raise exception 'At least one service is required'; end if;
  if v_count > 50 then raise exception 'Too many services'; end if;

  insert into public.merchant_services(merchant_id, name, pricing_type, price, description, is_available)
  select p_merchant_id,
         left(trim(x.name),100),
         case when x.pricing_type in ('per_hour','per_project') then x.pricing_type else 'per_project' end,
         x.price,
         left(trim(x.description),1000),
         true
  from jsonb_to_recordset(p_services) as x(name text, pricing_type text, price numeric, description text)
  where trim(coalesce(x.name,'')) <> ''
    and trim(coalesce(x.description,'')) <> ''
    and x.price > 0
    and x.price <= 100000000
  on conflict do nothing;

  if not exists (select 1 from public.merchant_services where merchant_id = p_merchant_id) then
    raise exception 'No valid services supplied';
  end if;

  update public.merchants set setup_complete = true where id = p_merchant_id;
  return jsonb_build_object('success', true, 'services_added', v_count);
end;
$$;

grant execute on function public.complete_service_provider_setup(uuid,jsonb) to authenticated;

create or replace function public.create_service_request(
  p_category text,
  p_description text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_photo_paths text[] default '{}',
  p_preferred_date date default null,
  p_preferred_time text default null,
  p_budget numeric default null
)
returns public.service_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_request public.service_requests;
  v_provider record;
  v_paths text[] := coalesce(p_photo_paths, '{}');
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if trim(coalesce(p_category,'')) = '' or length(p_category) > 80 then raise exception 'Invalid service category'; end if;
  if trim(coalesce(p_description,'')) = '' or length(p_description) > 2000 then raise exception 'Invalid job description'; end if;
  if trim(coalesce(p_address,'')) = '' or length(p_address) > 500 then raise exception 'Invalid service address'; end if;
  if p_lat is null or p_lat < -90 or p_lat > 90 or p_lng is null or p_lng < -180 or p_lng > 180 then raise exception 'Valid location is required'; end if;
  if p_budget is not null and (p_budget <= 0 or p_budget > 100000000) then raise exception 'Invalid budget'; end if;
  if array_length(v_paths, 1) is not null and array_length(v_paths, 1) > 5 then raise exception 'Maximum 5 photos allowed'; end if;

  insert into public.service_requests(customer_id, category, description, address, lat, lng, status, photo_paths, preferred_date, preferred_time, budget)
  values (v_user, left(trim(p_category),80), left(trim(p_description),2000), left(trim(p_address),500), p_lat, p_lng, 'draft', v_paths, p_preferred_date, left(trim(coalesce(p_preferred_time,'')),100), p_budget)
  returning * into v_request;

  return v_request;
end;
$$;

grant execute on function public.create_service_request(text,text,text,double precision,double precision,text[],date,text,numeric) to authenticated;

create or replace function public.attach_service_request_photos(p_request_id uuid, p_photo_paths text[])
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.service_requests where id = p_request_id and customer_id = v_user) then raise exception 'Request not found or unauthorized'; end if;
  if array_length(coalesce(p_photo_paths, '{}'), 1) is not null and array_length(p_photo_paths, 1) > 5 then raise exception 'Maximum 5 photos allowed'; end if;
  if exists (select 1 from unnest(coalesce(p_photo_paths, '{}')) path where path not like 'requests/' || p_request_id::text || '/%') then raise exception 'Invalid service photo path'; end if;
  update public.service_requests set photo_paths = coalesce(p_photo_paths, '{}') where id = p_request_id and customer_id = v_user;
  return true;
end;
$$;

grant execute on function public.attach_service_request_photos(uuid,text[]) to authenticated;

create or replace function public.publish_service_request(p_request_id uuid)
returns public.service_requests
language plpgsql
security definer
set search_path = public
as $$
declare v_user uuid := auth.uid(); v_request public.service_requests; v_provider record;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_request from public.service_requests where id = p_request_id and customer_id = v_user for update;
  if not found then raise exception 'Request not found or unauthorized'; end if;
  if v_request.status <> 'draft' then raise exception 'Request has already been published'; end if;
  if v_request.lat is null or v_request.lng is null then raise exception 'Valid location is required'; end if;

  update public.service_requests set status = 'open' where id = p_request_id and customer_id = v_user returning * into v_request;

  for v_provider in
    select m.id
    from public.merchants m
    where m.provider_type = 'service'
      and m.verification_status = 'verified'
      and coalesce(m.online, true) = true
      and m.cat = v_request.category
      and m.lat is not null and m.lng is not null
      and public.atpeek_distance_km(m.lat, m.lng, v_request.lat, v_request.lng) <= 60
  loop
    insert into public.notifications(user_id, title, body, type, read)
    values (v_provider.id, 'New nearby service request', 'A new service request is available within your 2 km service area.', 'request_created', false);
  end loop;
  return v_request;
end;
$$;

grant execute on function public.publish_service_request(uuid) to authenticated;

create or replace function public.discard_service_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.service_requests where id = p_request_id and customer_id = auth.uid() and status = 'draft';
  if not found then raise exception 'Draft request not found or already published'; end if;
  return true;
end;
$$;

grant execute on function public.discard_service_request(uuid) to authenticated;

create or replace function public.send_service_quote(
  p_request_id uuid,
  p_price numeric,
  p_message text default ''
)
returns public.service_quotes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_request public.service_requests;
  v_merchant public.merchants;
  v_quote public.service_quotes;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000000 then raise exception 'Quote price must be greater than zero and within the allowed limit'; end if;
  if length(coalesce(p_message, '')) > 1000 then raise exception 'Quote message is too long'; end if;

  select * into v_request from public.service_requests where id = p_request_id for update;
  if not found then raise exception 'Service request not found'; end if;
  if v_request.status not in ('open', 'quoted') then raise exception 'This request is no longer accepting quotes'; end if;
  if v_request.lat is null or v_request.lng is null then raise exception 'This request has no valid location'; end if;

  select * into v_merchant from public.merchants where id = v_user for update;
  if not found or v_merchant.provider_type <> 'service' then raise exception 'Only service providers can send quotes'; end if;
  if v_merchant.verification_status <> 'verified' then raise exception 'Your provider account is not verified'; end if;
  if coalesce(v_merchant.online, true) = false then raise exception 'You are currently unavailable'; end if;
  if v_merchant.cat <> v_request.category then raise exception 'This request is outside your service category'; end if;
  if v_merchant.lat is null or v_merchant.lng is null then raise exception 'Add your provider location before sending quotes'; end if;
  if public.atpeek_distance_km(v_merchant.lat, v_merchant.lng, v_request.lat, v_request.lng) > 60 then raise exception 'This request is outside your 60 km service area'; end if;

  insert into public.service_quotes(request_id, provider_id, price, message, status, booking_status)
  values (p_request_id, v_user, p_price, left(trim(coalesce(p_message, '')), 1000), 'pending', null)
  returning * into v_quote;

  if v_request.status = 'open' then
    update public.service_requests set status = 'quoted' where id = p_request_id;
  end if;

  insert into public.notifications(user_id, title, body, type, read)
  values (v_request.customer_id, 'New quote received', 'You received a new quote for your service request.', 'quote_received', false);

  return v_quote;
exception
  when unique_violation then
    raise exception 'You have already sent a quote for this request';
end;
$$;

grant execute on function public.send_service_quote(uuid,numeric,text) to authenticated;

create or replace function public.get_provider_quotes(p_provider_id uuid)
returns table (
  id uuid,
  request_id uuid,
  provider_id uuid,
  price numeric,
  message text,
  status text,
  booking_status text,
  created_at timestamptz,
  request jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select q.id, q.request_id, q.provider_id, q.price, q.message, q.status, q.booking_status, q.created_at,
         jsonb_build_object(
           'id', r.id,
           'customer_id', r.customer_id,
           'category', r.category,
           'description', r.description,
           'address', case when q.status = 'accepted' then r.address else null end,
           'lat', r.lat,
           'lng', r.lng,
           'preferred_date', r.preferred_date,
           'preferred_time', r.preferred_time,
           'budget', r.budget,
           'photo_paths', r.photo_paths,
           'status', r.status,
           'created_at', r.created_at
         )
  from public.service_quotes q
  join public.service_requests r on r.id = q.request_id
  where q.provider_id = auth.uid() and p_provider_id = auth.uid()
  order by q.created_at desc;
$$;

grant execute on function public.get_provider_quotes(uuid) to authenticated;

create or replace function public.respond_to_service_quote(p_quote_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_quote public.service_quotes;
  v_request public.service_requests;
  v_booking public.service_bookings;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_status not in ('accepted', 'rejected') then raise exception 'Invalid quote response'; end if;

  select q.* into v_quote
  from public.service_quotes q
  join public.service_requests r on r.id = q.request_id
  where q.id = p_quote_id and r.customer_id = v_user
  for update;
  if not found then raise exception 'Quote not found or not owned by this customer'; end if;
  select * into v_request from public.service_requests where id = v_quote.request_id for update;

  if p_status = 'rejected' then
    if v_quote.status <> 'pending' then raise exception 'This quote is no longer pending'; end if;
    update public.service_quotes set status = 'rejected' where id = p_quote_id;
    insert into public.notifications(user_id, title, body, type, read)
    values (v_quote.provider_id, 'Quote declined', 'The customer declined your quote.', 'quote_rejected', false);
    return jsonb_build_object('status','rejected','quote_id',p_quote_id);
  end if;

  if v_quote.status <> 'pending' then raise exception 'This quote is no longer available'; end if;
  if v_request.status not in ('open', 'quoted') then raise exception 'This request is no longer available'; end if;

  -- Lock the request before accepting so concurrent customer taps cannot create
  -- two bookings for the same request.
  update public.service_quotes
    set status = 'rejected'
    where request_id = v_quote.request_id and id <> v_quote.id and status = 'pending';

  update public.service_quotes
    set status = 'accepted', booking_status = 'confirmed'
    where id = v_quote.id;

  insert into public.service_bookings(request_id, quote_id, customer_id, provider_id, agreed_amount, currency, status, scheduled_date, scheduled_time)
  values (v_quote.request_id, v_quote.id, v_user, v_quote.provider_id, v_quote.price, 'INR', 'confirmed', v_request.preferred_date, v_request.preferred_time)
  returning * into v_booking;

  update public.service_requests set status = 'booked' where id = v_quote.request_id;

  insert into public.notifications(user_id, title, body, type, read)
  values (v_quote.provider_id, 'Quote accepted', 'Your quote was accepted by the customer. The booking is confirmed.', 'quote_accepted', false);

  return jsonb_build_object('status','accepted','quote_id',p_quote_id,'booking_id',v_booking.id,'amount',v_quote.price);
exception
  when unique_violation then
    raise exception 'A booking already exists for this request';
end;
$$;

grant execute on function public.respond_to_service_quote(uuid,text) to authenticated;

create or replace function public.update_service_booking_status(p_quote_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_booking public.service_bookings;
  v_quote public.service_quotes;
  v_allowed boolean := false;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_status not in ('confirmed','on_the_way','arrived','in_progress','completed','cancelled','disputed') then raise exception 'Invalid booking status'; end if;

  select * into v_booking from public.service_bookings where quote_id = p_quote_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_booking.provider_id <> v_user then raise exception 'You do not own this booking'; end if;

  v_allowed :=
    (v_booking.status = 'confirmed' and p_status in ('on_the_way','cancelled')) or
    (v_booking.status = 'on_the_way' and p_status in ('arrived','cancelled')) or
    (v_booking.status = 'arrived' and p_status in ('in_progress','cancelled')) or
    (v_booking.status = 'in_progress' and p_status in ('completed','cancelled','disputed')) or
    (v_booking.status = 'completed' and p_status = 'disputed');
  if not v_allowed then raise exception 'Invalid booking transition from % to %', v_booking.status, p_status; end if;

  update public.service_bookings
    set status = p_status, updated_at = now(),
        completed_at = case when p_status = 'completed' then now() else completed_at end,
        cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end
    where id = v_booking.id;

  update public.service_quotes
    set booking_status = p_status
    where id = p_quote_id and provider_id = v_user;

  if p_status in ('on_the_way','arrived','in_progress') then
    insert into public.notifications(user_id, title, body, type, read)
    values (v_booking.customer_id,
      case p_status when 'on_the_way' then 'Provider is on the way' when 'arrived' then 'Provider has arrived' else 'Service started' end,
      case p_status when 'on_the_way' then 'Your service provider is on the way.' when 'arrived' then 'Your service provider has arrived at the service location.' else 'Your service is now in progress.' end,
      'booking_' || p_status, false);
  end if;

  if p_status = 'completed' then
    insert into public.business_transactions(request_id, quote_id, booking_id, customer_id, provider_id, amount, currency, status, completed_at)
    values (v_booking.request_id, v_booking.quote_id, v_booking.id, v_booking.customer_id, v_booking.provider_id, v_booking.agreed_amount, 'INR', 'completed', now())
    on conflict (booking_id) do nothing;

    update public.service_requests set status = 'completed' where id = v_booking.request_id;
    insert into public.notifications(user_id, title, body, type, read)
    values (v_booking.customer_id, 'Service completed', 'Your service has been marked completed. You can now rate the provider.', 'service_completed', false);
  elsif p_status = 'cancelled' then
    update public.service_requests set status = 'cancelled' where id = v_booking.request_id;
    insert into public.notifications(user_id, title, body, type, read)
    values (v_booking.customer_id, 'Booking cancelled', 'Your service booking was cancelled by the provider.', 'booking_cancelled', false);
  end if;

  return jsonb_build_object('status',p_status,'booking_id',v_booking.id);
end;
$$;

grant execute on function public.update_service_booking_status(uuid,text) to authenticated;

create or replace function public.cancel_service_booking(p_quote_id uuid, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_booking public.service_bookings;
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_booking from public.service_bookings where quote_id = p_quote_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_booking.customer_id <> v_user then raise exception 'You do not own this booking'; end if;
  if v_booking.status in ('completed','cancelled') then raise exception 'This booking cannot be cancelled now'; end if;

  update public.service_bookings set status = 'cancelled', cancelled_at = now(), updated_at = now() where id = v_booking.id;
  update public.service_quotes set booking_status = 'cancelled' where id = p_quote_id;
  update public.service_requests set status = 'cancelled' where id = v_booking.request_id;
  insert into public.notifications(user_id, title, body, type, read)
  values (v_booking.provider_id, 'Booking cancelled', 'The customer cancelled the service booking.', 'booking_cancelled', false);
  return jsonb_build_object('status','cancelled','booking_id',v_booking.id,'reason',v_reason);
end;
$$;

grant execute on function public.cancel_service_booking(uuid,text) to authenticated;

create or replace function public.submit_service_review(
  p_request_id uuid,
  p_provider_id uuid,
  p_rating integer,
  p_comment text default ''
)
returns public.service_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_booking public.service_bookings;
  v_review public.service_reviews;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_rating < 1 or p_rating > 5 then raise exception 'Rating must be between 1 and 5'; end if;
  if length(coalesce(p_comment,'')) > 1000 then raise exception 'Review is too long'; end if;

  select * into v_booking from public.service_bookings
  where request_id = p_request_id and customer_id = v_user and provider_id = p_provider_id and status in ('completed','disputed')
  order by completed_at desc limit 1;
  if not found then raise exception 'You can review a provider only after a completed service'; end if;

  insert into public.service_reviews(request_id, provider_id, customer_id, rating, comment)
  values (p_request_id, p_provider_id, v_user, p_rating, left(trim(coalesce(p_comment,'')),1000))
  returning * into v_review;
  return v_review;
exception
  when unique_violation then raise exception 'You have already reviewed this service';
end;
$$;

grant execute on function public.submit_service_review(uuid,uuid,integer,text) to authenticated;

create or replace function public.get_provider_business_summary(p_provider_id uuid)
returns jsonb
language sql
stable
security invoker
as $$
  select jsonb_build_object(
    'business_given', coalesce(sum(amount), 0),
    'completed_services', count(*),
    'average_job_value', coalesce(avg(amount), 0)
  )
  from public.business_transactions
  where provider_id = p_provider_id and status = 'completed';
$$;

grant execute on function public.get_provider_business_summary(uuid) to authenticated;

-- Ownership/security policies. These policies deliberately keep sensitive
-- service-request data private; providers use the sanitized nearby-request RPC.
alter table public.service_bookings enable row level security;
alter table public.business_transactions enable row level security;

-- Existing applications may already have policies. These names are owned by
-- this migration and are safe to replace on redeploy.
drop policy if exists "customers_read_own_service_requests" on public.service_requests;
drop policy if exists "customers_create_own_service_requests" on public.service_requests;
drop policy if exists "customers_read_own_quotes" on public.service_quotes;
drop policy if exists "providers_read_own_quotes" on public.service_quotes;
drop policy if exists "customers_read_own_bookings" on public.service_bookings;
drop policy if exists "providers_read_own_bookings" on public.service_bookings;
drop policy if exists "customers_read_own_business_transactions" on public.business_transactions;
drop policy if exists "authenticated_read_service_reviews" on public.service_reviews;
drop policy if exists "providers_read_own_business_transactions" on public.business_transactions;

create policy "customers_read_own_service_requests" on public.service_requests
  for select to authenticated using (customer_id = auth.uid());
create policy "customers_create_own_service_requests" on public.service_requests
  for insert to authenticated with check (customer_id = auth.uid());

create policy "customers_read_own_quotes" on public.service_quotes
  for select to authenticated using (
    exists (select 1 from public.service_requests r where r.id = request_id and r.customer_id = auth.uid())
  );
create policy "providers_read_own_quotes" on public.service_quotes
  for select to authenticated using (provider_id = auth.uid());

create policy "customers_read_own_bookings" on public.service_bookings
  for select to authenticated using (customer_id = auth.uid());
create policy "providers_read_own_bookings" on public.service_bookings
  for select to authenticated using (provider_id = auth.uid());

create policy "authenticated_read_service_reviews" on public.service_reviews
  for select to authenticated using (true);

create policy "customers_read_own_business_transactions" on public.business_transactions
  for select to authenticated using (customer_id = auth.uid());
create policy "providers_read_own_business_transactions" on public.business_transactions
  for select to authenticated using (provider_id = auth.uid());

-- Providers must not directly select raw service requests because the raw row
-- can contain the customer's exact address. The nearby RPC exposes only fields
-- required to quote and excludes the address.
drop policy if exists "providers_read_open_service_requests" on public.service_requests;

-- Merchant discovery is public to authenticated users only for verified service
-- providers; unverified/private merchant rows remain inaccessible.
drop policy if exists "authenticated_read_verified_service_providers" on public.merchants;
drop policy if exists "providers_update_own_merchant" on public.merchants;
create policy "authenticated_read_own_merchant" on public.merchants
  for select to authenticated using (id = auth.uid());
create policy "providers_update_own_merchant" on public.merchants
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "authenticated_read_available_services" on public.merchant_services;
create policy "authenticated_read_available_services" on public.merchant_services
  for select to authenticated using (is_available = true or merchant_id = auth.uid());

-- Customers own their saved locations and notifications.
drop policy if exists "customers_manage_own_saved_locations" on public.customer_saved_locations;
create policy "customers_manage_own_saved_locations" on public.customer_saved_locations
  for all to authenticated using (customer_id = auth.uid()) with check (customer_id = auth.uid());

drop policy if exists "users_read_own_notifications" on public.notifications;
create policy "users_read_own_notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "users_update_own_notifications" on public.notifications;
create policy "users_update_own_notifications" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Only backend functions create notifications. No client-side insert policy.

-- Tighten client table privileges. Critical writes happen only through authenticated
-- RPCs above, which validate ownership and perform atomic state transitions.
revoke insert, update, delete on public.service_quotes from authenticated;
grant select on public.service_quotes to authenticated;
revoke insert, update, delete on public.service_bookings from authenticated;
grant select on public.service_bookings to authenticated;
revoke insert, update, delete on public.business_transactions from authenticated;
grant select on public.business_transactions to authenticated;
grant select on public.service_requests to authenticated;
revoke insert, update, delete on public.service_requests from authenticated;
revoke insert, update, delete on public.merchant_services from authenticated;
grant select on public.merchant_services to authenticated;
revoke insert, update, delete on public.merchants from authenticated;
grant select on public.merchants to authenticated;
revoke insert, update, delete on public.service_reviews from authenticated;
grant select on public.service_reviews to authenticated;
revoke insert on public.notifications from authenticated;
grant select, update on public.notifications to authenticated;

comment on table public.business_transactions is
  'Atpeek Services metric: completed service value between customer and provider. This is not Atpeek revenue.';

-- Request photos are private. Customers own their uploads; verified service
-- providers may read only photos attached to eligible nearby service requests.
insert into storage.buckets (id, name, public)
values ('service-request-photos', 'service-request-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "customers_upload_service_request_photos" on storage.objects;
create policy "customers_upload_service_request_photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'service-request-photos'
    and (storage.foldername(name))[1] = 'requests'
    and exists (select 1 from public.service_requests r where r.id::text = (storage.foldername(name))[2] and r.customer_id = auth.uid())
  );

drop policy if exists "customers_read_service_request_photos" on storage.objects;
create policy "customers_read_service_request_photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'service-request-photos'
    and (storage.foldername(name))[1] = 'requests'
    and exists (select 1 from public.service_requests r where r.id::text = (storage.foldername(name))[2] and r.customer_id = auth.uid())
  );

drop policy if exists "providers_read_eligible_service_request_photos" on storage.objects;
create policy "providers_read_eligible_service_request_photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'service-request-photos'
    and exists (
      select 1
      from public.service_requests r
      join public.merchants m on m.id = auth.uid()
      where m.provider_type = 'service'
        and m.verification_status = 'verified'
        and coalesce(m.online, true) = true
        and m.cat = r.category
        and m.lat is not null and m.lng is not null
        and r.lat is not null and r.lng is not null
        and public.atpeek_distance_km(m.lat, m.lng, r.lat, r.lng) <= 60
        and storage.objects.name = any(r.photo_paths)
        and (
          r.status in ('open','quoted')
          or exists (select 1 from public.service_bookings b where b.request_id = r.id and b.provider_id = auth.uid())
        )
    )
  );

drop policy if exists "customers_delete_own_service_request_photos" on storage.objects;
create policy "customers_delete_own_service_request_photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'service-request-photos'
    and (storage.foldername(name))[1] = 'requests'
    and exists (select 1 from public.service_requests r where r.id::text = (storage.foldername(name))[2] and r.customer_id = auth.uid())
  );

-- Merchant payment QR files are private and readable only by the owning merchant.
insert into storage.buckets (id, name, public)
values ('merchant-payment-qr', 'merchant-payment-qr', false)
on conflict (id) do update set public = false;

drop policy if exists "merchants_upload_own_payment_qr" on storage.objects;
create policy "merchants_upload_own_payment_qr" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'merchant-payment-qr'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "merchants_read_own_payment_qr" on storage.objects;
create policy "merchants_read_own_payment_qr" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'merchant-payment-qr'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Reviews are public reputation data, but customer identity is not needed by
-- the client review feed. Restrict table-level column visibility accordingly.
revoke select on public.service_reviews from authenticated;
grant select (id, provider_id, rating, comment, created_at) on public.service_reviews to authenticated;
