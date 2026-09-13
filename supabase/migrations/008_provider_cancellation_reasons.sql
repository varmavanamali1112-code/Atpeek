-- Two real gaps fixed here:
-- 1. Customer cancellation (cancel_service_booking) already asked for and
--    validated a reason, but never actually stored it anywhere - it only
--    echoed it back in the response. Nobody could ever look back and see
--    why a booking was cancelled.
-- 2. Provider cancellation (update_service_booking_status) had no reason
--    concept at all - a provider could cancel a confirmed job with zero
--    explanation required, unlike the customer side.

alter table public.service_bookings add column if not exists cancellation_reason text;
alter table public.service_bookings add column if not exists cancelled_by text check (cancelled_by in ('customer','provider'));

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
  if v_reason = '' then raise exception 'Please enter a reason for cancelling'; end if;
  select * into v_booking from public.service_bookings where quote_id = p_quote_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_booking.customer_id <> v_user then raise exception 'You do not own this booking'; end if;
  if v_booking.status in ('completed','cancelled') then raise exception 'This booking cannot be cancelled now'; end if;

  update public.service_bookings
    set status = 'cancelled', cancelled_at = now(), updated_at = now(),
        cancellation_reason = v_reason, cancelled_by = 'customer'
    where id = v_booking.id;
  update public.service_quotes set booking_status = 'cancelled' where id = p_quote_id;
  update public.service_requests set status = 'cancelled' where id = v_booking.request_id;
  insert into public.notifications(user_id, title, body, type, read)
  values (v_booking.provider_id, 'Booking cancelled', 'The customer cancelled the service booking.', 'booking_cancelled', false);
  return jsonb_build_object('status','cancelled','booking_id',v_booking.id,'reason',v_reason);
end;
$$;

grant execute on function public.cancel_service_booking(uuid,text) to authenticated;

drop function if exists public.update_service_booking_status(uuid,text);
create or replace function public.update_service_booking_status(p_quote_id uuid, p_status text, p_reason text default '')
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
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_status not in ('confirmed','on_the_way','arrived','in_progress','completed','cancelled','disputed') then raise exception 'Invalid booking status'; end if;
  if p_status = 'cancelled' and v_reason = '' then raise exception 'Please enter a reason for cancelling'; end if;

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
        cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
        cancellation_reason = case when p_status = 'cancelled' then v_reason else cancellation_reason end,
        cancelled_by = case when p_status = 'cancelled' then 'provider' else cancelled_by end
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
    values (v_booking.customer_id, 'Booking cancelled', 'Your service booking was cancelled by the provider: ' || v_reason, 'booking_cancelled', false);
  end if;

  return jsonb_build_object('status',p_status,'booking_id',v_booking.id);
end;
$$;

grant execute on function public.update_service_booking_status(uuid,text,text) to authenticated;
