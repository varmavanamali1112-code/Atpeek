-- Fixes a verified gap found during audit: the client (src/supabase/data.js)
-- calls supabase.rpc('record_sale', ...) and supabase.rpc('toggle_store_exclusivity', ...)
-- and the code comments there explicitly claim these are "real Postgres
-- functions... tested directly" - but neither function is defined anywhere
-- in 001_services_security_and_business.sql or any other file in the
-- project. Every call to SalesScreen's "record sale" action would fail
-- outright with "function public.record_sale does not exist".
--
-- IMPORTANT - toggle_store_exclusivity below scopes the "one exclusive
-- shop per category" rule to CATEGORY ONLY, with no geographic radius,
-- because no radius value exists anywhere in this project to safely reuse
-- and one was never specified. The app's own login-screen marketing copy
-- ("Regional exclusivity means your shop stands out - before anyone else
-- nearby does") suggests geography was intended to matter. If a specific
-- radius (e.g. within X km) is the actual intended rule, this function
-- needs that number before it matches the real business intent - flagging
-- this rather than guessing a radius for a rule with real financial
-- consequences for merchants who pay for exclusivity.

-- Audit finding: policies exist in 001 for 9 tables, but only
-- service_bookings and business_transactions have an explicit ENABLE ROW
-- LEVEL SECURITY statement in that file. If any of the other 7 don't
-- already have RLS enabled from earlier work, their policies are
-- currently silent no-ops and the table is fully open to any authenticated
-- (or possibly anonymous) request. ENABLE ROW LEVEL SECURITY is safe to
-- run even if already enabled - this is a zero-cost safety net, not a
-- guess about what's already there.
alter table public.service_requests enable row level security;
alter table public.service_quotes enable row level security;
alter table public.service_reviews enable row level security;
alter table public.merchants enable row level security;
alter table public.merchant_services enable row level security;
alter table public.customer_saved_locations enable row level security;
alter table public.notifications enable row level security;
alter table public.service_bookings enable row level security;
alter table public.business_transactions enable row level security;

create or replace function public.record_sale(p_merchant_id uuid, p_items jsonb, p_total numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_item jsonb;
  v_current_stock numeric;
  v_sale_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_user <> p_merchant_id then raise exception 'You can only record sales for your own store'; end if;
  if p_total <= 0 then raise exception 'Sale total must be greater than zero'; end if;

  -- Lock and validate every item's stock BEFORE deducting anything, so a
  -- multi-item sale can never partially succeed (some stock deducted,
  -- then failing partway through on a later item leaves inventory wrong).
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select stock into v_current_stock
    from public.merchant_inventory
    where id = (v_item->>'item_id')::uuid and merchant_id = p_merchant_id
    for update;
    if not found then
      raise exception 'One of the items in this sale no longer exists in your inventory';
    end if;
    if v_current_stock < (v_item->>'qty')::numeric then
      raise exception 'Not enough stock for %: only % left', v_item->>'name', v_current_stock;
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    update public.merchant_inventory
      set stock = stock - (v_item->>'qty')::numeric
      where id = (v_item->>'item_id')::uuid and merchant_id = p_merchant_id;
  end loop;

  insert into public.merchant_sales(merchant_id, items, total)
  values (p_merchant_id, p_items, p_total)
  returning id into v_sale_id;

  return jsonb_build_object('sale_id', v_sale_id, 'total', p_total);
end;
$$;

grant execute on function public.record_sale(uuid, jsonb, numeric) to authenticated;

create or replace function public.toggle_store_exclusivity(p_merchant_id uuid, p_make_exclusive boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_cat text;
  v_conflict record;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_user <> p_merchant_id then raise exception 'You can only change your own store''s exclusivity'; end if;

  select cat into v_cat from public.merchants where id = p_merchant_id for update;
  if not found then raise exception 'Store not found'; end if;

  if p_make_exclusive then
    -- Category-only scoping - see migration header note on geographic radius.
    select id, name into v_conflict
    from public.merchants
    where cat = v_cat and exclusive = true and id <> p_merchant_id
    limit 1;

    if found then
      return jsonb_build_object('blocked', true, 'conflict_name', v_conflict.name);
    end if;
  end if;

  update public.merchants set exclusive = p_make_exclusive where id = p_merchant_id;
  return jsonb_build_object('blocked', false, 'conflict_name', null);
end;
$$;

grant execute on function public.toggle_store_exclusivity(uuid, boolean) to authenticated;
