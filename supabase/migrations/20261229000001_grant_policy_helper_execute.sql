-- ============================================================
-- fix: 42501 "permission denied for function kh_is_match_scorekeeper"
--
-- Functions called from RLS policy expressions must be executable by the
-- roles the policies serve. 20261229000000 kept the 20261227 hardening
-- (revoke ... from public, anon), and on databases without Supabase's
-- default function grants that leaves `authenticated` without EXECUTE.
-- Grant explicitly so the state is deterministic everywhere.
-- ============================================================

begin;

grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;
grant execute on function public.has_tournament_role(uuid, text[]) to authenticated;
grant execute on function public.kh_is_match_scorekeeper(uuid) to authenticated;
grant execute on function public.kh_can_score(uuid) to authenticated;
grant execute on function public.kh_is_tournament_boss(uuid) to authenticated;

commit;
