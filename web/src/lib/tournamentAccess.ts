import type { SupabaseClient } from "@supabase/supabase-js";
import { getWorkspaces } from "./tournaments";
import { TOURNAMENT_COLUMNS, type Tournament } from "./tournamentMeta";
import { supabaseLoadError } from "@/lib/logSupabaseError";

// A tournament, but only if it belongs to one of the signed-in user's
// workspaces. (Published tournaments of other organizers are publicly
// readable, so this check is required.)
export async function getOwnTournament(
  supabase: SupabaseClient,
  id: string
): Promise<Tournament | null> {
  const workspaces = await getWorkspaces(supabase);
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", id)
    .in(
      "organization_id",
      workspaces.map((w) => w.id)
    )
    .maybeSingle();
  if (error) throw supabaseLoadError("tournamentAccess.loadtournament", error, "Could not load tournament");
  return (data as unknown as Tournament) ?? null;
}
