-- ============================================================
-- KHELAYON: banner studio storage, quotas & admin additions
-- STATUS: DRAFT — run on the TEST Supabase project first (after 0026–0028).
--
-- 1. tournaments.banner_config (studio design) + banner_thumb_url (card
--    thumbnail) — metadata only; image binaries stay in Storage.
-- 2. Per-tournament storage paths: media/tournaments/{tournament_id}/… is
--    writable only by managers of THAT tournament (definer function + a
--    storage policy). Own-user folders keep working (avatars, orgs, old
--    banners, create-flow uploads before the row exists).
-- 3. assert_storage_quota(): per-plan storage limits (plans.limits
--    storage_mb) enforced on the server before every upload.
-- 4. admin_storage_stats(): real storage consumption per folder class.
-- 5. admin_organizations(): org list for the admin area.
-- 6. admin_bootstrap_state(): whether the one-time Super Admin bootstrap
--    is still open (platform_admins empty).
-- ============================================================

-- ============================================================
-- 1. Banner metadata
-- ============================================================

alter table public.tournaments
  add column if not exists banner_config jsonb,
  add column if not exists banner_thumb_url text;

-- ============================================================
-- 2. Per-tournament storage policies
-- ============================================================

create or replace function public.media_tournament_writable(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_folder text;
  v_id uuid;
begin
  -- Path shape: tournaments/{folder}/{file}. The folder is either a
  -- tournament id (per-tournament media) or a user id (create-flow and
  -- legacy uploads).
  v_folder := split_part(p_path, '/', 2);
  if v_folder = '' then
    return false;
  end if;
  if v_folder = coalesce(auth.uid()::text, '') then
    return true;
  end if;
  begin
    v_id := v_folder::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  if v_id = auth.uid() then
    return true;
  end if;
  return exists (
    select 1 from public.tournaments t
      where t.id = v_id
        and (
          t.created_by = auth.uid()
          or exists (
            select 1 from public.role_assignments ra
              where ra.user_id = auth.uid()
                and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
          )
        )
  );
end;
$$;

revoke all on function public.media_tournament_writable(text) from public, anon;
grant execute on function public.media_tournament_writable(text) to authenticated;

do $$
begin
  begin
    create policy media_tournament_write on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'media'
        and (storage.foldername(name))[1] = 'tournaments'
        and public.media_tournament_writable(name)
      );
  exception when insufficient_privilege or duplicate_object then
    raise notice 'media_tournament_write not created (create via Storage → Policies): %', sqlerrm;
  end;
  begin
    create policy media_tournament_update on storage.objects
      for update to authenticated
      using (
        bucket_id = 'media'
        and (storage.foldername(name))[1] = 'tournaments'
        and public.media_tournament_writable(name)
      )
      with check (
        bucket_id = 'media'
        and (storage.foldername(name))[1] = 'tournaments'
        and public.media_tournament_writable(name)
      );
  exception when insufficient_privilege or duplicate_object then
    raise notice 'media_tournament_update not created (create via Storage → Policies): %', sqlerrm;
  end;
  begin
    create policy media_tournament_delete on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'media'
        and (storage.foldername(name))[1] = 'tournaments'
        and public.media_tournament_writable(name)
      );
  exception when insufficient_privilege or duplicate_object then
    raise notice 'media_tournament_delete not created (create via Storage → Policies): %', sqlerrm;
  end;
end;
$$;

-- ============================================================
-- 3. Per-plan storage quota
-- ============================================================

create or replace function public.assert_storage_quota(p_bytes bigint)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ent jsonb;
  v_limit_mb numeric;
  v_used bigint := 0;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'You must be signed in';
  end if;

  v_ent := public.my_entitlements(v_uid);
  v_limit_mb := coalesce((v_ent->'limits'->>'storage_mb')::numeric, 100);

  -- Bytes already stored under this user's own folder and their managed
  -- tournaments' folders.
  select coalesce(sum((o.metadata->>'size')::bigint), 0) into v_used
    from storage.objects o
   where o.bucket_id = 'media'
     and (
       (storage.foldername(o.name))[2] = v_uid::text
       or (storage.foldername(o.name))[2] in (
            select t.id::text from public.tournaments t where t.created_by = v_uid
          )
     );

  if v_used + p_bytes > v_limit_mb * 1024 * 1024 then
    raise exception 'Storage limit reached for your plan (%s MB). Delete old media or upgrade.', v_limit_mb;
  end if;
end;
$$;

revoke all on function public.assert_storage_quota(bigint) from public, anon;
grant execute on function public.assert_storage_quota(bigint) to authenticated;

-- ============================================================
-- 4. Admin: storage consumption
-- ============================================================

create or replace function public.admin_storage_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  select jsonb_build_object(
    'total_bytes', coalesce(sum((metadata->>'size')::bigint), 0),
    'file_count', count(*),
    'banner_bytes', coalesce(sum((metadata->>'size')::bigint) filter (where name like '%/banner-%'), 0),
    'banner_count', count(*) filter (where name like '%/banner-%'),
    'thumb_bytes', coalesce(sum((metadata->>'size')::bigint) filter (where name like '%/thumb-%'), 0),
    'thumb_count', count(*) filter (where name like '%/thumb-%'),
    'org_logo_bytes', coalesce(sum((metadata->>'size')::bigint) filter (where (storage.foldername(name))[1] = 'orgs'), 0),
    'org_logo_count', count(*) filter (where (storage.foldername(name))[1] = 'orgs'),
    'avatar_bytes', coalesce(sum((metadata->>'size')::bigint) filter (where (storage.foldername(name))[1] = 'avatars'), 0),
    'avatar_count', count(*) filter (where (storage.foldername(name))[1] = 'avatars'),
    'other_media_bytes', coalesce(sum((metadata->>'size')::bigint) filter (
      where name not like '%/banner-%' and name not like '%/thumb-%'
        and (storage.foldername(name))[1] not in ('orgs', 'avatars')), 0),
    'other_media_count', count(*) filter (
      where name not like '%/banner-%' and name not like '%/thumb-%'
        and (storage.foldername(name))[1] not in ('orgs', 'avatars'))
  ) into v
  from storage.objects where bucket_id = 'media';
  return v;
end;
$$;

revoke all on function public.admin_storage_stats() from public, anon;
grant execute on function public.admin_storage_stats() to authenticated;

-- ============================================================
-- 5. Admin: organizations list
-- ============================================================

create or replace function public.admin_organizations(p_query text default '', p_limit int default 30, p_offset int default 0)
returns table (
  organization_id uuid,
  name text,
  type text,
  created_at timestamptz,
  owner_email text,
  member_count bigint,
  tournament_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  return query
  select o.id, o.name, o.type, o.created_at,
         u.email::text as owner_email,
         (select count(*) from public.organization_members m where m.organization_id = o.id) as member_count,
         (select count(*) from public.tournaments t where t.organization_id = o.id) as tournament_count
    from public.organizations o
    left join auth.users u on u.id = o.created_by
   where p_query = ''
      or o.name ilike '%' || p_query || '%'
      or coalesce(u.email, '') ilike '%' || p_query || '%'
   order by o.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_organizations(text, int, int) from public, anon;
grant execute on function public.admin_organizations(text, int, int) to authenticated;

-- ============================================================
-- 6. Super Admin bootstrap state (one-time flow)
-- ============================================================

create or replace function public.admin_bootstrap_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  -- Anyone signed in may learn ONLY whether the bootstrap is still open.
  return jsonb_build_object(
    'bootstrap_open', not exists (select 1 from public.platform_admins),
    'admin_count', (select count(*) from public.platform_admins)
  );
end;
$$;

revoke all on function public.admin_bootstrap_state() from public, anon;
grant execute on function public.admin_bootstrap_state() to authenticated;

-- The bootstrap write itself runs from a server action that verifies the
-- deployment secret (ADMIN_BOOTSTRAP_SECRET env) AND that no admin exists.
create or replace function public.admin_bootstrap_grant(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.platform_admins) then
    raise exception 'Bootstrap is closed: a Super Admin already exists';
  end if;
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'Unknown account';
  end if;
  if p_user <> auth.uid() then
    raise exception 'You can only initialize the account you are signed in as';
  end if;
  insert into public.platform_admins (user_id, granted_by, note)
  values (p_user, p_user, 'first Super Admin (bootstrap)');
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (p_user, 'admin.bootstrap_first_super_admin', 'user', p_user,
          jsonb_build_object('bootstrap', true), now());
end;
$$;

revoke all on function public.admin_bootstrap_grant(uuid) from public, anon;
grant execute on function public.admin_bootstrap_grant(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- Reports & moderation tables (new — nothing existed to reuse). A user files
-- a report; only platform admins see or resolve them (via the RPCs below).
-- ---------------------------------------------------------------------------

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.matches_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  match_id uuid not null references public.matches(id) on delete cascade,
  category text not null default 'other' check (category in ('wrong_result', 'misconduct', 'other')),
  reason text not null check (char_length(reason) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists reports_reporter_idx on public.reports (reporter_id, created_at desc);
create index if not exists reports_status_idx on public.reports (status);
create index if not exists matches_reports_match_idx on public.matches_reports (match_id, created_at desc);
create index if not exists matches_reports_status_idx on public.matches_reports (status);

alter table public.reports enable row level security;
alter table public.matches_reports enable row level security;

drop policy if exists "reports: file own" on public.reports;
create policy "reports: file own" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());
drop policy if exists "reports: see own" on public.reports;
create policy "reports: see own" on public.reports for select to authenticated
  using (reporter_id = auth.uid());
drop policy if exists "matches_reports: file own" on public.matches_reports;
create policy "matches_reports: file own" on public.matches_reports for insert to authenticated
  with check (reporter_id = auth.uid());
drop policy if exists "matches_reports: see own" on public.matches_reports;
create policy "matches_reports: see own" on public.matches_reports for select to authenticated
  using (reporter_id = auth.uid());
-- No update/delete policies: moderation happens through the admin RPCs only.

grant select, insert on table public.reports to authenticated;
grant select, insert on table public.matches_reports to authenticated;

-- Admin list helpers: role-filtered users, subscriptions, reports/moderation.
-- ---------------------------------------------------------------------------

-- Users by role: 'all' | 'organizer' (owns organizations) | 'player' (rest).
create or replace function public.admin_users_filtered(
  p_query text default '',
  p_role text default 'all',
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  user_id uuid, email text, display_name text, created_at timestamptz,
  is_admin boolean, is_suspended boolean, plan text, is_premium boolean,
  subscription_status text, org_count bigint, tournament_count bigint,
  last_activity timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select * from public.admin_users(p_query, greatest(p_limit, 0) + greatest(p_offset, 0), 0) u
   where p_role = 'all'
      or (p_role = 'organizer' and u.org_count > 0)
      or (p_role = 'player' and u.org_count = 0)
   order by u.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
$$;

create or replace function public.admin_subscriptions_list(
  p_query text default '',
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  subscription_id uuid,
  owner_kind text,
  owner_user_id uuid,
  owner_organization_id uuid,
  owner_label text,
  plan text,
  status text,
  current_period_end timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  return query
  select s.id,
         case when s.owner_organization_id is not null then 'organization' else 'user' end,
         s.owner_user_id,
         s.owner_organization_id,
         case
           when s.owner_organization_id is not null then coalesce(o.name, '')
           else coalesce(pr.display_name, u.email::text, '')
         end as owner_label,
         s.plan_code, s.status, s.ends_at, s.created_at
    from public.subscriptions s
    left join public.organizations o on o.id = s.owner_organization_id
    left join auth.users u on u.id = s.owner_user_id
    left join public.profiles pr on pr.id = s.owner_user_id
   where p_query = ''
      or coalesce(o.name, '') ilike '%' || p_query || '%'
      or coalesce(pr.display_name, '') ilike '%' || p_query || '%'
      or coalesce(u.email::text, '') ilike '%' || p_query || '%'
   order by s.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.admin_reports(p_limit int default 30, p_offset int default 0)
returns table (
  report_id uuid,
  kind text,          -- 'user' | 'match'
  reported_user_id uuid,
  reported_label text,
  match_id uuid,
  match_label text,
  category text,
  reason text,
  status text,
  reporter_id uuid,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  return query
  (
    select r.id, 'user'::text, r.reported_user_id,
           coalesce(pr.display_name, '')::text,
           null::uuid, null::text,
           null::text, r.reason, r.status, r.reporter_id, r.created_at
      from public.reports r
      left join public.profiles pr on pr.id = r.reported_user_id
    union all
    select mr.id, 'match'::text, mr.reported_user_id,
           null::text,
           mr.match_id,
           (select t.name || ' · match #' || coalesce(m.match_no::text, '?')
              from public.matches m join public.tournaments t on t.id = m.tournament_id
             where m.id = mr.match_id)::text,
           mr.category, mr.reason, mr.status, mr.reporter_id, mr.created_at
      from public.matches_reports mr
  )
  order by created_at desc
  limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.admin_resolve_report(
  p_report_id uuid,
  p_kind text,      -- 'user' | 'match'
  p_status text     -- 'resolved' | 'dismissed'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Bad status';
  end if;
  if p_kind = 'user' then
    update public.reports set status = p_status where id = p_report_id;
  elsif p_kind = 'match' then
    update public.matches_reports set status = p_status where id = p_report_id;
  else
    raise exception 'Bad kind';
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'admin.report_' || p_status, p_kind, p_report_id, jsonb_build_object('status', p_status), now());
end;
$$;

revoke all on function public.admin_users_filtered(text, text, int, int) from public, anon;
grant execute on function public.admin_users_filtered(text, text, int, int) to authenticated;
revoke all on function public.admin_subscriptions_list(text, int, int) from public, anon;
grant execute on function public.admin_subscriptions_list(text, int, int) to authenticated;
revoke all on function public.admin_reports(int, int) from public, anon;
grant execute on function public.admin_reports(int, int) to authenticated;
revoke all on function public.admin_resolve_report(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text, text) to authenticated;
