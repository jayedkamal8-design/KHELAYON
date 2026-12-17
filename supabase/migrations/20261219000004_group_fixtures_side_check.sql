-- Migration 0018: create_group_fixtures — correct "both teams" rule.
--
-- BUG in 0017: rule 3 required a team whenever home_qualifier was null. But
-- later knockout rounds (semis/finals) are built by singleElimination with
-- `side()` returning { entry: null, source } — so those rows have NO teams,
-- NO qualifier codes, only home_source_match_id/away_source_match_id
-- pointers. Every save died at the first semi with
-- 'Every match needs both teams'.
--
-- CORRECT RULE (per side): a side must have at least ONE of
--   * an entry id (group matches, KO round 1 over codes), or
--   * a source match number (later KO rounds), or
--   * a qualifier code (KO round 1, byes).
-- Only a side with all three missing is broken.
--
-- Everything else identical to 0017 (validate present ids, two-pass source
-- resolution, derived group settings, audit, permission rule, grants).
-- Returns void like 0017, so CREATE OR REPLACE works; drop-first kept as a
-- safety net. Run on TEST, then production.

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

  -- Same permission rule as set_match_time / schedule_fixtures.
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

    -- Every side must have at least ONE of: an entry, a source match, or a
    -- qualifier code. Group matches have entries; KO round 1 has codes
    -- ('A1', 'B1', ...); later KO rounds (semis/finals) have only source
    -- pointers; byes carry a code directly. All three missing = broken row.
    if (nullif(coalesce(m ->> 'home_entry_id', ''), '') is null
        and nullif(coalesce(m ->> 'home_source_match_no', ''), '') is null
        and nullif(coalesce(m ->> 'home_qualifier', ''), '') is null)
       or (nullif(coalesce(m ->> 'away_entry_id', ''), '') is null
        and nullif(coalesce(m ->> 'away_source_match_no', ''), '') is null
        and nullif(coalesce(m ->> 'away_qualifier', ''), '') is null) then
      raise exception 'Every match needs both teams' using errcode = 'P0001';
    end if;
  end loop;

  -- Pass 2: insert in payload order.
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
      tournament_id, organization_id, created_by,
      round, match_no, round_label, status,
      home_entry_id, away_entry_id,
      group_label, home_qualifier, away_qualifier
    ) values (
      p_tournament, v_t.organization_id, auth.uid(),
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

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match.group_fixtures', 'tournament', p_tournament,
          jsonb_build_object('count', v_count,
                             'group_count', v_group_count,
                             'qualify_per_group', v_qualify), now());
end;
$$;

revoke execute on function public.create_group_fixtures(uuid, jsonb) from public, anon;
grant execute on function public.create_group_fixtures(uuid, jsonb) to authenticated, service_role;

-- Dead six-parameter variant, if it was ever created.
drop function if exists public.create_group_fixtures(uuid, uuid, uuid, text, integer, integer);
