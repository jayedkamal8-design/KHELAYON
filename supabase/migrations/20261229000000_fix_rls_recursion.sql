-- ============================================================
-- fix: "infinite recursion detected in policy for relation tournaments" (42P17)
--
-- Root cause. RLS policy expressions on public.tournaments reached back into
-- public.tournaments through two paths:
--
--   1. tournaments_select_roles / tournaments_select_update call
--      has_tournament_role(), which joins public.tournaments. This is only
--      safe while the helper is truly SECURITY DEFINER and never inlined;
--      a plain (or inlined) invocation re-enters the tournaments policies.
--
--   2. tournaments_select_scorekeepers (20261227) ran an INVOKER-level
--      subquery over match_scorekeepers + matches. matches carries its own
--      RLS, and any matches policy that reaches tournaments closes the loop:
--      tournaments policy -> matches policy -> tournaments policy -> ... (42P17)
--
-- Fix. Every helper used inside a policy expression is SECURITY DEFINER (its
-- internal reads bypass RLS, so policy evaluation never re-enters) and
-- language plpgsql (never inlined into the calling policy expression).
-- The scorekeeper policies now call a definer helper instead of a raw
-- subquery over matches. Access rules are unchanged — same roles, same rows.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Core access helpers: keep exact semantics, make them recursion-proof.
-- ------------------------------------------------------------

create or replace function public.is_org_member(org uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = auth.uid());
end;
$$;

create or replace function public.has_org_role(org uuid, roles text[])
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.role_assignments
    where user_id = auth.uid() and organization_id = org and role = any(roles));
end;
$$;

-- Access to a tournament comes ONLY from role assignments: a role on that
-- tournament, or organization_owner of its organization.
create or replace function public.has_tournament_role(t uuid, roles text[])
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.role_assignments ra
    where ra.user_id = auth.uid()
      and ra.role = any(roles)
      and ra.tournament_id = t)
  or exists (
    select 1 from public.role_assignments ra
    join public.tournaments tt on tt.organization_id = ra.organization_id
    where ra.user_id = auth.uid()
      and ra.role = 'organization_owner'
      and tt.id = t);
end;
$$;

-- ------------------------------------------------------------
-- 2. Scorekeeper vocabulary: same rules as 20261227, plpgsql + definer.
-- ------------------------------------------------------------

create or replace function public.kh_is_tournament_boss(p_tournament uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.tournaments t
     where t.id = p_tournament
       and (
         t.created_by = auth.uid()
         or exists (
           select 1 from public.role_assignments ra
            where ra.user_id = auth.uid()
              and ra.role in ('organization_owner', 'tournament_owner', 'tournament_manager')
              and (ra.tournament_id = t.id or ra.organization_id = t.organization_id))));
end;
$$;

revoke all on function public.kh_is_tournament_boss(uuid) from public, anon;

create or replace function public.kh_can_score(p_match uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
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
end;
$$;

revoke all on function public.kh_can_score(uuid) from public, anon;

-- Match-assigned scorekeeper for a tournament — reads matches and
-- match_scorekeepers as the definer, so using it inside a tournaments policy
-- never re-enters any policy on matches.
create or replace function public.kh_is_match_scorekeeper(t uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return exists (
    select 1 from public.match_scorekeepers ms
    join public.matches m on m.id = ms.match_id
    where ms.user_id = auth.uid() and m.tournament_id = t);
end;
$$;

revoke all on function public.kh_is_match_scorekeeper(uuid) from public, anon;

-- ------------------------------------------------------------
-- 3. Scorekeeper read policies: identical access, definer calls only.
-- ------------------------------------------------------------

drop policy if exists tournaments_select_scorekeepers on public.tournaments;
create policy tournaments_select_scorekeepers on public.tournaments
  for select to authenticated using (
    public.has_tournament_role(id, array['scorekeeper'])
    or public.kh_is_match_scorekeeper(id));

drop policy if exists entries_select_scorekeepers on public.entries;
create policy entries_select_scorekeepers on public.entries
  for select to authenticated using (
    public.has_tournament_role(tournament_id, array['scorekeeper'])
    or public.kh_is_match_scorekeeper(tournament_id));

commit;
