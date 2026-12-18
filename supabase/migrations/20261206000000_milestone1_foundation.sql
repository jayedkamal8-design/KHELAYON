-- KHELAYON Migration 0001: Milestone 1 foundation (profiles, organizations,
-- organization_members, tournaments, role_assignments, audit_logs + helpers + RLS).
-- STATUS: applied on the TEST project (2026-12-06). Restored to git on 2026-12-18
-- (it had been overwritten by the access-test script). Later milestones added
-- tables (entries, teams, team_members, participants, payments, matches, ...) that
-- were only ever run from chat-delivered SQL — see docs/PRODUCTION.md for how the
-- production baseline is captured from the TEST database.
--
-- Creates: profiles, organizations, organization_members, tournaments,
--          role_assignments, audit_logs
-- Plus: helper functions, signup trigger (profile + personal workspace),
--       and Row Level Security (database-level access rules).

-- ============================================================
-- 1. TABLES
-- ============================================================

create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now()
);

create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  type       text not null check (type in ('personal', 'organization')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table public.tournaments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  name            text not null check (char_length(name) between 1 and 160),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sport           text not null check (sport in ('football', 'cricket', 'badminton')),
  status          text not null default 'draft' check (status in ('draft', 'published')),
  start_date      date,
  end_date        date,
  created_by      uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.role_assignments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            text not null check (role in (
                    'platform_administrator', 'organization_owner',
                    'tournament_owner', 'tournament_manager',
                    'registration_editor', 'fixture_editor',
                    'scorekeeper', 'media_editor', 'viewer')),
  organization_id uuid references public.organizations(id) on delete cascade,
  tournament_id   uuid references public.tournaments(id) on delete cascade,
  granted_by      uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  -- A role belongs to exactly ONE scope: an organization OR a tournament.
  -- Only platform_administrator has no scope.
  check (
    (role = 'platform_administrator' and organization_id is null and tournament_id is null)
    or (role <> 'platform_administrator'
        and ((organization_id is not null)::int + (tournament_id is not null)::int) = 1)
  )
);

create unique index role_assignments_org_unique
  on public.role_assignments (user_id, role, organization_id)
  where organization_id is not null;
create unique index role_assignments_tournament_unique
  on public.role_assignments (user_id, role, tournament_id)
  where tournament_id is not null;

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity_type text,
  entity_id   uuid,
  details     jsonb,
  created_at  timestamptz not null default now()
);

create index on public.tournaments (organization_id);
create index on public.role_assignments (user_id);
create index on public.organization_members (user_id);

-- ============================================================
-- 2. HELPER FUNCTIONS (used by the access rules)
-- "security definer" lets them read the tables without the rules
-- calling themselves in a loop.
-- ============================================================

create function public.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = auth.uid());
$$;

create function public.has_org_role(org uuid, roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.role_assignments
    where user_id = auth.uid() and organization_id = org and role = any(roles));
$$;

-- Access to a tournament comes ONLY from role assignments:
-- a role on that tournament, or organization_owner of its organization.
create function public.has_tournament_role(t uuid, roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.role_assignments ra
    where ra.user_id = auth.uid()
      and ra.role = any(roles)
      and ra.tournament_id = t)
  or exists (
    select 1 from public.role_assignments ra
    join public.tournaments tt on tt.organization_id = ra.organization_id
    where ra.user_id = auth.uid()
      and ra.role = 'organization_owner'
      and tt.id = t);
$$;

-- ============================================================
-- 3. AUTOMATIC SETUP FOR NEW USERS
-- Creates profile + personal workspace + membership + owner role.
-- ============================================================

create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  new_org uuid;
  nm text;
begin
  nm := coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''),
                 split_part(new.email, '@', 1), 'New user');
  insert into public.profiles (id, display_name) values (new.id, nm);

  insert into public.organizations (name, type, created_by)
  values (nm || '''s workspace', 'personal', new.id)
  returning id into new_org;

  insert into public.organization_members (organization_id, user_id)
  values (new_org, new.id);

  insert into public.role_assignments (user_id, role, organization_id, granted_by)
  values (new.id, 'organization_owner', new_org, new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Creating a shared organization (creator becomes member and owner).
create function public.create_organization(org_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_org uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.organizations (name, type, created_by)
  values (org_name, 'organization', auth.uid()) returning id into new_org;
  insert into public.organization_members (organization_id, user_id)
  values (new_org, auth.uid());
  insert into public.role_assignments (user_id, role, organization_id, granted_by)
  values (auth.uid(), 'organization_owner', new_org, auth.uid());
  return new_org;
end;
$$;

-- When a tournament is created, its creator becomes tournament_owner.
create function public.handle_new_tournament()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.role_assignments (user_id, role, tournament_id, granted_by)
    values (new.created_by, 'tournament_owner', new.id, new.created_by);
  end if;
  return new;
end;
$$;

create trigger on_tournament_created
  after insert on public.tournaments
  for each row execute function public.handle_new_tournament();

create function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger tournaments_touch
  before update on public.tournaments
  for each row execute function public.touch_updated_at();

-- ============================================================
-- 4. ROW LEVEL SECURITY (private by default)
-- ============================================================

alter table public.profiles             enable row level security;
alter table public.organizations        enable row level security;
alter table public.organization_members enable row level security;
alter table public.tournaments          enable row level security;
alter table public.role_assignments     enable row level security;
alter table public.audit_logs           enable row level security;

-- profiles: you see and edit only your own.
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- organizations: members can view; owners can rename. Creation goes through
-- create_organization(). No delete.
create policy orgs_select on public.organizations
  for select to authenticated using (public.is_org_member(id));
create policy orgs_update on public.organizations
  for update to authenticated
  using (public.has_org_role(id, array['organization_owner']))
  with check (public.has_org_role(id, array['organization_owner']));

-- organization_members: see members of your own organizations; owners manage.
create policy members_select on public.organization_members
  for select to authenticated using (public.is_org_member(organization_id));
create policy members_insert on public.organization_members
  for insert to authenticated
  with check (public.has_org_role(organization_id, array['organization_owner']));
create policy members_delete on public.organization_members
  for delete to authenticated
  using (public.has_org_role(organization_id, array['organization_owner']));

-- tournaments: published ones are public; others only via roles.
create policy tournaments_select_public on public.tournaments
  for select to anon, authenticated using (status = 'published');
-- The creator can always see their own tournament (needed so a new tournament
-- can be read straight back right after it is created).
create policy tournaments_select_creator on public.tournaments
  for select to authenticated using (created_by = auth.uid());
create policy tournaments_select_roles on public.tournaments
  for select to authenticated
  using (public.has_tournament_role(id, array[
    'tournament_owner','tournament_manager','registration_editor',
    'fixture_editor','scorekeeper','media_editor','viewer']));
create policy tournaments_insert on public.tournaments
  for insert to authenticated
  with check (created_by = auth.uid()
    and public.has_org_role(organization_id, array['organization_owner']));
create policy tournaments_update on public.tournaments
  for update to authenticated
  using (public.has_tournament_role(id, array['tournament_owner','tournament_manager']))
  with check (public.has_tournament_role(id, array['tournament_owner','tournament_manager']));
-- No delete policy: tournaments cannot be deleted from the app for now.

-- role_assignments: you see your own; owners see and manage their scope.
create policy roles_select on public.role_assignments
  for select to authenticated using (
    user_id = auth.uid()
    or (organization_id is not null
        and public.has_org_role(organization_id, array['organization_owner']))
    or (tournament_id is not null
        and public.has_tournament_role(tournament_id, array['tournament_owner'])));
create policy roles_insert on public.role_assignments
  for insert to authenticated with check (
    role <> 'platform_administrator' and (
      (organization_id is not null
        and public.has_org_role(organization_id, array['organization_owner']))
      or (tournament_id is not null
        and public.has_tournament_role(tournament_id, array['tournament_owner']))));
create policy roles_delete on public.role_assignments
  for delete to authenticated using (
    role <> 'platform_administrator' and (
      (organization_id is not null
        and public.has_org_role(organization_id, array['organization_owner']))
      or (tournament_id is not null
        and public.has_tournament_role(tournament_id, array['tournament_owner']))));

-- audit_logs: no access from the browser. Written and read only by the
-- trusted server (service role), which bypasses these rules.
-- (Intentionally no policies.)
