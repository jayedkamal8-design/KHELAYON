-- KHELAYON: group stage — groups with qualifiers into a knockout
-- STATUS: DRAFT, NOT YET RUN. Run on the TEST Supabase project first.
--
-- Tournaments gain two settings (used when format = 'groups'):
--   group_count        — how many groups the entries are split into
--   qualify_per_group  — how many teams from each group reach the knockout
--                        (1 = winners only, 2 = winners and runners-up)
-- Matches gain:
--   group_label      — 'A', 'B', ... for group-stage matches
--   home_qualifier / away_qualifier — 'A1', 'B2', ... for knockout slots that
--                        are fed by a group position instead of a match
-- set_match_slots() writes those fields (and, later, the qualified entry ids)
-- right after create_fixtures(), which does not know about them.

alter table public.tournaments
  add column if not exists group_count integer;

alter table public.tournaments
  add column if not exists qualify_per_group integer;

comment on column public.tournaments.group_count is
  'Number of groups when format = groups (2 to 8). Null otherwise.';
comment on column public.tournaments.qualify_per_group is
  'How many teams per group reach the knockout when format = groups (1 or 2).';

alter table public.matches
  add column if not exists group_label text;

alter table public.matches
  add column if not exists home_qualifier text;

alter table public.matches
  add column if not exists away_qualifier text;

comment on column public.matches.group_label is
  'Group letter (A, B, ...) for group-stage matches; null otherwise.';
comment on column public.matches.home_qualifier is
  'Group-position code (A1 = winner of Group A, A2 = runner-up) feeding this knockout slot; null otherwise.';
comment on column public.matches.away_qualifier is
  'Group-position code feeding this knockout slot; null otherwise.';

-- ============================================================
-- set_match_slots(): save group labels / qualifier codes / advanced entries
-- ============================================================

create or replace function public.set_match_slots(
  p_tournament uuid,
  p_slots jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_match public.matches%rowtype;
  v_item jsonb;
  v_round integer;
  v_match_no integer;
  v_count integer := 0;
begin
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) = 0 then
    raise exception 'No match slots given';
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
    raise exception 'You do not have permission to update these fixtures';
  end if;

  for v_item in select * from jsonb_array_elements(p_slots)
  loop
    v_round := (v_item->>'round')::integer;
    v_match_no := (v_item->>'match_no')::integer;
    if v_round is null or v_match_no is null then
      raise exception 'Every slot needs a round and match number';
    end if;

    select * into v_match from public.matches
     where tournament_id = p_tournament
       and round = v_round
       and match_no = v_match_no;
    if not found then
      raise exception 'Match % of round % was not found in this tournament', v_match_no, v_round;
    end if;
    if v_match.status <> 'scheduled' then
      raise exception 'Only matches that have not started can be updated';
    end if;

    -- Qualified entries must really belong to this tournament.
    if v_item ? 'home_entry' and (v_item->>'home_entry') is not null then
      if not exists (select 1 from public.entries
                      where id = (v_item->>'home_entry')::uuid
                        and tournament_id = p_tournament) then
        raise exception 'That entry does not belong to this tournament';
      end if;
    end if;
    if v_item ? 'away_entry' and (v_item->>'away_entry') is not null then
      if not exists (select 1 from public.entries
                      where id = (v_item->>'away_entry')::uuid
                        and tournament_id = p_tournament) then
        raise exception 'That entry does not belong to this tournament';
      end if;
    end if;

    update public.matches
       set group_label      = case when v_item ? 'group_label'
                                  then v_item->>'group_label'
                                  else group_label end,
           home_qualifier   = case when v_item ? 'home_qualifier'
                                  then v_item->>'home_qualifier'
                                  else home_qualifier end,
           away_qualifier   = case when v_item ? 'away_qualifier'
                                  then v_item->>'away_qualifier'
                                  else away_qualifier end,
           home_entry_id    = case when v_item ? 'home_entry'
                                  then (v_item->>'home_entry')::uuid
                                  else home_entry_id end,
           away_entry_id    = case when v_item ? 'away_entry'
                                  then (v_item->>'away_entry')::uuid
                                  else away_entry_id end
     where id = v_match.id;
    v_count := v_count + 1;
  end loop;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match.slots_set', 'tournament', p_tournament,
          jsonb_build_object('count', v_count), now());
end;
$$;

revoke execute on function public.set_match_slots(uuid, jsonb) from public, anon;
grant execute on function public.set_match_slots(uuid, jsonb) to authenticated, service_role;
