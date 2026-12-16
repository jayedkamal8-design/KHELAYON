-- KHELAYON: custom fixtures — organizer-chosen groups and manual matches
-- STATUS: DRAFT, NOT YET RUN. Run on the TEST Supabase project first, then
-- production.
--
-- tournaments.custom_groups: jsonb map { entryId: "A" | "B" | ... } — the
-- organizer's own group assignment instead of the automatic draw. Remember
-- the rule from 0013: new tournaments columns need explicit grants.
--
-- add_custom_match(): insert one scheduled match by hand (home vs away),
-- optionally into a group, with a free-text round label. Repeated labels join
-- the same round; otherwise a new round is started.

alter table public.tournaments
  add column if not exists custom_groups jsonb;

comment on column public.tournaments.custom_groups is
  'Organizer-chosen group assignment {entryId: "A"...} for format = groups; null = automatic draw.';

grant select (custom_groups)
  on public.tournaments to authenticated;

grant update (custom_groups)
  on public.tournaments to authenticated;

-- ============================================================
-- add_custom_match(): one hand-made match
-- ============================================================

create or replace function public.add_custom_match(
  p_tournament uuid,
  p_home uuid,
  p_away uuid,
  p_label text,
  p_group text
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
    tournament_id, organization_id, created_by,
    round, match_no, round_label, status,
    home_entry_id, away_entry_id, group_label
  ) values (
    p_tournament, v_t.organization_id, auth.uid(),
    v_round, v_match_no, v_label, 'scheduled',
    p_home, p_away,
    case when p_group is null then null else upper(btrim(p_group)) end
  )
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match.custom_add', 'match', v_id,
          jsonb_build_object('home', p_home, 'away', p_away,
                             'label', v_label, 'group', p_group), now());

  return v_id;
end;
$$;

revoke execute on function public.add_custom_match(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.add_custom_match(uuid, uuid, uuid, text, text) to authenticated, service_role;
