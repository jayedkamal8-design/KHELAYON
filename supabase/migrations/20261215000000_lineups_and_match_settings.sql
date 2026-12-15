-- KHELAYON migration 0009: lineups, on-field rules, match settings, added time
-- STATUS: DRAFT, not yet run. Run ONLY on the TEST Supabase project, after 0001-0008.
-- Test script: supabase/tests/20261215000000_milestone7_lineups_tests.sql (42 checks).
-- NOTE: milestone6_live_tests.sql describes the system BEFORE this migration; do not
-- re-run it after 0009 (this script replaces it).
--
-- What this adds:
--   1. tournaments: match_minutes / extra_time_minutes / players_per_side, with
--      checks (even match length, >= 3 players per side) and a lock once any match
--      in the tournament has started.
--   2. match_lineups table + set_lineup() with validation and an audit entry.
--   3. add_match_event() rewritten: kick-off requires lineups (teams that have a
--      squad), on-field rules (substitutions, sent-offs, wrong team, assists),
--      period rules, added_time events. Fixes the reported glitch where a
--      substituted-off player could still score.
--   4. match_events: only the most recent event can be voided (trigger).
--   5. public_live_match(): adds settings (matchMinutes, extraTimeMinutes) and a
--      result field that stays null until the result is confirmed.

-- ============================================================
-- 1. Per-tournament match settings
-- ============================================================

alter table public.tournaments
  add column if not exists match_minutes integer not null default 90,
  add column if not exists extra_time_minutes integer not null default 0,
  add column if not exists players_per_side integer not null default 11;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tournaments'::regclass
                    and conname = 'tournaments_match_minutes_valid') then
    alter table public.tournaments add constraint tournaments_match_minutes_valid
      check (match_minutes >= 2 and match_minutes % 2 = 0);
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tournaments'::regclass
                    and conname = 'tournaments_extra_time_valid') then
    alter table public.tournaments add constraint tournaments_extra_time_valid
      check (extra_time_minutes >= 0 and extra_time_minutes <= 120
             and extra_time_minutes % 2 = 0);
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tournaments'::regclass
                    and conname = 'tournaments_players_per_side_valid') then
    alter table public.tournaments add constraint tournaments_players_per_side_valid
      check (players_per_side >= 3);
  end if;
end $$;

-- explicit grants for the new columns
grant select (match_minutes, extra_time_minutes, players_per_side)
  on public.tournaments to authenticated;
grant update (match_minutes, extra_time_minutes, players_per_side)
  on public.tournaments to authenticated;

-- lock: settings cannot change once any match has started
create or replace function public.tournaments_lock_match_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.match_minutes is distinct from old.match_minutes
      or new.extra_time_minutes is distinct from old.extra_time_minutes
      or new.players_per_side is distinct from old.players_per_side)
     and exists (select 1 from public.matches m
                  where m.tournament_id = old.id
                    and m.status <> 'scheduled') then
    raise exception 'Match settings cannot be changed after a match has started';
  end if;
  return new;
end;
$$;

drop trigger if exists tournaments_lock_match_settings on public.tournaments;
create trigger tournaments_lock_match_settings
  before update on public.tournaments
  for each row
  execute function public.tournaments_lock_match_settings();

-- ============================================================
-- 2. Lineups table
-- ============================================================

create table if not exists public.match_lineups (
  match_id uuid not null references public.matches (id) on delete cascade,
  side text not null,
  player_id uuid not null references public.team_members (id) on delete cascade,
  is_starter boolean not null default false,
  primary key (match_id, player_id),
  constraint match_lineups_side_valid check (side in ('home', 'away'))
);

create index if not exists match_lineups_side_idx
  on public.match_lineups (match_id, side);

alter table public.match_lineups enable row level security;

drop policy if exists "Lineups are visible to tournament people" on public.match_lineups;
create policy "Lineups are visible to tournament people"
  on public.match_lineups for select
  using (
    exists (
      select 1
        from public.matches m
        join public.tournaments t on t.id = m.tournament_id
       where m.id = match_lineups.match_id
         and (t.created_by = auth.uid()
              or exists (
                   select 1 from public.role_assignments ra
                    where ra.user_id = auth.uid()
                      and (ra.tournament_id = t.id
                           or ra.organization_id = t.organization_id)))
    )
  );

grant select on public.match_lineups to authenticated;
grant select on public.match_lineups to service_role;

-- ============================================================
-- 3. set_lineup()
-- ============================================================

create or replace function public.set_lineup(
  p_match uuid,
  p_side text,
  p_starters uuid[],
  p_bench uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match record;
  v_entry uuid;
  v_team uuid;
  v_starters uuid[];
  v_bench uuid[];
  v_all uuid[];
begin
  select m.id, m.tournament_id, m.status, m.home_entry_id, m.away_entry_id,
         t.organization_id, t.created_by, t.players_per_side
    into v_match
    from public.matches m
    join public.tournaments t on t.id = m.tournament_id
   where m.id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  -- only the owner/manager/scorekeeper side (any assigned role) may set lineups
  if auth.uid() is null or not (
       v_match.created_by = auth.uid()
       or exists (
         select 1 from public.role_assignments ra
          where ra.user_id = auth.uid()
            and (ra.tournament_id = v_match.tournament_id
                 or ra.organization_id = v_match.organization_id))) then
    raise exception 'You do not have permission to manage lineups for this match';
  end if;

  if p_side is null or p_side not in ('home', 'away') then
    raise exception 'Side must be home or away';
  end if;

  -- lineups lock at kick-off (first period recorded), and after the result stage
  if exists (select 1 from public.match_events e
              where e.match_id = p_match and e.type = 'period' and e.voided_at is null)
     or v_match.status in ('awaiting_confirmation', 'completed') then
    raise exception 'Lineups cannot be changed after kick-off';
  end if;

  v_starters := coalesce(p_starters, '{}');
  v_bench := coalesce(p_bench, '{}');
  v_all := v_starters || v_bench;

  if array_position(v_all, null) is not null then
    raise exception 'Choose valid players';
  end if;

  if coalesce(array_length(v_all, 1), 0) <>
     (select count(distinct t.player) from unnest(v_all) as t(player)) then
    raise exception 'A player cannot appear twice in a lineup';
  end if;

  if coalesce(array_length(v_starters, 1), 0) > v_match.players_per_side then
    raise exception 'A team cannot start more players than players per side';
  end if;

  v_entry := case p_side
               when 'home' then v_match.home_entry_id
               when 'away' then v_match.away_entry_id
             end;
  if v_entry is null then
    raise exception 'This side does not have a team yet';
  end if;
  select e.team_id into v_team from public.entries e where e.id = v_entry;
  if v_team is null then
    raise exception 'This side does not have a team yet';
  end if;

  if exists (
    select 1 from unnest(v_all) as t(player)
     where not exists (select 1 from public.team_members tm
                        where tm.id = t.player and tm.team_id = v_team)
  ) then
    raise exception 'Every player must belong to this team squad';
  end if;

  delete from public.match_lineups
   where match_id = p_match and side = p_side;

  insert into public.match_lineups (match_id, side, player_id, is_starter)
  select p_match, p_side, t.player, true
    from unnest(v_starters) as t(player);

  insert into public.match_lineups (match_id, side, player_id, is_starter)
  select p_match, p_side, t.player, false
    from unnest(v_bench) as t(player);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'lineup.set', 'match', p_match,
          jsonb_build_object('side', p_side,
                             'starters', coalesce(array_length(v_starters, 1), 0),
                             'bench', coalesce(array_length(v_bench, 1), 0)),
          now());
end;
$$;

revoke execute on function public.set_lineup(uuid, text, uuid[], uuid[]) from public, anon;
grant execute on function public.set_lineup(uuid, text, uuid[], uuid[]) to authenticated, service_role;

-- ============================================================
-- 4. match_events checks: the function is now the enforcement layer.
--    Drop legacy checks (type whitelists, nullability rules) that would reject
--    the new added_time events and no-scorer goals, then add one sane check.
-- ============================================================

do $$
declare r record;
begin
  for r in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.match_events'::regclass
       and c.contype = 'c'
       and c.conname <> 'match_events_sane'
  loop
    execute format('alter table public.match_events drop constraint %I', r.conname);
  end loop;

  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.match_events'::regclass
                    and conname = 'match_events_sane') then
    alter table public.match_events add constraint match_events_sane check (
      type in ('period', 'goal', 'own_goal', 'yellow_card', 'red_card',
               'substitution', 'shootout_kick', 'added_time')
      and (side is null or side in ('home', 'away'))
      and (minute is null or (minute >= 0 and minute <= 200))
    );
  end if;
end $$;

-- ============================================================
-- 5. add_match_event(): on-field rules, kick-off gate, added time
-- ============================================================

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'add_match_event'
  loop
    execute 'drop function ' || r.sig;
  end loop;
end $$;

create function public.add_match_event(
  p_match uuid,
  p_type text,
  p_side text,
  p_minute integer,
  p_player uuid,
  p_assist uuid,
  p_other uuid,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match record;
  v_period text;
  v_entry uuid;
  v_team uuid;
  v_starters uuid[] := '{}';
  v_sub_on uuid[] := '{}';
  v_sub_off uuid[] := '{}';
  v_red uuid[] := '{}';
  v_two_yellow uuid[] := '{}';
  v_off uuid[] := '{}';
  v_on uuid[] := '{}';
  v_minutes integer;
  v_seqdef text;
  v_seq bigint;
begin
  select m.id, m.tournament_id, m.status, m.home_entry_id, m.away_entry_id,
         t.organization_id, t.created_by
    into v_match
    from public.matches m
    join public.tournaments t on t.id = m.tournament_id
   where m.id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  if auth.uid() is null or not (
       v_match.created_by = auth.uid()
       or exists (
         select 1 from public.role_assignments ra
          where ra.user_id = auth.uid()
            and (ra.tournament_id = v_match.tournament_id
                 or ra.organization_id = v_match.organization_id))) then
    raise exception 'You do not have permission to record events for this match';
  end if;

  if p_type is null or p_type not in
     ('period', 'goal', 'own_goal', 'yellow_card', 'red_card',
      'substitution', 'shootout_kick', 'added_time') then
    raise exception 'Unknown event type';
  end if;

  if p_type in ('goal', 'own_goal', 'yellow_card', 'red_card',
                'substitution', 'shootout_kick') then
    if p_side is null or p_side not in ('home', 'away') then
      raise exception 'Choose a side';
    end if;
    if p_minute is null or p_minute < 0 or p_minute > 200 then
      raise exception 'Minute must be between 0 and 200';
    end if;
  end if;

  v_period := coalesce(
    (select e.payload ->> 'name'
       from public.match_events e
      where e.match_id = p_match and e.type = 'period' and e.voided_at is null
      order by e.seq desc
      limit 1),
    'not_started');

  if p_type = 'period' then
    if p_payload is null or p_payload ->> 'name' is null
       or p_payload ->> 'name' not in
          ('not_started', 'first_half', 'half_time', 'second_half', 'full_time',
           'extra_first', 'extra_break', 'extra_second', 'shootout') then
      raise exception 'Unknown period';
    end if;

    -- kick-off: every side whose team has a squad must have a lineup
    if p_payload ->> 'name' = 'first_half' then
      if v_match.home_entry_id is not null then
        select e.team_id into v_team from public.entries e where e.id = v_match.home_entry_id;
        if v_team is not null
           and exists (select 1 from public.team_members tm where tm.team_id = v_team)
           and not exists (select 1 from public.match_lineups l
                            where l.match_id = p_match and l.side = 'home' and l.is_starter) then
          raise exception 'Set the home lineup before kick-off';
        end if;
      end if;
      if v_match.away_entry_id is not null then
        select e.team_id into v_team from public.entries e where e.id = v_match.away_entry_id;
        if v_team is not null
           and exists (select 1 from public.team_members tm where tm.team_id = v_team)
           and not exists (select 1 from public.match_lineups l
                            where l.match_id = p_match and l.side = 'away' and l.is_starter) then
          raise exception 'Set the away lineup before kick-off';
        end if;
      end if;
    end if;

  elsif p_type = 'added_time' then
    begin
      v_minutes := (p_payload ->> 'minutes')::integer;
    exception when others then
      raise exception 'Added time must be a whole number of minutes';
    end;
    if v_minutes is null or v_minutes < 1 or v_minutes > 30 then
      raise exception 'Added time must be between 1 and 30 minutes';
    end if;
    if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second') then
      raise exception 'Added time can only be announced during a half';
    end if;

  elsif p_type = 'shootout_kick' then
    if v_period <> 'shootout' then
      raise exception 'Shootout kicks can only be recorded during a shootout';
    end if;

  else
    -- goal, own_goal, cards, substitution: period rules first
    if p_type in ('goal', 'own_goal') then
      if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second') then
        raise exception 'Goals can only be recorded during play';
      end if;
    elsif p_type in ('yellow_card', 'red_card') then
      if p_player is null then
        raise exception 'Choose the player for the card';
      end if;
      if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second',
                          'half_time', 'extra_break') then
        raise exception 'Cards can only be given during play';
      end if;
    elsif p_type = 'substitution' then
      if p_player is null or p_other is null then
        raise exception 'Choose the player coming on and the player going off';
      end if;
      if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second',
                          'half_time', 'extra_break') then
        raise exception 'Substitutions are not allowed now';
      end if;
    end if;

    -- on-field state for this side, from lineups and earlier events
    v_entry := case p_side
                 when 'home' then v_match.home_entry_id
                 when 'away' then v_match.away_entry_id
               end;
    if v_entry is not null then
      select e.team_id into v_team from public.entries e where e.id = v_entry;
    else
      v_team := null;
    end if;

    v_starters := coalesce(array(
      select l.player_id from public.match_lineups l
       where l.match_id = p_match and l.side = p_side and l.is_starter), '{}');
    v_sub_on := coalesce(array(
      select e.player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'substitution'
         and e.voided_at is null and e.player_id is not null), '{}');
    v_sub_off := coalesce(array(
      select e.other_player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'substitution'
         and e.voided_at is null and e.other_player_id is not null), '{}');
    v_red := coalesce(array(
      select e.player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'red_card'
         and e.voided_at is null and e.player_id is not null), '{}');
    v_two_yellow := coalesce(array(
      select e.player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'yellow_card'
         and e.voided_at is null and e.player_id is not null
       group by e.player_id having count(*) >= 2), '{}');
    v_off := coalesce(array(
      select distinct t.player from unnest(v_sub_off || v_red || v_two_yellow) as t(player)), '{}');
    v_on := coalesce(array(
      select distinct t.player from unnest(v_starters || v_sub_on) as t(player)
       where t.player <> all(v_off)), '{}');

    if p_type in ('goal', 'own_goal') then
      if p_player is not null then
        if v_team is null or not exists (
             select 1 from public.team_members tm
              where tm.id = p_player and tm.team_id = v_team) then
          raise exception 'That player does not play for this team';
        end if;
        if not (p_player = any(v_on)) then
          raise exception 'That player is not on the field';
        end if;
      end if;
      if p_assist is not null then
        if p_assist = p_player then
          raise exception 'A player cannot assist his own goal';
        end if;
        if v_team is null or not exists (
             select 1 from public.team_members tm
              where tm.id = p_assist and tm.team_id = v_team) then
          raise exception 'That player does not play for this team';
        end if;
        if not (p_assist = any(v_on)) then
          raise exception 'That assist player is not on the field';
        end if;
      end if;

    elsif p_type in ('yellow_card', 'red_card') then
      if v_team is null or not exists (
           select 1 from public.team_members tm
            where tm.id = p_player and tm.team_id = v_team) then
        raise exception 'That player does not play for this team';
      end if;
      if not (p_player = any(v_on)) then
        raise exception 'That player is not on the field';
      end if;

    elsif p_type = 'substitution' then
      if v_team is null
         or not exists (select 1 from public.team_members tm
                         where tm.id = p_player and tm.team_id = v_team)
         or not exists (select 1 from public.team_members tm
                         where tm.id = p_other and tm.team_id = v_team) then
        raise exception 'Both players must belong to this team';
      end if;
      if p_player = any(v_on) then
        raise exception 'That player is already on the field';
      end if;
      if p_player = any(v_off) then
        raise exception 'A player who went off cannot come back on';
      end if;
      if not (p_other = any(v_on)) then
        raise exception 'The player going off is not on the field';
      end if;
    end if;
  end if;

  -- insert, assigning seq the same way 0008 did when it used a sequence default
  select column_default into v_seqdef
    from information_schema.columns
   where table_schema = 'public' and table_name = 'match_events' and column_name = 'seq';

  if v_seqdef is not null and v_seqdef like '%nextval%' then
    insert into public.match_events
      (match_id, type, side, minute, player_id, assist_player_id, other_player_id,
       payload, created_at)
    values
      (p_match, p_type, p_side, p_minute, p_player, p_assist, p_other,
       coalesce(p_payload, '{}'::jsonb), now());
  else
    v_seq := coalesce((select max(e.seq) from public.match_events e
                        where e.match_id = p_match), 0) + 1;
    insert into public.match_events
      (match_id, seq, type, side, minute, player_id, assist_player_id, other_player_id,
       payload, created_at)
    values
      (p_match, v_seq, p_type, p_side, p_minute, p_player, p_assist, p_other,
       coalesce(p_payload, '{}'::jsonb), now());
  end if;

  -- kick-off flips the match to live
  if p_type = 'period' and (p_payload ->> 'name') = 'first_half' then
    update public.matches set status = 'live'
     where id = p_match and status = 'scheduled';
  end if;
end;
$$;

revoke execute on function public.add_match_event(uuid, text, text, integer, uuid, uuid, uuid, jsonb)
  from public, anon;
grant execute on function public.add_match_event(uuid, text, text, integer, uuid, uuid, uuid, jsonb)
  to authenticated, service_role;

-- ============================================================
-- 6. Undo: only the most recent event can be voided
-- ============================================================

create or replace function public.match_events_void_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.voided_at is not null and old.voided_at is null then
    if exists (select 1 from public.match_events e
                where e.match_id = old.match_id
                  and e.voided_at is null
                  and e.seq > old.seq) then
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
-- 7. public live view: settings + confirmed result, no contact details
-- ============================================================

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'public_live_match'
  loop
    execute 'drop function ' || r.sig;
  end loop;
end $$;

create function public.public_live_match(p_slug text, p_match uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match record;
  v_events jsonb;
  v_result jsonb := 'null'::jsonb;
begin
  select m.id, m.round_label, m.match_no, m.status, m.motm_player_id,
         m.home_entry_id, m.away_entry_id,
         t.sport, t.name as tournament_name,
         t.match_minutes, t.extra_time_minutes, t.players_per_side
    into v_match
    from public.matches m
    join public.tournaments t on t.id = m.tournament_id
   where m.id = p_match
     and t.slug = p_slug
     and t.status = 'published';
  if not found then
    return null;
  end if;

  -- a result only appears once it is confirmed
  select jsonb_build_object(
           'outcome', r.outcome,
           'decidedBy', r.decided_by,
           'homeScore', r.home_score,
           'awayScore', r.away_score
         )
    into v_result
    from public.match_results r
   where r.match_id = p_match
     and r.confirmed_at is not null
   limit 1;
  if v_result is null then
    v_result := 'null'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id,
           'seq', e.seq,
           'type', e.type,
           'side', e.side,
           'minute', e.minute,
           'player', p.full_name,
           'shirt', p.shirt_number,
           'assist', a.full_name,
           'other', o.full_name,
           'payload', coalesce(e.payload::text, '{}')::jsonb,
           'createdAt', to_char(e.created_at at time zone 'utc',
                                'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
         ) order by e.seq), '[]'::jsonb)
    into v_events
    from public.match_events e
    left join public.team_members p on p.id = e.player_id
    left join public.team_members a on a.id = e.assist_player_id
    left join public.team_members o on o.id = e.other_player_id
   where e.match_id = p_match
     and e.voided_at is null;

  return jsonb_build_object(
    'match', jsonb_build_object(
      'id', v_match.id,
      'roundLabel', v_match.round_label,
      'matchNo', v_match.match_no,
      'status', v_match.status,
      'sport', v_match.sport,
      'tournamentName', v_match.tournament_name,
      'homeName', coalesce(
        (select case
                  when e.team_id is not null then
                    (select tm.name from public.teams tm where tm.id = e.team_id)
                  when e.partner_id is not null then
                    (select p1.full_name || ' & ' || p2.full_name
                       from public.participants p1
                       join public.participants p2 on p2.id = e.partner_id
                      where p1.id = e.participant_id)
                  else
                    (select p.full_name from public.participants p
                      where p.id = e.participant_id)
                end
           from public.entries e
          where e.id = v_match.home_entry_id),
        'To be decided'),
      'awayName', coalesce(
        (select case
                  when e.team_id is not null then
                    (select tm.name from public.teams tm where tm.id = e.team_id)
                  when e.partner_id is not null then
                    (select p1.full_name || ' & ' || p2.full_name
                       from public.participants p1
                       join public.participants p2 on p2.id = e.partner_id
                      where p1.id = e.participant_id)
                  else
                    (select p.full_name from public.participants p
                      where p.id = e.participant_id)
                end
           from public.entries e
          where e.id = v_match.away_entry_id),
        'To be decided'),
      'motmName', (select tm.full_name from public.team_members tm
                    where tm.id = v_match.motm_player_id)
    ),
    'events', v_events,
    'serverTime', to_char(now() at time zone 'utc',
                          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'settings', jsonb_build_object(
      'matchMinutes', v_match.match_minutes,
      'extraTimeMinutes', v_match.extra_time_minutes,
      'playersPerSide', v_match.players_per_side
    ),
    'result', v_result
  );
end;
$$;

revoke execute on function public.public_live_match(text, uuid) from public;
grant execute on function public.public_live_match(text, uuid)
  to anon, authenticated, service_role;
