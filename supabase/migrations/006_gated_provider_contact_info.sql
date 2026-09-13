-- Replaces the previous client-side approach (raw select('*') on
-- service_quotes + a separate batch fetch of public provider info,
-- merged in the browser). That approach could never safely reveal a
-- provider's phone/address only after acceptance, because gating a
-- privacy-sensitive field in the CLIENT is not real security - anyone
-- could call the underlying RPC directly and get every provider's phone
-- regardless of quote status. This does the gating in SQL itself, the
-- same principle already used elsewhere (r.address only shown to
-- providers once a quote is accepted, in get_provider_quotes).
create or replace function public.get_quotes_for_request(p_request_id uuid)
returns table (
  id uuid,
  request_id uuid,
  provider_id uuid,
  price numeric,
  message text,
  status text,
  booking_status text,
  created_at timestamptz,
  provider_name text,
  provider_cat_label text,
  provider_phone text,
  provider_address text
)
language sql
stable
security definer
set search_path = public
as $$
  select q.id, q.request_id, q.provider_id, q.price, q.message, q.status, q.booking_status, q.created_at,
         m.name as provider_name,
         m.cat_label as provider_cat_label,
         case when q.status = 'accepted' then m.phone else null end as provider_phone,
         case when q.status = 'accepted' then m.address else null end as provider_address
  from public.service_quotes q
  join public.merchants m on m.id = q.provider_id
  join public.service_requests r on r.id = q.request_id
  where q.request_id = p_request_id and r.customer_id = auth.uid()
  order by q.created_at desc;
$$;

grant execute on function public.get_quotes_for_request(uuid) to authenticated;
