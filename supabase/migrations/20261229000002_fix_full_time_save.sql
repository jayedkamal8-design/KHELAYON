-- ============================================================
-- fix: "the live game cannot be saved after Full Time"
--
-- Root causes found in code inspection (all verified against the schema):
--
-- 1. The live console's Finish section was gated by a role query that looked
--    for role values with SPACES ('organization owner', 'tournament owner',
--    'tournament manager'). The database stores UNDERSCORES
--    ('organization_owner', ...) — inserted by handle_new_user /
--    create_organization and matched by kh_is_tournament_boss — so the query
--    always returned empty, canManage was false, and the Finish controls
--    never rendered at all. (App-side fix: live/page.tsx.)
--
-- 2. match_results_boss_guard (20261227) blocked EVERY write by a non-boss —
--    including the "save for review" write that the product documents
--    ("Everyone else uses Save for review" — ResultForm) and that a
--    scorekeeper's Full-Time save needs. Finalizing WITHOUT organizer
--    approval must stay impossible; saving an UNCONFIRMED result for review
--    must be possible for the assigned scorekeeper.
--
-- 3. match_events_void_guard / cancel_match_event / edit_match_result used
--    the same space-spelled role names, so a tournament manager (role row)
--    could not cancel an event or edit a result even though the messages and
--    docs say "owner or a manager". All three now use the single
--    authorization vocabulary kh_is_tournament_boss().
--
-- Security is not weakened: confirming a result, changing a confirmed
-- result and reopening stay boss-only; unconfirmed saves stay limited to the
-- boss and the match's scorekeepers (kh_can_score).
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. One authorization vocabulary for the event/result helpers.
-- ------------------------------------------------------------

create or replace function public.match_events_void_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament uuid;
  v_ok boolean := false;
begin
  if new.voided_at is not null and old.voided_at is null then
    select m.tournament_id into v_tournament
      from public.matches m where m.id = old.match_id;

    -- Existing rule: the most recent event can always be voided (undo).
    if not exists (select 1 from public.match_events e
                    where e.match_id = old.match_id
                      and e.voided_at is null
                      and e.seq > old.seq) then
      v_ok := true;
    else
      -- Otherwise only the tournament owner or a manager may cancel
      -- a specific event.
      v_ok := public.kh_is_tournament_boss(v_tournament);
    end if;

    if not v_ok then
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

create or replace function public.cancel_match_event(p_event uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.match_events%rowtype;
  v_tournament uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_event from public.match_events where id = p_event;
  if not found then
    raise exception 'Event not found';
  end if;
  if v_event.voided_at is not null then
    raise exception 'That event is already cancelled';
  end if;

  select m.tournament_id into v_tournament
    from public.matches m where m.id = v_event.match_id;

  if not public.kh_is_tournament_boss(v_tournament) then
    raise exception 'Only the tournament owner or a manager can cancel events';
  end if;

  update public.match_events
     set voided_at = now(),
         voided_by = auth.uid(),
         void_reason = nullif(trim(p_reason), '')
   where id = p_event;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'match_event.cancelled', 'match', v_event.match_id,
          jsonb_build_object('event_id', v_event.id,
                             'seq', v_event.seq,
                             'type', v_event.type,
                             'minute', v_event.minute,
                             'reason', nullif(trim(p_reason), '')),
          now());
end;
$$;

revoke all on function public.cancel_match_event(uuid, text) from public, anon;
grant execute on function public.cancel_match_event(uuid, text) to authenticated;

create or replace function public.edit_match_result(
  p_match uuid,
  p_outcome text,
  p_decided_by text,
  p_home_score integer,
  p_away_score integer,
  p_details jsonb,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_result public.match_results%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_match from public.matches where id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  if not public.kh_is_tournament_boss(v_match.tournament_id) then
    raise exception 'Only the tournament owner or a manager can edit a result';
  end if;

  select * into v_result from public.match_results where match_id = p_match;
  if not found then
    raise exception 'There is no saved result to edit. Save a result first.';
  end if;
  if v_result.confirmed_at is not null then
    raise exception 'This result is confirmed. Reopen it before editing.';
  end if;

  -- A later round that already started must not be invalidated by an
  -- earlier correction: later-round matches take their entries from this
  -- match via home/away_source_round + source_match_no (knockout) or from
  -- group qualifiers. Once such a match has started, refuse the edit.
  if exists (
    select 1 from public.matches m2
      where m2.tournament_id = v_match.tournament_id
        and m2.id <> v_match.id
        and m2.round > v_match.round
        and (
          (m2.home_source_round = v_match.round and m2.home_source_match_no = v_match.match_no)
          or (m2.away_source_round = v_match.round and m2.away_source_match_no = v_match.match_no)
        )
        and (
          m2.status <> 'scheduled'
          or exists (select 1 from public.match_events e
                       where e.match_id = m2.id and e.voided_at is null)
          or exists (select 1 from public.match_results r where r.match_id = m2.id)
        )
  ) then
    raise exception 'A later round match that depends on this result has already started. Reopen that match first.';
  end if;

  update public.match_results
     set outcome = p_outcome,
         decided_by = p_decided_by,
         home_score = p_home_score,
         away_score = p_away_score,
         details = coalesce(p_details, '{}'::jsonb),
         notes = nullif(trim(p_notes), ''),
         entered_at = now(),
         entered_by = auth.uid(),
         confirmed_at = null,
         confirmed_by = null
   where match_id = p_match;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'result.edited', 'match', p_match,
          jsonb_build_object('outcome', p_outcome,
                             'home_score', p_home_score,
                             'away_score', p_away_score),
          now());
end;
$$;

revoke all on function public.edit_match_result(uuid, text, text, integer, integer, jsonb, text) from public, anon;
grant execute on function public.edit_match_result(uuid, text, text, integer, integer, jsonb, text) to authenticated;

-- ------------------------------------------------------------
-- 2. Result writes: save-for-review vs confirm.
-- ------------------------------------------------------------

create or replace function public.match_results_boss_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament uuid;
begin
  select m.tournament_id into v_tournament
    from public.matches m where m.id = new.match_id;
  if v_tournament is null then
    raise exception 'Match not found';
  end if;

  -- Confirming a result (or changing a confirmed one) is boss-only. This is
  -- the "no finalizing without organizer approval" rule.
  if new.confirmed_at is not null
     or (tg_op = 'UPDATE' and old.confirmed_at is not null) then
    if not public.kh_is_tournament_boss(v_tournament) then
      raise exception 'Only the tournament owner or a manager can confirm a result';
    end if;
    return new;
  end if;

  -- An UNCONFIRMED result is a save for review: the boss or the match's
  -- scorekeepers may write it (this is what the Full-Time save does).
  if not (public.kh_is_tournament_boss(v_tournament)
          or public.kh_can_score(new.match_id)) then
    raise exception 'Only the tournament owner, a manager or the assigned scorekeeper can enter a result';
  end if;
  return new;
end;
$$;

drop trigger if exists match_results_boss_guard on public.match_results;
create trigger match_results_boss_guard
  before insert or update on public.match_results
  for each row execute function public.match_results_boss_guard();

commit;
