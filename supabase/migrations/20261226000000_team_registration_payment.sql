-- Migration 20261226000000: participant team registration, optional team logos,
-- organizer payment instructions.
--
-- 1. teams.logo_url (nullable) — optional team logo. `add column if not exists`
--    so it reuses the column if the base schema already has one. No placeholder
--    is ever stored: NULL means "no logo, show nothing".
--
-- 2. tournaments.payment_methods (jsonb array) + payment_required_before_approval
--    (boolean) — organizer-configured payment instructions. Only configured
--    methods are ever displayed; [] means "not provided yet".
--
-- 3. register_online gains two optional parameters (p_team_logo, p_members):
--      * team registrations now save the ROSTER into team_members (the
--        squad table from migration 0008: full_name, shirt_number, created_by;
--        shirt numbers 0-999, no duplicates among active players),
--      * the teams insert now fills tournament_id (any NOT NULL teams column
--        gets a sensible value — see kh_fill_required),
--      * optional team logo URL (validated shape; the upload itself is
--        validated by the media upload utility on the server action).
--    The old 8-argument signature is kept as a thin wrapper so an older app
--    build keeps working during deploy. The work is split across small helper
--    functions (kh_insert_row, kh_teams_manager_col, kh_register_online_checks,
--    kh_register_online_roster) so each statement stays a manageable size for
--    the Supabase SQL editor.
--
-- 4. public_registration returns the payment configuration (public info the
--    organizer deliberately shares with registrants) and the team logo URL.
--
-- TEST PROJECT FIRST. Safe after 20261225000000.

begin;

-- ---------------------------------------------------------------- teams logo
alter table public.teams add column if not exists logo_url text;
grant select (logo_url) on public.teams to anon, authenticated;

-- -------------------------------------------------- tournament payment config
alter table public.tournaments
  add column if not exists payment_methods jsonb not null default '[]'::jsonb;
alter table public.tournaments
  add column if not exists payment_required_before_approval boolean not null default false;

grant select (payment_methods, payment_required_before_approval)
  on public.tournaments to anon, authenticated;
grant update (payment_methods, payment_required_before_approval)
  on public.tournaments to authenticated;

commit;

-- ----------------------------------------------------------- kh_insert_row
-- Dynamic single-row insert used by the registration functions: fills the
-- table from the jsonb payload (same mechanism as before) and returns id.
create or replace function public.kh_insert_row(p_table text, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  execute format(
    'insert into public.%I select * from jsonb_populate_record(null::public.%I, $1) returning id',
    p_table, p_table
  )
    into v_id
    using p_payload;
  return v_id;
end;
$$;

revoke all on function public.kh_insert_row(text, jsonb) from public, anon;

-- ------------------------------------------------------ kh_teams_manager_col
-- Name of the teams -> participants foreign key column (the manager link).
create or replace function public.kh_teams_manager_col()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select kcu.column_name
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
$$;

revoke all on function public.kh_teams_manager_col() from public, anon;

-- --------------------------------------------------- kh_register_online_checks
-- All field checks for online registration (mirrors web/src/lib/registration.ts).
-- Raises a clear message on the first problem; inserts nothing.
create or replace function public.kh_register_online_checks(
  p_kind text,
  p_team_name text,
  p_manager_name text,
  p_manager_phone text,
  p_p1_name text,
  p_p1_phone text,
  p_p2_name text,
  p_p2_phone text,
  p_team_logo text,
  p_members jsonb
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_i integer;
  v_m jsonb;
  v_m_name text;
  v_m_shirt_text text;
  v_shirts text[] := '{}';
begin
  if p_kind = 'team' then
    if p_team_name is null or char_length(p_team_name) < 2 or char_length(p_team_name) > 120 then
      raise exception 'Enter the team name (2-120 characters).' using errcode = 'P0001';
    end if;
    if p_manager_name is null or char_length(p_manager_name) < 2 or char_length(p_manager_name) > 120 then
      raise exception 'Enter the captain name (2-120 characters).' using errcode = 'P0001';
    end if;
    if p_manager_phone is null or p_manager_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid captain phone number.' using errcode = 'P0001';
    end if;
    if p_p1_phone is not null and p_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid phone number.' using errcode = 'P0001';
    end if;
  elsif p_kind = 'pair' then
    if p_p1_name is null or char_length(p_p1_name) < 2 or char_length(p_p1_name) > 120 then
      raise exception 'Enter the first player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if p_p1_phone is null or p_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid first player phone number.' using errcode = 'P0001';
    end if;
    if p_p2_name is null or char_length(p_p2_name) < 2 or char_length(p_p2_name) > 120 then
      raise exception 'Enter the second player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if p_p2_phone is null or p_p2_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid second player phone number.' using errcode = 'P0001';
    end if;
  else
    if p_p1_name is null or char_length(p_p1_name) < 2 or char_length(p_p1_name) > 120 then
      raise exception 'Enter the player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if p_p1_phone is null or p_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid phone number.' using errcode = 'P0001';
    end if;
  end if;

  -- Optional team logo: shape-checked here (type/size are checked by the
  -- server-side media upload before the URL ever reaches this function).
  if p_team_logo is not null then
    if p_kind <> 'team' then
      raise exception 'A team logo can only be added to a team registration.' using errcode = 'P0001';
    end if;
    if char_length(p_team_logo) > 512 or p_team_logo not like 'https://%' then
      raise exception 'The team logo link is not valid.' using errcode = 'P0001';
    end if;
  end if;

  -- Team roster (team_members, the squad table): mirrors the squad rules —
  -- name 2-120, optional shirt number 0-999, no shirt number twice.
  if p_members is not null then
    if p_kind <> 'team' then
      raise exception 'Players can only be added to a team registration.' using errcode = 'P0001';
    end if;
    if jsonb_typeof(p_members) <> 'array' then
      raise exception 'The player list is not valid.' using errcode = 'P0001';
    end if;
    if jsonb_array_length(p_members) > 50 then
      raise exception 'A registration can add at most 50 players.' using errcode = 'P0001';
    end if;
    for v_i in 0 .. jsonb_array_length(p_members) - 1 loop
      v_m := p_members -> v_i;
      if jsonb_typeof(v_m) <> 'object' then
        raise exception 'The player list is not valid.' using errcode = 'P0001';
      end if;
      v_m_name := nullif(btrim(coalesce(v_m ->> 'name', '')), '');
      if v_m_name is null or char_length(v_m_name) < 2 or char_length(v_m_name) > 120 then
        raise exception 'Every player needs a name (2-120 characters).' using errcode = 'P0001';
      end if;
      v_m_shirt_text := nullif(btrim(coalesce(v_m ->> 'shirt_number', '')), '');
      if v_m_shirt_text is not null then
        if v_m_shirt_text !~ '^[0-9]{1,3}$' then
          raise exception 'Shirt numbers must be whole numbers from 0 to 999.' using errcode = 'P0001';
        end if;
        if v_m_shirt_text = any(v_shirts) then
          raise exception 'Two players cannot share shirt number %.', v_m_shirt_text
            using errcode = 'P0001';
        end if;
        v_shirts := array_append(v_shirts, v_m_shirt_text);
      end if;
    end loop;
  end if;
end;
$$;

revoke all on function public.kh_register_online_checks(text, text, text, text, text, text, text, text, text, jsonb) from public, anon;

-- ---------------------------------------------------- kh_register_online_roster
-- Inserts the validated roster rows into team_members (squad table).
create or replace function public.kh_register_online_roster(
  p_team uuid,
  p_members jsonb,
  p_user uuid,
  p_cand jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_i integer;
  v_m jsonb;
  v_m_name text;
  v_m_shirt_text text;
  v_m_shirt int;
  v_payload jsonb;
begin
  if p_members is null then
    return;
  end if;
  for v_i in 0 .. jsonb_array_length(p_members) - 1 loop
    v_m := p_members -> v_i;
    v_m_name := nullif(btrim(coalesce(v_m ->> 'name', '')), '');
    v_m_shirt_text := nullif(btrim(coalesce(v_m ->> 'shirt_number', '')), '');
    if v_m_shirt_text is null then
      v_m_shirt := null;
    else
      v_m_shirt := v_m_shirt_text::int;
    end if;
    v_payload := public.kh_fill_required('team_members',
      jsonb_build_object(
        'team_id', p_team,
        'full_name', v_m_name,
        'shirt_number', v_m_shirt,
        'created_by', p_user),
      p_cand || jsonb_build_object('name', v_m_name, 'full_name', v_m_name,
                                   'created_by', p_user, 'user_id', p_user));
    begin
      perform public.kh_insert_row('team_members', v_payload);
    exception when unique_violation then
      raise exception 'Shirt number % is already used by an active player.',
        coalesce(v_m_shirt_text, '?')
        using errcode = 'P0001';
    end;
  end loop;
end;
$$;

revoke all on function public.kh_register_online_roster(uuid, jsonb, uuid, jsonb) from public, anon;

-- ------------------------------------------------------- register_online v3
-- Ten-argument version: 8 legacy text fields + optional team logo URL and
-- roster rows. Defaults keep every parameter optional.
create or replace function public.register_online(
  p_tournament uuid,
  p_team_name text default null,
  p_manager_name text default null,
  p_manager_phone text default null,
  p_p1_name text default null,
  p_p1_phone text default null,
  p_p2_name text default null,
  p_p2_phone text default null,
  p_team_logo text default null,
  p_members jsonb default null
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
  v_display_name text;
  v_payload jsonb;
  v_cand jsonb;
  v_team_name text := nullif(btrim(coalesce(p_team_name, '')), '');
  v_manager_name text := nullif(btrim(coalesce(p_manager_name, '')), '');
  v_manager_phone text := nullif(btrim(coalesce(p_manager_phone, '')), '');
  v_p1_name text := nullif(btrim(coalesce(p_p1_name, '')), '');
  v_p1_phone text := nullif(btrim(coalesce(p_p1_phone, '')), '');
  v_p2_name text := nullif(btrim(coalesce(p_p2_name, '')), '');
  v_p2_phone text := nullif(btrim(coalesce(p_p2_phone, '')), '');
  v_team_logo text := nullif(btrim(coalesce(p_team_logo, '')), '');
begin
  if v_user is null then
    raise exception 'Sign in to register.' using errcode = 'P0001';
  end if;

  select * into v_t from public.tournaments
   where id = p_tournament and status = 'published';
  if not found then
    raise exception 'Registration is not available for this tournament.' using errcode = 'P0001';
  end if;

  select count(*) into v_recent from public.entries
   where user_id = v_user and created_at > v_now - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'Too many registrations in a short time. Please try again later.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.entries
     where tournament_id = p_tournament and user_id = v_user
  ) then
    raise exception 'You have already registered for this tournament.' using errcode = '23505';
  end if;

  if v_t.registration_opens_at is not null and v_t.registration_opens_at > v_now then
    raise exception 'Registration has not opened yet.' using errcode = 'P0001';
  end if;
  if v_t.registration_deadline is not null and v_t.registration_deadline < v_today then
    raise exception 'Registration has closed.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_tournament::text, 0));
  select count(*) into v_count from public.entries
   where tournament_id = p_tournament
     and status not in ('rejected', 'withdrawn', 'cancelled', 'waitlisted');
  if v_t.max_entries is not null and v_count >= v_t.max_entries then
    v_status := 'waitlisted';
  else
    v_status := 'awaiting_review';
  end if;

  v_kind := v_t.participant_type;

  loop
    v_reference := 'KH-' || upper(
      substring(replace(gen_random_uuid()::text, '-', '') from 1 for 8)
    );
    exit when not exists (
      select 1 from public.entries where reference = v_reference
    );
  end loop;

  select email into v_email from auth.users where id = v_user;

  -- Field checks, logo checks and roster-row checks (raises clear messages).
  perform public.kh_register_online_checks(
    v_kind, v_team_name, v_manager_name, v_manager_phone,
    v_p1_name, v_p1_phone, v_p2_name, v_p2_phone,
    v_team_logo, p_members);

  if v_kind = 'team' then
    v_display_name := v_team_name;
  elsif v_kind = 'pair' then
    v_display_name := v_p1_name || ' / ' || v_p2_name;
  else
    v_display_name := v_p1_name;
  end if;

  -- Shared value candidates for hidden NOT NULL columns (see kh_fill_required):
  -- any required column the payload does not name is filled from here.
  v_cand := jsonb_build_object(
    'id', gen_random_uuid(),
    'created_by', v_user, 'added_by', v_user, 'registered_by', v_user,
    'updated_by', v_user, 'recorded_by', v_user, 'owner_id', v_user,
    'user_id', v_user,
    'tournament_id', p_tournament,
    'organization_id', v_t.organization_id,
    'workspace_id', v_t.organization_id, 'org_id', v_t.organization_id,
    'created_at', v_now, 'updated_at', v_now, 'inserted_at', v_now,
    'added_at', v_now, 'registered_at', v_now, 'modified_at', v_now,
    'recorded_at', v_now,
    'source', 'online', 'kind', v_kind, 'status', v_status,
    'name', v_display_name, 'full_name', v_display_name,
    'notes', '', 'email', v_email
  );

  if v_kind = 'team' then
    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_manager_name, 'phone', v_manager_phone, 'email', v_email),
      v_cand || jsonb_build_object('name', v_manager_name, 'full_name', v_manager_name,
                                   'phone', v_manager_phone, 'email', v_email));
    v_manager := public.kh_insert_row('participants', v_payload);

    if v_p1_name is not null then
      v_payload := public.kh_fill_required('participants',
        jsonb_build_object('full_name', v_p1_name, 'phone', v_p1_phone),
        v_cand || jsonb_build_object('name', v_p1_name, 'full_name', v_p1_name,
                                     'phone', coalesce(v_p1_phone, '')));
      v_p1 := public.kh_insert_row('participants', v_payload);
    end if;

    v_manager_col := public.kh_teams_manager_col();
    if v_manager_col is null then
      raise exception 'Registration setup error: teams manager link not found.' using errcode = 'P0001';
    end if;

    v_payload := public.kh_fill_required('teams',
      jsonb_build_object('name', v_team_name, v_manager_col, v_manager,
                         'logo_url', v_team_logo),
      v_cand || jsonb_build_object('name', v_team_name, 'full_name', v_team_name,
                                   'tournament_id', p_tournament));
    begin
      v_team := public.kh_insert_row('teams', v_payload);
    exception when unique_violation then
      raise exception 'A team with this name is already registered for this tournament.'
        using errcode = 'P0001';
    end;

    v_payload := public.kh_fill_required('entries',
      jsonb_build_object(
        'tournament_id', p_tournament, 'kind', v_kind, 'status', v_status,
        'team_id', v_team, 'participant_id', v_p1,
        'created_at', v_now, 'user_id', v_user,
        'source', 'online', 'reference', v_reference),
      v_cand);
    v_entry_id := public.kh_insert_row('entries', v_payload);

    -- Roster: team_members rows (name + optional shirt number).
    perform public.kh_register_online_roster(v_team, p_members, v_user, v_cand);
  elsif v_kind = 'pair' then
    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_p1_name, 'phone', v_p1_phone, 'email', v_email),
      v_cand || jsonb_build_object('name', v_p1_name, 'full_name', v_p1_name,
                                   'phone', v_p1_phone, 'email', v_email));
    v_p1 := public.kh_insert_row('participants', v_payload);

    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_p2_name, 'phone', v_p2_phone),
      v_cand || jsonb_build_object('name', v_p2_name, 'full_name', v_p2_name,
                                   'phone', v_p2_phone));
    v_p2 := public.kh_insert_row('participants', v_payload);

    v_payload := public.kh_fill_required('entries',
      jsonb_build_object(
        'tournament_id', p_tournament, 'kind', v_kind, 'status', v_status,
        'participant_id', v_p1, 'partner_id', v_p2,
        'created_at', v_now, 'user_id', v_user,
        'source', 'online', 'reference', v_reference),
      v_cand);
    v_entry_id := public.kh_insert_row('entries', v_payload);
  else
    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_p1_name, 'phone', v_p1_phone, 'email', v_email),
      v_cand || jsonb_build_object('name', v_p1_name, 'full_name', v_p1_name,
                                   'phone', v_p1_phone, 'email', v_email));
    v_p1 := public.kh_insert_row('participants', v_payload);

    v_payload := public.kh_fill_required('entries',
      jsonb_build_object(
        'tournament_id', p_tournament, 'kind', v_kind, 'status', v_status,
        'participant_id', v_p1,
        'created_at', v_now, 'user_id', v_user,
        'source', 'online', 'reference', v_reference),
      v_cand);
    v_entry_id := public.kh_insert_row('entries', v_payload);
  end if;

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

revoke all on function public.register_online(uuid, text, text, text, text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.register_online(uuid, text, text, text, text, text, text, text, text, jsonb) to authenticated;

-- Old 8-argument signature kept as a thin wrapper (older app builds keep
-- working during deploy; no roster, no logo). The existing function has
-- `default null` parameters, which CREATE OR REPLACE cannot remove
-- (42P13) — drop it first, then recreate as the wrapper with the same
-- defaults and fresh grants.
drop function if exists public.register_online(uuid, text, text, text, text, text, text, text);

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
language sql
security definer
set search_path = public
as $$
  select public.register_online(
    p_tournament, p_team_name, p_manager_name, p_manager_phone,
    p_p1_name, p_p1_phone, p_p2_name, p_p2_phone,
    null::text, null::jsonb
  );
$$;

revoke all on function public.register_online(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.register_online(uuid, text, text, text, text, text, text, text) to authenticated;

-- ------------------------------------------------------- public_registration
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
  v_logo text;
begin
  if v_ref is null or char_length(v_ref) > 40 then
    return null;
  end if;

  select e.reference, e.kind, e.status, e.created_at,
         t.name as tournament_name, t.slug, t.participant_type,
         t.entry_fee, t.entry_fee_currency, t.entry_fee_notes,
         t.payment_methods, t.payment_required_before_approval,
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
    select coalesce(tm.name, 'Unnamed team'), tm.logo_url
      into v_name, v_logo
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
    'team_logo', v_logo,
    'registered_at', v_row.created_at,
    'tournament', jsonb_build_object(
      'name', v_row.tournament_name,
      'slug', v_row.slug,
      'participant_type', v_row.participant_type,
      'entry_fee', v_row.entry_fee,
      'entry_fee_currency', v_row.entry_fee_currency,
      'entry_fee_notes', v_row.entry_fee_notes,
      'payment_methods', v_row.payment_methods,
      'payment_required_before_approval', v_row.payment_required_before_approval
    )
  );
end;
$$;

revoke all on function public.public_registration(text) from public, anon;
grant execute on function public.public_registration(text) to anon, authenticated;
