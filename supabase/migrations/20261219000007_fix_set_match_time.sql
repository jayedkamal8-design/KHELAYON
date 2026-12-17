-- Migration 0021: set_match_time reads matches.created_by — column does not
-- exist (proven by 0019/0020). 0010 selected `v_match public.matches%rowtype`
-- and checked `v_match.created_by = auth.uid()` -> runtime error on every
-- call -> the app's fallback "The kick-off time could not be set."
--
-- 0021: same signature and behaviour, permission check now uses
-- tournaments.created_by (exists) + role_assignments — the same rule as
-- create_group_fixtures / schedule_fixtures. Audit insert guarded with
-- to_regclass. Return type unchanged (void) -> plain create or replace.
--
-- Verify: set a kick-off time on a match -> "Kick-off time saved."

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
  v_t public.tournaments%rowtype;
begin
  if p_when is null then
    raise exception 'Kick-off time is required' using errcode = 'P0001';
  end if;

  select * into v_match from public.matches where id = p_match;
  if not found then
    raise exception 'Match not found' using errcode = 'P0001';
  end if;

  select * into v_t from public.tournaments where id = v_match.tournament_id;

  -- owner/manager side (any assigned role) or the tournament creator —
  -- tournaments.created_by, NOT matches.created_by (that column does not exist)
  if auth.uid() is null or not (
       (v_t.id is not null and v_t.created_by = auth.uid())
       or exists (
         select 1 from public.role_assignments ra
         where ra.user_id = auth.uid()
           and (ra.tournament_id = v_match.tournament_id
                or (v_t.id is not null and ra.organization_id = v_t.organization_id)))) then
    raise exception 'You do not have permission to schedule this match' using errcode = 'P0001';
  end if;

  if v_match.status <> 'scheduled' then
    raise exception 'Only matches that have not started can be given a kick-off time' using errcode = 'P0001';
  end if;

  update public.matches set scheduled_at = p_when where id = p_match;

  if to_regclass('public.audit_logs') is not null then
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
    values (auth.uid(), 'match.time_set', 'match', p_match,
            jsonb_build_object('when', p_when), now());
  end if;
end;
$$;

revoke execute on function public.set_match_time(uuid, timestamptz) from public, anon;
grant execute on function public.set_match_time(uuid, timestamptz) to authenticated, service_role;
