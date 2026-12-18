import type { SupabaseClient } from "@supabase/supabase-js";
import { TOURNAMENT_COLUMNS, type Tournament } from "./tournamentMeta";
import { supabaseLoadError } from "@/lib/logSupabaseError";

export type Workspace = {
  id: string;
  name: string;
  type: string;
  location?: string | null;
  description?: string | null;
  logo_url?: string | null;
};

// Workspaces the signed-in user belongs to (the database rules enforce this).
export async function getWorkspaces(
  supabase: SupabaseClient
): Promise<Workspace[]> {
  const { data, error } = await supabase
    .from("organizations")
    .select("id, name, type, location, description, logo_url")
    .order("created_at");
  if (error) throw supabaseLoadError("tournaments.workspaces", error, "Could not load workspaces");
  return (data ?? []) as Workspace[];
}

// IMPORTANT: published tournaments of OTHER organizers are readable by
// everyone, so "my tournaments" must always be filtered by workspace.
export async function getMyTournaments(
  supabase: SupabaseClient,
  workspaceIds: string[]
): Promise<Tournament[]> {
  if (workspaceIds.length === 0) return [];
  const { data, error } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .in("organization_id", workspaceIds)
    .order("created_at", { ascending: false });
  if (error) throw supabaseLoadError("tournaments.myTournaments", error, "Could not load tournaments");
  return (data ?? []) as unknown as Tournament[];
}
