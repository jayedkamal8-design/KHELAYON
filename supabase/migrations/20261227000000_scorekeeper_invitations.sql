-- Migration 20261227000000: scorekeeper invitations, match-scoped scoring access,
-- and scoring-control fixes.
--
-- 1. scorekeeper_invitations (+ _matches): organizers invite scorekeepers by
--    shareable link. Only the SHA-256 hash of the token is stored; the raw
--    token exists only in the link shown to the organizer. Tokens are
--    single-use (accepted_at), expiring (expires_at) and revocable (revoked_at).
-- 2. match_scorekeepers: grants from accepted match-scoped invitations. A
--    match-scoped scorekeeper can score ONLY the assigned matches; a
--    tournament-scoped invitation grants the 'scorekeeper' role as before.
-- 3. kh_is_tournament_boss / kh_can_score: the single authorization vocabulary.
--    kh_can_score = tournament creator OR any role assignment (the historical
--    add_match_event rule) OR an assigned match_scorekeepers row.
-- 4. claim_scoring / ping_scoring are created here with the exact contract the
--    app uses (single scorer at a time, 2-minute stale takeover, forced
--    takeover for owner/manager). Their bodies were never in git.
-- 5. add_match_event / set_lineup now accept match-assigned scorekeepers and
--    record an audit entry; cancel_match_event / edit_match_result /
--    match_events_void_guard fix dead role names ('tournament owner' with a
--    space never matched the role_assignments enum, so only the creator could
--    cancel or edit).
-- 6. match_results_boss_guard: only the tournament owner/manager/creator may
--    insert or change results (blocks scorekeepers from finalizing, including
--    through direct RPC calls).
--
-- TEST PROJECT FIRST. Safe after 20261226000000.

begin;

-- ------------------------------------------------------- invitation tables
create table if not exists public.scorekeeper_invitations (
  id           uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  created_by   uuid not null references public.profiles(id),
  email        text,
  scope        text not null default 'tournament' check (scope in ('tournament', 'matches')),
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  accepted_by  uuid references public.profiles(id),
  revoked_at   timestamptz,
  revoked_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);

create table if not exists public.scorekeeper_invitation_matches (
  invitation_id uuid not null references public.scorekeeper_invitations(id) on delete cascade,
  match_id      uuid not null references public.matches(id) on delete cascade,
  primary key (invitation_id, match_id)
);

create table if not exists public.match_scorekeepers (
  match_id   uuid not null references public.matches(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create index if not exists scorekeeper_invitations_tournament_id_idx
  on public.scorekeeper_invitations (tournament_id);
create index if not exists match_scorekeepers_user_id_idx
  on public.match_scorekeepers (user_id);

-- Scoring-control sessions (single scorer + 2-minute takeover). Created
-- defensively: the base schema has this table on TEST but it was never in git.
create table if not exists public.scoring_sessions (
  match_id  uuid primary key references public.matches(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.scoring_sessions add column if not exists user_id uuid;
alter table public.scoring_sessions add column if not exists last_seen timestamptz not null default now();

-- ------------------------------------------------------------------- RLS
alter table public.scorekeeper_invitations enable row level security;
alter table public.scorekeeper_invitation_matches enable row level security;
alter table public.match_scorekeepers enable row level security;
alter table public.scoring_sessions enable row level security;

-- Invitations: organizers read their own tournament's; all writes go through
-- the SECURITY DEFINER functions below (no insert/update/delete policies).
drop policy if exists scorekeeper_invitations_select on public.scorekeeper_invitations;

create policy scorekeeper_invitations_select on public.scorekeeper_invitations
  for select to authenticated using (
    exists (
      select 1 from public.tournaments t
       where t.id = scorekeeper_invitations.tournament_id
         and (t.created_by = auth.uid()
              or exists (
                select 1 from public.role_assignments ra
                 where ra.user_id = auth.uid()
                   and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
                   and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)))));

drop policy if exists scorekeeper_invitation_matches_select on public.scorekeeper_invitation_matches;

create policy scorekeeper_invitation_matches_select on public.scorekeeper_invitation_matches
  for select to authenticated using (
    exists (
      select 1 from public.scorekeeper_invitations i
       join public.tournaments t on t.id = i.tournament_id
      where i.id = scorekeeper_invitation_matches.invitation_id
        and (t.created_by = auth.uid()
             or exists (
               select 1 from public.role_assignments ra
                where ra.user_id = auth.uid()
                  and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
                  and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)))));

-- Assignments: the assigned user sees their own; organizers see their own.
drop policy if exists match_scorekeepers_select on public.match_scorekeepers;

create policy match_scorekeepers_select on public.match_scorekeepers
  for select to authenticated using (
    user_id = auth.uid()
    or exists (
      select 1 from public.matches m
       join public.tournaments t on t.id = m.tournament_id
      where m.id = match_scorekeepers.match_id
        and (t.created_by = auth.uid()
             or exists (
               select 1 from public.role_assignments ra
                where ra.user_id = auth.uid()
                  and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
                  and (ra.tournament_id = t.id or ra.organization_id = t.organization_id)))));

-- Sessions: visible to signed-in users (the console shows who is in control);
-- writes happen only inside the SECURITY DEFINER scoring functions.
drop policy if exists scoring_sessions_select on public.scoring_sessions;

create policy scoring_sessions_select on public.scoring_sessions
  for select to authenticated using (true);

grant select on public.scorekeeper_invitations to authenticated;
grant select on public.scorekeeper_invitation_matches to authenticated;
grant select on public.match_scorekeepers to authenticated;
grant select on public.scoring_sessions to authenticated;

-- ------------------------------------------------------- authorization core
create or replace function public.kh_is_tournament_boss(p_tournament uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tournaments t
     where t.id = p_tournament
       and (
         t.created_by = auth.uid()
         or exists (
           select 1 from public.role_assignments ra
            where ra.user_id = auth.uid()
              and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
              and (ra.tournament_id = t.id or ra.organization_id = t.organization_id))));
$$;

revoke all on function public.kh_is_tournament_boss(uuid) from public, anon;

-- May this user score this match? Creator, any assigned role (the historical
-- rule from add_match_event), or an explicit match assignment.
create or replace function public.kh_can_score(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.matches m
     where m.id = p_match
       and (
         exists (
           select 1 from public.tournaments t
            where t.id = m.tournament_id and t.created_by = auth.uid())
         or exists (
           select 1 from public.role_assignments ra
            where ra.user_id = auth.uid()
              and (ra.tournament_id = m.tournament_id
                   or ra.organization_id = (
                        select t2.organization_id from public.tournaments t2
                         where t2.id = m.tournament_id)))
         or exists (
           select 1 from public.match_scorekeepers ms
            where ms.match_id = m.id and ms.user_id = auth.uid())));
$$;

revoke all on function public.kh_can_score(uuid) from public, anon;

-- Results are entered/confirmed by the boss only — enforced at the table so
-- direct RPC calls cannot bypass it.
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
  if not public.kh_is_tournament_boss(v_tournament) then
    raise exception 'Only the tournament owner or a manager can enter or change results';
  end if;
  return new;
end;
$$;

drop trigger if exists match_results_boss_guard on public.match_results;
create trigger match_results_boss_guard
  before insert or update on public.match_results
  for each row execute function public.match_results_boss_guard();

-- ----------------------------------------------- invitation management RPCs
-- The raw token is generated in the server action and never touches the
-- database; these functions only ever see its SHA-256 hash.

create or replace function public.create_scorekeeper_invitation(
  p_tournament uuid,
  p_email text,
  p_scope text,
  p_matches uuid[],
  p_token_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  m uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to invite scorekeepers.';
  end if;
  if not public.kh_is_tournament_boss(p_tournament) then
    raise exception 'Only the tournament owner or a manager can invite scorekeepers';
  end if;
  if p_scope not in ('tournament', 'matches') then
    raise exception 'Choose tournament-wide access or specific matches.';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid invitation token.';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '90 days' then
    raise exception 'Choose an expiry within the next 90 days.';
  end if;

  insert into public.scorekeeper_invitations
    (tournament_id, created_by, email, scope, token_hash, expires_at)
  values
    (p_tournament, auth.uid(), nullif(btrim(coalesce(p_email, '')), ''), p_scope, p_token_hash, p_expires_at)
  returning id into v_id;

  if p_scope = 'matches' then
    if p_matches is null or array_length(p_matches, 1) is null then
      raise exception 'Choose at least one match.';
    end if;
    if array_length(p_matches, 1) > 50 then
      raise exception 'Choose at most 50 matches per invitation.';
    end if;
    foreach m in array p_matches loop
      if not exists (
        select 1 from public.matches mt
         where mt.id = m and mt.tournament_id = p_tournament) then
        raise exception 'One of the chosen matches does not belong to this tournament.';
      end if;
    end loop;
    insert into public.scorekeeper_invitation_matches (invitation_id, match_id)
    select v_id, unnest(p_matches);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'scorekeeper_invitation.created', 'scorekeeper_invitation', v_id,
          jsonb_build_object('tournament_id', p_tournament, 'scope', p_scope,
                             'matches', coalesce(array_length(p_matches, 1), 0)));
  return v_id;
end;
$$;

revoke all on function public.create_scorekeeper_invitation(uuid, text, text, uuid[], text, timestamptz) from public, anon;
grant execute on function public.create_scorekeeper_invitation(uuid, text, text, uuid[], text, timestamptz) to authenticated;

create or replace function public.revoke_scorekeeper_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.scorekeeper_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to manage invitations.';
  end if;
  select * into v_row from public.scorekeeper_invitations where id = p_invitation;
  if not found then
    raise exception 'Invitation not found';
  end if;
  if not public.kh_is_tournament_boss(v_row.tournament_id) then
    raise exception 'Only the tournament owner or a manager can revoke invitations';
  end if;
  if v_row.revoked_at is not null then
    return; -- already revoked
  end if;

  update public.scorekeeper_invitations
     set revoked_at = now(), revoked_by = auth.uid()
   where id = p_invitation;

  -- An accepted invitation also withdraws the access it granted.
  if v_row.accepted_at is not null then
    if v_row.scope = 'tournament' then
      delete from public.role_assignments
       where user_id = v_row.accepted_by
         and role = 'scorekeeper'
         and tournament_id = v_row.tournament_id;
    end if;
    delete from public.match_scorekeepers ms
     where ms.user_id = v_row.accepted_by
       and ms.match_id in (
         select im.match_id from public.scorekeeper_invitation_matches im
          where im.invitation_id = p_invitation);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'scorekeeper_invitation.revoked', 'scorekeeper_invitation', p_invitation,
          jsonb_build_object('was_accepted', v_row.accepted_at is not null));
end;
$$;

revoke all on function public.revoke_scorekeeper_invitation(uuid) from public, anon;
grant execute on function public.revoke_scorekeeper_invitation(uuid) to authenticated;

-- Resend = rotate: a fresh token and expiry on the same invitation. The old
-- link stops working immediately (one live link per invitation).
create or replace function public.rotate_scorekeeper_invitation(
  p_invitation uuid,
  p_token_hash text,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.scorekeeper_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to manage invitations.';
  end if;
  select * into v_row from public.scorekeeper_invitations where id = p_invitation;
  if not found then
    raise exception 'Invitation not found';
  end if;
  if not public.kh_is_tournament_boss(v_row.tournament_id) then
    raise exception 'Only the tournament owner or a manager can resend invitations';
  end if;
  if v_row.accepted_at is not null or v_row.revoked_at is not null then
    raise exception 'Only a pending invitation can be resent.';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid invitation token.';
  end if;
  if p_expires_at is null or p_expires_at <= now() or p_expires_at > now() + interval '90 days' then
    raise exception 'Choose an expiry within the next 90 days.';
  end if;

  update public.scorekeeper_invitations
     set token_hash = p_token_hash, expires_at = p_expires_at
   where id = p_invitation;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'scorekeeper_invitation.resent', 'scorekeeper_invitation', p_invitation,
          '{}'::jsonb);
end;
$$;

revoke all on function public.rotate_scorekeeper_invitation(uuid, text, timestamptz) from public, anon;
grant execute on function public.rotate_scorekeeper_invitation(uuid, text, timestamptz) to authenticated;

-- ------------------------------------------- invite preview (before sign-in)
create or replace function public.public_scorekeeper_invite(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hash text;
  v_row public.scorekeeper_invitations%rowtype;
  v_status text;
  v_inviter text;
  v_t record;
  v_matches jsonb;
begin
  if p_token is null or char_length(p_token) < 20 or char_length(p_token) > 120 then
    return jsonb_build_object('ok', false, 'status', 'invalid');
  end if;
  v_hash := encode(sha256(convert_to(p_token, 'utf8')), 'hex');

  select * into v_row from public.scorekeeper_invitations where token_hash = v_hash;
  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid');
  end if;

  if v_row.revoked_at is not null then v_status := 'revoked';
  elsif v_row.accepted_at is not null then v_status := 'accepted';
  elsif v_row.expires_at <= now() then v_status := 'expired';
  else v_status := 'pending';
  end if;

  select t.name, t.sport, t.slug, p.display_name
    into v_t
    from public.tournaments t
    left join public.profiles p on p.id = v_row.created_by
   where t.id = v_row.tournament_id;

  if v_row.scope = 'matches' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', m.id,
             'label', coalesce(m.label, 'Match ' || m.match_no::text),
             'scheduled_at', m.scheduled_at,
             'home_name', coalesce(
               (select coalesce(p1.full_name || case when p2.full_name is not null then ' / ' || p2.full_name else '' end, tm.name)
                  from public.entries e
                  left join public.teams tm on tm.id = e.team_id
                  left join public.participants p1 on p1.id = e.participant_id
                  left join public.participants p2 on p2.id = e.partner_id
                 where e.id = m.home_entry_id), 'To be decided'),
             'away_name', coalesce(
               (select coalesce(p1.full_name || case when p2.full_name is not null then ' / ' || p2.full_name else '' end, tm.name)
                  from public.entries e
                  left join public.teams tm on tm.id = e.team_id
                  left join public.participants p1 on p1.id = e.participant_id
                  left join public.participants p2 on p2.id = e.partner_id
                 where e.id = m.away_entry_id), 'To be decided')
           ) order by m.scheduled_at nulls last, m.match_no), '[]'::jsonb)
      into v_matches
      from public.matches m
      join public.scorekeeper_invitation_matches im on im.match_id = m.id
     where im.invitation_id = v_row.id;
  else
    v_matches := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'ok', v_status = 'pending',
    'status', v_status,
    'scope', v_row.scope,
    'tournament', jsonb_build_object('name', v_t.name, 'sport', v_t.sport, 'slug', v_t.slug),
    'invited_by', v_t.display_name,
    'expires_at', v_row.expires_at,
    'matches', v_matches);
end;
$$;

revoke all on function public.public_scorekeeper_invite(text) from public;
grant execute on function public.public_scorekeeper_invite(text) to anon, authenticated;

-- -------------------------------------------------------------- accept RPC
create or replace function public.accept_scorekeeper_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
  v_row public.scorekeeper_invitations%rowtype;
  v_status text;
  m uuid;
  v_match_ids uuid[] := '{}';
begin
  if auth.uid() is null then
    raise exception 'Sign in to accept the invitation.';
  end if;
  if p_token is null or char_length(p_token) < 20 or char_length(p_token) > 120 then
    return jsonb_build_object('ok', false, 'status', 'invalid');
  end if;
  v_hash := encode(sha256(convert_to(p_token, 'utf8')), 'hex');

  -- Single use: only a pending, unrevoked, unexpired invitation can be taken,
  -- and the row is claimed atomically.
  update public.scorekeeper_invitations
     set accepted_at = now(), accepted_by = auth.uid()
   where token_hash = v_hash
     and accepted_at is null
     and revoked_at is null
     and expires_at > now()
  returning * into v_row;

  if not found then
    select * into v_row from public.scorekeeper_invitations where token_hash = v_hash;
    if not found then
      return jsonb_build_object('ok', false, 'status', 'invalid');
    end if;
    if v_row.revoked_at is not null then v_status := 'revoked';
    elsif v_row.accepted_at is not null then v_status := 'accepted';
    else v_status := 'expired';
    end if;
    return jsonb_build_object('ok', false, 'status', v_status);
  end if;

  if v_row.scope = 'tournament' then
    insert into public.role_assignments (user_id, role, tournament_id, granted_by)
    values (auth.uid(), 'scorekeeper', v_row.tournament_id, v_row.created_by)
    on conflict do nothing;
  else
    insert into public.match_scorekeepers (match_id, user_id, granted_by)
    select im.match_id, auth.uid(), v_row.created_by
      from public.scorekeeper_invitation_matches im
     where im.invitation_id = v_row.id
    on conflict do nothing;

    select array_agg(im.match_id) into v_match_ids
      from public.scorekeeper_invitation_matches im
     where im.invitation_id = v_row.id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'scorekeeper_invitation.accepted', 'scorekeeper_invitation', v_row.id,
          jsonb_build_object('tournament_id', v_row.tournament_id, 'scope', v_row.scope));

  return jsonb_build_object(
    'ok', true,
    'status', 'accepted',
    'scope', v_row.scope,
    'tournament_id', v_row.tournament_id,
    'match_ids', coalesce(to_jsonb(v_match_ids), '[]'::jsonb));
end;
$$;

revoke all on function public.accept_scorekeeper_invitation(text) from public, anon;
grant execute on function public.accept_scorekeeper_invitation(text) to authenticated;

-- ------------------------------------------------- scoring control functions
-- Contract (as used by web/src/app/dashboard/tournaments/[id]/matches/
-- [matchId]/live/actions.ts): claim_scoring(p_match, p_force) returns true
-- when the caller is in control, false when another scorer is active; forced
-- takeover is reserved for the tournament owner/manager. A silent 2-minute
-- stale window allows taking over an abandoned console. Bodies restored here
-- (they were never committed to git).

drop function if exists public.claim_scoring(uuid, boolean);
create function public.claim_scoring(p_match uuid, p_force boolean default false)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tournament uuid;
  v_holder uuid;
  v_last timestamptz;
  v_is_boss boolean;
begin
  if auth.uid() is null then
    raise exception 'Sign in to score.';
  end if;
  if not public.kh_can_score(p_match) then
    raise exception 'You do not have permission to score this match';
  end if;

  select m.tournament_id into v_tournament
    from public.matches m where m.id = p_match;
  if v_tournament is null then
    raise exception 'Match not found';
  end if;

  v_is_boss := public.kh_is_tournament_boss(v_tournament);

  select s.user_id, s.last_seen into v_holder, v_last
    from public.scoring_sessions s
   where s.match_id = p_match;

  if v_holder is not null and v_holder <> auth.uid() then
    if p_force then
      if not v_is_boss then
        raise exception 'Only the tournament owner or a manager can take over from another scorer';
      end if;
    elsif v_last is not null and v_last > now() - interval '2 minutes' then
      return false;
    end if;
  end if;

  insert into public.scoring_sessions (match_id, user_id, last_seen)
  values (p_match, auth.uid(), now())
  on conflict (match_id) do update
    set user_id = excluded.user_id, last_seen = now();

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'scoring.claim', 'match', p_match,
          jsonb_build_object('tournament_id', v_tournament, 'forced', p_force));

  return true;
end;
$$;

revoke all on function public.claim_scoring(uuid, boolean) from public, anon;
grant execute on function public.claim_scoring(uuid, boolean) to authenticated;

drop function if exists public.ping_scoring(uuid);
create function public.ping_scoring(p_match uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  update public.scoring_sessions
     set last_seen = now()
   where match_id = p_match
     and user_id = auth.uid();
end;
$$;

revoke all on function public.ping_scoring(uuid) from public, anon;
grant execute on function public.ping_scoring(uuid) to authenticated;


-- --------------------------------------------- restored/patched function
create or replace function public.add_match_event(
  p_match uuid,
  p_type text,
  p_side text,
  p_minute integer,
  p_player uuid,
  p_assist uuid,
  p_other uuid,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match record;
  v_period text;
  v_entry uuid;
  v_team uuid;
  v_starters uuid[] := '{}';
  v_sub_on uuid[] := '{}';
  v_sub_off uuid[] := '{}';
  v_red uuid[] := '{}';
  v_two_yellow uuid[] := '{}';
  v_off uuid[] := '{}';
  v_on uuid[] := '{}';
  v_minutes integer;
  v_seqdef text;
  v_seq bigint;
begin
  select m.id, m.tournament_id, m.status, m.home_entry_id, m.away_entry_id,
         t.organization_id, t.created_by
    into v_match
    from public.matches m
    join public.tournaments t on t.id = m.tournament_id
   where m.id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  if auth.uid() is null or not public.kh_can_score(v_match.id) then
    raise exception 'You do not have permission to record events for this match';
  end if;

  if p_type is null or p_type not in
     ('period', 'goal', 'own_goal', 'yellow_card', 'red_card',
      'substitution', 'shootout_kick', 'added_time') then
    raise exception 'Unknown event type';
  end if;

  if p_type in ('goal', 'own_goal', 'yellow_card', 'red_card',
                'substitution', 'shootout_kick') then
    if p_side is null or p_side not in ('home', 'away') then
      raise exception 'Choose a side';
    end if;
    if p_minute is null or p_minute < 0 or p_minute > 200 then
      raise exception 'Minute must be between 0 and 200';
    end if;
  end if;

  v_period := coalesce(
    (select e.payload ->> 'name'
       from public.match_events e
      where e.match_id = p_match and e.type = 'period' and e.voided_at is null
      order by e.seq desc
      limit 1),
    'not_started');

  if p_type = 'period' then
    if p_payload is null or p_payload ->> 'name' is null
       or p_payload ->> 'name' not in
          ('not_started', 'first_half', 'half_time', 'second_half', 'full_time',
           'extra_first', 'extra_break', 'extra_second', 'shootout') then
      raise exception 'Unknown period';
    end if;

    -- kick-off: every side whose team has a squad must have a lineup
    if p_payload ->> 'name' = 'first_half' then
      if v_match.home_entry_id is not null then
        select e.team_id into v_team from public.entries e where e.id = v_match.home_entry_id;
        if v_team is not null
           and exists (select 1 from public.team_members tm where tm.team_id = v_team)
           and not exists (select 1 from public.match_lineups l
                            where l.match_id = p_match and l.side = 'home' and l.is_starter) then
          raise exception 'Set the home lineup before kick-off';
        end if;
      end if;
      if v_match.away_entry_id is not null then
        select e.team_id into v_team from public.entries e where e.id = v_match.away_entry_id;
        if v_team is not null
           and exists (select 1 from public.team_members tm where tm.team_id = v_team)
           and not exists (select 1 from public.match_lineups l
                            where l.match_id = p_match and l.side = 'away' and l.is_starter) then
          raise exception 'Set the away lineup before kick-off';
        end if;
      end if;
    end if;

  elsif p_type = 'added_time' then
    begin
      v_minutes := (p_payload ->> 'minutes')::integer;
    exception when others then
      raise exception 'Added time must be a whole number of minutes';
    end;
    if v_minutes is null or v_minutes < 1 or v_minutes > 30 then
      raise exception 'Added time must be between 1 and 30 minutes';
    end if;
    if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second') then
      raise exception 'Added time can only be announced during a half';
    end if;

  elsif p_type = 'shootout_kick' then
    if v_period <> 'shootout' then
      raise exception 'Shootout kicks can only be recorded during a shootout';
    end if;

  else
    -- goal, own_goal, cards, substitution: period rules first
    if p_type in ('goal', 'own_goal') then
      if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second') then
        raise exception 'Goals can only be recorded during play';
      end if;
    elsif p_type in ('yellow_card', 'red_card') then
      if p_player is null then
        raise exception 'Choose the player for the card';
      end if;
      if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second',
                          'half_time', 'extra_break') then
        raise exception 'Cards can only be given during play';
      end if;
    elsif p_type = 'substitution' then
      if p_player is null or p_other is null then
        raise exception 'Choose the player coming on and the player going off';
      end if;
      if v_period not in ('first_half', 'second_half', 'extra_first', 'extra_second',
                          'half_time', 'extra_break') then
        raise exception 'Substitutions are not allowed now';
      end if;
    end if;

    -- on-field state for this side, from lineups and earlier events
    v_entry := case p_side
                 when 'home' then v_match.home_entry_id
                 when 'away' then v_match.away_entry_id
               end;
    if v_entry is not null then
      select e.team_id into v_team from public.entries e where e.id = v_entry;
    else
      v_team := null;
    end if;

    v_starters := coalesce(array(
      select l.player_id from public.match_lineups l
       where l.match_id = p_match and l.side = p_side and l.is_starter), '{}');
    v_sub_on := coalesce(array(
      select e.player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'substitution'
         and e.voided_at is null and e.player_id is not null), '{}');
    v_sub_off := coalesce(array(
      select e.other_player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'substitution'
         and e.voided_at is null and e.other_player_id is not null), '{}');
    v_red := coalesce(array(
      select e.player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'red_card'
         and e.voided_at is null and e.player_id is not null), '{}');
    v_two_yellow := coalesce(array(
      select e.player_id from public.match_events e
       where e.match_id = p_match and e.side = p_side and e.type = 'yellow_card'
         and e.voided_at is null and e.player_id is not null
       group by e.player_id having count(*) >= 2), '{}');
    v_off := coalesce(array(
      select distinct t.player from unnest(v_sub_off || v_red || v_two_yellow) as t(player)), '{}');
    v_on := coalesce(array(
      select distinct t.player from unnest(v_starters || v_sub_on) as t(player)
       where t.player <> all(v_off)), '{}');

    if p_type in ('goal', 'own_goal') then
      if p_player is not null then
        if v_team is null or not exists (
             select 1 from public.team_members tm
              where tm.id = p_player and tm.team_id = v_team) then
          raise exception 'That player does not play for this team';
        end if;
        if not (p_player = any(v_on)) then
          raise exception 'That player is not on the field';
        end if;
      end if;
      if p_assist is not null then
        if p_assist = p_player then
          raise exception 'A player cannot assist his own goal';
        end if;
        if v_team is null or not exists (
             select 1 from public.team_members tm
              where tm.id = p_assist and tm.team_id = v_team) then
          raise exception 'That player does not play for this team';
        end if;
        if not (p_assist = any(v_on)) then
          raise exception 'That assist player is not on the field';
        end if;
      end if;

    elsif p_type in ('yellow_card', 'red_card') then
      if v_team is null or not exists (
           select 1 from public.team_members tm
            where tm.id = p_player and tm.team_id = v_team) then
        raise exception 'That player does not play for this team';
      end if;
      if not (p_player = any(v_on)) then
        raise exception 'That player is not on the field';
      end if;

    elsif p_type = 'substitution' then
      if v_team is null
         or not exists (select 1 from public.team_members tm
                         where tm.id = p_player and tm.team_id = v_team)
         or not exists (select 1 from public.team_members tm
                         where tm.id = p_other and tm.team_id = v_team) then
        raise exception 'Both players must belong to this team';
      end if;
      if p_player = any(v_on) then
        raise exception 'That player is already on the field';
      end if;
      if p_player = any(v_off) then
        raise exception 'A player who went off cannot come back on';
      end if;
      if not (p_other = any(v_on)) then
        raise exception 'The player going off is not on the field';
      end if;
    end if;
  end if;

  -- insert, assigning seq the same way 0008 did when it used a sequence default
  select column_default into v_seqdef
    from information_schema.columns
   where table_schema = 'public' and table_name = 'match_events' and column_name = 'seq';

  if v_seqdef is not null and v_seqdef like '%nextval%' then
    insert into public.match_events
      (match_id, type, side, minute, player_id, assist_player_id, other_player_id,
       payload, created_at)
    values
      (p_match, p_type, p_side, p_minute, p_player, p_assist, p_other,
       coalesce(p_payload, '{}'::jsonb), now());
  else
    v_seq := coalesce((select max(e.seq) from public.match_events e
                        where e.match_id = p_match), 0) + 1;
    insert into public.match_events
      (match_id, seq, type, side, minute, player_id, assist_player_id, other_player_id,
       payload, created_at)
    values
      (p_match, v_seq, p_type, p_side, p_minute, p_player, p_assist, p_other,
       coalesce(p_payload, '{}'::jsonb), now());
  end if;

  -- kick-off flips the match to live
  if p_type = 'period' and (p_payload ->> 'name') = 'first_half' then
    update public.matches set status = 'live'
     where id = p_match and status = 'scheduled';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'match_event.add', 'match', p_match,
          jsonb_build_object('type', p_type, 'side', p_side, 'minute', p_minute));
end;
$$;

-- --------------------------------------------- restored/patched function
create or replace function public.set_lineup(
  p_match uuid,
  p_side text,
  p_starters uuid[],
  p_bench uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match record;
  v_entry uuid;
  v_team uuid;
  v_starters uuid[];
  v_bench uuid[];
  v_all uuid[];
begin
  select m.id, m.tournament_id, m.status, m.home_entry_id, m.away_entry_id,
         t.organization_id, t.created_by, t.players_per_side
    into v_match
    from public.matches m
    join public.tournaments t on t.id = m.tournament_id
   where m.id = p_match;
  if not found then
    raise exception 'Match not found';
  end if;

  -- only the owner/manager/scorekeeper side (any assigned role) may set lineups
  if auth.uid() is null or not public.kh_can_score(v_match.id) then
    raise exception 'You do not have permission to manage lineups for this match';
  end if;

  if p_side is null or p_side not in ('home', 'away') then
    raise exception 'Side must be home or away';
  end if;

  -- lineups lock at kick-off (first period recorded), and after the result stage
  if exists (select 1 from public.match_events e
              where e.match_id = p_match and e.type = 'period' and e.voided_at is null)
     or v_match.status in ('awaiting_confirmation', 'completed') then
    raise exception 'Lineups cannot be changed after kick-off';
  end if;

  v_starters := coalesce(p_starters, '{}');
  v_bench := coalesce(p_bench, '{}');
  v_all := v_starters || v_bench;

  if array_position(v_all, null) is not null then
    raise exception 'Choose valid players';
  end if;

  if coalesce(array_length(v_all, 1), 0) <>
     (select count(distinct t.player) from unnest(v_all) as t(player)) then
    raise exception 'A player cannot appear twice in a lineup';
  end if;

  if coalesce(array_length(v_starters, 1), 0) > v_match.players_per_side then
    raise exception 'A team cannot start more players than players per side';
  end if;

  v_entry := case p_side
               when 'home' then v_match.home_entry_id
               when 'away' then v_match.away_entry_id
             end;
  if v_entry is null then
    raise exception 'This side does not have a team yet';
  end if;
  select e.team_id into v_team from public.entries e where e.id = v_entry;
  if v_team is null then
    raise exception 'This side does not have a team yet';
  end if;

  if exists (
    select 1 from unnest(v_all) as t(player)
     where not exists (select 1 from public.team_members tm
                        where tm.id = t.player and tm.team_id = v_team)
  ) then
    raise exception 'Every player must belong to this team squad';
  end if;

  delete from public.match_lineups
   where match_id = p_match and side = p_side;

  insert into public.match_lineups (match_id, side, player_id, is_starter)
  select p_match, p_side, t.player, true
    from unnest(v_starters) as t(player);

  insert into public.match_lineups (match_id, side, player_id, is_starter)
  select p_match, p_side, t.player, false
    from unnest(v_bench) as t(player);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details, created_at)
  values (auth.uid(), 'lineup.set', 'match', p_match,
          jsonb_build_object('side', p_side,
                             'starters', coalesce(array_length(v_starters, 1), 0),
                             'bench', coalesce(array_length(v_bench, 1), 0)),
          now());
end;
$$;

-- --------------------------------------------- restored/patched function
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
                and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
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

-- --------------------------------------------- restored/patched function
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
                and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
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

-- --------------------------------------------- restored/patched function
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
                    and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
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

-- Scorekeeper read access: a tournament scorekeeper or an assigned match
-- scorekeeper can read the tournament, its matches/events/lineups/entries for
-- the matches they score. Additive policies — nothing existing is narrowed.
drop policy if exists tournaments_select_scorekeepers on public.tournaments;

create policy tournaments_select_scorekeepers on public.tournaments
  for select to authenticated using (
    public.has_tournament_role(id, array['scorekeeper'])
    or exists (
      select 1 from public.match_scorekeepers ms
       join public.matches m on m.id = ms.match_id
      where ms.user_id = auth.uid() and m.tournament_id = tournaments.id));

drop policy if exists matches_select_scorekeepers on public.matches;

create policy matches_select_scorekeepers on public.matches
  for select to authenticated using (public.kh_can_score(id));

drop policy if exists match_events_select_scorekeepers on public.match_events;

create policy match_events_select_scorekeepers on public.match_events
  for select to authenticated using (public.kh_can_score(match_id));

drop policy if exists match_lineups_select_scorekeepers on public.match_lineups;

create policy match_lineups_select_scorekeepers on public.match_lineups
  for select to authenticated using (public.kh_can_score(match_id));

drop policy if exists entries_select_scorekeepers on public.entries;

create policy entries_select_scorekeepers on public.entries
  for select to authenticated using (
    public.has_tournament_role(tournament_id, array['scorekeeper'])
    or exists (
      select 1 from public.match_scorekeepers ms
       join public.matches m on m.id = ms.match_id
      where ms.user_id = auth.uid() and m.tournament_id = entries.tournament_id));

commit;
