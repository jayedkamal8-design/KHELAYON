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
import type { Tournament } from "./tournamentMeta";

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
  if (error) throw new Error("Could not load matches");
  const matches = (matchData ?? []) as unknown as MyMatch[];

  const { data: entryData, error: entryError } = await supabase
    .from("entries")
    .select(ENTRY_SELECT)
    .in(
      "tournament_id",
      tournaments.map((t) => t.id)
    );
  if (entryError) throw new Error("Could not load entries");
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
