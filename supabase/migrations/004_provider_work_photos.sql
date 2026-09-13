-- Adds storage for the BDA-collected onboarding photos (provider photo,
-- team/equipment photos, past-work portfolio) that founder-approve-visit
-- now copies over from Hub's separate project. Previously these existed
-- only in Hub's own storage bucket and were invisible to Supply's app and
-- its customers no matter how good the photos were.

alter table public.merchants add column if not exists work_photo_paths text[] default '{}';

insert into storage.buckets (id, name, public)
values ('merchant-work-photos', 'merchant-work-photos', false)
on conflict (id) do update set public = false;

-- Only verified service providers' own photos are readable, and only by
-- authenticated users (customers browsing profiles) - never by anonymous
-- requests. Nothing customer- or provider-facing ever writes to this
-- bucket directly; it's populated exclusively by founder-approve-visit
-- using the service role, copying from Hub's already-approved onboarding
-- photos, so there's deliberately no insert/update policy for regular
-- authenticated users here at all.
drop policy if exists "authenticated_read_verified_provider_work_photos" on storage.objects;
create policy "authenticated_read_verified_provider_work_photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'merchant-work-photos'
    and exists (
      select 1 from public.merchants m
      where m.id::text = (storage.foldername(name))[1]
        and m.provider_type = 'service'
        and m.verification_status = 'verified'
    )
  );

-- Extend the existing public-profile RPC to include the work photo paths,
-- rather than requiring a second round-trip just to fetch them.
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
      'slug', m.slug,
      'work_photo_paths', coalesce(m.work_photo_paths, '{}')
    )
  else null end
  from public.merchants m where m.id = p_provider_id;
$$;

grant execute on function public.get_public_service_provider(uuid) to authenticated;

-- Aggregated rating summary, so the profile view can show "4.8 (23 reviews)"
-- without the client having to fetch and average every individual review.
create or replace function public.get_provider_rating_summary(p_provider_id uuid)
returns jsonb
language sql
stable
security invoker
as $$
  select jsonb_build_object(
    'average_rating', coalesce(round(avg(rating)::numeric, 1), 0),
    'review_count', count(*)
  )
  from public.service_reviews
  where provider_id = p_provider_id;
$$;

grant execute on function public.get_provider_rating_summary(uuid) to authenticated;
