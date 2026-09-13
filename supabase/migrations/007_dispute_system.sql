-- Real dispute system. Previously 'disputed' only existed as an allowed
-- value in update_service_booking_status's validation list - nothing ever
-- actually set it, and there was no way to capture why a job was disputed
-- at all. This adds a real record with a reason, description, and its own
-- resolution lifecycle, separate from the job's own status.

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.service_bookings(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  provider_id uuid not null references auth.users(id) on delete restrict,
  reason text not null,
  description text not null,
  photo_paths text[] not null default '{}',
  status text not null default 'open' check (status in ('open','under_review','resolved','closed')),
  resolution_notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index if not exists disputes_booking_unique_idx on public.disputes (booking_id);
create index if not exists disputes_customer_idx on public.disputes (customer_id, created_at desc);
create index if not exists disputes_provider_idx on public.disputes (provider_id, created_at desc);

alter table public.disputes enable row level security;

drop policy if exists "customers_read_own_disputes" on public.disputes;
create policy "customers_read_own_disputes" on public.disputes
  for select to authenticated using (customer_id = auth.uid());

drop policy if exists "providers_read_own_disputes" on public.disputes;
create policy "providers_read_own_disputes" on public.disputes
  for select to authenticated using (provider_id = auth.uid());

-- No insert/update policy for regular users at all - disputes are only
-- ever created through create_dispute below (which validates ownership
-- and the booking's real state), and resolution status is only ever
-- meant to change through a future admin/Hub-side action, never directly
-- by the customer or provider who are parties to the dispute itself.
-- "Do not allow users to manipulate dispute outcomes."
revoke insert, update, delete on public.disputes from authenticated;
grant select on public.disputes to authenticated;

create or replace function public.create_dispute(
  p_quote_id uuid,
  p_reason text,
  p_description text,
  p_photo_paths text[] default '{}'
)
returns public.disputes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_booking public.service_bookings;
  v_dispute public.disputes;
  v_valid_reasons text[] := array['not_completed','quality_issue','provider_issue','incorrect_completion','quote_mismatch','other'];
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not (p_reason = any(v_valid_reasons)) then raise exception 'Invalid dispute reason'; end if;
  if trim(coalesce(p_description,'')) = '' then raise exception 'Please describe the problem'; end if;
  if length(p_description) > 2000 then raise exception 'Description is too long'; end if;
  if array_length(coalesce(p_photo_paths,'{}'),1) is not null and array_length(p_photo_paths,1) > 5 then
    raise exception 'Maximum 5 photos allowed';
  end if;

  select * into v_booking from public.service_bookings where quote_id = p_quote_id for update;
  if not found then raise exception 'This quote has no associated booking'; end if;
  if v_booking.customer_id <> v_user then raise exception 'You can only report a problem on your own booking'; end if;
  if v_booking.status not in ('completed','in_progress') then
    raise exception 'A problem can only be reported on a job that is in progress or completed';
  end if;

  insert into public.disputes(booking_id, customer_id, provider_id, reason, description, photo_paths)
  values (v_booking.id, v_user, v_booking.provider_id, p_reason, left(trim(p_description),2000), coalesce(p_photo_paths,'{}'))
  returning * into v_dispute;

  update public.service_bookings set status = 'disputed', updated_at = now() where id = v_booking.id;
  update public.service_quotes set booking_status = 'disputed' where id = p_quote_id;

  insert into public.notifications(user_id, title, body, type, read)
  values (v_booking.provider_id, 'A problem was reported', 'The customer reported a problem with a completed job. Our team will review it.', 'dispute_opened', false);

  return v_dispute;
exception
  when unique_violation then raise exception 'A dispute has already been filed for this booking';
end;
$$;

grant execute on function public.create_dispute(uuid,text,text,text[]) to authenticated;

-- Dispute photos - same ownership pattern as service-request-photos:
-- customer who filed it can upload/read, the provider named in the
-- dispute can read (not upload), nobody else.
insert into storage.buckets (id, name, public)
values ('dispute-photos', 'dispute-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "customers_upload_own_dispute_photos" on storage.objects;
create policy "customers_upload_own_dispute_photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'dispute-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "customers_read_own_dispute_photos" on storage.objects;
create policy "customers_read_own_dispute_photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'dispute-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "providers_read_disputed_photos" on storage.objects;
create policy "providers_read_disputed_photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'dispute-photos'
    and exists (
      select 1 from public.disputes d
      where d.provider_id = auth.uid()
        and (storage.foldername(name))[1] = d.customer_id::text
    )
  );
