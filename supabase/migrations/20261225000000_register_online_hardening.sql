-- Migration 20261225000000: register_online hardening — fix the "null value in
-- column ... violates not-null constraint" failure on registration submit.
--
-- ROOT CAUSE: the base schema for entries/participants/teams predates this
-- repo (its DDL is not versioned here). Migration 20261224000000 inserts only
-- the columns this repo can prove exist. Any ADDITIONAL NOT NULL column on
-- those tables (created_by / organization_id / timestamps — the same class of
-- hidden column that broke matches twice in 0019/0020) rejects every online
-- registration with a "null value in column" error.
--
-- FIX: inserts now run through jsonb_populate_record with a runtime completion
-- pass: every NOT NULL column of the target table receives a sensible value
-- (identity columns -> the registrant, workspace columns -> the tournament's
-- organization, timestamps -> now, id -> a generated uuid, name/email/phone ->
-- the submitted values). Only if a required column has no sensible value at
-- all does the function stop — with a CLEAR message naming the column, never a
-- cryptic null violation.
--
-- Signature is unchanged (cross-checked against the server action):
--   register_online(uuid, text, text, text, text, text, text, text) -> jsonb
--
-- TEST PROJECT FIRST. Safe to run after 20261224000000 (which must already be
-- applied).

begin;

-- Internal helper: complete a payload so it satisfies every NOT NULL column.
create or replace function public.kh_fill_required(
  p_table text,
  p_payload jsonb,
  p_candidates jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb := coalesce(p_payload, '{}'::jsonb);
  v_rec record;
  v_value jsonb;
begin
  for v_rec in
    select column_name
      from information_schema.columns
     where table_schema = 'public'
       and table_name = p_table
       and is_nullable = 'NO'
     order by ordinal_position
  loop
    v_value := coalesce(v_result -> v_rec.column_name, p_candidates -> v_rec.column_name);
    if v_value is null or v_value = 'null'::jsonb then
      raise exception
        'Registration setup error: required column "%" on table "%" has no value mapping. Please report this message to the KHELAYON team.',
        v_rec.column_name, p_table
        using errcode = 'P0001';
    end if;
    v_result := v_result || jsonb_build_object(v_rec.column_name, v_value);
  end loop;
  return v_result;
end;
$$;

revoke all on function public.kh_fill_required(text, jsonb, jsonb) from public, anon, authenticated;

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
    v_display_name := v_team_name;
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
    v_display_name := v_p1_name || ' / ' || v_p2_name;
  else
    if v_p1_name is null or char_length(v_p1_name) < 2 or char_length(v_p1_name) > 120 then
      raise exception 'Enter the player name (2-120 characters).' using errcode = 'P0001';
    end if;
    if v_p1_phone is null or v_p1_phone !~ '^[-0-9+() ]{5,30}$' then
      raise exception 'Enter a valid phone number.' using errcode = 'P0001';
    end if;
    v_display_name := v_p1_name;
  end if;

  -- Shared value candidates for hidden NOT NULL columns (see header): any
  -- required column the payload does not name is filled from here.
  v_cand := jsonb_build_object(
    'id', gen_random_uuid(),
    'created_by', v_user, 'added_by', v_user, 'registered_by', v_user,
    'updated_by', v_user, 'recorded_by', v_user, 'owner_id', v_user,
    'user_id', v_user,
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
    execute 'insert into public.participants select * from jsonb_populate_record(null::public.participants, $1) returning id'
      into v_manager using v_payload;

    if v_p1_name is not null then
      v_payload := public.kh_fill_required('participants',
        jsonb_build_object('full_name', v_p1_name, 'phone', v_p1_phone),
        v_cand || jsonb_build_object('name', v_p1_name, 'full_name', v_p1_name,
                                     'phone', coalesce(v_p1_phone, '')));
      execute 'insert into public.participants select * from jsonb_populate_record(null::public.participants, $1) returning id'
        into v_p1 using v_payload;
    end if;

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

    v_payload := public.kh_fill_required('teams',
      jsonb_build_object('name', v_team_name, v_manager_col, v_manager),
      v_cand || jsonb_build_object('name', v_team_name, 'full_name', v_team_name));
    execute 'insert into public.teams select * from jsonb_populate_record(null::public.teams, $1) returning id'
      into v_team using v_payload;

    v_payload := public.kh_fill_required('entries',
      jsonb_build_object(
        'tournament_id', p_tournament, 'kind', v_kind, 'status', v_status,
        'team_id', v_team, 'participant_id', v_p1,
        'created_at', v_now, 'user_id', v_user,
        'source', 'online', 'reference', v_reference),
      v_cand);
    execute 'insert into public.entries select * from jsonb_populate_record(null::public.entries, $1) returning id'
      into v_entry_id using v_payload;
  elsif v_kind = 'pair' then
    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_p1_name, 'phone', v_p1_phone, 'email', v_email),
      v_cand || jsonb_build_object('name', v_p1_name, 'full_name', v_p1_name,
                                   'phone', v_p1_phone, 'email', v_email));
    execute 'insert into public.participants select * from jsonb_populate_record(null::public.participants, $1) returning id'
      into v_p1 using v_payload;

    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_p2_name, 'phone', v_p2_phone),
      v_cand || jsonb_build_object('name', v_p2_name, 'full_name', v_p2_name,
                                   'phone', v_p2_phone));
    execute 'insert into public.participants select * from jsonb_populate_record(null::public.participants, $1) returning id'
      into v_p2 using v_payload;

    v_payload := public.kh_fill_required('entries',
      jsonb_build_object(
        'tournament_id', p_tournament, 'kind', v_kind, 'status', v_status,
        'participant_id', v_p1, 'partner_id', v_p2,
        'created_at', v_now, 'user_id', v_user,
        'source', 'online', 'reference', v_reference),
      v_cand);
    execute 'insert into public.entries select * from jsonb_populate_record(null::public.entries, $1) returning id'
      into v_entry_id using v_payload;
  else
    v_payload := public.kh_fill_required('participants',
      jsonb_build_object('full_name', v_p1_name, 'phone', v_p1_phone, 'email', v_email),
      v_cand || jsonb_build_object('name', v_p1_name, 'full_name', v_p1_name,
                                   'phone', v_p1_phone, 'email', v_email));
    execute 'insert into public.participants select * from jsonb_populate_record(null::public.participants, $1) returning id'
      into v_p1 using v_payload;

    v_payload := public.kh_fill_required('entries',
      jsonb_build_object(
        'tournament_id', p_tournament, 'kind', v_kind, 'status', v_status,
        'participant_id', v_p1,
        'created_at', v_now, 'user_id', v_user,
        'source', 'online', 'reference', v_reference),
      v_cand);
    execute 'insert into public.entries select * from jsonb_populate_record(null::public.entries, $1) returning id'
      into v_entry_id using v_payload;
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

revoke all on function public.register_online(uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.register_online(uuid, text, text, text, text, text, text, text) to authenticated;

commit;
