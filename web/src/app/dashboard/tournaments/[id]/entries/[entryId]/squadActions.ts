"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

async function guard(formData: FormData) {
  const tournamentId = text(formData, "tournamentId");
  const entryId = text(formData, "entryId");
  const teamId = text(formData, "teamId");
  if (![tournamentId, entryId, teamId].every((v) => UUID_PATTERN.test(v))) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // The team must really be the team of this entry.
  const { data: entry } = await supabase
    .from("entries")
    .select("team_id")
    .eq("id", entryId)
    .eq("tournament_id", tournamentId)
    .maybeSingle();
  if (!entry || (entry as { team_id: string | null }).team_id !== teamId) return null;
  return { supabase, user, tournamentId, entryId, teamId };
}

export async function addPlayer(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const g = await guard(formData);
  if (!g) return { ok: false, message: "Invalid request." };

  const name = text(formData, "name");
  const shirtText = text(formData, "shirt");
  if (name.length < 2 || name.length > 120) {
    return { ok: false, message: "Enter the player name (2 to 120 characters)." };
  }
  let shirt: number | null = null;
  if (shirtText !== "") {
    if (!/^\d{1,3}$/.test(shirtText)) {
      return { ok: false, message: "The shirt number must be a whole number from 0 to 999." };
    }
    shirt = Number(shirtText);
  }

  const { error } = await g.supabase.from("team_members").insert({
    team_id: g.teamId,
    full_name: name,
    shirt_number: shirt,
    created_by: g.user.id,
  });
  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "That shirt number is already used by an active player." };
    }
    return { ok: false, message: "The player could not be added. You may not have permission." };
  }
  revalidatePath(`/dashboard/tournaments/${g.tournamentId}/entries/${g.entryId}`);
  return { ok: true, message: "Player added." };
}

export async function setPlayerActive(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const g = await guard(formData);
  const playerId = text(formData, "playerId");
  const active = text(formData, "active");
  if (!g || !UUID_PATTERN.test(playerId) || (active !== "true" && active !== "false")) {
    return { ok: false, message: "Invalid request." };
  }
  const { data, error } = await g.supabase
    .from("team_members")
    .update({ is_active: active === "true" })
    .eq("id", playerId)
    .eq("team_id", g.teamId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    const clash = error?.code === "23505";
    return {
      ok: false,
      message: clash
        ? "Another active player already has that shirt number."
        : "The player could not be updated.",
    };
  }
  revalidatePath(`/dashboard/tournaments/${g.tournamentId}/entries/${g.entryId}`);
  return { ok: true, message: "Saved." };
}
