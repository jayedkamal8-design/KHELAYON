-- ---------------------------------------------------------------------------
-- 0012: organizer profile, organization branding, tournament branding.
-- P1 of the final product plan. Everything is guarded (`if not exists`) so a
-- base schema that already carries any of these columns cannot break the run,
-- and new column grants are explicit because the base schema grants
-- UPDATE column-by-column (lesson from 0013).
--
-- profiles:   avatar, bio, location, contact + privacy control, social links
-- organizations: logo, location, description (the public organizer page)
-- tournaments: banner + logo (public hub and explore cards)
-- storage:    one public `media` bucket; uploads only into the caller's own
--             folder (avatars/{uid}, orgs/{uid}, tournaments/{uid})
-- public_organizer(org): safe public read — only for organizations that own
--             at least one PUBLISHED tournament; contact details only when
--             the owner set contact_visibility = 'public'.
-- ---------------------------------------------------------------------------

-- 1. profiles ----------------------------------------------------------------
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists location text;
alter table public.profiles add column if not exists contact_email text;
alter table public.profiles add column if not exists contact_phone text;
alter table public.profiles add column if not exists contact_visibility text not null default 'private';
alter table public.profiles add column if not exists facebook_url text;
alter table public.profiles add column if not exists instagram_url text;
alter table public.profiles add column if not exists youtube_url text;
alter table public.profiles add column if not exists website_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_contact_visibility_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_contact_visibility_check
      check (contact_visibility in ('private', 'public'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_bio_length_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_bio_length_check
      check (bio is null or char_length(bio) <= 500);
  end if;
end $$;

comment on column public.profiles.contact_visibility is
  'private (default): contact never leaves the organizer screens. public: shown on the public organizer page.';

-- 2. organizations -----------------------------------------------------------
alter table public.organizations add column if not exists logo_url text;
alter table public.organizations add column if not exists location text;
alter table public.organizations add column if not exists description text;

-- 3. tournaments branding ----------------------------------------------------
alter table public.tournaments add column if not exists banner_url text;
alter table public.tournaments add column if not exists logo_url text;

-- 4. explicit grants (base schema grants column-by-column, so new columns
--    would be unusable without this — lesson from 0013). Table-level grants
--    are additive and cover all current and future columns; RLS still limits
--    every row to its owner.
grant select, update on public.profiles to authenticated;
grant select, update on public.organizations to authenticated;
grant select, update on public.tournaments to authenticated;

-- 5. storage: public media bucket with per-user folders ----------------------
-- NOTE: no `alter table storage.objects` here — Supabase runs the SQL editor
-- as `postgres`, which does not own storage.objects (42501), and RLS is
-- already enabled on it by default. Each policy create is guarded so one
-- ownership hiccup cannot abort the rest; verify with the pg_policies query
-- in the pull request / hand-off notes after running.
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'media_public_read'
  ) then
    begin
      create policy media_public_read on storage.objects
        for select using (bucket_id = 'media');
    exception when insufficient_privilege then
      raise notice 'media_public_read not created: %', sqlerrm;
    end;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'media_insert_own_folder'
  ) then
    begin
      create policy media_insert_own_folder on storage.objects
        for insert to authenticated
        with check (
          bucket_id = 'media'
          and (storage.foldername(name))[1] in ('avatars', 'orgs', 'tournaments')
          and (storage.foldername(name))[2] = auth.uid()::text
        );
    exception when insufficient_privilege then
      raise notice 'media_insert_own_folder not created: %', sqlerrm;
    end;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'media_update_own_folder'
  ) then
    begin
      create policy media_update_own_folder on storage.objects
        for update to authenticated
        using (
          bucket_id = 'media'
          and (storage.foldername(name))[2] = auth.uid()::text
        )
        with check (
          bucket_id = 'media'
          and (storage.foldername(name))[2] = auth.uid()::text
        );
    exception when insufficient_privilege then
      raise notice 'media_update_own_folder not created: %', sqlerrm;
    end;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'media_delete_own_folder'
  ) then
    begin
      create policy media_delete_own_folder on storage.objects
        for delete to authenticated
        using (
          bucket_id = 'media'
          and (storage.foldername(name))[2] = auth.uid()::text
        );
    exception when insufficient_privilege then
      raise notice 'media_delete_own_folder not created: %', sqlerrm;
    end;
  end if;
end $$;

-- 6. public organizer read ---------------------------------------------------
do $$
declare
  v_args text;
begin
  select pg_get_function_identity_arguments(p.oid)
    into v_args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'public_organizer';
  if v_args is not null then
    execute format('drop function public.public_organizer(%s)', v_args);
  end if;
end $$;

create function public_organizer(p_org_id uuid)
returns table (
  org_id                uuid,
  org_name              text,
  org_logo_url          text,
  org_location          text,
  org_description       text,
  organizer_name        text,
  organizer_avatar_url  text,
  organizer_bio         text,
  contact_email         text,
  contact_phone         text,
  facebook_url          text,
  instagram_url         text,
  youtube_url           text,
  website_url           text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.id,
    o.name,
    o.logo_url,
    o.location,
    o.description,
    coalesce(p.display_name, 'The organizer'),
    p.avatar_url,
    p.bio,
    case when p.contact_visibility = 'public' then p.contact_email end,
    case when p.contact_visibility = 'public' then p.contact_phone end,
    p.facebook_url,
    p.instagram_url,
    p.youtube_url,
    p.website_url
  from organizations o
  left join profiles p on p.id = o.created_by
  where o.id = p_org_id
    and exists (
      select 1 from tournaments t
      where t.organization_id = o.id
        and t.status = 'published'
    )
$$;

revoke execute on function public.public_organizer(uuid) from public;
grant execute on function public.public_organizer(uuid) to anon, authenticated, service_role;
