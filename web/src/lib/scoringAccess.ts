import type { SupabaseClient } from "@supabase/supabase-js";
import { getOwnTournament } from "./tournamentAccess";
import { TOURNAMENT_COLUMNS, type Tournament } from "./tournamentMeta";

/**
 * Scoring access context for a tournament (and optionally one match).
 *
 * Organizers (workspace members) keep full access. Scorekeepers are either
 * tournament-wide (role_assignments 'scorekeeper') or match-assigned
 * (match_scorekeepers rows from accepted invitations) — a match-assigned
 * scorekeeper only gets access to the matches assigned to them. Returns null
 * when the user may not score here at all.
 */
export type ScoringContext = {
  tournament: Tournament;
  isOrganizer: boolean;
  /** null = every match in the tournament; otherwise only these match ids. */
  assignedMatchIds: string[] | null;
};

export async function getScoringContext(
  supabase: SupabaseClient,
  tournamentId: string,
  matchId?: string
): Promise<ScoringContext | null> {
  const own = await getOwnTournament(supabase, tournamentId);
  if (own) return { tournament: own, isOrganizer: true, assignedMatchIds: null };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // RLS lets a scorekeeper read the tournament only when they have access.
  const { data: t } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", tournamentId)
    .maybeSingle();
  if (!t) return null;
  const tournament = t as unknown as Tournament;

  // Tournament-wide scorekeeper role?
  const { data: role } = await supabase
    .from("role_assignments")
    .select("id")
    .eq("user_id", user.id)
    .eq("role", "scorekeeper")
    .eq("tournament_id", tournamentId)
    .maybeSingle();
  if (role) return { tournament, isOrganizer: false, assignedMatchIds: null };

  // Match-assigned scorekeeper: only the assigned matches of this tournament.
  const { data: mine } = await supabase
    .from("match_scorekeepers")
    .select("match_id")
    .eq("user_id", user.id);
  const assigned = (mine ?? []).map((r) => (r as { match_id: string }).match_id);
  if (assigned.length === 0) return null;

  const { data: inTournament } = await supabase
    .from("matches")
    .select("id")
    .eq("tournament_id", tournamentId)
    .in("id", assigned);
  const ids = (inTournament ?? []).map((r) => (r as { id: string }).id);
  if (ids.length === 0) return null;
  if (matchId && !ids.includes(matchId)) return null;

  return { tournament, isOrganizer: false, assignedMatchIds: ids };
}
