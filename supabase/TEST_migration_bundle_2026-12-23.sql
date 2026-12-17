-- =====================================================================
-- KHELAYON — ALL PENDING MIGRATIONS FOR THE TEST PROJECT (run 2026-12-23)
-- =====================================================================
-- RUN THIS ON THE **TEST** SUPABASE PROJECT FIRST (SQL editor, as the
-- project owner). Do NOT run on the live project before the 12-check
-- functional matrix in docs/TESTING.md passes.
--
-- Content is VERBATIM from supabase/migrations/ in filename order. Every
-- statement is re-runnable (create or replace / if not exists / on
-- conflict), so if you already applied some of these, running the whole
-- file again is harmless.
--
-- If a storage-policy statement fails with error 42501 (cannot create
-- policy on storage.objects), the migration catches it and prints the
-- rules to paste in Dashboard -> Storage -> Policies (also written out in
-- docs/DATABASE.md section 12). Everything else still applies.
--
-- The LAST statement is a verification SELECT — the editor shows only the
-- last result. Expect every *_expect_* count to match its label and
-- bootstrap to show {"bootstrap_open": true, "admin_count": 0}.
-- =====================================================================

-- =====================================================================
-- 1/5. 20261220000000_result_edit_and_goal_cancel.sql
--      Result editing & goal cancellation (edit finished results, cancel recorded goals)
-- =====================================================================

-- ============================================================
-- KHELAYON: result editing + cancelling a specific goal (P0)
-- STATUS: DRAFT — run on the TEST Supabase project first.
--
-- 1. match_events: voided_by / void_reason columns (if missing).
-- 2. match_events_void_guard: a specific goal may now be cancelled even
--    when later events exist — but only by the tournament owner/manager
--    (role assignment or the creator). Scorers keep the old rule: only
--    the most recent event can be undone.
-- 3. cancel_match_event(p_event, p_reason): organiser-facing cancel for
--    ONE specific goal/event. Marks it cancelled (never deletes), stores
--    who/when/why, writes an audit_logs row. The score is always derived
--    from non-voided events, so it recalculates everywhere immediately.
-- 4. edit_match_result(...): correct a SAVED but NOT YET CONFIRMED result
--    in place (one row per match — never duplicates). A confirmed result
--    must be reopened first (existing reopen_result workflow), which keeps
--    the reconfirm + knockout progression path intact. Refuses edits that
--    would invalidate a later-round match that has already started.
--
-- Permission pattern mirrors the existing functions (add_match_event,
-- set_match_time, set_match_slots): "any assigned role on the tournament
-- or its organization, or the creator" for scoring-level actions, and the
-- owner/manager role (organization owner, tournament owner, tournament
-- manager) for organiser-level actions.
--
-- ASSUMPTIONS (verified on TEST before production): role_assignments has
-- (user_id, role, organization_id, tournament_id) columns; matches has
-- (round, match_no, home_source_round, home_source_match_no,
--  away_source_round, away_source_match_no) as used by 0014's
-- create_group_fixtures; match_results has one row per match with
-- (outcome, decided_by, home_score, away_score, details, notes,
--  entered_at, entered_by, confirmed_at, confirmed_by).
-- ============================================================

-- ============================================================
-- 1. Cancel metadata on events
-- ============================================================

alter table public.match_events
  add column if not exists voided_by uuid references auth.users (id),
  add column if not exists void_reason text;

-- ============================================================
-- 2. Void guard: specific-event cancel for organisers
-- ============================================================

create or replace function public.match_events_void_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament uuid;
  v_ok boolean := false;
begin
  if new.voided_at is not null and old.voided_at is null then
    select m.tournament_id into v_tournament
      from public.matches m where m.id = old.match_id;

    -- Existing rule: the most recent event can always be voided (undo).
    if not exists (select 1 from public.match_events e
                    where e.match_id = old.match_id
                      and e.voided_at is null
                      and e.seq > old.seq) then
      v_ok := true;
    else
      -- Otherwise only the tournament owner or a manager may cancel
      -- a specific event.
      select exists (
        select 1
          from public.tournaments t
          where t.id = v_tournament
            and (
              t.created_by = auth.uid()
              or exists (
                select 1 from public.role_assignments ra
                  where ra.user_id = auth.uid()
                    and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                    and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
              )
            )
      ) into v_ok;
    end if;

    if not v_ok then
      raise exception 'Only the most recent event can be undone';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists match_events_void_guard on public.match_events;
create trigger match_events_void_guard
  before update on public.match_events
  for each row
  execute function public.match_events_void_guard();

-- ============================================================
-- 3. Cancel one specific event (organiser action)
-- ============================================================

create or replace function public.cancel_match_event(p_event uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.match_events%rowtype;
  v_tournament uuid;
  v_ok boolean;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_event from public.match_events where id = p_event;
  if not found then
    raise exception 'Event not found';
  end if;
  if v_event.voided_at is not null then
    raise exception 'That event is already cancelled';
  end if;

  select m.tournament_id into v_tournament
    from public.matches m where m.id = v_event.match_id;

  select exists (
    select 1
      from public.tournaments t
      where t.id = v_tournament
        and (
          t.created_by = auth.uid()
          or exists (
            select 1 from public.role_assignments ra
              where ra.user_id = auth.uid()
                and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
          )
        )
  ) into v_ok;
  if not v_ok then
    raise exception 'Only the tournament owner or a manager can cancel events';
  end if;

  update public.match_events
     set voided_at = now(),
         voided_by = auth.uid(),
         void_reason = nullif(trim(p_reason), '')
   where id = p_event;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match_event.cancelled', 'match', v_event.match_id,
          jsonb_build_object('event_id', v_event.id,
                             'seq', v_event.seq,
                             'type', v_event.type,
                             'minute', v_event.minute,
                             'reason', nullif(trim(p_reason), '')),
          now());
end;
$$;

revoke all on function public.cancel_match_event(uuid, text) from public, anon;
grant execute on function public.cancel_match_event(uuid, text) to authenticated;

-- ============================================================
-- 4. Edit a saved (unconfirmed) result in place
-- ============================================================

create or replace function public.edit_match_result(
  p_match uuid,
  p_outcome text,
  p_decided_by text,
  p_home_score integer,
  p_away_score integer,
  p_details jsonb,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_result public.match_results%rowtype;
  v_ok boolean;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_match from public.matches where id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  select exists (
    select 1
      from public.tournaments t
      where t.id = v_match.tournament_id
        and (
          t.created_by = auth.uid()
          or exists (
            select 1 from public.role_assignments ra
              where ra.user_id = auth.uid()
                and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
          )
        )
  ) into v_ok;
  if not v_ok then
    raise exception 'Only the tournament owner or a manager can edit a result';
  end if;

  select * into v_result from public.match_results where match_id = p_match;
  if not found then
    raise exception 'There is no saved result to edit. Save a result first.';
  end if;
  if v_result.confirmed_at is not null then
    raise exception 'This result is confirmed. Reopen it before editing.';
  end if;

  -- A later round that already started must not be invalidated by an
  -- earlier correction: later-round matches take their entries from this
  -- match via home/away_source_round + source_match_no (knockout) or from
  -- group qualifiers. Once such a match has started, refuse the edit.
  if exists (
    select 1 from public.matches m2
      where m2.tournament_id = v_match.tournament_id
        and m2.id <> v_match.id
        and m2.round > v_match.round
        and (
          (m2.home_source_round = v_match.round and m2.home_source_match_no = v_match.match_no)
          or (m2.away_source_round = v_match.round and m2.away_source_match_no = v_match.match_no)
        )
        and (
          m2.status <> 'scheduled'
          or exists (select 1 from public.match_events e
                       where e.match_id = m2.id and e.voided_at is null)
          or exists (select 1 from public.match_results r where r.match_id = m2.id)
        )
  ) then
    raise exception 'A later round match that depends on this result has already started. Reopen that match first.';
  end if;

  update public.match_results
     set outcome = p_outcome,
         decided_by = p_decided_by,
         home_score = p_home_score,
         away_score = p_away_score,
         details = coalesce(p_details, '{}'::jsonb),
         notes = nullif(trim(p_notes), ''),
         entered_at = now(),
         entered_by = auth.uid(),
         confirmed_at = null,
         confirmed_by = null
   where match_id = p_match;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'result.edited', 'match', p_match,
          jsonb_build_object('outcome', p_outcome,
                             'home_score', p_home_score,
                             'away_score', p_away_score),
          now());
end;
$$;

revoke all on function public.edit_match_result(uuid, text, text, integer, integer, jsonb, text) from public, anon;
grant execute on function public.edit_match_result(uuid, text, text, integer, integer, jsonb, text) to authenticated;
-- =====================================================================
-- 2/5. 20261221000000_admin_subscriptions_promo.sql
--      Platform admins, plans, subscriptions, promo window & admin RPCs
-- =====================================================================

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
-- =====================================================================
-- 3/5. 20261221000001_pricing_grants_admin_subs.sql
--      Pricing read grants + admin subscription list
-- =====================================================================

-- ============================================================
-- KHELAYON: grants for the admin/pricing tables + admin subscription list
-- STATUS: DRAFT — run on the TEST Supabase project first (after 0026).
--
-- Fix for "pricing can't be loaded": tables created in migrations have NO
-- PostgREST grants by default (same trap as migration 0020's column
-- grants). The /pricing page selects plans + platform_promo as anon and
-- the admin pages select plans/subscriptions as authenticated — without
-- these grants every request fails with "permission denied for table".
--
-- Also: the admin "expiring subscriptions" and "subscription history"
-- lists read the subscriptions table directly, where RLS only shows a
-- user their own rows. admin_subscriptions() reads everything for
-- platform admins and nothing for anyone else.
--
-- Security: SELECT only, no INSERT/UPDATE/DELETE for clients — all writes
-- go through the SECURITY DEFINER admin functions.
-- ============================================================

grant usage on schema public to anon, authenticated;

grant select on public.plans to anon, authenticated;
grant select on public.platform_promo to anon, authenticated;
grant select on public.subscriptions to authenticated;

-- No grants on platform_admins on purpose (admin membership stays invisible).

-- ============================================================
-- Admin: full subscription list (RLS-proof)
-- ============================================================

create or replace function public.admin_subscriptions(
  p_expiring_within_days int default null,
  p_limit int default 25
)
returns table (
  id uuid,
  owner_user_id uuid,
  plan_code text,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  granted_by_admin boolean,
  granted_reason text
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
  select s.id, s.owner_user_id, s.plan_code, s.status, s.starts_at, s.ends_at,
         s.granted_by_admin, s.granted_reason
    from public.subscriptions s
   where p_expiring_within_days is null
      or (s.ends_at is not null
          and s.ends_at <= now() + make_interval(days => p_expiring_within_days)
          and s.status in ('active', 'trialing'))
   order by (p_expiring_within_days is not null), s.created_at desc, s.ends_at asc
   limit least(coalesce(p_limit, 25), 200);
end;
$$;

revoke all on function public.admin_subscriptions(int, int) from public, anon;
grant execute on function public.admin_subscriptions(int, int) to authenticated;
-- =====================================================================
-- 4/5. 20261222000000_admin_tournament_search_organizer.sql
--      Admin tournament search by organizer email + admin_tournament_detail
-- =====================================================================

-- ============================================================
-- KHELAYON: admin tournament search by organizer
-- STATUS: DRAFT — run on the TEST Supabase project first (after 0026/0027).
--
-- The admin tournament list may be searched by name or sport today; the
-- brief also wants search by ORGANIZER. This replaces admin_tournaments()
-- with the same signature and an extended WHERE clause (organizer email).
-- ============================================================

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
          or t.sport ilike '%' || p_query || '%'
          or coalesce(u.email, '') ilike '%' || p_query || '%')
     and (p_status = '' or t.status = p_status)
   order by t.created_at desc
   limit least(p_limit, 100) offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.admin_tournaments(text, text, int, int) from public, anon;
grant execute on function public.admin_tournaments(text, text, int, int) to authenticated;

-- ============================================================
-- Admin: one tournament with its entries, fixtures and results
-- ============================================================

create or replace function public.admin_tournament_detail(p_tournament uuid)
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
    'tournament', (select row_to_json(t) from public.tournaments t where t.id = p_tournament),
    'organizer_email', (select u.email::text from public.tournaments t
                          join auth.users u on u.id = t.created_by
                         where t.id = p_tournament),
    'organization_name', (select o.name from public.tournaments t
                            join public.organizations o on o.id = t.organization_id
                           where t.id = p_tournament),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', e.id, 'kind', e.kind, 'status', e.status,
                    'created_at', e.created_at) order by e.created_at), '[]'::jsonb)
                  from public.entries e where e.tournament_id = p_tournament),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', m.id, 'round', m.round, 'match_no', m.match_no,
                    'round_label', m.round_label, 'status', m.status,
                    'scheduled_at', m.scheduled_at,
                    'home_score', r.home_score, 'away_score', r.away_score,
                    'outcome', r.outcome) order by m.round, m.match_no), '[]'::jsonb)
                  from public.matches m
                  left join public.match_results r on r.match_id = m.id
                 where m.tournament_id = p_tournament)
  ) into v;
  return v;
end;
$$;

revoke all on function public.admin_tournament_detail(uuid) from public, anon;
grant execute on function public.admin_tournament_detail(uuid) to authenticated;
-- =====================================================================
-- 5/5. 20261223000000_banner_studio_storage_bootstrap.sql
--      Banner studio columns, storage policies/quota, admin lists, reports tables, one-time Super Admin bootstrap
-- =====================================================================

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

-- =====================================================================
-- VERIFICATION (last statement — this is the result you should see)
-- =====================================================================

select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'tournaments'
      and column_name in ('banner_config', 'banner_thumb_url'))          as banner_columns_expect_2,
  (select count(*) from information_schema.tables
    where table_schema = 'public'
      and table_name in ('reports', 'matches_reports'))                  as report_tables_expect_2,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'admin_bootstrap_state', 'admin_bootstrap_grant', 'grant_platform_admin',
      'assert_storage_quota', 'admin_storage_stats', 'admin_organizations',
      'admin_users_filtered', 'admin_subscriptions_list', 'admin_reports',
      'admin_resolve_report', 'media_tournament_writable'))             as functions_expect_11,
  (select count(*) from public.plans)                                    as plan_rows_expect_4,
  (select count(*) from public.platform_promo)                           as promo_rows_expect_1,
  public.admin_bootstrap_state()                                         as bootstrap_expect_open_true;
