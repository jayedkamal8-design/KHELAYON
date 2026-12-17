-- Migration 0024: extend the PUBLIC read functions for Batch M (spectator
-- pages): public_fixtures() gains group_label + scheduled_at, public_results()
-- gains group_label. Both keep every field the app already reads.
--
-- Base source is not in the repo, so both functions are DROPPED via their
-- discovered identity arguments (pg_get_function_identity_arguments — avoids
-- 42P13 return-type clashes and text/varchar signature guessing) and
-- recreated from the documented spec:
--   * published tournaments only, names only (mirrors entryName(): team name,
--     "A / B" pairs, individual names, 'To be decided' when a side is empty)
--   * fixtures: round, match_no, round_label, home_name, away_name, status,
--     match_id + NEW group_label, scheduled_at
--   * results: the 11 existing fields + NEW group_label; confirmed
--     (status='completed') only; no notes
--   * security definer, granted to anon + authenticated + service_role
--     (public pages work logged out)
--
-- Run on TEST, then production. Verify: /t/<slug>/fixtures shows group
-- labels; /t/<slug>/live lists live + next matches.

do $$
declare v_args text;
begin
  select pg_get_function_identity_arguments(p.oid) into v_args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'public_fixtures'
   limit 1;
  if v_args is not null then
    execute 'drop function public.public_fixtures(' || v_args || ')';
  end if;
end $$;

create function public.public_fixtures(p_slug text)
returns table (
  round integer,
  match_no integer,
  round_label text,
  home_name text,
  away_name text,
  status text,
  match_id uuid,
  group_label text,
  scheduled_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    m.round,
    m.match_no,
    m.round_label,
    case
      when m.home_entry_id is null then 'To be decided'
      when eh.kind = 'team' then coalesce(th.name, 'Unnamed team')
      when eh.kind = 'pair' then coalesce(ph.full_name, '?') || ' / ' || coalesce(php.full_name, '?')
      else coalesce(ph.full_name, 'Unnamed player')
    end as home_name,
    case
      when m.away_entry_id is null then 'To be decided'
      when ea.kind = 'team' then coalesce(ta.name, 'Unnamed team')
      when ea.kind = 'pair' then coalesce(pa.full_name, '?') || ' / ' || coalesce(pap.full_name, '?')
      else coalesce(pa.full_name, 'Unnamed player')
    end as away_name,
    m.status::text as status,
    m.id as match_id,
    m.group_label,
    m.scheduled_at
  from public.tournaments t
  join public.matches m on m.tournament_id = t.id
  left join public.entries eh on eh.id = m.home_entry_id
  left join public.teams th on th.id = eh.team_id
  left join public.participants ph on ph.id = eh.participant_id
  left join public.participants php on php.id = eh.partner_id
  left join public.entries ea on ea.id = m.away_entry_id
  left join public.teams ta on ta.id = ea.team_id
  left join public.participants pa on pa.id = ea.participant_id
  left join public.participants pap on pap.id = ea.partner_id
  where t.slug = p_slug and t.status = 'published'
  order by m.round, m.match_no;
$$;

revoke execute on function public.public_fixtures(text) from public;
grant execute on function public.public_fixtures(text) to anon, authenticated, service_role;

do $$
declare v_args text;
begin
  select pg_get_function_identity_arguments(p.oid) into v_args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'public_results'
   limit 1;
  if v_args is not null then
    execute 'drop function public.public_results(' || v_args || ')';
  end if;
end $$;

create function public.public_results(p_slug text)
returns table (
  round integer,
  match_no integer,
  round_label text,
  home_name text,
  away_name text,
  outcome text,
  decided_by text,
  home_score integer,
  away_score integer,
  details jsonb,
  motm_name text,
  group_label text
)
language sql
security definer
set search_path = public
as $$
  select
    m.round,
    m.match_no,
    m.round_label,
    case
      when m.home_entry_id is null then 'To be decided'
      when eh.kind = 'team' then coalesce(th.name, 'Unnamed team')
      when eh.kind = 'pair' then coalesce(ph.full_name, '?') || ' / ' || coalesce(php.full_name, '?')
      else coalesce(ph.full_name, 'Unnamed player')
    end as home_name,
    case
      when m.away_entry_id is null then 'To be decided'
      when ea.kind = 'team' then coalesce(ta.name, 'Unnamed team')
      when ea.kind = 'pair' then coalesce(pa.full_name, '?') || ' / ' || coalesce(pap.full_name, '?')
      else coalesce(pa.full_name, 'Unnamed player')
    end as away_name,
    mr.outcome::text as outcome,
    mr.decided_by::text as decided_by,
    mr.home_score,
    mr.away_score,
    mr.details,
    coalesce(tmm.full_name, null) as motm_name,
    m.group_label
  from public.tournaments t
  join public.matches m on m.tournament_id = t.id
  join public.match_results mr on mr.match_id = m.id
  left join public.entries eh on eh.id = m.home_entry_id
  left join public.teams th on th.id = eh.team_id
  left join public.participants ph on ph.id = eh.participant_id
  left join public.participants php on php.id = eh.partner_id
  left join public.entries ea on ea.id = m.away_entry_id
  left join public.teams ta on ta.id = ea.team_id
  left join public.participants pa on pa.id = ea.participant_id
  left join public.participants pap on pap.id = ea.partner_id
  left join public.team_members tmm on tmm.id = m.motm_player_id
  where t.slug = p_slug
    and t.status = 'published'
    and m.status = 'completed'
  order by m.round, m.match_no;
$$;

revoke execute on function public.public_results(text) from public;
grant execute on function public.public_results(text) to anon, authenticated, service_role;
