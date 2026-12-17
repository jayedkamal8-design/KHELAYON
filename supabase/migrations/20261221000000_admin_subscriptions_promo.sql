-- ============================================================
-- KHELAYON: platform admin, subscriptions & the 30-day launch promo
-- STATUS: DRAFT — run on the TEST Supabase project first.
--
-- 1. platform_admins      explicit trusted allowlist (SQL-editor grants only)
-- 2. is_platform_admin()  membership check used by every admin function
-- 3. plans                configurable prices / limits / feature flags
-- 4. subscriptions        user- or org-owned plan records
-- 5. platform_promo       ONE global promotion window (30 days), not per user
-- 6. my_entitlements()    server-side plan resolution (promo > sub > free)
-- 7. admin RPCs           stats, users, tournaments, grants, suspends,
--                         plan edits, promo controls, tournament moderation
-- 8. delete_tournament()  owner/admin deletion with safeguards + audit
-- 9. profiles.suspended_at / suspended_reason (account suspension)
--
-- Security model: becoming admin is ONLY possible by running
-- grant_platform_admin() in the Supabase SQL editor (postgres role). No
-- profile field, request or client action can grant it. Every admin RPC is
-- SECURITY DEFINER, checks is_platform_admin() (or tournament ownership for
-- delete_tournament) and is revoked from anon/public.
-- ============================================================

-- ============================================================
-- 1. Trusted admin allowlist
-- ============================================================

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_by uuid,
  granted_at timestamptz not null default now(),
  note text
);

alter table public.platform_admins enable row level security;
-- No policies on purpose: nothing in the app can read or write this table
-- through PostgREST. Only SECURITY DEFINER functions below use it.

-- Operator helpers. Execute in the Supabase SQL editor as postgres:
--   select public.grant_platform_admin('founder@example.com');
--   select public.revoke_platform_admin('founder@example.com');
create or replace function public.grant_platform_admin(p_email text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'No user with email %', p_email;
  end if;
  insert into public.platform_admins (user_id, granted_by, note)
  values (v_user, null, nullif(trim(p_note), ''))
  on conflict (user_id) do update set note = excluded.note;
end;
$$;

create or replace function public.revoke_platform_admin(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'No user with email %', p_email;
  end if;
  delete from public.platform_admins where user_id = v_user;
end;
$$;

revoke all on function public.grant_platform_admin(text, text) from public, anon, authenticated;
revoke all on function public.revoke_platform_admin(text) from public, anon, authenticated;

create or replace function public.is_platform_admin(p_user uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins a
      where a.user_id = coalesce(p_user, auth.uid())
  );
$$;

grant execute on function public.is_platform_admin(uuid) to authenticated, anon;

-- ============================================================
-- 2. Account suspension columns
-- ============================================================

alter table public.profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

-- ============================================================
-- 3. Plans (prices / limits / features are data, not code)
-- ============================================================

create table if not exists public.plans (
  code text primary key,
  name text not null,
  tagline text not null default '',
  price_monthly numeric(12, 2) not null default 0,
  price_yearly numeric(12, 2) not null default 0,
  currency text not null default 'BDT',
  audience text not null default 'organizer', -- 'player' | 'organizer' | 'organization'
  limits jsonb not null default '{}'::jsonb,
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;
drop policy if exists plans_read_all on public.plans;
create policy plans_read_all on public.plans for select using (true);
-- Writes happen only through admin RPCs (SECURITY DEFINER).

insert into public.plans (code, name, tagline, price_monthly, price_yearly, audience, limits, features, sort_order) values
  ('player_free', 'Player', 'Follow the game for free', 0, 0, 'player',
   '{"follows": true}'::jsonb,
   '{"player_profile": true, "tournament_discovery": true, "tournament_registration": true, "follow_matches": true, "view_statistics": true}'::jsonb,
   10),
  ('organizer_free', 'Organizer Free', 'Everything you need to start', 0, 0, 'organizer',
   '{"max_active_tournaments": 2, "scorekeepers": 1, "storage_mb": 100, "participants": 128}'::jsonb,
   '{"basic_tournament_creation": true, "round_robin": true, "single_elimination": true, "online_registration": true, "participant_management": true, "fixtures_scheduling": true, "basic_live_scoring": true, "results_standings": true, "basic_media_studio": true}'::jsonb,
   20),
  ('organizer_pro', 'Organizer Pro', 'For serious organizers', 499, 4990, 'organizer',
   '{"max_active_tournaments": 15, "scorekeepers": 10, "storage_mb": 2048, "participants": 2048}'::jsonb,
   '{"basic_tournament_creation": true, "round_robin": true, "single_elimination": true, "groups": true, "online_registration": true, "participant_management": true, "fixtures_scheduling": true, "basic_live_scoring": true, "advanced_match_statistics": true, "multiple_scorekeepers": true, "custom_branding": true, "advanced_media_studio": true, "exportable_reports": true, "registration_payment_reports": true, "results_standings": true, "priority_support": true}'::jsonb,
   30),
  ('organization', 'Organization', 'Clubs, leagues and schools', 1499, 14990, 'organization',
   '{"max_active_tournaments": 30, "scorekeepers": 50, "storage_mb": 10240, "participants": 10000}'::jsonb,
   '{"basic_tournament_creation": true, "round_robin": true, "single_elimination": true, "groups": true, "online_registration": true, "participant_management": true, "fixtures_scheduling": true, "basic_live_scoring": true, "advanced_match_statistics": true, "multiple_scorekeepers": true, "custom_branding": true, "advanced_media_studio": true, "exportable_reports": true, "registration_payment_reports": true, "results_standings": true, "priority_support": true, "multiple_organizers": true, "shared_workspace": true, "advanced_role_permissions": true, "organization_branding": true, "advanced_analytics": true, "centralized_management": true}'::jsonb,
   40)
on conflict (code) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  price_monthly = excluded.price_monthly,
  price_yearly = excluded.price_yearly,
  audience = excluded.audience,
  limits = excluded.limits,
  features = excluded.features,
  updated_at = now();

-- ============================================================
-- 4. Subscriptions
-- ============================================================

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users (id) on delete cascade,
  owner_organization_id uuid references public.organizations (id) on delete cascade,
  plan_code text not null references public.plans (code),
  status text not null default 'active'
    check (status in ('trialing', 'active', 'past_due', 'expired', 'cancelled', 'suspended')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  trial_ends_at timestamptz,
  renewal text not null default 'manual' check (renewal in ('manual', 'auto', 'none')),
  payment_status text check (payment_status in ('pending', 'paid', 'refunded', 'waived')),
  granted_by_admin boolean not null default false,
  granted_reason text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_owner check (
    (owner_user_id is not null and owner_organization_id is null) or
    (owner_user_id is null and owner_organization_id is not null)
  )
);

create index if not exists subscriptions_owner_user_idx on public.subscriptions (owner_user_id);
create index if not exists subscriptions_owner_org_idx on public.subscriptions (owner_organization_id);
create index if not exists subscriptions_status_ends_idx on public.subscriptions (status, ends_at);

alter table public.subscriptions enable row level security;
drop policy if exists subscriptions_read_own on public.subscriptions;
create policy subscriptions_read_own on public.subscriptions for select using (
  owner_user_id = auth.uid()
  or exists (select 1 from public.organizations o where o.id = owner_organization_id)
);
-- Writes happen only through admin RPCs (SECURITY DEFINER).

-- ============================================================
-- 5. One global promotion window (never per-user)
-- ============================================================

create table if not exists public.platform_promo (
  id boolean primary key default true check (id),
  name text not null default '30-day launch promotion',
  is_active boolean not null default false,
  is_paused boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  duration_days integer not null default 30,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

alter table public.platform_promo enable row level security;
drop policy if exists platform_promo_read_all on public.platform_promo;
create policy platform_promo_read_all on public.platform_promo for select using (true);

insert into public.platform_promo (id, name, is_active, is_paused, starts_at, ends_at, duration_days)
values (true, '30-day launch promotion', false, false, null, null, 30)
on conflict (id) do nothing;

-- ============================================================
-- 6. Entitlement resolution (promo > paid/active sub > free)
-- ============================================================

create or replace function public.my_entitlements(p_user uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := coalesce(p_user, auth.uid());
  v_sub public.subscriptions%rowtype;
  v_promo public.platform_promo%rowtype;
  v_plan public.plans%rowtype;
  v_code text := 'organizer_free';
  v_source text := 'free';
  v_expires timestamptz := null;
  v_premium boolean := false;
  v_suspended boolean := false;
begin
  if v_user is null then
    return jsonb_build_object('plan', 'player_free', 'source', 'anonymous');
  end if;

  select (suspended_at is not null) into v_suspended
    from public.profiles where id = v_user;

  -- One global window for everybody. Server timestamps only.
  select * into v_promo from public.platform_promo where id = true;
  if v_promo.is_active and not v_promo.is_paused
     and v_promo.starts_at is not null and v_promo.ends_at is not null
     and now() >= v_promo.starts_at and now() < v_promo.ends_at then
    v_code := 'organizer_pro';
    v_source := 'promo';
    v_expires := v_promo.ends_at;
    v_premium := true;
  else
    select * into v_sub from public.subscriptions s
      where (s.owner_user_id = v_user
             or s.owner_organization_id in (
               select o.id from public.organizations o where o.id = s.owner_organization_id
             ))
        and s.status in ('active', 'trialing')
        and (s.ends_at is null or s.ends_at > now())
      order by s.created_at desc
      limit 1;
    if found then
      v_code := v_sub.plan_code;
      v_source := case when v_sub.granted_by_admin then 'admin_grant'
                       when v_sub.status = 'trialing' then 'trial'
                       else 'subscription' end;
      v_expires := v_sub.ends_at;
      v_premium := v_code <> 'organizer_free' and v_code <> 'player_free';
    end if;
  end if;

  select * into v_plan from public.plans where code = v_code;

  return jsonb_build_object(
    'plan', v_code,
    'plan_name', v_plan.name,
    'source', v_source,
    'is_premium', v_premium,
    'expires_at', v_expires,
    'is_suspended', coalesce(v_suspended, false),
    'limits', v_plan.limits,
    'features', v_plan.features
  );
end;
$$;

grant execute on function public.my_entitlements(uuid) to authenticated;

-- Server-side assertion used by app actions: throws when not allowed.
create or replace function public.assert_entitled(p_feature text, p_context jsonb default '{}'::jsonb)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ent jsonb;
  v_limit int;
  v_active int;
begin
  v_ent := public.my_entitlements(auth.uid());

  if (v_ent->>'is_suspended')::boolean then
    raise exception 'This account is suspended. Contact the organizers.';
  end if;

  if p_feature = 'create_tournament' then
    v_limit := coalesce((v_ent->'limits'->>'max_active_tournaments')::int, 2);
    select count(*) into v_active
      from public.tournaments t
      where t.created_by = auth.uid()
        and t.status in ('draft', 'published');
    if v_active >= v_limit then
      raise exception 'Your plan allows % active tournaments. Upgrade for more.', v_limit;
    end if;
    return;
  end if;

  -- Generic feature flag check (plan features jsonb).
  if p_feature <> '' and not coalesce((v_ent->'features'->>p_feature)::boolean, false) then
    raise exception 'Your plan (%s) does not include %. Upgrade to unlock it.',
      v_ent->>'plan', p_feature;
  end if;
end;
$$;

revoke all on function public.assert_entitled(text, jsonb) from public, anon;
grant execute on function public.assert_entitled(text, jsonb) to authenticated;

-- ============================================================
-- 7. Admin RPCs
-- ============================================================

create or replace function public.admin_platform_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
  v_promo_active boolean := false;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;

  select (p.is_active and not p.is_paused and p.starts_at is not null
          and p.ends_at is not null and now() >= p.starts_at and now() < p.ends_at)
    into v_promo_active from public.platform_promo p where p.id = true;

  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'new_30d', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'organizers', (select count(distinct created_by) from public.tournaments),
    'players', (select count(*) from public.participants),
    'tournaments_published', (select count(*) from public.tournaments where status = 'published'),
    'tournaments_completed', (select count(*) from public.tournaments where status = 'completed'),
    'tournaments_active', (select count(*) from public.tournaments
                            where status = 'published'
                              and (start_date is null or start_date <= current_date)
                              and (end_date is null or end_date >= current_date)),
    'tournaments_draft', (select count(*) from public.tournaments where status = 'draft'),
    'promo_active', v_promo_active,
    'premium_users', case when v_promo_active
      then (select count(*) from auth.users)
      else (select count(distinct s.owner_user_id) from public.subscriptions s
              where s.owner_user_id is not null
                and s.status in ('active', 'trialing')
                and (s.ends_at is null or s.ends_at > now())
                and s.plan_code not in ('player_free', 'organizer_free')) end,
    'active_subscriptions', (select count(*) from public.subscriptions
                              where status in ('active', 'trialing')
                                and (ends_at is null or ends_at > now())),
    'trial_users', (select count(*) from public.subscriptions where status = 'trialing')
      + case when v_promo_active then (select count(*) from auth.users) else 0 end,
    'expired_subscriptions', (select count(*) from public.subscriptions
                               where status in ('expired', 'cancelled')
                                  or (ends_at is not null and ends_at <= now())),
    'revenue_recorded', coalesce((select sum(case when kind = 'payment' then amount
                                                  when kind = 'refund' then -amount
                                                  else 0 end)
                                    from public.payments), 0),
    'payments_count', (select count(*) from public.payments)
  ) into v;
  return v;
end;
$$;

revoke all on function public.admin_platform_stats() from public, anon;
grant execute on function public.admin_platform_stats() to authenticated;

create or replace function public.admin_users(p_query text default '', p_limit int default 20, p_offset int default 0)
returns table (
  user_id uuid,
  email text,
  display_name text,
  created_at timestamptz,
  is_admin boolean,
  is_suspended boolean,
  plan text,
  is_premium boolean,
  subscription_status text,
  org_count bigint,
  tournament_count bigint,
  last_activity timestamptz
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
  select u.id,
         u.email::text,
         coalesce(pr.display_name, '') as display_name,
         u.created_at,
         public.is_platform_admin(u.id) as is_admin,
         (pr.suspended_at is not null) as is_suspended,
         (public.my_entitlements(u.id)->>'plan')::text as plan,
         (public.my_entitlements(u.id)->>'is_premium')::boolean as is_premium,
         (select s.status from public.subscriptions s
            where s.owner_user_id = u.id
            order by s.created_at desc limit 1) as subscription_status,
         (select count(*) from public.organizations o where o.created_by = u.id) as org_count,
         (select count(*) from public.tournaments t where t.created_by = u.id) as tournament_count,
         (select max(a.created_at) from public.audit_logs a where a.actor_id = u.id) as last_activity
    from auth.users u
    left join public.profiles pr on pr.id = u.id
   where p_query = ''
      or u.email ilike '%' || p_query || '%'
      or coalesce(pr.display_name, '') ilike '%' || p_query || '%'
      or u.id::text = p_query
   order by u.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_users(text, int, int) from public, anon;
grant execute on function public.admin_users(text, int, int) to authenticated;

create or replace function public.admin_user_detail(p_user uuid)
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
    'user_id', u.id,
    'email', u.email::text,
    'created_at', u.created_at,
    'display_name', pr.display_name,
    'avatar_url', pr.avatar_url,
    'suspended_at', pr.suspended_at,
    'suspended_reason', pr.suspended_reason,
    'entitlements', public.my_entitlements(u.id),
    'organizations', (select coalesce(jsonb_agg(jsonb_build_object(
                          'id', o.id, 'name', o.name, 'type', o.type)), '[]'::jsonb)
                        from public.organizations o where o.created_by = u.id),
    'tournaments', (select coalesce(jsonb_agg(jsonb_build_object(
                          'id', t.id, 'name', t.name, 'sport', t.sport,
                          'status', t.status, 'start_date', t.start_date)), '[]'::jsonb)
                      from public.tournaments t where t.created_by = u.id),
    'subscriptions', (select coalesce(jsonb_agg(jsonb_build_object(
                          'id', s.id, 'plan_code', s.plan_code, 'status', s.status,
                          'starts_at', s.starts_at, 'ends_at', s.ends_at,
                          'granted_by_admin', s.granted_by_admin,
                          'granted_reason', s.granted_reason)), '[]'::jsonb)
                        from public.subscriptions s where s.owner_user_id = u.id),
    'recent_activity', (select coalesce(jsonb_agg(row_to_json(a)), '[]'::jsonb)
                          from (select action, entity_type, entity_id, created_at
                                  from public.audit_logs where actor_id = u.id
                                 order by created_at desc limit 20) a)
  ) into v
  from auth.users u
  left join public.profiles pr on pr.id = u.id
  where u.id = p_user;
  return v;
end;
$$;

revoke all on function public.admin_user_detail(uuid) from public, anon;
grant execute on function public.admin_user_detail(uuid) to authenticated;

create or replace function public.admin_tournaments(p_query text default '', p_status text default '', p_limit int default 20, p_offset int default 0)
returns table (
  id uuid,
  name text,
  slug text,
  sport text,
  format text,
  status text,
  start_date date,
  end_date date,
  created_at timestamptz,
  organizer_email text,
  organization_name text,
  entry_count bigint,
  match_count bigint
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
  select t.id, t.name, t.slug, t.sport, t.format, t.status, t.start_date, t.end_date, t.created_at,
         u.email::text as organizer_email,
         o.name as organization_name,
         (select count(*) from public.entries e where e.tournament_id = t.id) as entry_count,
         (select count(*) from public.matches m where m.tournament_id = t.id) as match_count
    from public.tournaments t
    left join auth.users u on u.id = t.created_by
    left join public.organizations o on o.id = t.organization_id
   where (p_query = ''
          or t.name ilike '%' || p_query || '%'
          or t.sport ilike '%' || p_query || '%')
     and (p_status = '' or t.status = p_status)
   order by t.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_tournaments(text, text, int, int) from public, anon;
grant execute on function public.admin_tournaments(text, text, int, int) to authenticated;

-- Suspend / restore a user account
create or replace function public.admin_set_user_suspended(p_user uuid, p_suspended boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if p_user is null or p_user = auth.uid() then
    raise exception 'Invalid user';
  end if;

  select jsonb_build_object('suspended_at', suspended_at) into v_before
    from public.profiles where id = p_user;

  update public.profiles
     set suspended_at = case when p_suspended then now() else null end,
         suspended_reason = case when p_suspended then nullif(trim(p_reason), '') else null end
   where id = p_user;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), case when p_suspended then 'admin.user_suspended' else 'admin.user_restored' end,
          'user', p_user,
          jsonb_build_object('reason', nullif(trim(p_reason), ''),
                             'before', v_before,
                             'after', jsonb_build_object('suspended', p_suspended)),
          now());
end;
$$;

revoke all on function public.admin_set_user_suspended(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_suspended(uuid, boolean, text) to authenticated;

-- Grant / change a subscription (also used for complimentary Premium)
create or replace function public.admin_grant_subscription(
  p_user uuid,
  p_plan text,
  p_days integer,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_before jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'Unknown user';
  end if;
  if not exists (select 1 from public.plans pl where pl.code = p_plan) then
    raise exception 'Unknown plan %', p_plan;
  end if;
  if p_days is not null and p_days < 1 then
    raise exception 'Duration must be at least one day';
  end if;

  select jsonb_build_object('status', status, 'plan_code', plan_code, 'ends_at', ends_at)
    into v_before
    from (select status, plan_code, ends_at from public.subscriptions
           where owner_user_id = p_user
           order by created_at desc limit 1) s;

  insert into public.subscriptions
    (owner_user_id, plan_code, status, starts_at, ends_at, granted_by_admin, granted_reason)
  values
    (p_user, p_plan, 'active', now(),
     case when p_days is null then null else now() + (p_days || ' days')::interval end,
     true, nullif(trim(p_reason), ''))
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'admin.subscription_granted', 'user', p_user,
          jsonb_build_object('plan', p_plan, 'days', p_days,
                             'reason', nullif(trim(p_reason), ''),
                             'before', v_before,
                             'after', jsonb_build_object('status', 'active', 'plan_code', p_plan)),
          now());
  return v_id;
end;
$$;

revoke all on function public.admin_grant_subscription(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_grant_subscription(uuid, text, integer, text) to authenticated;

-- Revoke: expire this user's live subscriptions (they fall back to Free)
create or replace function public.admin_revoke_subscription(p_user uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before int;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;

  select count(*) into v_before from public.subscriptions
   where owner_user_id = p_user and status in ('active', 'trialing');

  update public.subscriptions
     set status = 'cancelled', cancelled_at = now(),
         granted_reason = coalesce(nullif(trim(p_reason), ''), granted_reason),
         updated_at = now()
   where owner_user_id = p_user and status in ('active', 'trialing');

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'admin.subscription_revoked', 'user', p_user,
          jsonb_build_object('reason', nullif(trim(p_reason), ''),
                             'cancelled_count', v_before), now());
end;
$$;

revoke all on function public.admin_revoke_subscription(uuid, text) from public, anon;
grant execute on function public.admin_revoke_subscription(uuid, text) to authenticated;

-- Edit plan prices / limits / features
create or replace function public.admin_update_plan(
  p_code text,
  p_price_monthly numeric,
  p_price_yearly numeric,
  p_limits jsonb,
  p_features jsonb,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if p_price_monthly < 0 or p_price_yearly < 0 then
    raise exception 'Prices cannot be negative';
  end if;
  if p_limits is null or jsonb_typeof(p_limits) <> 'object'
     or p_features is null or jsonb_typeof(p_features) <> 'object' then
    raise exception 'Limits and features must be JSON objects';
  end if;

  select jsonb_build_object('price_monthly', price_monthly, 'price_yearly', price_yearly,
                            'limits', limits, 'features', features, 'is_active', is_active)
    into v_before from public.plans where code = p_code;
  if not found then
    raise exception 'Unknown plan %', p_code;
  end if;

  update public.plans
     set price_monthly = p_price_monthly,
         price_yearly = p_price_yearly,
         limits = p_limits,
         features = p_features,
         is_active = p_is_active,
         updated_at = now()
   where code = p_code;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'admin.plan_updated', 'plan', null,
          jsonb_build_object('plan', p_code, 'before', v_before,
                             'after', jsonb_build_object('price_monthly', p_price_monthly,
                                 'price_yearly', p_price_yearly, 'limits', p_limits,
                                 'features', p_features, 'is_active', p_is_active)), now());
end;
$$;

revoke all on function public.admin_update_plan(text, numeric, numeric, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.admin_update_plan(text, numeric, numeric, jsonb, jsonb, boolean) to authenticated;

-- Promotion controls: activate / pause / end / extend (one global window)
create or replace function public.admin_promo_update(
  p_is_active boolean,
  p_is_paused boolean,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at then
    raise exception 'The promotion must end after it starts';
  end if;

  select jsonb_build_object('is_active', is_active, 'is_paused', is_paused,
                            'starts_at', starts_at, 'ends_at', ends_at)
    into v_before from public.platform_promo where id = true;

  update public.platform_promo
     set is_active = p_is_active,
         is_paused = p_is_paused,
         starts_at = p_starts_at,
         ends_at = p_ends_at,
         updated_by = auth.uid(),
         updated_at = now()
   where id = true;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'admin.promo_updated', 'promotion', null,
          jsonb_build_object('before', v_before,
                             'after', jsonb_build_object('is_active', p_is_active,
                                 'is_paused', p_is_paused, 'starts_at', p_starts_at,
                                 'ends_at', p_ends_at)), now());
end;
$$;

revoke all on function public.admin_promo_update(boolean, boolean, timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_promo_update(boolean, boolean, timestamptz, timestamptz) to authenticated;

-- Moderation: archive / suspend / restore any tournament
create or replace function public.admin_set_tournament_state(p_tournament uuid, p_state text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before text;
begin
  if not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if p_state not in ('archived', 'suspended', 'restored') then
    raise exception 'Unknown state %', p_state;
  end if;

  select status into v_before from public.tournaments where id = p_tournament;
  if not found then
    raise exception 'Tournament not found';
  end if;

  update public.tournaments
     set status = case
       when p_state = 'archived' then 'archived'
       when p_state = 'suspended' then 'suspended'
       else case when v_before in ('archived', 'suspended') then 'published' else v_before end
     end
   where id = p_tournament;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'admin.tournament_' || p_state, 'tournament', p_tournament,
          jsonb_build_object('reason', nullif(trim(p_reason), ''),
                             'before', v_before,
                             'after', case when p_state = 'restored' then 'published' else p_state end),
          now());
end;
$$;

revoke all on function public.admin_set_tournament_state(uuid, text, text) from public, anon;
grant execute on function public.admin_set_tournament_state(uuid, text, text) to authenticated;

-- Admin activity log (audit_logs are not readable by clients)
create or replace function public.admin_activity(p_query text default '', p_limit int default 30, p_offset int default 0)
returns table (
  id uuid,
  actor_id uuid,
  actor_email text,
  action text,
  entity_type text,
  entity_id uuid,
  details jsonb,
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
  select a.id, a.actor_id, u.email::text, a.action, a.entity_type, a.entity_id, a.details, a.created_at
    from public.audit_logs a
    left join auth.users u on u.id = a.actor_id
   where p_query = ''
      or a.action ilike '%' || p_query || '%'
      or coalesce(u.email, '') ilike '%' || p_query || '%'
   order by a.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_activity(text, int, int) from public, anon;
grant execute on function public.admin_activity(text, int, int) to authenticated;

-- ============================================================
-- 8. Tournament deletion (owner or admin) with safeguards
-- ============================================================

create or replace function public.delete_tournament(p_tournament uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_payments int;
  v_entries int;
  v_matches int;
  v_team_ids uuid[];
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_t from public.tournaments where id = p_tournament;
  if not found then
    raise exception 'Tournament not found';
  end if;

  -- Owner (creator), an owner/manager role assignment, or a platform admin.
  if not (
    v_t.created_by = auth.uid()
    or public.is_platform_admin()
    or exists (
      select 1 from public.role_assignments ra
        where ra.user_id = auth.uid()
          and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
          and (ra.tournament_id = v_t.id or ra.organization_id = v_t.organization_id)
    )
  ) then
    raise exception 'Only the tournament owner or a platform administrator can delete a tournament';
  end if;

  -- Financial records must survive: if any payments were recorded for this
  -- tournament, permanent deletion is refused — archive it instead.
  select count(*) into v_payments
    from public.payments p
    join public.entries e on e.id = p.entry_id
   where e.tournament_id = p_tournament;
  if v_payments > 0 then
    raise exception 'This tournament has % recorded payment(s). Financial records must be kept: archive the tournament instead of deleting it.', v_payments;
  end if;

  select count(*) into v_entries from public.entries where tournament_id = p_tournament;
  select count(*) into v_matches from public.matches where tournament_id = p_tournament;

  -- Squad rows to clean up after the cascade (teams may not cascade).
  v_team_ids := '{}';
  begin
    select coalesce(array_agg(t2.id), '{}') into v_team_ids
      from public.teams t2 where t2.tournament_id = p_tournament;
  exception when others then
    raise notice 'teams lookup skipped: %', sqlerrm;
    v_team_ids := '{}';
  end;

  -- Deleting the tournament cascades to entries, matches, events, lineups,
  -- results and payments (delete-protection triggers allow cascade removes).
  delete from public.tournaments where id = p_tournament;

  -- Defensive cleanup for tables without a cascade from tournaments.
  begin
    delete from public.teams where id = any (v_team_ids);
  exception when others then
    raise notice 'teams cleanup skipped: %', sqlerrm;
  end;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'tournament.deleted', 'tournament', p_tournament,
          jsonb_build_object('name', v_t.name, 'slug', v_t.slug,
                             'reason', nullif(trim(p_reason), ''),
                             'entries', v_entries, 'matches', v_matches), now());
end;
$$;

revoke all on function public.delete_tournament(uuid, text) from public, anon;
grant execute on function public.delete_tournament(uuid, text) to authenticated;

-- Owner-level archive (when permanent deletion is unsafe: financial records)
create or replace function public.archive_tournament(p_tournament uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_before text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_t from public.tournaments where id = p_tournament;
  if not found then
    raise exception 'Tournament not found';
  end if;

  if not (
    v_t.created_by = auth.uid()
    or public.is_platform_admin()
    or exists (
      select 1 from public.role_assignments ra
        where ra.user_id = auth.uid()
          and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
          and (ra.tournament_id = v_t.id or ra.organization_id = v_t.organization_id)
    )
  ) then
    raise exception 'Only the tournament owner or a platform administrator can archive a tournament';
  end if;

  v_before := v_t.status;
  update public.tournaments set status = 'archived' where id = p_tournament;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'tournament.archived', 'tournament', p_tournament,
          jsonb_build_object('name', v_t.name, 'reason', nullif(trim(p_reason), ''),
                             'before', v_before, 'after', 'archived'), now());
end;
$$;

revoke all on function public.archive_tournament(uuid, text) from public, anon;
grant execute on function public.archive_tournament(uuid, text) to authenticated;

-- ============================================================
-- 9. Indexes for admin lookups
-- ============================================================

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action);
create index if not exists tournaments_created_by_idx on public.tournaments (created_by);
create index if not exists tournaments_status_idx on public.tournaments (status);
