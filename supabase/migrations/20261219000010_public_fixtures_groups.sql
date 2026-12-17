-- ---------------------------------------------------------------------------
-- 0024: group label (and kick-off time) on the public fixture/results APIs.
-- The public tournament pages need to know which group a match belongs to
-- (group standings tables, "Group A" chips) and when it kicks off. The
-- existing functions are rewritten through a guarded drop so a database that
-- already has a different version cannot collide (42P13).
--
-- Join graph verified against the live schema and the app's own entryName:
--   entries.kind ('team' | 'pair' | individual), entries.team_id -> teams.id,
--   entries.participant_id / entries.partner_id -> participants.id,
--   matches.motm_player_id -> team_members.id (full_name lives there).
-- Published tournaments only, completed matches only, no contact details.
-- ---------------------------------------------------------------------------
do $$
declare
  v_args text;
begin
  select pg_get_function_identity_arguments(p.oid)
    into v_args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'public_fixtures';
  if v_args is not null then
    execute format('drop function public.public_fixtures(%s)', v_args);
  end if;
end $$;

create function public_fixtures(p_slug text)
returns table (
  round          integer,
  match_no       integer,
  round_label    text,
  home_name      text,
  away_name      text,
  status         text,
  match_id       uuid,
  group_label    text,
  scheduled_at   timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.round,
    m.match_no,
    m.round_label,
    case
      when eh.kind = 'team'
        then coalesce(th.name, 'Unnamed team')
      when eh.kind = 'pair'
        then coalesce(ph.full_name, '?') || ' / ' || coalesce(php.full_name, '?')
      else coalesce(ph.full_name, 'Unnamed player')
    end as home_name,
    case
      when ea.kind = 'team'
        then coalesce(ta.name, 'Unnamed team')
      when ea.kind = 'pair'
        then coalesce(pa.full_name, '?') || ' / ' || coalesce(pap.full_name, '?')
      else coalesce(pa.full_name, 'Unnamed player')
    end as away_name,
    m.status,
    m.id as match_id,
    m.group_label,
    m.scheduled_at
  from matches m
  join tournaments t on t.id = m.tournament_id and t.status = 'published'
  left join entries eh on eh.id = m.home_entry_id
  left join entries ea on ea.id = m.away_entry_id
  left join teams th on th.id = eh.team_id
  left join teams ta on ta.id = ea.team_id
  left join participants ph on ph.id = eh.participant_id
  left join participants php on php.id = eh.partner_id
  left join participants pa on pa.id = ea.participant_id
  left join participants pap on pap.id = ea.partner_id
  where t.slug = p_slug
    and m.round is not null
  order by m.round, m.match_no
$$;

revoke execute on function public.public_fixtures(text) from public;
grant execute on function public.public_fixtures(text) to anon, authenticated, service_role;

do $$
declare
  v_args text;
begin
  select pg_get_function_identity_arguments(p.oid)
    into v_args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'public_results';
  if v_args is not null then
    execute format('drop function public.public_results(%s)', v_args);
  end if;
end $$;

create function public_results(p_slug text)
returns table (
  round          integer,
  match_no       integer,
  round_label    text,
  home_name      text,
  away_name      text,
  outcome        text,
  decided_by     text,
  home_score     integer,
  away_score     integer,
  details        jsonb,
  motm_name      text,
  group_label    text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.round,
    m.match_no,
    m.round_label,
    case
      when eh.kind = 'team'
        then coalesce(th.name, 'Unnamed team')
      when eh.kind = 'pair'
        then coalesce(ph.full_name, '?') || ' / ' || coalesce(php.full_name, '?')
      else coalesce(ph.full_name, 'Unnamed player')
    end as home_name,
    case
      when ea.kind = 'team'
        then coalesce(ta.name, 'Unnamed team')
      when ea.kind = 'pair'
        then coalesce(pa.full_name, '?') || ' / ' || coalesce(pap.full_name, '?')
      else coalesce(pa.full_name, 'Unnamed player')
    end as away_name,
    r.outcome,
    r.decided_by,
    r.home_score,
    r.away_score,
    r.details,
    tmm.full_name as motm_name,
    m.group_label
  from matches m
  join match_results r on r.match_id = m.id
  join tournaments t on t.id = m.tournament_id and t.status = 'published'
  left join entries eh on eh.id = m.home_entry_id
  left join entries ea on ea.id = m.away_entry_id
  left join teams th on th.id = eh.team_id
  left join teams ta on ta.id = ea.team_id
  left join participants ph on ph.id = eh.participant_id
  left join participants php on php.id = eh.partner_id
  left join participants pa on pa.id = ea.participant_id
  left join participants pap on pap.id = ea.partner_id
  left join team_members tmm on tmm.id = m.motm_player_id
  where t.slug = p_slug
    and m.round is not null
    and m.status = 'completed'
  order by m.round, m.match_no
$$;

revoke execute on function public.public_results(text) from public;
grant execute on function public.public_results(text) to anon, authenticated, service_role;
