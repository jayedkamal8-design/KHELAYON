-- Migration 20261224000000: Online registration (public) + registration management.
--
-- TEST PROJECT FIRST. This migration MUST run before deploying the web build
-- that includes the public registration pages (the app selects the new
-- tournaments columns).
--
-- Contents:
--   1. tournaments: registration_opens_at, max_entries (+ explicit grants —
--      the base schema grants tournament columns column-by-column, rule 0013)
--   2. entries: user_id (registrant identity), source (manual|paste|online),
--      reference (public confirmation code), rejection_reason
--   3. RLS: a registrant can read their own entries (additive only)
--   4. public_entry_count(uuid)  — capacity count for public pages, no PII
--   5. register_online(...)      — THE public registration function.
--      SECURITY DEFINER, granted to authenticated only (verified identity),
--      never reusing the organizer-only add_entry(). All checks are enforced
--      here server-side: published, window, capacity (advisory-locked, no
--      races), participant type, field validity, one entry per person,
--      per-user rate limit. Audited as registration.created.
--   6. public_registration(text) — safe confirmation payload by reference
--      (names + status + fee info only; never phones or emails).
--
-- Landmine rules applied: guarded "add column if not exists" repairs, guarded
-- constraints/policies, to_regclass-guarded audit insert, dynamic resolution
-- of the teams→participants FK column (name not proven anywhere in this repo).

begin;

-- ---------------------------------------------------------------- 1. tournaments
alter table public.tournaments
  add column if not exists registration_opens_at timestamptz;
alter table public.tournaments
  add column if not exists max_entries integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'tournaments_max_entries_check'
       and conrelid = 'public.tournaments'::regclass
  ) then
    alter table public.tournaments
      add constraint tournaments_max_entries_check
      check (max_entries is null or max_entries > 0);
  end if;
end $$;

comment on column public.tournaments.registration_opens_at is
  'When online registration opens; null = already open.';
comment on column public.tournaments.max_entries is
  'Capacity for online registration (slots consumed per entry); null = unlimited.';

grant select (registration_opens_at, max_entries) on public.tournaments to anon, authenticated;
grant update (registration_opens_at, max_entries) on public.tournaments to authenticated;

-- ---------------------------------------------------------------- 2. entries
alter table public.entries add column if not exists user_id uuid;
alter table public.entries add column if not exists source text not null default 'manual';
alter table public.entries add column if not exists reference text;
alter table public.entries add column if not exists rejection_reason text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'entries_user_id_fkey'
       and conrelid = 'public.entries'::regclass
  ) then
    alter table public.entries
      add constraint entries_user_id_fkey
      foreign key (user_id) references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
     where conname = 'entries_source_check'
       and conrelid = 'public.entries'::regclass
  ) then
    alter table public.entries
      add constraint entries_source_check
      check (source in ('manual', 'paste', 'online'));
  end if;
end $$;

comment on column public.entries.user_id is
  'Signed-in account that made an online registration (verified identity).';
comment on column public.entries.source is
  'How the entry got in: manual (organizer form), paste (Excel), online (public registration).';
comment on column public.entries.reference is
  'Public registration reference (e.g. KH-1A2B3C4D) shown on the confirmation page.';

create unique index if not exists entries_reference_key
  on public.entries (reference) where reference is not null;

-- Hard duplicate guard: one online registration per person per tournament.
create unique index if not exists entries_one_per_user
  on public.entries (tournament_id, user_id) where user_id is not null;

create index if not exists entries_user_recent_idx
  on public.entries (user_id, created_at) where user_id is not null;

grant select (user_id, source, reference, rejection_reason) on public.entries to authenticated;
grant update (rejection_reason) on public.entries to authenticated;

-- ---------------------------------------------------------------- 3. RLS additions
-- Registrants can read their own entries (organizer policies are untouched).
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'entries'
       and policyname = 'entries_select_own'
  ) then
    create policy entries_select_own on public.entries
      for select to authenticated
      using (user_id = (select auth.uid()));
  end if;
end $$;

-- ---------------------------------------------------------------- 4. public count
create or replace function public.public_entry_count(p_tournament uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1 from public.tournaments t
       where t.id = p_tournament and t.status = 'published'
    ) then (
      select count(*)::integer from public.entries e
       where e.tournament_id = p_tournament
         and e.status not in ('rejected', 'withdrawn', 'cancelled', 'waitlisted')
    )
    else 0
  end;
$$;

revoke all on function public.public_entry_count(uuid) from public, anon;
grant execute on function public.public_entry_count(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- 5. register_online
create or replace function public.register_online(
  p_tournament uuid,
  p_team_name text default null,
  p_manager_name text default null,
  p_manager_phone text default null,
  p_p1_name text default null,
  p_p1_phone text default null,
  p_p2_name text default null,
  p_p2_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_t public.tournaments%rowtype;
  v_email text;
  v_now timestamptz := now();
  v_today date := current_date;
  v_recent integer;
  v_count integer;
  v_status text;
  v_kind text;
  v_reference text;
  v_entry_id uuid;
  v_p1 uuid;
  v_p2 uuid;
  v_manager uuid;
  v_team uuid;
  v_manager_col text;
  v_team_name text := nullif(btrim(coalesce(p_team_name, '')), '');
  v_manager_name text := nullif(btrim(coalesce(p_manager_name, '')), '');
  v_manager_phone text := nullif(btrim(coalesce(p_manager_phone, '')), '');
  v_p1_name text := nullif(btrim(coalesce(p_p1_name, '')), '');
  v_p1_phone text := nullif(btrim(coalesce(p_p1_phone, '')), '');
  v_p2_name text := nullif(btrim(coalesce(p_p2_name, '')), '');
  v_p2_phone text := nullif(btrim(coalesce(p_p2_phone, '')), '');
begin
  if v_user is null then
    raise exception 'Sign in to register.' using errcode = 'P0001';
  end if;

  -- The tournament must exist and be published.
  select * into v_t from public.tournaments
   where id = p_tournament and status = 'published';
  if not found then
    raise exception 'Registration is not available for this tournament.' using errcode = 'P0001';
  end if;

  -- Anti-abuse: at most 5 registrations per person per hour (any tournament).
  select count(*) into v_recent from public.entries
   where user_id = v_user and created_at > v_now - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'Too many registrations in a short time. Please try again later.' using errcode = 'P0001';
  end if;

  -- One registration per person per tournament (friendly message; the unique
  -- index entries_one_per_user is the race-proof backstop).
  if exists (
    select 1 from public.entries
     where tournament_id = p_tournament and user_id = v_user
  ) then
    raise exception 'You have already registered for this tournament.' using errcode = '23505';
  end if;

  -- Registration window.
  if v_t.registration_opens_at is not null and v_t.registration_opens_at > v_now then
    raise exception 'Registration has not opened yet.' using errcode = 'P0001';
  end if;
  if v_t.registration_deadline is not null and v_t.registration_deadline < v_today then
    raise exception 'Registration has closed.' using errcode = 'P0001';
  end if;

  -- Capacity, serialised against concurrent registrations. Entries that wait
  -- on a slot do not consume one: rejected/withdrawn/cancelled/waitlisted.
  perform pg_advisory_xact_lock(hashtextextended(p_tournament::text, 0));
  select count(*) into v_count from public.entries
   where tournament_id = p_tournament
     and status not in ('rejected', 'withdrawn', 'cancelled', 'waitlisted');
  if v_t.max_entries is not null and v_count >= v_t.max_entries then
    v_status := 'waitlisted';
  else
    v_status := 'awaiting_review';
  end if;

  -- The tournament decides the kind, never the client.
  v_kind := v_t.participant_type;

  -- Public confirmation reference (KH-XXXXXXXX); retry on the unlikely
  -- collision (the unique index is the final guard).
  loop
    v_reference := 'KH-' || upper(
      substring(replace(gen_random_uuid()::text, '-', '') from 1 for 8)
    );
    exit when not exists (
      select 1 from public.entries where reference = v_reference
    );
  end loop;

  select email into v_email from auth.users where id = v_user;

  -- Field checks (mirrors web/src/lib/registration.ts).
  if v_kind = 'team' then
    if v_team_name is null or char_length(v_team_name) < 2 or char_length(v_team_name) > 120 then
      raise exception 'Enter the team name (2-120 characters).' using errcode = 'P0001';
    end if;
    if v_manager_name is null or char_length(v_manager_name) < 2 or char_length(v_manager_name) > 120 then
      raise exception 'Enter the captain name (2-120 characters).' using errcode = 'P0001';
    end if;
    if v_manager_phone is null or v_manager_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid captain phone number.' using errcode = 'P0001';
    end if;
    if v_p1_phone is not null and v_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid phone number.' using errcode = 'P0001';
    end if;
  elsif v_kind = 'pair' then
    if v_p1_name is null or char_length(v_p1_name) < 2 or char_length(v_p1_name) > 120 then
      raise exception 'Enter the first player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if v_p1_phone is null or v_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid first player phone number.' using errcode = 'P0001';
    end if;
    if v_p2_name is null or char_length(v_p2_name) < 2 or char_length(v_p2_name) > 120 then
      raise exception 'Enter the second player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if v_p2_phone is null or v_p2_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid second player phone number.' using errcode = 'P0001';
    end if;
  else
    -- individual
    if v_p1_name is null or char_length(v_p1_name) < 2 or char_length(v_p1_name) > 120 then
      raise exception 'Enter the player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if v_p1_phone is null or v_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid phone number.' using errcode = 'P0001';
    end if;
  end if;

  -- People (the account's verified email is stored as the contact email).
  if v_kind = 'team' then
    insert into public.participants (full_name, phone, email)
    values (v_manager_name, v_manager_phone, v_email)
    returning id into v_manager;
    if v_p1_name is not null then
      insert into public.participants (full_name, phone)
      values (v_p1_name, v_p1_phone)
      returning id into v_p1;
    end if;

    -- The teams→participants FK column name is not proven anywhere in this
    -- repo (base schema predates it), so resolve it from the live schema.
    select kcu.column_name into v_manager_col
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
      join information_schema.constraint_column_usage ccu
        on ccu.constraint_schema = tc.constraint_schema
       and ccu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'teams'
       and tc.constraint_type = 'FOREIGN KEY'
       and ccu.table_name = 'participants'
     limit 1;
    if v_manager_col is null then
      raise exception 'Registration setup error: teams manager link not found.' using errcode = 'P0001';
    end if;
    execute format(
      'insert into public.teams (name, %I) values ($1, $2) returning id',
      v_manager_col
    ) into v_team using v_team_name, v_manager;

    insert into public.entries
      (tournament_id, kind, status, team_id, participant_id, notes, created_at,
       user_id, source, reference)
    values
      (p_tournament, v_kind, v_status, v_team, v_p1, null, v_now,
       v_user, 'online', v_reference)
    returning id into v_entry_id;
  elsif v_kind = 'pair' then
    insert into public.participants (full_name, phone, email)
    values (v_p1_name, v_p1_phone, v_email)
    returning id into v_p1;
    insert into public.participants (full_name, phone)
    values (v_p2_name, v_p2_phone)
    returning id into v_p2;

    insert into public.entries
      (tournament_id, kind, status, participant_id, partner_id, created_at,
       user_id, source, reference)
    values
      (p_tournament, v_kind, v_status, v_p1, v_p2, v_now,
       v_user, 'online', v_reference)
    returning id into v_entry_id;
  else
    insert into public.participants (full_name, phone, email)
    values (v_p1_name, v_p1_phone, v_email)
    returning id into v_p1;

    insert into public.entries
      (tournament_id, kind, status, participant_id, created_at,
       user_id, source, reference)
    values
      (p_tournament, v_kind, v_status, v_p1, v_now,
       v_user, 'online', v_reference)
    returning id into v_entry_id;
  end if;

  -- Audit (audit_logs may not exist in every database — never roll back for it).
  if to_regclass('public.audit_logs') is not null then
    insert into public.audit_logs
      (actor_id, action, entity_type, entity_id, details, created_at)
    values
      (v_user, 'registration.created', 'entry', v_entry_id,
       jsonb_build_object(
         'tournament_id', p_tournament,
         'reference', v_reference,
         'status', v_status,
         'kind', v_kind
       ),
       v_now);
  end if;

  return jsonb_build_object('reference', v_reference, 'status', v_status);
end;
$$;

revoke all on function public.register_online(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.register_online(uuid, text, text, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- 6. confirmation
create or replace function public.public_registration(p_reference text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ref text := nullif(btrim(coalesce(p_reference, '')), '');
  v_row record;
  v_name text;
begin
  if v_ref is null or char_length(v_ref) > 40 then
    return null;
  end if;

  select e.reference, e.kind, e.status, e.created_at,
         t.name as tournament_name, t.slug, t.participant_type,
         t.entry_fee, t.entry_fee_currency, t.entry_fee_notes,
         e.team_id, e.participant_id, e.partner_id
    into v_row
    from public.entries e
    join public.tournaments t on t.id = e.tournament_id
   where e.reference = v_ref
     and t.status = 'published';
  if not found then
    return null;
  end if;

  -- Display name only — never phones or emails.
  if v_row.kind = 'team' then
    select coalesce(tm.name, 'Unnamed team') into v_name
      from public.teams tm where tm.id = v_row.team_id;
  elsif v_row.kind = 'pair' then
    select coalesce(p1.full_name, '?') || ' / ' || coalesce(p2.full_name, '?')
      into v_name
      from public.participants p1
      left join public.participants p2 on p2.id = v_row.partner_id
     where p1.id = v_row.participant_id;
  else
    select full_name into v_name
      from public.participants where id = v_row.participant_id;
  end if;

  return jsonb_build_object(
    'reference', v_row.reference,
    'status', v_row.status,
    'kind', v_row.kind,
    'display_name', coalesce(v_name, 'Unnamed'),
    'registered_at', v_row.created_at,
    'tournament', jsonb_build_object(
      'name', v_row.tournament_name,
      'slug', v_row.slug,
      'participant_type', v_row.participant_type,
      'entry_fee', v_row.entry_fee,
      'entry_fee_currency', v_row.entry_fee_currency,
      'entry_fee_notes', v_row.entry_fee_notes
    )
  );
end;
$$;

revoke all on function public.public_registration(text) from public, anon;
grant execute on function public.public_registration(text) to anon, authenticated;

commit;
