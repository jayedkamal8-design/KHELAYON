-- KHELAYON: match schedule — kick-off times for fixtures
-- STATUS: DRAFT, NOT YET RUN. Run on the TEST Supabase project first.
--
-- Adds matches.scheduled_at (the "scheduled time" that was designed but never
-- used) plus two functions:
--   set_match_time(match, when)          — set one match's kick-off
--   schedule_fixtures(tournament, start, gap_minutes)
--                                        — time the whole schedule in one go:
--                                           every still-scheduled match in
--                                           round/match order, start + n*gap

alter table public.matches
  add column if not exists scheduled_at timestamptz;

comment on column public.matches.scheduled_at is
  'Kick-off time shown in the schedule (Asia/Dhaka). Null = not scheduled yet.';

-- ============================================================
-- 1. set_match_time(): one match, one time
-- ============================================================

create or replace function public.set_match_time(
  p_match uuid,
  p_when timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
begin
  if p_when is null then
    raise exception 'Kick-off time is required';
  end if;

  select * into v_match from public.matches where id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  -- owner/manager/scorekeeper side (any assigned role) or the tournament creator
  if auth.uid() is null or not (
       v_match.created_by = auth.uid()
       or exists (
         select 1 from public.role_assignments ra
         where ra.user_id = auth.uid()
           and (ra.tournament_id = v_match.tournament_id
                or ra.organization_id = (select organization_id
                                         from public.tournaments
                                         where id = v_match.tournament_id)))) then
    raise exception 'You do not have permission to schedule this match';
  end if;

  if v_match.status <> 'scheduled' then
    raise exception 'Only matches that have not started can be given a kick-off time';
  end if;

  update public.matches set scheduled_at = p_when where id = p_match;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match.time_set', 'match', p_match,
          jsonb_build_object('when', p_when), now());
end;
$$;

revoke execute on function public.set_match_time(uuid, timestamptz) from public, anon;
grant execute on function public.set_match_time(uuid, timestamptz) to authenticated, service_role;

-- ============================================================
-- 2. schedule_fixtures(): time the whole schedule in one call
-- ============================================================

create or replace function public.schedule_fixtures(
  p_tournament uuid,
  p_start timestamptz,
  p_gap_minutes integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_when timestamptz := p_start;
  v_count integer := 0;
  r record;
begin
  if p_start is null then
    raise exception 'Start time is required';
  end if;
  if p_gap_minutes is null or p_gap_minutes < 1 or p_gap_minutes > 1440 then
    raise exception 'Minutes between matches must be 1 to 1440';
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
    raise exception 'You do not have permission to schedule these fixtures';
  end if;

  -- Only matches that have not started move; finished/underway matches keep
  -- whatever time they already had.
  for r in
    select id from public.matches
    where tournament_id = p_tournament
      and status = 'scheduled'
    order by round, match_no
  loop
    update public.matches set scheduled_at = v_when where id = r.id;
    v_when := v_when + make_interval(mins => p_gap_minutes);
    v_count := v_count + 1;
  end loop;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match.schedule_all', 'tournament', p_tournament,
          jsonb_build_object('count', v_count, 'start', p_start,
                             'gap_minutes', p_gap_minutes), now());

  return v_count;
end;
$$;

revoke execute on function public.schedule_fixtures(uuid, timestamptz, integer) from public, anon;
grant execute on function public.schedule_fixtures(uuid, timestamptz, integer) to authenticated, service_role;
