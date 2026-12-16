-- KHELAYON: create_group_fixtures() — fixture creation for the group stage
-- STATUS: DRAFT, NOT YET RUN. Run on the TEST Supabase project first, then
-- production.
--
-- Why this exists: create_fixtures() (source not in this repo) rejects the
-- group-stage payload. Knockout slots are fed by qualifier codes, so their
-- entry AND source columns are all null until the groups finish — and the
-- function may also whitelist formats. This function is the group-stage
-- equivalent with the same validations, plus the group/qualifier columns:
--   * only the owner/manager side (any assigned role) or the creator
--   * refuses if fixtures already exist
--   * every non-null entry must be an approved entry of the tournament
--   * resolves source references (same batch) after inserting
--   * audited as 'fixtures.create'

create or replace function public.create_group_fixtures(
  p_tournament uuid,
  p_matches jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.tournaments%rowtype;
  v_item jsonb;
  v_id uuid;
  v_count integer := 0;
  v_home uuid;
  v_away uuid;
begin
  if p_matches is null or jsonb_typeof(p_matches) <> 'array' or jsonb_array_length(p_matches) = 0 then
    raise exception 'No matches given';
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
    raise exception 'You do not have permission to create fixtures';
  end if;

  if exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'Fixtures already exist for this tournament. Nothing was changed.';
  end if;

  -- Pass 1: validate and insert.
  for v_item in select * from jsonb_array_elements(p_matches)
  loop
    if (v_item->>'round') is null or (v_item->>'match_no') is null then
      raise exception 'Every match needs a round and a match number';
    end if;

    v_home := null;
    if (v_item ? 'home_entry_id') and (v_item->>'home_entry_id') is not null then
      v_home := (v_item->>'home_entry_id')::uuid;
      if not exists (select 1 from public.entries
                      where id = v_home
                        and tournament_id = p_tournament
                        and status = 'approved') then
        raise exception 'Every entry must be an approved entry of this tournament';
      end if;
    end if;

    v_away := null;
    if (v_item ? 'away_entry_id') and (v_item->>'away_entry_id') is not null then
      v_away := (v_item->>'away_entry_id')::uuid;
      if not exists (select 1 from public.entries
                      where id = v_away
                        and tournament_id = p_tournament
                        and status = 'approved') then
        raise exception 'Every entry must be an approved entry of this tournament';
      end if;
    end if;

    insert into public.matches (
      tournament_id,
      organization_id,
      created_by,
      round,
      match_no,
      round_label,
      status,
      home_entry_id,
      away_entry_id,
      group_label,
      home_qualifier,
      away_qualifier
    ) values (
      p_tournament,
      v_t.organization_id,
      auth.uid(),
      (v_item->>'round')::integer,
      (v_item->>'match_no')::integer,
      coalesce(v_item->>'round_label', ''),
      'scheduled',
      v_home,
      v_away,
      v_item->>'group_label',
      v_item->>'home_qualifier',
      v_item->>'away_qualifier'
    );
    v_count := v_count + 1;
  end loop;

  -- Pass 2: resolve source references (they point at matches in this batch).
  for v_item in select * from jsonb_array_elements(p_matches)
  loop
    if (v_item->>'home_source_round') is not null then
      select id into v_id from public.matches
       where tournament_id = p_tournament
         and round = (v_item->>'home_source_round')::integer
         and match_no = (v_item->>'home_source_match_no')::integer;
      if not found then
        raise exception 'A source match reference could not be found';
      end if;
      update public.matches set home_source_match_id = v_id
       where tournament_id = p_tournament
         and round = (v_item->>'round')::integer
         and match_no = (v_item->>'match_no')::integer;
    end if;

    if (v_item->>'away_source_round') is not null then
      select id into v_id from public.matches
       where tournament_id = p_tournament
         and round = (v_item->>'away_source_round')::integer
         and match_no = (v_item->>'away_source_match_no')::integer;
      if not found then
        raise exception 'A source match reference could not be found';
      end if;
      update public.matches set away_source_match_id = v_id
       where tournament_id = p_tournament
         and round = (v_item->>'round')::integer
         and match_no = (v_item->>'match_no')::integer;
    end if;
  end loop;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'fixtures.create', 'tournament', p_tournament,
          jsonb_build_object('count', v_count, 'via', 'create_group_fixtures'), now());

  return v_count;
end;
$$;

revoke execute on function public.create_group_fixtures(uuid, jsonb) from public, anon;
grant execute on function public.create_group_fixtures(uuid, jsonb) to authenticated, service_role;
