// One load for the global dashboard pages (Fixtures, Match centre, Standings):
// the signed-in user's tournaments, all their matches, and a name lookup for
// the entries on both sides.

import type { SupabaseClient } from "@supabase/supabase-js";
import { getWorkspaces, getMyTournaments } from "./tournaments";
import {
  SAVED_MATCH_COLUMNS,
  type SavedMatch,
} from "./fixtureDisplay";
import { ENTRY_SELECT, entryName, type EntryRow } from "./entryMeta";
import { TOURNAMENT_COLUMNS, type Tournament } from "./tournamentMeta";
import { supabaseLoadError } from "@/lib/logSupabaseError";

export type MyMatch = SavedMatch & {
  tournament_id: string;
};

export type DashboardData = {
  tournaments: Tournament[];
  matches: MyMatch[];
  tournamentById: Map<string, Tournament>;
  nameOf: (entryId: string | null) => string;
};

export async function loadDashboardMatches(
  supabase: SupabaseClient
): Promise<DashboardData> {
  const workspaces = await getWorkspaces(supabase);
  const tournaments = await getMyTournaments(
    supabase,
    workspaces.map((w) => w.id)
  );
  const tournamentById = new Map(tournaments.map((t) => [t.id, t]));
  if (tournaments.length === 0) {
    return {
      tournaments,
      matches: [],
      tournamentById,
      nameOf: () => "Unknown entry",
    };
  }

  const { data: matchData, error } = await supabase
    .from("matches")
    .select(`tournament_id, ${SAVED_MATCH_COLUMNS}`)
    .in(
      "tournament_id",
      tournaments.map((t) => t.id)
    );
  if (error) throw supabaseLoadError("dashboard.matches", error, "Could not load matches");
  const matches = (matchData ?? []) as unknown as MyMatch[];

  // Scorekeeper access: matches assigned through accepted invitations, and
  // every match of tournaments where this user holds the 'scorekeeper' role.
  // Organizers keep everything above; this only ever adds matches.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const knownTournamentIds = new Set(tournaments.map((t) => t.id));
    const scorekeeperMatches: MyMatch[] = [];

    const { data: assignedRows } = await supabase
      .from("match_scorekeepers")
      .select("match_id")
      .eq("user_id", user.id);
    const assignedIds = (assignedRows ?? []).map(
      (r) => (r as { match_id: string }).match_id
    );
    if (assignedIds.length > 0) {
      const { data: extra } = await supabase
        .from("matches")
        .select(`tournament_id, ${SAVED_MATCH_COLUMNS}`)
        .in("id", assignedIds);
      scorekeeperMatches.push(...((extra ?? []) as unknown as MyMatch[]));
    }

    const { data: roleRows } = await supabase
      .from("role_assignments")
      .select("tournament_id")
      .eq("user_id", user.id)
      .eq("role", "scorekeeper");
    const roleTournamentIds = (roleRows ?? [])
      .map((r) => (r as { tournament_id: string | null }).tournament_id)
      .filter((t): t is string => !!t);
    const extraTournamentIds = [
      ...new Set([
        ...roleTournamentIds,
        ...scorekeeperMatches.map((m) => m.tournament_id),
      ]),
    ].filter((t) => !knownTournamentIds.has(t));

    if (roleTournamentIds.length > 0) {
      const { data: extra } = await supabase
        .from("matches")
        .select(`tournament_id, ${SAVED_MATCH_COLUMNS}`)
        .in("tournament_id", roleTournamentIds);
      scorekeeperMatches.push(...((extra ?? []) as unknown as MyMatch[]));
    }
    if (extraTournamentIds.length > 0) {
      const { data: extraT } = await supabase
        .from("tournaments")
        .select(TOURNAMENT_COLUMNS)
        .in("id", extraTournamentIds);
      for (const t of (extraT ?? []) as unknown as Tournament[]) {
        tournaments.push(t);
        tournamentById.set(t.id, t);
      }
    }
    matches.push(...scorekeeperMatches);
  }

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .in(
      "tournament_id",
      tournaments.map((t) => t.id)
    );
  if (entryError) throw supabaseLoadError("dashboard.entries", entryError, "Could not load entries");
  const nameById = new Map(
    ((entryData ?? []) as unknown as EntryRow[]).map((e) => [e.id, entryName(e)])
  );

  return {
    tournaments,
    matches,
    tournamentById,
    nameOf: (entryId) =>
      entryId ? (nameById.get(entryId) ?? "Unknown entry") : "To be decided",
  };
}

// "Fri 15 Dec, 4:30 pm" style, or undefined.
export { formatKick } from "./fixtureDisplay";
