-- Migration 0016: create_group_fixtures(p_tournament, p_matches jsonb) — the
-- signature the app ACTUALLY calls — and drop the dead six-parameter variant.
--
-- ROOT CAUSE of "The fixtures could not be saved. You may not have permission":
--   the app calls  supabase.rpc("create_group_fixtures", { p_tournament, p_matches })
--   migration 0014 created  create_group_fixtures(p_tournament, p_home, p_away,
--                                                 p_slots, p_qualify, p_group_count)
--   -> PostgREST: could not find the function (uuid, jsonb) -> not a P0001 RAISE
--   -> the action's generic fallback message (looked like a permissions bug).
-- 0016 creates the jsonb overload the action calls (mirrors base create_fixtures:
-- payload rows carry round/match_no/round_label/entries/qualifiers/group_label,
-- source matches are resolved to home_source_match_id), with the same permission
-- rule as set_match_time/schedule_fixtures, derived group settings, audit log,
-- and explicit grants. The 0014 variant (never callable by the app; its
-- qualifier defaults crashed with 22P02) is dropped if it was ever run.
--
-- Run AFTER 0015 (which adds tournaments.custom_groups). Non-destructive:
-- raises without touching rows if fixtures already exist.
--
-- Verify: save group fixtures from the app -> toast shows a real message or the
-- fixtures page shows the group table.

-- A previous attempt may already have created a (uuid, jsonb) function with a
-- different return type — CREATE OR REPLACE cannot change return types (42P13),
-- so drop whatever is there first, then create the correct one.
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
  v_home_src uuid;
  v_away_src uuid;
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

  -- Same permission rule as set_match_time / schedule_fixtures: the tournament
  -- creator or anyone with an assigned manager/scorekeeper role.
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

  -- Validate every row before inserting anything.
  for m in select * from jsonb_array_elements(p_matches) loop
    if coalesce(m ->> 'home_entry_id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(m ->> 'away_entry_id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Every match needs both teams' using errcode = 'P0001';
    end if;
    v_home := (m ->> 'home_entry_id')::uuid;
    v_away := (m ->> 'away_entry_id')::uuid;
    if not exists (select 1 from public.entries
                   where id = v_home and tournament_id = p_tournament and status = 'approved')
       or not exists (select 1 from public.entries
                      where id = v_away and tournament_id = p_tournament and status = 'approved') then
      raise exception 'Home|Away must be an approved entry of this tournament' using errcode = 'P0001';
    end if;
    if coalesce(m ->> 'match_no', '') !~ '^[0-9]+$' then
      raise exception 'Every match needs a number' using errcode = 'P0001';
    end if;
  end loop;

  -- Insert in payload order: group matches first, then qualifier matches whose
  -- (round, match_no) sources already exist.
  for m in select * from jsonb_array_elements(p_matches) loop
    v_round := coalesce(nullif(m ->> 'round', '')::integer, 1);
    v_match_no := (m ->> 'match_no')::integer;
    v_home_src := null;
    v_away_src := null;
    if coalesce(m ->> 'home_source_match_no', '') ~ '^[0-9]+$' then
      select id into v_home_src from public.matches
       where tournament_id = p_tournament
         and round = coalesce(nullif(m ->> 'home_source_round', '')::integer, v_round)
         and match_no = (m ->> 'home_source_match_no')::integer;
    end if;
    if coalesce(m ->> 'away_source_match_no', '') ~ '^[0-9]+$' then
      select id into v_away_src from public.matches
       where tournament_id = p_tournament
         and round = coalesce(nullif(m ->> 'away_source_round', '')::integer, v_round)
         and match_no = (m ->> 'away_source_match_no')::integer;
    end if;

    insert into public.matches (
      tournament_id, organization_id, created_by,
      round, match_no, round_label, status,
      home_entry_id, away_entry_id,
      home_source_match_id, away_source_match_id,
      group_label, home_qualifier, away_qualifier
    ) values (
      p_tournament, v_t.organization_id, auth.uid(),
      v_round, v_match_no, nullif(m ->> 'round_label', ''), 'scheduled',
      v_home, v_away,
      v_home_src, v_away_src,
      nullif(m ->> 'group_label', ''),
      nullif(m ->> 'home_qualifier', ''),
      nullif(m ->> 'away_qualifier', '')
    );
    v_count := v_count + 1;
  end loop;

  -- Keep the stored group settings in step with what was actually created
  -- (custom groups may use a different letter count than the form's setting).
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

-- The 0014 six-parameter variant is not what the app calls (and its qualifier
-- defaults crashed with SQLSTATE 22P02); remove it if it was ever run.
drop function if exists public.create_group_fixtures(uuid, uuid, uuid, text, integer, integer);
