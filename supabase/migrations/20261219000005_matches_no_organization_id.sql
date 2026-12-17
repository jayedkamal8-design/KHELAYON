-- Migration 0019: remove matches.organization_id from our functions (column
-- does not exist) + guard the audit insert.
--
-- ERROR: "organization_id ... matches ... was not created" — matches has no
-- organization_id column (the org flows in through tournaments). 0014/0015/
-- 0018 all inserted it; the error only surfaced now because validation
-- finally passed and the INSERT executed. matches.created_by is kept (the
-- base-schema functions set_lineup / set_match_time / claim_scoring all read
-- v_match.created_by).
--
-- 0019 rewrites BOTH live functions:
--   * create_group_fixtures(uuid, jsonb) — identical to 0018 minus
--     organization_id; audit insert now guarded with to_regclass so a missing
--     audit_logs can never roll back fixture creation
--   * add_custom_match(...) — 0015 body minus organization_id, same audit
--     guard (Add Match would have hit this next)
-- Return types unchanged (void / uuid), grants re-stated.
--
-- Run on TEST, then production. Non-destructive; raises before any insert if
-- fixtures already exist.

drop function if exists public.create_group_fixtures(uuid, jsonb);

create or replace function public.create_group_fixtures(
  p_tournament uuid,
  p_matches jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_count integer := 0;
  v_group_count integer := 0;
  v_qualify integer := 0;
  m jsonb;
  v_home uuid;
  v_away uuid;
  v_src uuid;
  v_round integer;
  v_match_no integer;
begin
  if p_tournament is null then
    raise exception 'Tournament not found' using errcode = 'P0001';
  end if;
  if p_matches is null or jsonb_typeof(p_matches) <> 'array'
     or jsonb_array_length(p_matches) = 0 then
    raise exception 'No fixtures to create' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_matches) > 2000 then
    raise exception 'Too many fixtures in one request' using errcode = 'P0001';
  end if;

  select * into v_t from public.tournaments where id = p_tournament;
  if not found then
    raise exception 'Tournament not found' using errcode = 'P0001';
  end if;
  if v_t.format is distinct from 'groups' then
    raise exception 'Tournament does not use the group format' using errcode = 'P0001';
  end if;

  if auth.uid() is null or not (
       v_t.created_by = auth.uid()
       or exists (
         select 1 from public.role_assignments ra
         where ra.user_id = auth.uid()
           and (ra.tournament_id = v_t.id
                or ra.organization_id = v_t.organization_id))) then
    raise exception 'You do not have permission to create fixtures' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'Fixtures already exist for this tournament' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.entries
                 where tournament_id = p_tournament and status = 'approved') then
    raise exception 'Add at least two approved teams first' using errcode = 'P0001';
  end if;

  -- Pass 1: validate every row before inserting anything.
  for m in select * from jsonb_array_elements(p_matches) loop
    if coalesce(m ->> 'match_no', '') !~ '^[0-9]+$' then
      raise exception 'Every match needs a number' using errcode = 'P0001';
    end if;

    v_home := null;
    if nullif(coalesce(m ->> 'home_entry_id', ''), '') is not null then
      if (m ->> 'home_entry_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Every match needs both teams' using errcode = 'P0001';
      end if;
      v_home := (m ->> 'home_entry_id')::uuid;
      if not exists (select 1 from public.entries
                     where id = v_home and tournament_id = p_tournament and status = 'approved') then
        raise exception 'Home|Away must be an approved entry of this tournament' using errcode = 'P0001';
      end if;
    end if;

    v_away := null;
    if nullif(coalesce(m ->> 'away_entry_id', ''), '') is not null then
      if (m ->> 'away_entry_id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Every match needs both teams' using errcode = 'P0001';
      end if;
      v_away := (m ->> 'away_entry_id')::uuid;
      if not exists (select 1 from public.entries
                     where id = v_away and tournament_id = p_tournament and status = 'approved') then
        raise exception 'Home|Away must be an approved entry of this tournament' using errcode = 'P0001';
      end if;
    end if;

    -- Every side needs at least one of: entry, source match, qualifier code.
    if (nullif(coalesce(m ->> 'home_entry_id', ''), '') is null
        and nullif(coalesce(m ->> 'home_source_match_no', ''), '') is null
        and nullif(coalesce(m ->> 'home_qualifier', ''), '') is null)
       or (nullif(coalesce(m ->> 'away_entry_id', ''), '') is null
        and nullif(coalesce(m ->> 'away_source_match_no', ''), '') is null
        and nullif(coalesce(m ->> 'away_qualifier', ''), '') is null) then
      raise exception 'Every match needs both teams' using errcode = 'P0001';
    end if;
  end loop;

  -- Pass 2: insert. matches has no organization_id (org flows via tournaments).
  for m in select * from jsonb_array_elements(p_matches) loop
    v_round := coalesce(nullif(m ->> 'round', '')::integer, 1);
    v_match_no := (m ->> 'match_no')::integer;

    v_home := null;
    if nullif(coalesce(m ->> 'home_entry_id', ''), '') is not null then
      v_home := (m ->> 'home_entry_id')::uuid;
    end if;
    v_away := null;
    if nullif(coalesce(m ->> 'away_entry_id', ''), '') is not null then
      v_away := (m ->> 'away_entry_id')::uuid;
    end if;

    insert into public.matches (
      tournament_id, created_by,
      round, match_no, round_label, status,
      home_entry_id, away_entry_id,
      group_label, home_qualifier, away_qualifier
    ) values (
      p_tournament, auth.uid(),
      v_round, v_match_no, coalesce(nullif(m ->> 'round_label', ''), ''), 'scheduled',
      v_home, v_away,
      nullif(m ->> 'group_label', ''),
      nullif(m ->> 'home_qualifier', ''),
      nullif(m ->> 'away_qualifier', '')
    );
    v_count := v_count + 1;
  end loop;

  -- Pass 3: resolve source references (they point at matches in this batch).
  for m in select * from jsonb_array_elements(p_matches) loop
    if (m ->> 'home_source_round') is not null then
      select id into v_src from public.matches
       where tournament_id = p_tournament
         and round = (m ->> 'home_source_round')::integer
         and match_no = (m ->> 'home_source_match_no')::integer;
      if not found then
        raise exception 'A source match reference could not be found' using errcode = 'P0001';
      end if;
      update public.matches set home_source_match_id = v_src
       where tournament_id = p_tournament
         and round = (m ->> 'round')::integer
         and match_no = (m ->> 'match_no')::integer;
    end if;

    if (m ->> 'away_source_round') is not null then
      select id into v_src from public.matches
       where tournament_id = p_tournament
         and round = (m ->> 'away_source_round')::integer
         and match_no = (m ->> 'away_source_match_no')::integer;
      if not found then
        raise exception 'A source match reference could not be found' using errcode = 'P0001';
      end if;
      update public.matches set away_source_match_id = v_src
       where tournament_id = p_tournament
         and round = (m ->> 'round')::integer
         and match_no = (m ->> 'match_no')::integer;
    end if;
  end loop;

  -- Keep stored group settings in step with what was actually created.
  select count(distinct group_label) into v_group_count
    from public.matches
   where tournament_id = p_tournament and group_label is not null;
  select coalesce(max(n), 0) + 1 into v_qualify from (
    select group_label, count(*) as n
      from public.matches
     where tournament_id = p_tournament
       and group_label is not null
       and home_qualifier is not null
     group by group_label
  ) q;
  if v_group_count >= 2 then
    update public.tournaments
       set group_count = v_group_count,
           qualify_per_group = least(greatest(v_qualify, 1), 5)
     where id = p_tournament;
  end if;

  if to_regclass('public.audit_logs') is not null then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
    values (auth.uid(), 'match.group_fixtures', 'tournament', p_tournament,
            jsonb_build_object('count', v_count,
                               'group_count', v_group_count,
                               'qualify_per_group', v_qualify), now());
  end if;
end;
$$;

revoke execute on function public.create_group_fixtures(uuid, jsonb) from public, anon;
grant execute on function public.create_group_fixtures(uuid, jsonb) to authenticated, service_role;

-- ============================================================
-- add_custom_match: same organization_id removal + audit guard
-- ============================================================

create or replace function public.add_custom_match(
  p_tournament uuid,
  p_home uuid,
  p_away uuid,
  p_label text default 'Custom match',
  p_group text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_round integer;
  v_match_no integer;
  v_label text;
  v_id uuid;
begin
  if p_home is null or p_away is null then
    raise exception 'Pick both teams';
  end if;
  if p_home = p_away then
    raise exception 'A team cannot play itself';
  end if;

  select * into v_t from public.tournaments where id = p_tournament;
  if not found then
    raise exception 'Tournament not found';
  end if;

  if auth.uid() is null or not (
       v_t.created_by = auth.uid()
       or exists (
         select 1 from public.role_assignments ra
         where ra.user_id = auth.uid()
           and (ra.tournament_id = v_t.id
                or ra.organization_id = v_t.organization_id))) then
    raise exception 'You do not have permission to add matches';
  end if;

  if not exists (select 1 from public.entries
                  where id = p_home and tournament_id = p_tournament and status = 'approved') then
    raise exception 'Home must be an approved entry of this tournament';
  end if;
  if not exists (select 1 from public.entries
                  where id = p_away and tournament_id = p_tournament and status = 'approved') then
    raise exception 'Away must be an approved entry of this tournament';
  end if;

  v_label := nullif(btrim(coalesce(p_label, '')), '');
  if v_label is null then
    v_label := case when p_group is null then 'Custom match'
                    else 'Group ' || upper(btrim(p_group)) || ' match' end;
  end if;
  if length(v_label) > 80 then
    raise exception 'The round label must be 80 characters or fewer';
  end if;

  -- Same label -> same round (append); otherwise start the next round.
  select round into v_round from public.matches
   where tournament_id = p_tournament and round_label = v_label
   order by round desc limit 1;

  if v_round is null then
    select coalesce(max(round), 0) + 1 into v_round
      from public.matches where tournament_id = p_tournament;
    v_match_no := 1;
  else
    select coalesce(max(match_no), 0) + 1 into v_match_no
      from public.matches where tournament_id = p_tournament and round = v_round;
  end if;

  insert into public.matches (
    tournament_id, created_by,
    round, match_no, round_label, status,
    home_entry_id, away_entry_id, group_label
  ) values (
    p_tournament, auth.uid(),
    v_round, v_match_no, v_label, 'scheduled',
    p_home, p_away,
    case when p_group is null then null else upper(btrim(p_group)) end
  )
  returning id into v_id;

  if to_regclass('public.audit_logs') is not null then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
    values (auth.uid(), 'match.custom_add', 'match', v_id,
            jsonb_build_object('home', p_home, 'away', p_away,
                               'label', v_label, 'group', p_group), now());
  end if;

  return v_id;
end;
$$;

revoke execute on function public.add_custom_match(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.add_custom_match(uuid, uuid, uuid, text, text) to authenticated, service_role;

-- Dead six-parameter variant, if it was ever created.
drop function if exists public.create_group_fixtures(uuid, uuid, uuid, text, integer, integer);
