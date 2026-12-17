-- ============================================================
-- KHELAYON: result editing + cancelling a specific goal (P0)
-- STATUS: DRAFT — run on the TEST Supabase project first.
--
-- 1. match_events: voided_by / void_reason columns (if missing).
-- 2. match_events_void_guard: a specific goal may now be cancelled even
--    when later events exist — but only by the tournament owner/manager
--    (role assignment or the creator). Scorers keep the old rule: only
--    the most recent event can be undone.
-- 3. cancel_match_event(p_event, p_reason): organiser-facing cancel for
--    ONE specific goal/event. Marks it cancelled (never deletes), stores
--    who/when/why, writes an audit_logs row. The score is always derived
--    from non-voided events, so it recalculates everywhere immediately.
-- 4. edit_match_result(...): correct a SAVED but NOT YET CONFIRMED result
--    in place (one row per match — never duplicates). A confirmed result
--    must be reopened first (existing reopen_result workflow), which keeps
--    the reconfirm + knockout progression path intact. Refuses edits that
--    would invalidate a later-round match that has already started.
--
-- Permission pattern mirrors the existing functions (add_match_event,
-- set_match_time, set_match_slots): "any assigned role on the tournament
-- or its organization, or the creator" for scoring-level actions, and the
-- owner/manager role (organization owner, tournament owner, tournament
-- manager) for organiser-level actions.
--
-- ASSUMPTIONS (verified on TEST before production): role_assignments has
-- (user_id, role, organization_id, tournament_id) columns; matches has
-- (round, match_no, home_source_round, home_source_match_no,
--  away_source_round, away_source_match_no) as used by 0014's
-- create_group_fixtures; match_results has one row per match with
-- (outcome, decided_by, home_score, away_score, details, notes,
--  entered_at, entered_by, confirmed_at, confirmed_by).
-- ============================================================

-- ============================================================
-- 1. Cancel metadata on events
-- ============================================================

alter table public.match_events
  add column if not exists voided_by uuid references auth.users (id),
  add column if not exists void_reason text;

-- ============================================================
-- 2. Void guard: specific-event cancel for organisers
-- ============================================================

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
      select exists (
        select 1
          from public.tournaments t
          where t.id = v_tournament
            and (
              t.created_by = auth.uid()
              or exists (
                select 1 from public.role_assignments ra
                  where ra.user_id = auth.uid()
                    and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                    and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
              )
            )
      ) into v_ok;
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

-- ============================================================
-- 3. Cancel one specific event (organiser action)
-- ============================================================

create or replace function public.cancel_match_event(p_event uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.match_events%rowtype;
  v_tournament uuid;
  v_ok boolean;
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

  select exists (
    select 1
      from public.tournaments t
      where t.id = v_tournament
        and (
          t.created_by = auth.uid()
          or exists (
            select 1 from public.role_assignments ra
              where ra.user_id = auth.uid()
                and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
          )
        )
  ) into v_ok;
  if not v_ok then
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

-- ============================================================
-- 4. Edit a saved (unconfirmed) result in place
-- ============================================================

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
  v_ok boolean;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;

  select * into v_match from public.matches where id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  select exists (
    select 1
      from public.tournaments t
      where t.id = v_match.tournament_id
        and (
          t.created_by = auth.uid()
          or exists (
            select 1 from public.role_assignments ra
              where ra.user_id = auth.uid()
                and ra.role in ('organization owner', 'tournament owner', 'tournament manager')
                and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)
          )
        )
  ) into v_ok;
  if not v_ok then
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
