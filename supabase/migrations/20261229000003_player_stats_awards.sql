-- ============================================================
-- player statistics, award candidates and confirmed awards (football first)
--
-- Statistics are ALWAYS derived from the authoritative records: non-voided
-- match_events of matches that have a match_results row ("finalized").
-- Cancelled events are excluded automatically; editing/cancelling a result or
-- an event recalculates everything because nothing is copied or cached.
--
-- Award candidates are computed on the fly from those statistics. Official
-- awards live in tournament_awards and are only official once an organizer
-- confirms them. Where the data does not support an award (e.g. no goalkeeper
-- is identified anywhere), NO candidate is invented.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Aggregated player statistics for one tournament.
--    Minutes are derived from lineups + substitution/card events: a starter
--    is on from kick-off, a substitute from the minute they came on, and each
--    leaves at their red card, second yellow or substitution minute — or the
--    end of the match otherwise.
-- ------------------------------------------------------------

create or replace function public.tournament_player_stats(p_tournament uuid)
returns table (
  player_id uuid,
  player_name text,
  shirt_number integer,
  team_id uuid,
  team_name text,
  team_logo_url text,
  goals integer,
  penalties_scored integer,
  own_goals integer,
  assists integer,
  yellow_cards integer,
  red_cards integer,
  appearances integer,
  starts integer,
  minutes integer,
  clean_sheets integer,
  shootout_scored integer,
  shootout_missed integer
)
language sql stable security definer set search_path = public
as $$
  with finalized as (
    select m.id as match_id,
           coalesce(t.match_minutes, 90) as match_length
    from public.matches m
    join public.tournaments t on t.id = m.tournament_id
    where m.tournament_id = p_tournament
      and exists (select 1 from public.match_results r where r.match_id = m.id)
  ),
  squad as (
    select tm.id as player_id,
           tm.team_id,
           tm.full_name,
           tm.shirt_number
    from public.entries e
    join public.teams te on te.id = e.team_id
    join public.team_members tm on tm.team_id = te.id
    where e.tournament_id = p_tournament
  ),
  ev as (
    select e.match_id, e.seq, e.type, e.minute, e.player_id, e.assist_player_id,
           e.payload
    from public.match_events e
    join finalized f on f.match_id = e.match_id
    where e.voided_at is null
  ),
  goal_rows as (
    select player_id, assist_player_id, payload
    from ev where type = 'goal' and player_id is not null
  ),
  scored as (
    select s.player_id,
           count(*) filter (where g.player_id is not null)::int as goals,
           count(*) filter (where g.player_id is not null
                              and g.payload->>'kind' = 'penalty')::int as penalties_scored
    from squad s
    left join goal_rows g on g.player_id = s.player_id
    group by s.player_id
  ),
  assisted as (
    select s.player_id, count(g.assist_player_id)::int as assists
    from squad s
    left join goal_rows g on g.assist_player_id = s.player_id
    group by s.player_id
  ),
  og as (
    select s.player_id,
           count(*) filter (where e.player_id is not null)::int as own_goals
    from squad s
    left join ev e on e.type = 'own_goal' and e.player_id = s.player_id
    group by s.player_id
  ),
  cards as (
    select s.player_id,
           count(*) filter (where e.type = 'yellow_card')::int as yellow_cards,
           count(*) filter (where e.type = 'red_card')::int as red_cards
    from squad s
    left join ev e on e.type in ('yellow_card', 'red_card') and e.player_id = s.player_id
    group by s.player_id
  ),
  kicks as (
    select s.player_id,
           count(*) filter (where e.payload->>'scored' = 'true')::int as shootout_scored,
           count(*) filter (where e.payload->>'scored' = 'false')::int as shootout_missed
    from squad s
    left join ev e on e.type = 'shootout_kick' and e.player_id = s.player_id
    group by s.player_id
  ),
  played as (
    -- one row per player per match they appeared in
    select distinct s.player_id, f.match_id
    from squad s
    join finalized f on true
    where exists (select 1 from public.match_lineups l
                   where l.match_id = f.match_id and l.player_id = s.player_id
                     and l.is_starter)
       or exists (select 1 from ev e
                   where e.match_id = f.match_id and e.type = 'substitution'
                     and e.player_id = s.player_id)
  ),
  start_rows as (
    select distinct s.player_id, f.match_id
    from squad s
    join finalized f on true
    where exists (select 1 from public.match_lineups l
                   where l.match_id = f.match_id and l.player_id = s.player_id
                     and l.is_starter)
  ),
  stint as (
    select p.player_id, p.match_id,
           case when exists (select 1 from ev e
                              where e.match_id = p.match_id and e.type = 'substitution'
                                and e.player_id = p.player_id)
                then (select min(e.minute) from ev e
                       where e.match_id = p.match_id and e.type = 'substitution'
                         and e.player_id = p.player_id)
                else 0 end as on_min,
           least(
             coalesce((select min(e.minute) from ev e
                        where e.match_id = p.match_id and e.type = 'red_card'
                          and e.player_id = p.player_id), 2147483647),
             coalesce((select min(q.minute) from (
                        select e.minute, row_number() over (order by e.seq) as rn
                          from ev e
                         where e.match_id = p.match_id and e.type = 'yellow_card'
                           and e.player_id = p.player_id) q
                       where q.rn >= 2), 2147483647),
             coalesce((select min(e.minute) from ev e
                        where e.match_id = p.match_id and e.type = 'substitution'
                          and e.other_player_id = p.player_id), 2147483647),
             (select f.match_length from finalized f where f.match_id = p.match_id)
           ) as off_min
    from played p
  ),
  mins as (
    select player_id, sum(greatest(0, off_min - on_min))::int as minutes
    from stint
    group by player_id
  ),
  sheets as (
    -- A clean sheet belongs to a player only when they started that match as
    -- the goalkeeper (match_lineups.role). Nothing invents a goalkeeper.
    select l.player_id, count(*)::int as clean_sheets
    from public.match_lineups l
    join finalized f on f.match_id = l.match_id
    join public.match_results r on r.match_id = l.match_id
    where l.is_starter
      and lower(coalesce(l.role, '')) in ('goalkeeper', 'gk', 'goalie', 'goal keeper')
      and (case l.side when 'home' then r.away_score else r.home_score end) = 0
    group by l.player_id
  )
  select s.player_id,
         s.full_name,
         s.shirt_number,
         s.team_id,
         te.name,
         te.logo_url,
         coalesce(sc.goals, 0),
         coalesce(sc.penalties_scored, 0),
         coalesce(o.own_goals, 0),
         coalesce(a.assists, 0),
         coalesce(c.yellow_cards, 0),
         coalesce(c.red_cards, 0),
         (select count(*) from played p where p.player_id = s.player_id)::int,
         (select count(*) from start_rows p where p.player_id = s.player_id)::int,
         coalesce(m.minutes, 0),
         coalesce(sh.clean_sheets, 0),
         coalesce(k.shootout_scored, 0),
         coalesce(k.shootout_missed, 0)
  from squad s
  join public.teams te on te.id = s.team_id
  left join scored sc on sc.player_id = s.player_id
  left join assisted a on a.player_id = s.player_id
  left join og o on o.player_id = s.player_id
  left join cards c on c.player_id = s.player_id
  left join mins m on m.player_id = s.player_id
  left join sheets sh on sh.player_id = s.player_id
  left join kicks k on k.player_id = s.player_id
$$;

revoke all on function public.tournament_player_stats(uuid) from public, anon;
grant execute on function public.tournament_player_stats(uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- 2. Award candidates — computed suggestions only, never an award.
--    Golden Boot / Playmaker / Golden Glove / Fair Play come from the stats;
--    Player of the Tournament, MVP and Best Defender are organizer-selected
--    and get NO automatic candidates.
-- ------------------------------------------------------------

create or replace function public.award_candidates(p_tournament uuid)
returns table (
  award_key text,
  player_id uuid,
  player_name text,
  team_name text,
  metric integer,
  basis text
)
language sql stable security definer set search_path = public
as $$
  with s as (select * from public.tournament_player_stats(p_tournament)),
  boot as (
    select * from s where goals > 0 and goals = (select max(goals) from s)
  ),
  play as (
    select * from s where assists > 0 and assists = (select max(assists) from s)
  ),
  glove as (
    select * from s where clean_sheets > 0 and clean_sheets = (select max(clean_sheets) from s)
  ),
  fair as (
    select * from s
     where appearances > 0 and red_cards = 0 and yellow_cards = 0
       and appearances = (select max(appearances) from s
                           where appearances > 0 and red_cards = 0 and yellow_cards = 0)
  )
  select 'golden_boot', b.player_id, b.player_name, b.team_name, b.goals,
         b.goals || ' goal(s)'
    from boot b
  union all
  select 'playmaker', p.player_id, p.player_name, p.team_name, p.assists,
         p.assists || ' assist(s)'
    from play p
  union all
  select 'golden_glove', g.player_id, g.player_name, g.team_name, g.clean_sheets,
         g.clean_sheets || ' clean sheet(s)'
    from glove g
  union all
  select 'fair_play', f.player_id, f.player_name, f.team_name, f.appearances,
         'no cards in ' || f.appearances || ' match(es)'
    from fair f
$$;

revoke all on function public.award_candidates(uuid) from public, anon;
grant execute on function public.award_candidates(uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- 3. Official awards — one row per award per tournament. Direct writes are
--    blocked (RLS, no write policies); set_tournament_award is the only way
--    in, and it is permission-checked and audited.
-- ------------------------------------------------------------

create table if not exists public.tournament_awards (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  award_key text not null check (award_key in (
    'golden_boot', 'playmaker', 'golden_glove', 'player_of_the_tournament',
    'mvp', 'best_defender', 'fair_play')),
  winner_player_id uuid references public.team_members (id) on delete set null,
  selection_source text not null check (selection_source in ('statistics', 'organizer')),
  notes text,
  confirmed_at timestamptz,
  confirmed_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, award_key)
);

create index if not exists tournament_awards_tournament_idx
  on public.tournament_awards (tournament_id);

alter table public.tournament_awards enable row level security;

drop policy if exists tournament_awards_select_public on public.tournament_awards;
create policy tournament_awards_select_public on public.tournament_awards
  for select to anon, authenticated
  using (exists (select 1 from public.tournaments t
                  where t.id = tournament_awards.tournament_id
                    and t.status = 'published'));

drop policy if exists tournament_awards_select_roles on public.tournament_awards;
create policy tournament_awards_select_roles on public.tournament_awards
  for select to authenticated
  using (public.has_tournament_role(tournament_awards.tournament_id, array[
    'tournament_owner', 'tournament_manager', 'registration_editor',
    'fixture_editor', 'scorekeeper', 'media_editor', 'viewer']));

grant select on public.tournament_awards to anon, authenticated;

drop trigger if exists tournament_awards_touch on public.tournament_awards;
create trigger tournament_awards_touch
  before update on public.tournament_awards
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------
-- 4. set_tournament_award — organizer confirms / overrides / selects.
-- ------------------------------------------------------------

create or replace function public.set_tournament_award(
  p_tournament uuid,
  p_award_key text,
  p_player_id uuid,
  p_source text,
  p_confirm boolean,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exists boolean;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;
  if not public.kh_is_tournament_boss(p_tournament) then
    raise exception 'Only the tournament owner or a manager can manage awards';
  end if;
  if p_award_key is null or p_award_key not in (
       'golden_boot', 'playmaker', 'golden_glove', 'player_of_the_tournament',
       'mvp', 'best_defender', 'fair_play') then
    raise exception 'Unknown award';
  end if;
  if p_source is null or p_source not in ('statistics', 'organizer') then
    raise exception 'Choose how the winner was selected';
  end if;

  if p_player_id is null then
    delete from public.tournament_awards
     where tournament_id = p_tournament and award_key = p_award_key;
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
    values (auth.uid(), 'award.cleared', 'tournament', p_tournament,
            jsonb_build_object('award_key', p_award_key), now());
    return;
  end if;

  -- The winner must belong to a squad with an entry in this tournament.
  select exists (
    select 1
      from public.entries e
      join public.team_members tm on tm.team_id = e.team_id
     where e.tournament_id = p_tournament and tm.id = p_player_id
  ) into v_exists;
  if not v_exists then
    raise exception 'That player does not belong to a team in this tournament';
  end if;

  -- A 'statistics' selection must match a calculated candidate; picking
  -- anyone else is an explicit organiser override ('organizer').
  if p_source = 'statistics' then
    select exists (
      select 1 from public.award_candidates(p_tournament) c
       where c.award_key = p_award_key and c.player_id = p_player_id
    ) into v_exists;
    if not v_exists then
      raise exception 'That player is not among the calculated candidates for this award. Select the winner as an organizer choice to override.';
    end if;
  end if;

  insert into public.tournament_awards
    (tournament_id, award_key, winner_player_id, selection_source, notes,
     confirmed_at, confirmed_by)
  values
    (p_tournament, p_award_key, p_player_id, p_source, nullif(trim(p_notes), ''),
     case when coalesce(p_confirm, false) then now() end,
     case when coalesce(p_confirm, false) then auth.uid() end)
  on conflict (tournament_id, award_key) do update
    set winner_player_id = excluded.winner_player_id,
        selection_source = excluded.selection_source,
        notes = excluded.notes,
        confirmed_at = excluded.confirmed_at,
        confirmed_by = excluded.confirmed_by;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(),
          case when coalesce(p_confirm, false) then 'award.confirmed' else 'award.selected' end,
          'tournament', p_tournament,
          jsonb_build_object('award_key', p_award_key,
                             'player_id', p_player_id,
                             'source', p_source),
          now());
end;
$$;

revoke all on function public.set_tournament_award(uuid, text, uuid, text, boolean, text) from public, anon;
grant execute on function public.set_tournament_award(uuid, text, uuid, text, boolean, text) to authenticated, service_role;

-- ------------------------------------------------------------
-- 5. reassign_player — correct a wrong player-to-team association.
-- ------------------------------------------------------------

create or replace function public.reassign_player(p_player uuid, p_new_team uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_team uuid;
  v_tournament uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select tm.team_id into v_old_team from public.team_members tm where tm.id = p_player;
  if v_old_team is null then
    raise exception 'Player not found';
  end if;
  if v_old_team = p_new_team then
    return;
  end if;

  -- The caller must boss a tournament where both teams have entries.
  select e.tournament_id into v_tournament
    from public.entries e
    join public.entries e2 on e2.tournament_id = e.tournament_id and e2.team_id = p_new_team
   where e.team_id = v_old_team
     and public.kh_is_tournament_boss(e.tournament_id)
   limit 1;
  if v_tournament is null then
    raise exception 'Only the tournament owner or a manager of a tournament with both teams can move a player';
  end if;

  update public.team_members set team_id = p_new_team where id = p_player;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'player.reassigned', 'player', p_player,
          jsonb_build_object('from_team', v_old_team,
                             'to_team', p_new_team,
                             'tournament_id', v_tournament),
          now());
end;
$$;

revoke all on function public.reassign_player(uuid, uuid) from public, anon;
grant execute on function public.reassign_player(uuid, uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- 6. Public read wrappers (published tournaments only).
-- ------------------------------------------------------------

create or replace function public.public_player_stats(p_slug text)
returns table (
  player_id uuid,
  player_name text,
  team_name text,
  team_logo_url text,
  goals integer,
  penalties_scored integer,
  own_goals integer,
  assists integer,
  yellow_cards integer,
  red_cards integer,
  appearances integer,
  starts integer,
  minutes integer,
  clean_sheets integer,
  shootout_scored integer,
  shootout_missed integer
)
language sql stable security definer set search_path = public
as $$
  select s.player_id, s.player_name, s.team_name, s.team_logo_url,
         s.goals, s.penalties_scored, s.own_goals, s.assists,
         s.yellow_cards, s.red_cards, s.appearances, s.starts,
         s.minutes, s.clean_sheets, s.shootout_scored, s.shootout_missed
  from public.tournament_player_stats(
         (select t.id from public.tournaments t
           where t.slug = p_slug and t.status = 'published')) s
$$;

create or replace function public.public_confirmed_awards(p_slug text)
returns table (
  award_key text,
  winner_player_id uuid,
  player_name text,
  team_name text,
  selection_source text,
  notes text
)
language sql stable security definer set search_path = public
as $$
  select a.award_key, a.winner_player_id, tm.full_name, te.name,
         a.selection_source, a.notes
  from public.tournament_awards a
  join public.tournaments t on t.id = a.tournament_id
  join public.team_members tm on tm.id = a.winner_player_id
  left join public.teams te on te.id = tm.team_id
  where t.slug = p_slug
    and t.status = 'published'
    and a.confirmed_at is not null
$$;

grant execute on function public.public_player_stats(text) to anon, authenticated, service_role;
grant execute on function public.public_confirmed_awards(text) to anon, authenticated, service_role;

commit;
