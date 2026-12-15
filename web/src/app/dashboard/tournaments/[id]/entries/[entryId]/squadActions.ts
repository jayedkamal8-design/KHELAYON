"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";
import {
  MAX_SQUAD_PASTE,
  markSquadDuplicates,
  parseSquadPaste,
} from "@/lib/squadBulk";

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

// Adds many players at once from a pasted list (one per line: "Name" or
// "Name<TAB>10" / "Name, 10"). Everything is checked first — nothing is
// created if any row is wrong — then the players are inserted one by one.
export async function bulkAddPlayers(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const g = await guard(formData);
  if (!g) return { ok: false, message: "Invalid request." };

  const raw = text(formData, "players");
  const rows = parseSquadPaste(raw);
  if (rows.length === 0) {
    return { ok: false, message: "Paste at least one player." };
  }
  if (rows.length > MAX_SQUAD_PASTE) {
    return {
      ok: false,
      message: `That is ${rows.length} players. The limit is ${MAX_SQUAD_PASTE} per paste.`,
    };
  }

  const { data: existing, error: exError } = await g.supabase
    .from("team_members")
    .select("full_name, shirt_number")
    .eq("team_id", g.teamId)
    .eq("is_active", true);
  if (exError) {
    return { ok: false, message: "Could not load the squad. Try again." };
  }
  markSquadDuplicates(
    rows,
    (existing ?? []).map((p) => ({
      name: (p as { full_name: string }).full_name,
      shirt: (p as { shirt_number: number | null }).shirt_number,
    }))
  );

  const bad = rows.filter((r) => r.errors.length > 0);
  if (bad.length > 0) {
    const shown = bad
      .slice(0, 5)
      .map((r) => `Line ${r.line}: ${r.errors.join(" ")}`)
      .join(" · ");
    return {
      ok: false,
      message: `${bad.length} row${bad.length > 1 ? "s" : ""} need fixing — ${shown}${
        bad.length > 5 ? " …" : ""
      }`,
    };
  }

  let added = 0;
  for (const row of rows) {
    const { error } = await g.supabase.from("team_members").insert({
      team_id: g.teamId,
      full_name: row.name,
      shirt_number: row.shirt,
      created_by: g.user.id,
    });
    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          message: `Added ${added} of ${rows.length}. Stopped at line ${row.line}: that shirt number is already used by an active player.`,
        };
      }
      return {
        ok: false,
        message: `Added ${added} of ${rows.length}. Stopped at line ${row.line}: the player could not be added. You may not have permission.`,
      };
    }
    added++;
  }

  revalidatePath(`/dashboard/tournaments/${g.tournamentId}/entries/${g.entryId}`);
  return { ok: true, message: `Added ${added} player${added === 1 ? "" : "s"}.` };
}
